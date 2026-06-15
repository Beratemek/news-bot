import { DataSource } from "typeorm";
import { Tenant } from "../entities/Tenant";
import { Source } from "../entities/Source";
import { News } from "../entities/News";
import { buildAggregator } from "../services/buildAggregator";
import { AdvisorService } from "../services/AdvisorService";
import { asString, asInt } from "./tools";
import { logger } from "../utils/logger";

/**
 * Veritabanı destekli MCP araç mantığı. stdio (server.ts) ve HTTP
 * (httpServerDb.ts) sunucularının ORTAK kaynağı — tek bir doğru uygulama.
 */

export type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

export function text(value: unknown, isError = false): ToolResult {
  return {
    content: [
      { type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

function formatNews(items: News[]): unknown {
  return {
    count: items.length,
    items: items.map((n) => ({
      title: n.title,
      summary: n.summary,
      url: n.url,
      tenant: n.tenant?.slug,
      source: n.source?.name,
      matchedKeywords: n.matchedKeywords,
      publishedAt: n.publishedAt,
      archivedAt: n.createdAt,
    })),
  };
}

// DB bağlantısını tembel başlatır: Postgres ilk araç çağrısında bağlanır,
// böylece host server'ı açtığında DB kapalı olsa bile süreç çökmez.
let dbReady: Promise<void> | null = null;
function ensureDb(dataSource: DataSource): Promise<void> {
  if (!dbReady) {
    dbReady = (dataSource.isInitialized ? Promise.resolve(dataSource) : dataSource.initialize())
      .then(() => logger.info("MCP: veritabanı bağlantısı kuruldu"))
      .catch((err) => {
        dbReady = null;
        throw err;
      });
  }
  return dbReady;
}

/**
 * Verilen DataSource'a bağlı bir araç-çalıştırıcı (tool dispatcher) üretir.
 * Dönen fonksiyon (name, args) alır ve ToolResult döner.
 */
export function createDbToolHandler(dataSource: DataSource) {
  // Tek-firma modu: ayarlıysa tenantSlug verilmediğinde bu firma kullanılır.
  const defaultTenant = asString(process.env.DEFAULT_TENANT_SLUG);

  return async function callTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<ToolResult> {
    // tenantSlug verilmemişse varsayılan firmaya düş.
    const resolveSlug = (): string | undefined => asString(args.tenantSlug) ?? defaultTenant;
    try {
      await ensureDb(dataSource);
      const tenantRepo = dataSource.getRepository(Tenant);
      const sourceRepo = dataSource.getRepository(Source);
      const newsRepo = dataSource.getRepository(News);
      const aggregator = buildAggregator(dataSource);

      switch (name) {
        case "list_tenants": {
          const tenants = await tenantRepo.find({ order: { name: "ASC" } });
          const rows = await Promise.all(
            tenants.map(async (t) => ({
              slug: t.slug,
              name: t.name,
              isActive: t.isActive,
              keywords: t.defaultKeywords,
              sourceCount: await sourceRepo.count({ where: { tenantId: t.id } }),
              newsCount: await newsRepo.count({ where: { tenantId: t.id } }),
            }))
          );
          return text(rows);
        }

        case "list_sources": {
          const slug = resolveSlug();
          const where: Record<string, unknown> = {};
          if (slug) {
            const tenant = await tenantRepo.findOne({ where: { slug } });
            if (!tenant) return text(`Müşteri bulunamadı: ${slug}`, true);
            where.tenantId = tenant.id;
          }
          const sources = await sourceRepo.find({
            where,
            relations: { tenant: true },
            order: { name: "ASC" },
          });
          const rows = sources.map((s) => ({
            tenant: s.tenant?.slug,
            name: s.name,
            type: s.type,
            url: s.url,
            effectiveKeywords: Array.from(
              new Set([...(s.tenant?.defaultKeywords ?? []), ...(s.keywords ?? [])])
            ),
            isActive: s.isActive,
            lastFetchedAt: s.lastFetchedAt,
            errorCount: s.errorCount,
            lastError: s.lastError,
          }));
          return text(rows);
        }

        case "search_news": {
          const slug = resolveSlug();
          const query = asString(args.query);
          const keyword = asString(args.keyword);
          const limit = asInt(args.limit, 10, 1, 50);
          const sinceHours =
            args.sinceHours != null ? asInt(args.sinceHours, 24, 1, 24 * 365) : undefined;

          const qb = newsRepo
            .createQueryBuilder("news")
            .leftJoinAndSelect("news.source", "source")
            .leftJoinAndSelect("news.tenant", "tenant")
            .orderBy("news.publishedAt", "DESC")
            .addOrderBy("news.createdAt", "DESC")
            .limit(limit);

          if (slug) qb.andWhere("tenant.slug = :slug", { slug });
          if (query) {
            qb.andWhere("(news.title ILIKE :q OR news.summary ILIKE :q)", { q: `%${query}%` });
          }
          if (keyword) qb.andWhere(":kw = ANY(news.matchedKeywords)", { kw: keyword });
          if (sinceHours) {
            const since = new Date(Date.now() - sinceHours * 3600 * 1000);
            qb.andWhere("(news.publishedAt >= :since OR news.createdAt >= :since)", { since });
          }

          return text(formatNews(await qb.getMany()));
        }

        case "latest_news": {
          const slug = resolveSlug();
          const limit = asInt(args.limit, 10, 1, 50);
          const qb = newsRepo
            .createQueryBuilder("news")
            .leftJoinAndSelect("news.source", "source")
            .leftJoinAndSelect("news.tenant", "tenant")
            .orderBy("news.createdAt", "DESC")
            .limit(limit);
          if (slug) qb.andWhere("tenant.slug = :slug", { slug });
          return text(formatNews(await qb.getMany()));
        }

        case "fetch_now": {
          const slug = resolveSlug();
          let tenantId: string | undefined;
          if (slug) {
            const tenant = await tenantRepo.findOne({ where: { slug } });
            if (!tenant) return text(`Müşteri bulunamadı: ${slug}`, true);
            tenantId = tenant.id;
          }
          const results = await aggregator.run(tenantId ? { tenantId } : undefined);
          return text({
            scannedSources: results.length,
            totalInserted: results.reduce((s, r) => s + r.inserted, 0),
            totalDuplicates: results.reduce((s, r) => s + r.duplicates, 0),
            errors: results.filter((r) => r.error).length,
            perSource: results.map((r) => ({
              source: r.sourceName,
              fetched: r.fetched,
              accepted: r.accepted,
              inserted: r.inserted,
              duplicates: r.duplicates,
              error: r.error,
            })),
          });
        }

        case "suggest_news_sources": {
          const sector = asString(args.sector);
          if (!sector) return text("sector zorunludur.", true);
          const apiKey = asString(process.env.ANTHROPIC_API_KEY);
          if (!apiKey) {
            return text("AI Danışman yapılandırılmamış (ANTHROPIC_API_KEY yok).", true);
          }
          const advisor = new AdvisorService(apiKey, asString(process.env.ANTHROPIC_MODEL));
          const suggestion = await advisor.advise({ sector, context: asString(args.context) });
          return text(suggestion);
        }

        case "add_keyword_to_tracker": {
          const slug = resolveSlug();
          const keyword = asString(args.keyword);
          if (!keyword) return text("keyword zorunludur.", true);
          if (!slug) {
            return text(
              "Müşteri belirtilmedi: tenantSlug zorunlu (varsayılan firma ayarlı değil).",
              true
            );
          }
          const tenant = await tenantRepo.findOne({ where: { slug } });
          if (!tenant) return text(`Müşteri bulunamadı: ${slug}`, true);
          const alreadyTracked = tenant.defaultKeywords.some(
            (k) => k.toLowerCase() === keyword.toLowerCase()
          );
          if (!alreadyTracked) {
            tenant.defaultKeywords = [...tenant.defaultKeywords, keyword];
            await tenantRepo.save(tenant);
          }
          return text({
            tenant: tenant.slug,
            keyword,
            added: !alreadyTracked,
            alreadyTracked,
            keywords: tenant.defaultKeywords,
          });
        }

        default:
          return text(`Bilinmeyen araç: ${name}`, true);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error("Araç çalıştırma hatası", { tool: name, error: message });
      return text(`Hata (${name}): ${message}`, true);
    }
  };
}
