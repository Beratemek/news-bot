import { DataSource } from "typeorm";
import { CompanySetting } from "../entities/CompanySetting";
import { companyConfig } from "../config/company";
import { logger } from "../utils/logger";

const SINGLETON_ID = "company";

/**
 * Singleton firma ayarını döndürür; yoksa `.env` (COMPANY_ABOUT / COMPANY_KEYWORDS)
 * değerleriyle TOHUMLAYIP oluşturur. İlk açılıştan sonra DB tek doğruluk kaynağıdır
 * (anahtar kelimeler ve "firma hakkında" panelden yönetilir).
 */
export async function getSettings(dataSource: DataSource): Promise<CompanySetting> {
  const repo = dataSource.getRepository(CompanySetting);
  let row = await repo.findOne({ where: { id: SINGLETON_ID } });
  if (!row) {
    row = repo.create({
      id: SINGLETON_ID,
      about: companyConfig.about,
      defaultKeywords: companyConfig.defaultKeywords,
      fetchLimit: 20,
    });
    await repo.save(row);
    logger.info("Firma ayarı oluşturuldu (.env'den tohumlandı)", {
      keywords: row.defaultKeywords.length,
    });
  }
  return row;
}

/** Çekme limitini geçerli aralığa sıkıştırır (min 5, max 100). */
export function clampFetchLimit(value: number | undefined, fallback: number): number {
  const n = Number.isFinite(value) ? Number(value) : fallback;
  return Math.min(100, Math.max(5, Math.trunc(n)));
}

/**
 * Şema-sonrası garanti: matched_keywords için GIN index. TypeORM @Index dizi
 * kolonunda B-tree üretir; dizi-örtüşmesi (&&) sorgularının GIN'e ihtiyacı var.
 * Idempotent (IF NOT EXISTS); her başlatmada güvenle çağrılır.
 */
export async function ensureSchema(dataSource: DataSource): Promise<void> {
  await dataSource.query(
    `CREATE INDEX IF NOT EXISTS idx_news_matched_keywords_gin ON news USING GIN (matched_keywords)`,
  );
}
