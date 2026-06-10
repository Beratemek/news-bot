import { Router, Request, Response, NextFunction } from "express";
import { DataSource } from "typeorm";
import { Tenant } from "../entities/Tenant";
import { Source, SourceType } from "../entities/Source";
import { News } from "../entities/News";
import { AdvisorService } from "../services/AdvisorService";
import { AggregatorService } from "../services/AggregatorService";
import { validateFeed } from "../utils/validateFeed";

export interface ApiDeps {
  dataSource: DataSource;
  advisor: AdvisorService | null;
  aggregator: AggregatorService;
}

// async handler hata yakalayıcı — her route'da try/catch tekrarını önler.
const ah =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res)).catch(next);

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s")
      .replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "tenant"
  );
}

export function createApiRouter(deps: ApiDeps): Router {
  const router = Router();
  const tenantRepo = deps.dataSource.getRepository(Tenant);
  const sourceRepo = deps.dataSource.getRepository(Source);
  const newsRepo = deps.dataSource.getRepository(News);

  // ---------------------------------------------------------------- Tenants
  router.get(
    "/tenants",
    ah(async (_req, res) => {
      const tenants = await tenantRepo.find({ order: { createdAt: "DESC" } });
      // Her tenant için aktif kaynak sayısını ekle.
      const withCounts = await Promise.all(
        tenants.map(async (t) => ({
          ...t,
          sourceCount: await sourceRepo.count({ where: { tenantId: t.id } }),
        })),
      );
      res.json({ data: withCounts });
    }),
  );

  router.post(
    "/tenants",
    ah(async (req, res) => {
      const { name, slug, defaultKeywords } = req.body ?? {};
      if (!name || typeof name !== "string") {
        return res.status(400).json({ error: "name zorunludur." });
      }
      const tenant = tenantRepo.create({
        name: name.trim(),
        slug: (slug?.trim() || slugify(name)).slice(0, 60),
        isActive: true,
        defaultKeywords: Array.isArray(defaultKeywords) ? defaultKeywords : [],
      });
      const saved = await tenantRepo.save(tenant);
      res.status(201).json({ data: saved });
    }),
  );

  router.get(
    "/tenants/:id",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({
        where: { id: req.params.id },
        relations: { sources: true },
      });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      res.json({ data: tenant });
    }),
  );

  router.patch(
    "/tenants/:id",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      const { name, isActive, defaultKeywords, about } = req.body ?? {};
      if (name !== undefined) tenant.name = String(name).trim();
      if (isActive !== undefined) tenant.isActive = Boolean(isActive);
      if (about !== undefined) tenant.about = about === null ? null : String(about);
      if (Array.isArray(defaultKeywords)) tenant.defaultKeywords = defaultKeywords;
      await tenantRepo.save(tenant);
      res.json({ data: tenant });
    }),
  );

  router.delete(
    "/tenants/:id",
    ah(async (req, res) => {
      await tenantRepo.delete(req.params.id);
      res.json({ data: { deleted: true } });
    }),
  );

  // ---------------------------------------------------------------- Sources
  router.get(
    "/tenants/:id/sources",
    ah(async (req, res) => {
      const sources = await sourceRepo.find({
        where: { tenantId: req.params.id },
        order: { createdAt: "DESC" },
      });
      res.json({ data: sources });
    }),
  );

  router.post(
    "/tenants/:id/sources",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      const { name, url, type, keywords, htmlSelectors } = req.body ?? {};
      if (!name || !url) return res.status(400).json({ error: "name ve url zorunludur." });
      const t = type === "html" ? SourceType.HTML : SourceType.RSS;
      const source = sourceRepo.create({
        tenant,
        tenantId: tenant.id,
        name: String(name).trim(),
        url: String(url).trim(),
        type: t,
        isActive: true,
        keywords: Array.isArray(keywords) ? keywords : [],
        htmlSelectors: t === SourceType.HTML ? htmlSelectors ?? null : null,
      });
      const saved = await sourceRepo.save(source);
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

  // -------------------------------------------------------------- Keywords
  // Tenant seviyesi defaultKeywords dizisi üzerinde çalışır.
  router.post(
    "/tenants/:id/keywords",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      const value = String(req.body?.value ?? "").trim();
      if (!value) return res.status(400).json({ error: "value zorunludur." });
      if (!tenant.defaultKeywords.some((k) => k.toLowerCase() === value.toLowerCase())) {
        tenant.defaultKeywords = [...tenant.defaultKeywords, value];
        await tenantRepo.save(tenant);
      }
      res.json({ data: tenant.defaultKeywords });
    }),
  );

  router.delete(
    "/tenants/:id/keywords/:value",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      const value = decodeURIComponent(req.params.value).toLowerCase();
      tenant.defaultKeywords = tenant.defaultKeywords.filter((k) => k.toLowerCase() !== value);
      await tenantRepo.save(tenant);
      res.json({ data: tenant.defaultKeywords });
    }),
  );

  // ------------------------------------------------------------------ News
  // Sayfalı liste: `?page=1&limit=10`. `total` ile birlikte döner ki istemci
  // "10 / 235" gibi toplam sayacı gösterebilsin. take/skip + getManyAndCount
  // tek sorguda hem sayfayı hem (limit'ten bağımsız) toplam adedi verir.
  router.get(
    "/tenants/:id/news",
    ah(async (req, res) => {
      const limit = Math.min(Math.max(Number(req.query.limit ?? 10), 1), 100);
      const page = Math.max(Number(req.query.page ?? 1), 1);
      const q = (req.query.q as string | undefined)?.trim();
      const qb = newsRepo
        .createQueryBuilder("n")
        // Yalnızca istemcinin kullandığı alanlar — urlHash (iç dedupe alanı) ve
        // sourceId gereksiz; payload'ı küçültür.
        .select([
          "n.id",
          "n.title",
          "n.summary",
          "n.url",
          "n.publishedAt",
          "n.createdAt",
          "n.matchedKeywords",
        ])
        .where("n.tenant_id = :tid", { tid: req.params.id })
        .orderBy("COALESCE(n.publishedAt, n.createdAt)", "DESC")
        .take(limit)
        .skip((page - 1) * limit);
      if (q) qb.andWhere("(n.title ILIKE :q OR n.summary ILIKE :q)", { q: `%${q}%` });
      const [items, total] = await qb.getManyAndCount();
      res.json({ data: { items, total, page, limit } });
    }),
  );

  // --------------------------------------------------------------- Advisor
  router.post(
    "/tenants/:id/advisor/suggest",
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

  /**
   * Belirli bir site için (ör. "Bloomberg") çalışan RSS feed'ini + keyword'leri
   * bulur. AI önerdiği her feed'i GERÇEKTEN çekip doğrular (valid + itemCount),
   * çalışanları öne alır — "ekledim ama çalışıyor mu" belirsizliğini kaldırır.
   */
  router.post(
    "/tenants/:id/advisor/site",
    ah(async (req, res) => {
      if (!deps.advisor) {
        return res.status(503).json({ error: "AI Danışman yapılandırılmamış (ANTHROPIC_API_KEY yok)." });
      }
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });
      const site = String(req.body?.site ?? "").trim();
      if (!site) return res.status(400).json({ error: "site zorunludur." });

      const suggestion = await deps.advisor.adviseSite({ site, about: tenant.about ?? undefined });

      // Önerilen her feed'i paralel doğrula (gerçekten haber dönüyor mu?).
      const validated = await Promise.all(
        suggestion.sources.map(async (s) => {
          const v = await validateFeed(s.url);
          return { ...s, valid: v.ok, itemCount: v.count };
        }),
      );
      // Çalışanlar önce, içinde haber çok olan üstte.
      validated.sort((a, b) => Number(b.valid) - Number(a.valid) || b.itemCount - a.itemCount);

      res.json({ data: { summary: suggestion.summary, keywords: suggestion.keywords, sources: validated } });
    }),
  );

  router.post(
    "/tenants/:id/advisor/apply",
    ah(async (req, res) => {
      const tenant = await tenantRepo.findOne({ where: { id: req.params.id } });
      if (!tenant) return res.status(404).json({ error: "Tenant bulunamadı." });

      const sources: { name: string; url: string; type?: string }[] = req.body?.sources ?? [];
      const keywords: string[] = req.body?.keywords ?? [];

      // Kaynakları url bazında tekrarsız ekle.
      const existing = await sourceRepo.find({ where: { tenantId: tenant.id }, select: ["url"] });
      const existingUrls = new Set(existing.map((s) => s.url.trim().toLowerCase()));
      const toAdd = sources
        .filter((s) => s.url && !existingUrls.has(s.url.trim().toLowerCase()))
        .map((s) =>
          sourceRepo.create({
            tenant,
            tenantId: tenant.id,
            name: s.name,
            url: s.url,
            type: s.type === "html" ? SourceType.HTML : SourceType.RSS,
            isActive: s.type !== "html", // html selector gerektirir → pasif başlat
            keywords: [],
            htmlSelectors: null,
          }),
        );
      if (toAdd.length) await sourceRepo.save(toAdd);

      // Keyword'leri defaultKeywords'e tekrarsız birleştir.
      const lower = new Set(tenant.defaultKeywords.map((k) => k.toLowerCase()));
      const newKw = keywords.map((k) => k.trim()).filter((k) => k && !lower.has(k.toLowerCase()));
      if (newKw.length) {
        tenant.defaultKeywords = [...tenant.defaultKeywords, ...newKw];
        await tenantRepo.save(tenant);
      }

      res.json({ data: { addedSources: toAdd.length, addedKeywords: newKw.length } });
    }),
  );

  // ---------------------------------------------------------------- Scrape
  router.post(
    "/tenants/:id/scrape-now",
    ah(async (req, res) => {
      const results = await deps.aggregator.run({ tenantId: req.params.id });
      const inserted = results.reduce((s, r) => s + r.inserted, 0);
      res.json({ data: { sources: results.length, inserted, results } });
    }),
  );

  return router;
}