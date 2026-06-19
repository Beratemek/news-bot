import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Source, SourceType } from "../entities/Source";
import { companyConfig } from "../config/company";
import { logger } from "../utils/logger";

/**
 * Örnek kaynak verisi (TEK FİRMA). Multi-tenant kaldırıldı: kaynaklar globaldir
 * ve hepsi .env'teki firmaya aittir. Çekim sırasında haberler firmanın
 * COMPANY_KEYWORDS ilgi alanına göre filtrelenir (kaynak keywords boş bırakılır).
 *
 *   npm run seed
 *
 * Idempotent: aynı url'li kaynak tekrar oluşturulmaz.
 */
async function seed(): Promise<void> {
  await AppDataSource.initialize();
  const sourceRepo = AppDataSource.getRepository(Source);

  async function addSources(rows: Partial<Source>[]): Promise<void> {
    for (const row of rows) {
      const exists = await sourceRepo.findOne({ where: { url: row.url } });
      if (!exists) await sourceRepo.save(sourceRepo.create(row));
    }
  }

  // Genel ekonomi/sektör RSS feed'leri. Keyword filtresi (COMPANY_KEYWORDS)
  // haberleri firmanın ilgi alanına daraltır. Kaynak keywords boş → firma
  // varsayılanları geçerli.
  const sources: Partial<Source>[] = [
    {
      name: "AA Ekonomi",
      type: SourceType.RSS,
      url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi",
      keywords: [],
    },
    {
      name: "NTV Ekonomi",
      type: SourceType.RSS,
      url: "https://www.ntv.com.tr/ekonomi.rss",
      keywords: [],
    },
    {
      name: "Dünya Gazetesi Ekonomi",
      type: SourceType.RSS,
      url: "https://www.dunya.com/rss?dunya",
      keywords: [],
    },
  ];

  // Firma ilk keyword'ü varsa, ona özel bir Google News RSS araması ekle —
  // garantili alakalı, sektöre özgü sonuç.
  const topic = companyConfig.defaultKeywords[0];
  if (topic) {
    const q = encodeURIComponent(topic);
    sources.push({
      name: `Google News — ${topic}`,
      type: SourceType.RSS,
      url: `https://news.google.com/rss/search?q=${q}&hl=tr&gl=TR&ceid=TR:tr`,
      keywords: [],
    });
  }

  await addSources(sources);

  logger.info("Seed tamamlandı", {
    company: companyConfig.name,
    sources: sources.length,
    keywords: companyConfig.defaultKeywords,
  });

  await AppDataSource.destroy();
}

seed().catch((err) => {
  logger.error("Seed başarısız", { error: String(err) });
  process.exit(1);
});
