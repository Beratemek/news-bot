import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Tenant } from "../entities/Tenant";
import { Source, SourceType } from "../entities/Source";
import { logger } from "../utils/logger";

/**
 * Örnek tenant + kaynak verisi.
 *   npm run seed
 * Idempotent: slug'a göre var olan tenant tekrar oluşturulmaz.
 *
 * Örnek senaryo (kendi firmalarınla değiştir):
 *   - Demo Madencilik → çinko madeni / madencilik firması
 *   - Demo Mermer     → mermer / doğal taş firması
 *
 * RSS kaynakları genel ekonomi/sektör feed'leridir; keyword filtresi
 * haberleri firmanın ilgi alanına (çinko, mermer...) daraltır.
 */

/**
 * Bir firma için 5 DÜNYA (küresel) haber kaynağı üretir. Bu siteler İngilizce
 * yayın yaptığından, eşleşme için İngilizce `keywords` verilmelidir
 * (örn. zinc, mining / marble, quarry). Tenant'ın Türkçe keyword'leriyle birleşir.
 *
 * Not: Bloomberg açık RSS sunmaz; bu yüzden Bloomberg/Reuters içeriğini de
 * toplayan İngilizce Google News araması 5. kaynak olarak eklenir.
 */
function worldSources(
  tenantId: string,
  keywords: string[],
  opts: { en: string }
): Partial<Source>[] {
  const q = encodeURIComponent(opts.en);
  return [
    {
      tenantId,
      name: "BBC Business (Dünya)",
      type: SourceType.RSS,
      url: "https://feeds.bbci.co.uk/news/business/rss.xml",
      keywords,
    },
    {
      tenantId,
      name: "The Guardian Business (Dünya)",
      type: SourceType.RSS,
      url: "https://www.theguardian.com/business/rss",
      keywords,
    },
    {
      tenantId,
      name: "Al Jazeera (Dünya)",
      type: SourceType.RSS,
      url: "https://www.aljazeera.com/xml/rss/all.xml",
      keywords,
    },
    {
      tenantId,
      name: "CNBC Business (Dünya)",
      type: SourceType.RSS,
      url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10001147",
      keywords,
    },
    {
      // İngilizce Google News — Bloomberg/Reuters/Mining.com gibi siteleri toplar.
      tenantId,
      name: "Google News — Dünya (EN)",
      type: SourceType.RSS,
      url: `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`,
      keywords,
    },
  ];
}

async function seed(): Promise<void> {
  await AppDataSource.initialize();
  const tenantRepo = AppDataSource.getRepository(Tenant);
  const sourceRepo = AppDataSource.getRepository(Source);

  async function upsertTenant(data: Partial<Tenant>): Promise<Tenant> {
    const existing = await tenantRepo.findOne({ where: { slug: data.slug } });
    if (existing) {
      logger.info("Tenant zaten var, atlandı", { slug: data.slug });
      return existing;
    }
    return tenantRepo.save(tenantRepo.create(data));
  }

  async function addSources(rows: Partial<Source>[]): Promise<void> {
    for (const row of rows) {
      const exists = await sourceRepo.findOne({
        where: { tenantId: row.tenantId, url: row.url },
      });
      if (!exists) await sourceRepo.save(sourceRepo.create(row));
    }
  }

  // ----------------------------------------------------------------------
  // Örnek firma 1: Demo Madencilik — Çinko madeni / madencilik
  // ----------------------------------------------------------------------
  const mining = await upsertTenant({
    name: "Demo Madencilik",
    slug: "demo-maden",
    defaultKeywords: [
      "çinko",
      "maden",
      "madencilik",
      "cevher",
      "metal",
      "kurşun",
      "ruhsat",
    ],
  });

  await addSources([
    {
      tenantId: mining.id,
      name: "AA Ekonomi",
      type: SourceType.RSS,
      url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi",
      keywords: [], // tenant defaults kullanılır
    },
    {
      tenantId: mining.id,
      name: "NTV Ekonomi",
      type: SourceType.RSS,
      url: "https://www.ntv.com.tr/ekonomi.rss",
      keywords: [], // sadece tenant keyword'leri (çinko/maden...) kullanılır
    },
    {
      tenantId: mining.id,
      name: "Dünya Gazetesi Ekonomi",
      type: SourceType.RSS,
      url: "https://www.dunya.com/rss?dunya",
      keywords: [],
    },
    {
      // Google News RSS arama: "çinko madenciliği" — sektöre özel, garantili alakalı sonuç.
      tenantId: mining.id,
      name: "Google News — Çinko Madenciliği",
      type: SourceType.RSS,
      url: "https://news.google.com/rss/search?q=%C3%A7inko%20madencili%C4%9Fi&hl=tr&gl=TR&ceid=TR:tr",
      keywords: [],
    },
    // --- Dünya (küresel) kaynaklar — İngilizce; bu yüzden İngilizce keyword'ler ---
    ...worldSources(mining.id, ["zinc", "mining", "metals", "smelter"], {
      en: "zinc mining",
    }),
  ]);

  // ----------------------------------------------------------------------
  // Örnek firma 2: Demo Mermer — Mermer / doğal taş
  // ----------------------------------------------------------------------
  const marble = await upsertTenant({
    name: "Demo Mermer",
    slug: "demo-mermer",
    // "ocak"/"blok" tek başına belirsiz (ay / blokzincir) → ifadeye çevrildi.
    defaultKeywords: [
      "mermer",
      "doğal taş",
      "granit",
      "traverten",
      "mermercilik",
      "mermer ocağı",
      "taş ocağı",
      "blok mermer",
    ],
  });

  await addSources([
    {
      tenantId: marble.id,
      name: "AA Ekonomi",
      type: SourceType.RSS,
      url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi",
      keywords: [],
    },
    {
      tenantId: marble.id,
      name: "Hürriyet Ekonomi",
      type: SourceType.RSS,
      url: "https://www.hurriyet.com.tr/rss/ekonomi",
      keywords: [], // sadece tenant keyword'leri (mermer/doğal taş...) kullanılır
    },
    {
      // Google News RSS arama: "mermer ihracat" — sektöre özel, garantili alakalı sonuç.
      tenantId: marble.id,
      name: "Google News — Mermer",
      type: SourceType.RSS,
      url: "https://news.google.com/rss/search?q=mermer%20ihracat&hl=tr&gl=TR&ceid=TR:tr",
      keywords: [],
    },
    // --- Dünya (küresel) kaynaklar — İngilizce; bu yüzden İngilizce keyword'ler ---
    ...worldSources(marble.id, ["marble", "natural stone", "travertine", "quarry"], {
      en: "marble natural stone",
    }),
  ]);

  logger.info("Seed tamamlandı", {
    tenants: [
      { slug: mining.slug, keywords: mining.defaultKeywords },
      { slug: marble.slug, keywords: marble.defaultKeywords },
    ],
  });

  await AppDataSource.destroy();
}

seed().catch((err) => {
  logger.error("Seed başarısız", { error: String(err) });
  process.exit(1);
});
