import "reflect-metadata";
import * as dotenv from "dotenv";
import { AppDataSource } from "../config/data-source";
import { News } from "../entities/News";
import { isGoogleNewsUrl, resolveGoogleNewsUrl } from "../utils/googleNews";
import { mapWithConcurrency } from "../utils/concurrency";
import { logger } from "../utils/logger";

dotenv.config();

/**
 * Tek seferlik bakım: arşivdeki Google News yönlendirme linklerini GERÇEK yayıncı
 * URL'ine çevirir (urlHash KORUNUR; yalnızca url güncellenir). Çalıştır:
 *   npm run resolve-links
 */
async function main(): Promise<void> {
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(News);
  const all = await repo.find();
  const targets = all.filter((n) => isGoogleNewsUrl(n.url));
  logger.info("Link backfill başladı", { toplam: all.length, googleLink: targets.length });

  const timeoutMs = Number(process.env.LINK_TIMEOUT_MS ?? 10000);
  let resolved = 0;
  let failed = 0;

  await mapWithConcurrency(targets, 4, async (n) => {
    const real = await resolveGoogleNewsUrl(n.url, { timeoutMs });
    if (real) {
      await repo.update(n.id, { url: real });
      resolved++;
    } else {
      failed++;
    }
  });

  logger.info("Link backfill bitti", { resolved, cozulemeyen: failed });
  await AppDataSource.destroy();
}

main().catch((err) => {
  logger.error("Link backfill hatası", { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
