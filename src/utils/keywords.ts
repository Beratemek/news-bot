import { RawNewsItem } from "../fetchers/types";

/**
 * Türkçe karakter ve büyük/küçük harf duyarsız normalize.
 * "Çelik" ile "celik" / "ÇELİK" eşleşebilsin diye diyakritikleri sadeleştirir.
 */
function normalize(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/\s+/g, " ")
    .trim();
}

/** Regex'te özel anlamı olan karakterleri kaçışlar. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Anahtar kelimenin metinde bir KELİME BAŞINDA geçip geçmediğini kontrol eder.
 * Kelime başı = metin başı veya alfanümerik olmayan bir karakterden sonra.
 * Sonrasında ek gelebilir; böylece Türkçe çekimleri yakalar:
 *   "mermer" → "mermer", "mermerin", "mermerciler" ✓
 *   ama "stoklar" içindeki rastgele eşleşmeler ✗ (kelime ortasında değil).
 * Çok kelimeli ifadeler de çalışır: "dogal tas".
 */
function matchesAtWordStart(haystack: string, needle: string): boolean {
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(needle)}`);
  return re.test(haystack);
}

/**
 * Bir haber öğesinin verilen anahtar kelimelerden hangileriyle eşleştiğini
 * döndürür. `keywords` boşsa filtreleme yapılmaz: tüm haberler kabul edilir
 * ve boş etiket listesiyle döner (`[] = filtre yok`).
 *
 * Eşleştirme kelime-başı tabanlıdır (substring değil) — bu, "stok" içinde
 * "tok" gibi yanlış pozitifleri önler. Ancak "ocak" (ay/taş ocağı) gibi tek
 * başına belirsiz kelimeler için keyword'ü ifadeye çevirmek gerekir
 * (örn. "mermer ocağı"); bunu konfigürasyon seviyesinde yapıyoruz.
 */
export function matchKeywords(item: RawNewsItem, keywords: string[]): string[] {
  if (!keywords || keywords.length === 0) return [];

  const haystack = normalize(`${item.title} ${item.summary ?? ""}`);
  const matched = new Set<string>();

  for (const kw of keywords) {
    const needle = normalize(kw);
    if (needle && matchesAtWordStart(haystack, needle)) {
      matched.add(kw); // Orijinal (normalize edilmemiş) keyword'ü etiket olarak sakla.
    }
  }
  return Array.from(matched);
}

/**
 * Haber kabul edilsin mi? Kural:
 *  - Keyword listesi boşsa → kabul (filtre yok).
 *  - Doluysa → en az bir eşleşme olmalı.
 */
export function shouldAccept(matched: string[], keywords: string[]): boolean {
  if (!keywords || keywords.length === 0) return true;
  return matched.length > 0;
}
