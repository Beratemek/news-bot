/**
 * LLM'siz ALGORİTMİK anahtar kelime çıkarımı. Bir haberin başlık+özetinden 5-10
 * "içerik kelimesi" çıkarır; bunlar küratörlü eşleşmelerle birleşip
 * News.matched_keywords'ü oluşturur. Amaç: get_news'te recall'u artırmak —
 * Morf sorgu kelimeleri üretir, haberde çok sayıda etiket olunca eşleşme artar.
 *
 * Kurallar (spec §4): küçük harf (tr-TR), Türkçe KESME EKİ at ("Türkiye'nin" →
 * "türkiye"), kelimelere böl, <3 harf / saf sayı / DURAK kelimeleri at, tekilleştir.
 * Türkçe karakterler KORUNUR (ç/ş/ı…) ki Morf'un Türkçe sorgu kelimeleriyle örtüşsün.
 */

const STOPWORDS = new Set<string>([
  // Bağlaç / edat / zamir / sık kelimeler
  "ve", "ile", "ya", "veya", "ama", "fakat", "çünkü", "ki", "ise", "hem", "yani",
  "bir", "bu", "şu", "o", "için", "çok", "az", "daha", "en", "gibi", "kadar",
  "olarak", "olan", "oldu", "var", "yok", "ne", "her", "tüm", "bütün", "şey",
  "ben", "sen", "biz", "siz", "onlar", "kendi", "ki̇mi", "bazı", "diğer",
  "ancak", "ayrıca", "hatta", "böyle", "şöyle", "öyle", "nasıl", "neden", "niçin",
  // Haber/dolgu
  "son", "dakika", "dakikada", "haber", "haberi", "haberler", "google", "news",
  "flaş", "flash", "gündem", "açıklama", "açıkladı", "dedi", "söyledi", "oldu",
  "sonra", "önce", "bugün", "dün", "yarın", "yıl", "ay", "gün", "saat",
  // Türkçe ek kalıntıları (tek başına token olursa)
  "nin", "nın", "nun", "nün", "in", "ın", "un", "ün", "ler", "lar", "den", "dan",
  "te", "ta", "ten", "tan", "ile", "ya", "ye", "yi", "yı", "yu", "yü",
  // İngilizce dolgu
  "the", "of", "to", "in", "on", "for", "and", "with", "from", "you", "your",
  "via", "new", "are", "was", "has", "his", "her", "its", "this", "that",
]);

/** Kesme işareti ve sonrasındaki ek harflerini siler: "trump'ın" → "trump". */
function stripApostropheSuffix(text: string): string {
  return text.replace(/['’´`]\p{L}*/gu, "");
}

/** Başlık+özetten benzersiz içerik kelimelerini çıkarır. */
export function extractContentKeywords(title: string, summary: string | null): string[] {
  const raw = `${title} ${summary ?? ""}`.toLocaleLowerCase("tr-TR");
  const cleaned = stripApostropheSuffix(raw);
  const tokens = cleaned.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.length < 3) continue; // <3 harf
    if (/^\d+$/.test(tok)) continue; // saf sayı
    if (STOPWORDS.has(tok)) continue; // durak kelime
    if (seen.has(tok)) continue; // tekilleştir
    seen.add(tok);
    out.push(tok);
  }
  return out;
}

/**
 * News.matched_keywords'ü kurar: önce eşleşen küratörlü keyword'ler (orijinal
 * yazımıyla), sonra içerik kelimeleri; tekilleştirilmiş ve en fazla `max` adet.
 */
export function buildMatchedKeywords(
  matchedCurated: string[],
  title: string,
  summary: string | null,
  max = 10,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const kw of matchedCurated) {
    const value = kw.trim();
    const key = value.toLocaleLowerCase("tr-TR");
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= max) return out;
  }

  for (const cw of extractContentKeywords(title, summary)) {
    if (seen.has(cw)) continue;
    seen.add(cw);
    out.push(cw);
    if (out.length >= max) break;
  }

  return out;
}
