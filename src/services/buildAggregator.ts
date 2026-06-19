import { DataSource } from "typeorm";
import { AggregatorService } from "./AggregatorService";

/**
 * Env değişkenlerinden AggregatorService örneği kurar. Global anahtar kelimeler
 * ve fetch_limit DB'den (settings) okunduğundan burada yer almaz.
 */
export function buildAggregator(dataSource: DataSource): AggregatorService {
  return new AggregatorService(dataSource, {
    concurrency: Number(process.env.FETCH_CONCURRENCY ?? 4),
    requestDelayMs: Number(process.env.REQUEST_DELAY_MS ?? 500),
    timeoutMs: Number(process.env.HTTP_TIMEOUT_MS ?? 15000),
    userAgent: process.env.HTTP_USER_AGENT ?? "NewsBot/1.0",
    disableAfterErrors: 5,
    // VALIDATE_LINKS=false ile kapatılabilir (varsayılan açık).
    validateLinks: (process.env.VALIDATE_LINKS ?? "true").toLowerCase() !== "false",
    linkTimeoutMs: Number(process.env.LINK_TIMEOUT_MS ?? 10000),
    // GOOGLE_NEWS_RESOLVE=false ile kapatılabilir (varsayılan açık).
    resolveGoogleLinks: (process.env.GOOGLE_NEWS_RESOLVE ?? "true").toLowerCase() !== "false",
    // Bu tarihten önceki haberler çekilmez. Varsayılan 2025-01-01. Geçersiz/boşsa sınır yok.
    minPublishedAt: parseMinDate(process.env.MIN_PUBLISHED_DATE ?? "2025-01-01"),
  });
}

/** ISO tarih metnini Date'e çevirir; geçersizse null (sınır yok). */
function parseMinDate(raw: string): Date | null {
  const t = raw.trim();
  if (!t) return null;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
}
