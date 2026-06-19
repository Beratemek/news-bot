import Parser from "rss-parser";
import { BaseFetcher } from "./BaseFetcher";
import { RawNewsItem } from "./types";

/**
 * RSS / Atom feed fetcher. rss-parser ile XML'i ayrıştırır.
 *
 * Not: rss-parser'ın kendi `parseURL` metodu da var, fakat ortak HTTP
 * mantığını (timeout, user-agent, hata yönetimi) tek yerde tutmak için
 * içeriği BaseFetcher.fetchRaw ile çekip `parseString` kullanıyoruz.
 */
export class RssFetcher extends BaseFetcher {
  private static readonly parser = new Parser({
    // İhtiyaç halinde özel alanlar buraya eklenir (örn. media:content).
    customFields: {
      item: [["description", "description"]],
    },
  });

  protected async parse(payload: string): Promise<RawNewsItem[]> {
    const feed = await RssFetcher.parser.parseString(payload);
    // Google News başlıkları "Başlık - Yayıncı" kalıbındadır; gerçek yayıncıyı
    // sonekten çıkar ve başlıktan temizle.
    const isGoogle = /news\.google\.com/i.test(this.source.url);

    return (feed.items ?? []).map((item) => {
      const rawTitle = (item.title ?? "").trim();
      let title = rawTitle;
      let publisher: string | null = null;
      if (isGoogle) {
        const idx = rawTitle.lastIndexOf(" - ");
        if (idx > 0) {
          publisher = rawTitle.slice(idx + 3).trim() || null;
          title = rawTitle.slice(0, idx).trim();
        }
      }
      return {
        title,
        url: (item.link ?? "").trim(),
        summary: this.extractSummary(item),
        publishedAt: this.parseDate(item.isoDate ?? item.pubDate),
        publisher,
      };
    });
  }

  private extractSummary(item: Parser.Item & { description?: string }): string | null {
    const raw = item.contentSnippet ?? item.content ?? item.description ?? "";
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) return null;
    return text.length > 1000 ? `${text.slice(0, 997)}...` : text;
  }

  private parseDate(value?: string): Date | null {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
}
