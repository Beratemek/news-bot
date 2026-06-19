import { DataSource } from "typeorm";
import { Source } from "../entities/Source";
import { News } from "../entities/News";
import { buildAggregator } from "../services/buildAggregator";
import { getSettings, ensureSchema } from "../services/settings";
import { asString, asInt } from "./tools";
import { logger } from "../utils/logger";

/**
 * Veritabanı destekli MCP araç mantığı (TEK FİRMA). stdio (server.ts) ve HTTP
 * (httpServerDb.ts) sunucularının ORTAK kaynağı. LLM'siz çalışır.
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
      publisher: n.publisher ?? n.source?.name ?? null,
      source: n.source?.name,
      matchedKeywords: n.matchedKeywords,
      publishedAt: n.publishedAt,
    })),
  };
}

/** Virgülle ayrılmış keyword string'ini temizler (küçük harf tr-TR, tekilleştir). */
function parseKeywords(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const v = part.trim().toLocaleLowerCase("tr-TR");
    if (v.length < 2 || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

// DB bağlantısını tembel başlatır.
let dbReady: Promise<void> | null = null;
function ensureDb(dataSource: DataSource): Promise<void> {
  if (!dbReady) {
    dbReady = (dataSource.isInitialized ? Promise.resolve(dataSource) : dataSource.initialize())
      .then(() => ensureSchema(dataSource))
      .then(() => logger.info("MCP: veritabanı bağlantısı kuruldu"))
      .catch((err) => {
        dbReady = null;
        throw err;
      });
  }
  return dbReady;
}

export function createDbToolHandler(dataSource: DataSource) {
  return async function callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<ToolResult> {
    try {
      await ensureDb(dataSource);
      const sourceRepo = dataSource.getRepository(Source);
      const newsRepo = dataSource.getRepository(News);

      switch (name) {
        case "get_news": {
          const keywords = parseKeywords(asString(args.keywords));
          const query = asString(args.query);
          const limit = asInt(args.limit, 20, 5, 100);
          const sinceHours =
            args.sinceHours != null ? asInt(args.sinceHours, 24, 1, 24 * 365) : undefined;

          const qb = newsRepo
            .createQueryBuilder("news")
            .leftJoinAndSelect("news.source", "source")
            .orderBy("news.publishedAt", "DESC", "NULLS LAST")
            .addOrderBy("news.createdAt", "DESC")
            .limit(limit);

          // Eşleşme: matched_keywords dizi-örtüşmesi (GIN) VEYA her kelime için
          // title/summary ILIKE (recall) VEYA serbest query.
          const orParts: string[] = [];
          const params: Record<string, unknown> = {};
          if (keywords.length > 0) {
            orParts.push("news.matchedKeywords && :kws");
            params.kws = keywords;
            keywords.forEach((kw, i) => {
              params[`kw${i}`] = `%${kw}%`;
              orParts.push(`(news.title ILIKE :kw${i} OR news.summary ILIKE :kw${i})`);
            });
          }
          if (query) {
            params.q = `%${query}%`;
            orParts.push("(news.title ILIKE :q OR news.summary ILIKE :q)");
          }
          if (orParts.length > 0) {
            qb.where(`(${orParts.join(" OR ")})`, params);
          }
          if (sinceHours) {
            const since = new Date(Date.now() - sinceHours * 3600 * 1000);
            qb.andWhere("(news.publishedAt >= :since OR news.createdAt >= :since)", { since });
          }

          return text(formatNews(await qb.getMany()));
        }

        case "latest_news": {
          const limit = asInt(args.limit, 20, 5, 100);
          const items = await newsRepo
            .createQueryBuilder("news")
            .leftJoinAndSelect("news.source", "source")
            .orderBy("news.createdAt", "DESC")
            .limit(limit)
            .getMany();
          return text(formatNews(items));
        }

        case "list_sources": {
          const settings = await getSettings(dataSource);
          const sources = await sourceRepo.find({ order: { name: "ASC" } });
          const rows = sources.map((s) => ({
            name: s.name,
            type: s.type,
            url: s.url,
            effectiveKeywords: Array.from(
              new Set([...(settings.defaultKeywords ?? []), ...(s.keywords ?? [])]),
            ),
            isActive: s.isActive,
            lastFetchedAt: s.lastFetchedAt,
            errorCount: s.errorCount,
            lastError: s.lastError,
          }));
          return text(rows);
        }

        case "fetch_now": {
          const limit = args.limit != null ? asInt(args.limit, 20, 5, 100) : undefined;
          const r = await buildAggregator(dataSource).run({ limit });
          return text({
            scannedSources: r.scannedSources,
            totalInserted: r.inserted,
            totalDuplicates: r.duplicates,
            limit: r.limit,
            errors: r.perSource.filter((p) => p.error).length,
            perSource: r.perSource,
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
