import * as cheerio from "cheerio";
import { BaseFetcher, FetcherOptions } from "./BaseFetcher";
import { RawNewsItem } from "./types";
import { Source, HtmlSelectors } from "../entities/Source";
import { logger } from "../utils/logger";

/**
 * Statik HTML sayfalarından cheerio ile haber çeken fetcher.
 * Source.htmlSelectors içindeki CSS seçicilerine göre çalışır.
 *
 * SPA/JS ile render edilen sayfalar desteklenmez (Puppeteer gerektirir);
 * bu modül kapsamı dışıdır.
 */
export class HtmlFetcher extends BaseFetcher {
  private readonly selectors: HtmlSelectors;

  constructor(source: Source, options: FetcherOptions) {
    super(source, options);
    if (!source.htmlSelectors) {
      throw new Error(
        `HTML kaynağı için htmlSelectors tanımlı değil: source=${source.id} (${source.name})`
      );
    }
    this.selectors = source.htmlSelectors;
  }

  protected async parse(payload: string): Promise<RawNewsItem[]> {
    const $ = cheerio.load(payload);
    const items: RawNewsItem[] = [];
    const base = this.source.url;

    $(this.selectors.list).each((_, el) => {
      const node = $(el);

      const titleEl = node.find(this.selectors.title).first();
      const title = titleEl.text().replace(/\s+/g, " ").trim();

      // Link: ayrı seçici verilmişse onu, yoksa başlık öğesindeki href'i kullan.
      const linkEl = this.selectors.link
        ? node.find(this.selectors.link).first()
        : titleEl;
      const href = linkEl.attr("href") ?? "";
      const url = this.absolutize(href, base);

      const summary = this.selectors.summary
        ? node.find(this.selectors.summary).first().text().replace(/\s+/g, " ").trim() || null
        : null;

      const publishedAt = this.extractDate($, node);

      if (title && url) {
        items.push({ title, url, summary, publishedAt, publisher: null });
      }
    });

    if (items.length === 0) {
      logger.warn("HTML scraping 0 öğe döndürdü — seçiciler değişmiş olabilir", {
        sourceId: this.source.id,
        listSelector: this.selectors.list,
      });
    }

    return items;
  }

  /** Göreli URL'leri kaynağın domain'ine göre mutlak hale getirir. */
  private absolutize(href: string, base: string): string {
    if (!href) return "";
    try {
      return new URL(href, base).toString();
    } catch {
      return "";
    }
  }

  private extractDate(
    $: cheerio.CheerioAPI,
    node: cheerio.Cheerio<any>
  ): Date | null {
    if (!this.selectors.date) return null;
    const dateEl = node.find(this.selectors.date).first();
    if (dateEl.length === 0) return null;

    const raw = this.selectors.dateAttr
      ? dateEl.attr(this.selectors.dateAttr)
      : dateEl.attr("datetime") ?? dateEl.text();

    if (!raw) return null;
    const d = new Date(raw.trim());
    return Number.isNaN(d.getTime()) ? null : d;
  }
}
