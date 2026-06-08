import { DataSource, Repository } from "typeorm";
import { Source } from "../entities/Source";
import { News } from "../entities/News";
import { FetcherFactory } from "../fetchers/FetcherFactory";
import { FetcherOptions } from "../fetchers/BaseFetcher";
import { RawNewsItem } from "../fetchers/types";
import { matchKeywords, shouldAccept } from "../utils/keywords";
import { urlHash } from "../utils/url";
import { mapWithConcurrency, sleep } from "../utils/concurrency";
import { logger } from "../utils/logger";

export interface AggregatorConfig extends FetcherOptions {
  concurrency: number;
  requestDelayMs: number;
  /** Bu sayıda ardışık hata sonrası kaynak otomatik pasifleştirilir. */
  disableAfterErrors: number;
}

export interface SourceRunResult {
  sourceId: string;
  sourceName: string;
  fetched: number;
  accepted: number;
  inserted: number;
  duplicates: number;
  error?: string;
}

/**
 * Botun çekirdeği. Aktif kaynakları okur, her birini sınırlı paralellikle
 * tarar, keyword filtresi uygular, mükerrerleri eler ve yeni haberleri yazar.
 *
 * Idempotent: aynı haber tekrar gelse bile (tenantId, urlHash) unique kısıtı
 * + ON CONFLICT DO NOTHING sayesinde çift kayıt oluşmaz.
 */
export class AggregatorService {
  private readonly sourceRepo: Repository<Source>;
  private readonly newsRepo: Repository<News>;

  constructor(
    dataSource: DataSource,
    private readonly config: AggregatorConfig
  ) {
    this.sourceRepo = dataSource.getRepository(Source);
    this.newsRepo = dataSource.getRepository(News);
  }

  /**
   * Tek bir tarama turu. Filtre verilmezse tüm aktif kaynaklar taranır.
   * MCP'den belirli bir müşteri/kaynak için anlık tarama tetiklemek için
   * filter kullanılır.
   */
  async run(filter?: { tenantId?: string; sourceId?: string }): Promise<SourceRunResult[]> {
    const where: Record<string, unknown> = { isActive: true };
    if (filter?.tenantId) where.tenantId = filter.tenantId;
    if (filter?.sourceId) where.id = filter.sourceId;

    const sources = await this.sourceRepo.find({
      where,
      relations: { tenant: true },
    });

    logger.info("Tarama başladı", { activeSources: sources.length });

    const results = await mapWithConcurrency(
      sources,
      this.config.concurrency,
      (source) => this.processSource(source)
    );

    const totals = results.reduce(
      (acc, r) => {
        acc.inserted += r.inserted;
        acc.duplicates += r.duplicates;
        acc.errors += r.error ? 1 : 0;
        return acc;
      },
      { inserted: 0, duplicates: 0, errors: 0 }
    );

    logger.info("Tarama bitti", totals);
    return results;
  }

  /** Tek kaynak: fetch → filtrele → dedupe → kaydet. Hata izole edilir. */
  private async processSource(source: Source): Promise<SourceRunResult> {
    const result: SourceRunResult = {
      sourceId: source.id,
      sourceName: source.name,
      fetched: 0,
      accepted: 0,
      inserted: 0,
      duplicates: 0,
    };

    try {
      // Hedef siteyi yormamak için her kaynaktan önce küçük gecikme.
      if (this.config.requestDelayMs > 0) {
        await sleep(this.config.requestDelayMs);
      }

      const fetcher = FetcherFactory.create(source, {
        timeoutMs: this.config.timeoutMs,
        userAgent: this.config.userAgent,
      });

      const rawItems = await fetcher.fetch();
      result.fetched = rawItems.length;

      // Tenant varsayılan + kaynak özel keyword'lerini birleştir.
      const keywords = this.mergeKeywords(source);

      const candidates = this.filterAndMap(source, rawItems, keywords);
      result.accepted = candidates.length;

      if (candidates.length > 0) {
        const inserted = await this.insertNew(candidates);
        result.inserted = inserted;
        result.duplicates = candidates.length - inserted;
      }

      await this.markSuccess(source);
      logger.info("Kaynak tamamlandı", {
        source: source.name,
        ...pick(result, ["fetched", "accepted", "inserted", "duplicates"]),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      result.error = message;
      await this.markFailure(source, message);
      logger.error("Kaynak hatası", { source: source.name, error: message });
    }

    return result;
  }

  private mergeKeywords(source: Source): string[] {
    const tenantDefaults = source.tenant?.defaultKeywords ?? [];
    return Array.from(new Set([...tenantDefaults, ...(source.keywords ?? [])]));
  }

  /** Keyword filtresi uygula ve DB'ye yazılabilir News entity'lerine dönüştür. */
  private filterAndMap(
    source: Source,
    rawItems: RawNewsItem[],
    keywords: string[]
  ): News[] {
    const seenHashes = new Set<string>();
    const out: News[] = [];

    for (const item of rawItems) {
      const matched = matchKeywords(item, keywords);
      if (!shouldAccept(matched, keywords)) continue;

      const hash = urlHash(item.url);
      // Aynı tarama içindeki tekrarları da ele (bazı feed'ler aynı linki
      // birden çok kez verebilir).
      if (seenHashes.has(hash)) continue;
      seenHashes.add(hash);

      const news = this.newsRepo.create({
        tenantId: source.tenantId,
        sourceId: source.id,
        title: item.title,
        summary: item.summary,
        url: item.url,
        urlHash: hash,
        publishedAt: item.publishedAt,
        matchedKeywords: matched,
      });
      out.push(news);
    }
    return out;
  }

  /**
   * Mükerrer kontrolü: (tenantId, urlHash) unique kısıtına çarpan kayıtları
   * sessizce atlar (ON CONFLICT DO NOTHING). Tek bir INSERT ile hem
   * performanslı hem yarış koşullarına (race condition) dayanıklıdır —
   * "önce SELECT et, sonra INSERT et" yaklaşımındaki TOCTOU açığını kapatır.
   *
   * @returns Gerçekten eklenen (çakışmayan) kayıt sayısı.
   */
  private async insertNew(items: News[]): Promise<number> {
    const res = await this.newsRepo
      .createQueryBuilder()
      .insert()
      .into(News)
      .values(items)
      .orIgnore() // Postgres'te ON CONFLICT DO NOTHING üretir.
      .execute();

    // identifiers yalnızca gerçekten eklenen satırlar için dolar.
    return res.identifiers.filter((id) => id != null).length;
  }

  private async markSuccess(source: Source): Promise<void> {
    await this.sourceRepo.update(source.id, {
      lastFetchedAt: new Date(),
      errorCount: 0,
      lastError: null,
    });
  }

  private async markFailure(source: Source, message: string): Promise<void> {
    const errorCount = (source.errorCount ?? 0) + 1;
    const shouldDisable = errorCount >= this.config.disableAfterErrors;

    await this.sourceRepo.update(source.id, {
      errorCount,
      lastError: message.slice(0, 500),
      ...(shouldDisable ? { isActive: false } : {}),
    });

    if (shouldDisable) {
      logger.warn("Kaynak çok fazla hata verdi, pasifleştirildi", {
        source: source.name,
        errorCount,
      });
    }
  }
}

/** Küçük yardımcı: nesneden alanları seç. */
function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = obj[k];
  return out;
}
