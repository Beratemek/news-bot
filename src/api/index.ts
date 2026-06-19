import "reflect-metadata";
import * as dotenv from "dotenv";
import { AppDataSource } from "../config/data-source";
import { buildAggregator } from "../services/buildAggregator";
import { ensureSchema } from "../services/settings";
import { AdvisorService } from "../services/AdvisorService";
import { RandomScheduler } from "../services/RandomScheduler";
import { createApiServer } from "./server";
import { logger } from "../utils/logger";

dotenv.config();

/**
 * Yönetim paneli API'sini bağımsız başlatır (cron'dan ayrı).
 * `npm run api` / `npm run api:dev`.
 */
async function bootstrap(): Promise<void> {
  await AppDataSource.initialize();
  await ensureSchema(AppDataSource);
  logger.info("API: veritabanı bağlantısı kuruldu");

  const aggregator = buildAggregator(AppDataSource);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const advisor = apiKey
    ? new AdvisorService(apiKey, process.env.ANTHROPIC_MODEL)
    : null;
  if (!advisor) {
    logger.warn("ANTHROPIC_API_KEY yok — AI Danışman devre dışı (diğer uçlar çalışır)");
  }

  const app = createApiServer({ dataSource: AppDataSource, advisor, aggregator });
  const port = Number(process.env.API_PORT ?? 3020);

  const server = app.listen(port, () => {
    logger.info("Yönetim API'si dinliyor", { port, url: `http://localhost:${port}` });
  });

  // Otomatik tarama (rastgele 60-90 dk aralık — IP-ban'a karşı). AUTO_SCRAPE=false
  // ile kapatılabilir. Aralık ve açılış davranışı env ile ayarlanır.
  let scheduler: RandomScheduler | null = null;
  if (process.env.AUTO_SCRAPE !== "false") {
    scheduler = new RandomScheduler(aggregator, {
      minMinutes: Number(process.env.SCRAPE_MIN_MINUTES ?? 60),
      maxMinutes: Number(process.env.SCRAPE_MAX_MINUTES ?? 90),
      runOnStartup: process.env.SCRAPE_RUN_ON_STARTUP === "true",
    });
    scheduler.start();
  } else {
    logger.info("Otomatik tarama kapalı (AUTO_SCRAPE=false)");
  }

  const shutdown = async (signal: string): Promise<void> => {
    logger.info("API kapanış sinyali", { signal });
    scheduler?.stop();
    server.close();
    await AppDataSource.destroy();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  logger.error("API başlatma başarısız", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});