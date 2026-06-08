import { DataSource } from "typeorm";
import { AggregatorService } from "./AggregatorService";

/**
 * Env değişkenlerinden AggregatorService örneği kurar.
 * index.ts (cron) ve MCP server tarafından ortak kullanılır.
 */
export function buildAggregator(dataSource: DataSource): AggregatorService {
  return new AggregatorService(dataSource, {
    concurrency: Number(process.env.FETCH_CONCURRENCY ?? 4),
    requestDelayMs: Number(process.env.REQUEST_DELAY_MS ?? 500),
    timeoutMs: Number(process.env.HTTP_TIMEOUT_MS ?? 15000),
    userAgent: process.env.HTTP_USER_AGENT ?? "NewsBot/1.0",
    disableAfterErrors: 5,
  });
}
