/**
 * Fetcher'ların ürettiği normalize edilmiş ham haber öğesi.
 * Bu, DB'ye yazılmadan ÖNCEki ara temsildir (URL henüz normalize/hash'lenmemiş,
 * keyword filtresi henüz uygulanmamış olabilir).
 */
export interface RawNewsItem {
  title: string;
  url: string;
  summary: string | null;
  publishedAt: Date | null;
}
