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
  /**
   * Gerçek yayıncı adı (ör. "Bloomberg.com"). Google News başlıklarındaki
   * " - Yayıncı" sonekinden çıkarılır; doğrudan yayıncı feed'lerinde null.
   */
  publisher: string | null;
}
