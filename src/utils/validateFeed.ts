import Parser from "rss-parser";

export interface FeedValidation {
  /** Feed başarıyla çekilip ayrıştırıldı mı? */
  ok: boolean;
  /** Feed'den dönen haber/öğe sayısı. */
  count: number;
  /** Hata varsa kısa mesaj. */
  error?: string;
}

// Tek paylaşılan parser; makul timeout + UA (bazı siteler UA'sız isteği reddeder).
const parser = new Parser({
  timeout: 12_000,
  headers: { "User-Agent": process.env.HTTP_USER_AGENT ?? "NewsBot/1.0" },
});

/**
 * Bir aday RSS feed URL'inin GERÇEKTEN çalışıp çalışmadığını doğrular:
 * feed'i çeker, ayrıştırır ve öğe sayısını döndürür. AI önerilerinin
 * "çalışıyor mu" belirsizliğini ortadan kaldırmak için kullanılır.
 */
export async function validateFeed(url: string): Promise<FeedValidation> {
  try {
    const feed = await parser.parseURL(url);
    return { ok: true, count: feed.items?.length ?? 0 };
  } catch (err) {
    return { ok: false, count: 0, error: err instanceof Error ? err.message : String(err) };
  }
}
