import { Source } from "../entities/Source";
import { RawNewsItem } from "./types";
import { logger } from "../utils/logger";

export interface FetcherOptions {
  timeoutMs: number;
  userAgent: string;
}

/**
 * Tüm fetcher'ların türediği soyut taban sınıf.
 *
 * Sorumluluklar:
 *  - Ortak HTTP istek mantığı (timeout, user-agent, hata fırlatma).
 *  - Alt sınıfların yalnızca `parse()` (kaynağa özel ayrıştırma) yazmasını
 *    sağlayan Template Method deseni (`fetch`).
 *
 * Alt sınıflar `fetchRaw()` ile içeriği çeker (RSS XML / HTML) ve
 * `parse()` içinde RawNewsItem listesine dönüştürür.
 */
export abstract class BaseFetcher {
  // Sınıf abstract olduğundan doğrudan örneklenemez; constructor'ın public
  // olması alt sınıfların (kendi constructor'ı olmayan RssFetcher dâhil)
  // FetcherFactory tarafından oluşturulabilmesi için gereklidir.
  public constructor(
    protected readonly source: Source,
    protected readonly options: FetcherOptions
  ) {}

  /** Kaynağa özel ayrıştırma. Alt sınıflar implemente eder. */
  protected abstract parse(payload: string): Promise<RawNewsItem[]>;

  /**
   * Template method: içeriği çek → ayrıştır → temel doğrulamadan geçir.
   * Hatalar yukarıya fırlatılır; çağıran (AggregatorService) yakalar ve
   * errorCount günceller.
   */
  public async fetch(): Promise<RawNewsItem[]> {
    const payload = await this.fetchRaw(this.source.url);
    const items = await this.parse(payload);
    return items.filter((item) => this.isValid(item));
  }

  /**
   * Ham HTTP GET. Node'un yerleşik global fetch'ini kullanır (yönlendirmeleri
   * otomatik takip eder), AbortController ile timeout uygular.
   */
  protected async fetchRaw(url: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "user-agent": this.options.userAgent,
          accept:
            "text/html,application/xhtml+xml,application/xml,application/rss+xml;q=0.9,*/*;q=0.8",
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} alındı: ${url}`);
      }
      return await res.text();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error(`İstek zaman aşımına uğradı (${this.options.timeoutMs}ms): ${url}`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /** En azından başlık ve geçerli mutlak URL olmalı. */
  protected isValid(item: RawNewsItem): boolean {
    if (!item.title?.trim() || !item.url?.trim()) {
      logger.debug("Geçersiz öğe atlandı", { sourceId: this.source.id, item });
      return false;
    }
    try {
      // Mutlak URL kontrolü.
      // eslint-disable-next-line no-new
      new URL(item.url);
      return true;
    } catch {
      logger.debug("Geçersiz URL atlandı", { url: item.url });
      return false;
    }
  }
}
