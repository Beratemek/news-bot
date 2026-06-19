import { Router, Request, Response, NextFunction } from "express";
import { DataSource } from "typeorm";
import { Source, SourceType } from "../entities/Source";
import { News } from "../entities/News";
import { CompanySetting } from "../entities/CompanySetting";
import { AdvisorService } from "../services/AdvisorService";
import { AggregatorService } from "../services/AggregatorService";
import { getSettings } from "../services/settings";
import { validateFeed } from "../utils/validateFeed";
import { companyConfig } from "../config/company";

export interface ApiDeps {
  dataSource: DataSource;
  advisor: AdvisorService | null;
  aggregator: AggregatorService;
}

const ah =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res)).catch(next);

const lower = (s: string) => s.toLocaleLowerCase("tr-TR");

/**
 * Yönetim paneli REST API'si (TEK FİRMA). Firma adı `.env`'ten; "firma hakkında",
 * global anahtar kelimeler ve çekme limiti DB'den (settings) yönetilir.
 */
export function createApiRouter(deps: ApiDeps): Router {
  const router = Router();
  const sourceRepo = deps.dataSource.getRepository(Source);
  const newsRepo = deps.dataSource.getRepository(News);
  const settingRepo = deps.dataSource.getRepository(CompanySetting);
  const settings = () => getSettings(deps.dataSource);
  const saveSettings = (s: CompanySetting) => settingRepo.save(s);

  // ----------------------------------------------------------------- Config
  router.get(
    "/config",
    ah(async (_req, res) => {
      const s = await settings();
      res.json({
        data: {
          name: companyConfig.name,
          about: s.about ?? companyConfig.about,
          defaultKeywords: s.defaultKeywords,
          fetchLimit: s.fetchLimit,
        },
      });
    }),
  );

  // "Firma Hakkında" kaydet.
  router.patch(
    "/config",
    ah(async (req, res) => {
      const s = await settings();
      const raw = req.body?.about;
      s.about = raw == null ? null : String(raw).trim() || null;
      await saveSettings(s);
      res.json({
        data: {
          name: companyConfig.name,
          about: s.about ?? companyConfig.about,
          defaultKeywords: s.defaultKeywords,
          fetchLimit: s.fetchLimit,
        },
      });
    }),
  );

  // --------------------------------------------------------------- Keywords
  // Global küratörlü anahtar kelimeler (DB-yönetimli, panelden ekle/sil).
  router.get(
    "/keywords",
    ah(async (_req, res) => {
      res.json({ data: (await settings()).defaultKeywords });
    }),
  );

  router.post(
    "/keywords",
    ah(async (req, res) => {
      const value = String(req.body?.value ?? "").trim();
      if (!value) return res.status(400).json({ error: "value zorunludur." });
      const s = await settings();
      if (!s.defaultKeywords.some((k) => lower(k) === lower(value))) {
        s.defaultKeywords = [...s.defaultKeywords, value];
        await saveSettings(s);
      }
      res.json({ data: s.defaultKeywords });
    }),
  );

  router.delete(
    "/keywords/:value",
    ah(async (req, res) => {
      const value = lower(decodeURIComponent(req.params.value));
      const s = await settings();
      s.defaultKeywords = s.defaultKeywords.filter((k) => lower(k) !== value);
      await saveSettings(s);
      res.json({ data: s.defaultKeywords });
    }),
  );

  // Tüm anahtar kelimeleri temizle.
  router.delete(
    "/keywords",
    ah(async (_req, res) => {
      const s = await settings();
      s.defaultKeywords = [];
      await saveSettings(s);
      res.json({ data: [] });
    }),
  );

  // ---------------------------------------------------------------- Sources
  router.get(
    "/sources",
    ah(async (_req, res) => {
      res.json({ data: await sourceRepo.find({ order: { createdAt: "DESC" } }) });
    }),
  );

  router.post(
    "/sources",
    ah(async (req, res) => {
      const { name, url, type, keywords, htmlSelectors } = req.body ?? {};
      if (!name || !url) return res.status(400).json({ error: "name ve url zorunludur." });
      const t = type === "html" ? SourceType.HTML : SourceType.RSS;
      const saved = await sourceRepo.save(
        sourceRepo.create({
          name: String(name).trim(),
          url: String(url).trim(),
          type: t,
          isActive: true,
          keywords: Array.isArray(keywords) ? keywords : [],
          htmlSelectors: t === SourceType.HTML ? htmlSelectors ?? null : null,
        }),
      );
      res.status(201).json({ data: saved });
    }),
  );

  router.patch(
    "/sources/:id",
    ah(async (req, res) => {
      const source = await sourceRepo.findOne({ where: { id: req.params.id } });
      if (!source) return res.status(404).json({ error: "Kaynak bulunamadı." });
      const { name, url, type, keywords, htmlSelectors, isActive } = req.body ?? {};
      if (name !== undefined) source.name = String(name).trim();
      if (url !== undefined) source.url = String(url).trim();
      if (type !== undefined) source.type = type === "html" ? SourceType.HTML : SourceType.RSS;
      if (Array.isArray(keywords)) source.keywords = keywords;
      if (htmlSelectors !== undefined) source.htmlSelectors = htmlSelectors;
      if (isActive !== undefined) source.isActive = Boolean(isActive);
      await sourceRepo.save(source);
      res.json({ data: source });
    }),
  );

  router.patch(
    "/sources/:id/toggle",
    ah(async (req, res) => {
      const source = await sourceRepo.findOne({ where: { id: req.params.id } });
      if (!source) return res.status(404).json({ error: "Kaynak bulunamadı." });
      source.isActive = Boolean(req.body?.isActive);
      await sourceRepo.save(source);
      res.json({ data: source });
    }),
  );

  router.delete(
    "/sources/:id",
    ah(async (req, res) => {
      await sourceRepo.delete(req.params.id);
      res.json({ data: { deleted: true } });
    }),
  );

  // Tüm kaynakları sil. İLİŞKİLİ HABERLER de (news.source ON DELETE CASCADE) silinir.
  router.delete(
    "/sources",
    ah(async (_req, res) => {
      await sourceRepo.createQueryBuilder().delete().execute();
      res.json({ data: { deleted: true } });
    }),
  );

  // ------------------------------------------------------------------ News
  router.get(
    "/news",
    ah(async (req, res) => {
      const limit = Math.min(Math.max(Number(req.query.limit ?? 10), 1), 100);
      const page = Math.max(Number(req.query.page ?? 1), 1);
      const q = (req.query.q as string | undefined)?.trim();
      const qb = newsRepo
        .createQueryBuilder("n")
        .leftJoin("n.source", "src")
        .select([
          "n.id",
          "n.title",
          "n.summary",
          "n.url",
          "n.publisher",
          "n.publishedAt",
          "n.createdAt",
          "n.matchedKeywords",
          "src.id",
          "src.name",
          "src.url",
          "src.type",
        ])
        .orderBy("n.publishedAt", "DESC", "NULLS LAST")
        .addOrderBy("n.createdAt", "DESC")
        .take(limit)
        .skip((page - 1) * limit);
      // Başlık + özet + kaynak/site adı içinde ara.
      if (q) {
        qb.andWhere("(n.title ILIKE :q OR n.summary ILIKE :q OR src.name ILIKE :q)", {
          q: `%${q}%`,
        });
      }
      const [items, total] = await qb.getManyAndCount();
      res.json({ data: { items, total, page, limit } });
    }),
  );

  // Tüm haberleri sil (kaynaklar/kelimeler korunur).
  router.delete(
    "/news",
    ah(async (_req, res) => {
      await newsRepo.createQueryBuilder().delete().execute();
      res.json({ data: { deleted: true } });
    }),
  );

  // --------------------------------------------------------------- Advisor
  router.post(
    "/advisor/suggest",
    ah(async (req, res) => {
      if (!deps.advisor) {
        return res.status(503).json({ error: "AI Danışman yapılandırılmamış (ANTHROPIC_API_KEY yok)." });
      }
      const sector = String(req.body?.sector ?? "").trim();
      if (!sector) return res.status(400).json({ error: "sector zorunludur." });
      const suggestion = await deps.advisor.advise({ sector, context: req.body?.context });
      res.json({ data: suggestion });
    }),
  );

  router.post(
    "/advisor/site",
    ah(async (req, res) => {
      if (!deps.advisor) {
        return res.status(503).json({ error: "AI Danışman yapılandırılmamış (ANTHROPIC_API_KEY yok)." });
      }
      const site = String(req.body?.site ?? "").trim();
      if (!site) return res.status(400).json({ error: "site zorunludur." });

      const s = await settings();
      const suggestion = await deps.advisor.adviseSite({
        site,
        about: (s.about ?? companyConfig.about) ?? undefined,
      });

      const validated = await Promise.all(
        suggestion.sources.map(async (src) => {
          const v = await validateFeed(src.url);
          return { ...src, valid: v.ok, itemCount: v.count };
        }),
      );
      validated.sort((a, b) => Number(b.valid) - Number(a.valid) || b.itemCount - a.itemCount);

      res.json({ data: { summary: suggestion.summary, keywords: suggestion.keywords, sources: validated } });
    }),
  );

  /** AI önerisindeki kaynakları + anahtar kelimeleri (tekrarsız) ekler. */
  router.post(
    "/advisor/apply",
    ah(async (req, res) => {
      const sources: { name: string; url: string; type?: string }[] = req.body?.sources ?? [];
      const keywords: string[] = Array.isArray(req.body?.keywords) ? req.body.keywords : [];

      // Kaynakları url bazında tekrarsız ekle.
      const existing = await sourceRepo.find({ select: ["url"] });
      const existingUrls = new Set(existing.map((x) => x.url.trim().toLowerCase()));
      const toAdd = sources
        .filter((x) => x.url && !existingUrls.has(x.url.trim().toLowerCase()))
        .map((x) =>
          sourceRepo.create({
            name: x.name,
            url: x.url,
            type: x.type === "html" ? SourceType.HTML : SourceType.RSS,
            isActive: x.type !== "html",
            keywords: [],
            htmlSelectors: null,
          }),
        );
      if (toAdd.length) await sourceRepo.save(toAdd);

      // Anahtar kelimeleri global listeye tekrarsız ekle (DB).
      const s = await settings();
      const have = new Set(s.defaultKeywords.map(lower));
      const newKw = keywords.map((k) => k.trim()).filter((k) => k && !have.has(lower(k)));
      if (newKw.length) {
        s.defaultKeywords = [...s.defaultKeywords, ...newKw];
        await saveSettings(s);
      }

      res.json({ data: { addedSources: toAdd.length, addedKeywords: newKw.length } });
    }),
  );

  // ---------------------------------------------------------------- Scrape
  router.post(
    "/scrape-now",
    ah(async (req, res) => {
      const limit = req.body?.limit != null ? Number(req.body.limit) : undefined;
      const r = await deps.aggregator.run({ limit });
      res.json({
        data: {
          sources: r.scannedSources,
          inserted: r.inserted,
          accepted: r.accepted,
          limit: r.limit,
          perSource: r.perSource,
        },
      });
    }),
  );

  return router;
}
