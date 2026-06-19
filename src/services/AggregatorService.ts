import { DataSource, In, Repository } from "typeorm";
import { Source } from "../entities/Source";
import { News } from "../entities/News";
import { FetcherFactory } from "../fetchers/FetcherFactory";
import { FetcherOptions } from "../fetchers/BaseFetcher";
import { RawNewsItem } from "../fetchers/types";
import { matchKeywords, shouldAccept } from "../utils/keywords";
import { buildMatchedKeywords } from "../utils/contentKeywords";
import { urlHash } from "../utils/url";
import { mapWithConcurrency, sleep } from "../utils/concurrency";
import { getSettings, clampFetchLimit } from "./settings";
import { logger } from "../utils/logger";

export interface AggregatorConfig extends FetcherOptions {
  concurrency: number;
  requestDelayMs: number;
  /** Bu sayıda ardışık hata sonrası kaynak otomatik pasifleştirilir. */
  disableAfterErrors: number;
}

/** Keyword filtresinden geçmiş, hash'lenmiş aday haber. */
type Candidate = RawNewsItem & { matchedCurated: string[]; hash: string; sourceId: string };

export interface RunResult {
  scannedSources: number;
  fetched: number;
  accepted: number;
  inserted: number;
  duplicates: number;
  limit: number;
  perSource: { source: string; fetched: number; accepted: number; error?: string }[];
}

/**
 * Botun çekirdeği (TEK FİRMA). Aktif kaynakları sınırlı paralellikle tarar,
 * (global default_keywords ∪ kaynak.keywords) ile filtreler, her haberi LLM'siz
 * algoritmik anahtar kelimelerle etiketler, fetch_limit kadar en yeniyi seçer
 * ve yazar. Idempotent: urlHash unique + ON CONFLICT DO NOTHING.
 */
export class AggregatorService {
  private readonly sourceRepo: Repository<Source>;
  private readonly newsRepo: Repository<News>;

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AggregatorConfig,
  ) {
    this.sourceRepo = dataSource.getRepository(Source);
    this.newsRepo = dataSource.getRepository(News);
  }

  /**
   * Tek tarama turu. Global default_keywords + fetch_limit DB'den okunur.
   * @param opts.sourceId Yalnızca bir kaynağı tara.
   * @param opts.limit    Bu tur için çekme limiti (clamp 5-100); yoksa fetch_limit.
   */
  async run(opts?: { sourceId?: string; limit?: number }): Promise<RunResult> {
    const settings = await getSettings(this.dataSource);
    const globalKeywords = settings.defaultKeywords ?? [];
    const limit = clampFetchLimit(opts?.limit, settings.fetchLimit);

    const where: Record<string, unknown> = { isActive: true };
    if (opts?.sourceId) where.id = opts.sourceId;
    const sources = await this.sourceRepo.find({ where });

    logger.info("Tarama başladı", { activeSources: sources.length, limit });

    // 1) Her kaynağı tara → aday haberler (kaynak başarı/hata da işaretlenir).
    const perSource = await mapWithConcurrency(sources, this.config.concurrency, (s) =>
      this.scanSource(s, globalKeywords),
    );

    // 2) Tüm adayları topla, parti içi + arşivdeki mükerrerleri ele.
    const all = perSource.flatMap((r) => r.candidates);
    const deduped = this.dedupeByHash(all);
    const fresh = await this.dropExisting(deduped);

    // 3) En yeniyi öne al, limite göre kes.
    fresh.sort((a, b) => this.recency(b) - this.recency(a));
    const selected = fresh.slice(0, limit);

    // 4) Algoritmik etiketle, entity'leştir, yaz.
    const entities = selected.map((c) =>
      this.newsRepo.create({
        sourceId: c.sourceId,
        title: c.title,
        summary: c.summary,
        url: c.url,
        publisher: c.publisher,
        urlHash: c.hash,
        publishedAt: c.publishedAt,
        matchedKeywords: buildMatchedKeywords(c.matchedCurated, c.title, c.summary),
      }),
    );
    const inserted = entities.length > 0 ? await this.insertNew(entities) : 0;

    const result: RunResult = {
      scannedSources: sources.length,
      fetched: perSource.reduce((s, r) => s + r.fetched, 0),
      accepted: fresh.length,
      inserted,
      duplicates: selected.length - inserted,
      limit,
      perSource: perSource.map((r) => ({
        source: r.source,
        fetched: r.fetched,
        accepted: r.candidates.length,
        error: r.error,
      })),
    };
    logger.info("Tarama bitti", {
      inserted: result.inserted,
      accepted: result.accepted,
      limit,
    });
    return result;
  }

  /** Tek kaynak: fetch → filtrele → aday üret. Hata izole edilir. */
  private async scanSource(
    source: Source,
    globalKeywords: string[],
  ): Promise<{ source: string; sourceId: string; fetched: number; candidates: Candidate[]; error?: string }> {
    try {
      if (this.config.requestDelayMs > 0) await sleep(this.config.requestDelayMs);

      const fetcher = FetcherFactory.create(source, {
        timeoutMs: this.config.timeoutMs,
        userAgent: this.config.userAgent,
      });
      const rawItems = await fetcher.fetch();

      const keywords = Array.from(new Set([...globalKeywords, ...(source.keywords ?? [])]));
      const candidates: Candidate[] = [];
      for (const item of rawItems) {
        const matched = matchKeywords(item, keywords);
        if (!shouldAccept(matched, keywords)) continue;
        candidates.push({
          ...item,
          matchedCurated: matched,
          hash: urlHash(item.url),
          sourceId: source.id,
        });
      }

      await this.markSuccess(source);
      return { source: source.name, sourceId: source.id, fetched: rawItems.length, candidates };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.markFailure(source, message);
      logger.error("Kaynak hatası", { source: source.name, error: message });
      return { source: source.name, sourceId: source.id, fetched: 0, candidates: [], error: message };
    }
  }

  /** En güncellik anahtarı: publishedAt yoksa "şimdi" (yeni çekilen önce gelsin). */
  private recency(c: Candidate): number {
    return c.publishedAt ? c.publishedAt.getTime() : Date.now();
  }

  /** Parti içi hash mükerrerlerini eler. */
  private dedupeByHash(items: Candidate[]): Candidate[] {
    const seen = new Set<string>();
    const out: Candidate[] = [];
    for (const c of items) {
      if (seen.has(c.hash)) continue;
      seen.add(c.hash);
      out.push(c);
    }
    return out;
  }

  /** Arşivde urlHash'i zaten bulunan adayları eler. */
  private async dropExisting(candidates: Candidate[]): Promise<Candidate[]> {
    if (candidates.length === 0) return [];
    const existing = await this.newsRepo.find({
      where: { urlHash: In(candidates.map((c) => c.hash)) },
      select: ["urlHash"],
    });
    const existingSet = new Set(existing.map((e) => e.urlHash));
    return candidates.filter((c) => !existingSet.has(c.hash));
  }

  /** ON CONFLICT DO NOTHING; gerçekten eklenen kayıt sayısını döner. */
  private async insertNew(items: News[]): Promise<number> {
    const res = await this.newsRepo
      .createQueryBuilder()
      .insert()
      .into(News)
      .values(items)
      .orIgnore()
      .execute();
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
