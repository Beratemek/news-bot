import * as dotenv from "dotenv";

dotenv.config();

/**
 * TEK FİRMA yapılandırması. Multi-tenant kaldırıldıktan sonra firma bilgisi
 * veritabanından değil, doğrudan `.env`'ten gelir. Bot tek bir instance olarak
 * çalışır ve hangi firma için çalıştığını buradan öğrenir.
 */
export interface CompanyConfig {
  /** Firma adı — MCP asistan talimatlarında ve panel başlığında kullanılır. */
  name: string;
  /** Firma hakkında serbest metin (AI Danışman'a bağlam olarak verilir). */
  about: string | null;
  /**
   * Firma geneli varsayılan anahtar kelimeler. Kaynak seviyesindeki
   * keyword'lerle birleştirilerek çekim sırasında haberleri firmanın ilgi
   * alanına daraltmak için kullanılır. Boşsa kaynak bazlı filtre geçerlidir;
   * o da boşsa filtreleme yapılmaz.
   */
  defaultKeywords: string[];
}

/** Virgül/satır ile ayrılmış bir listeyi temizleyip tekrarsız diziye çevirir. */
export function parseKeywordList(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase("tr-TR");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/** `.env`'ten firma yapılandırmasını okur. */
export function loadCompanyConfig(): CompanyConfig {
  return {
    name: (process.env.COMPANY_NAME || "").trim() || "Firma",
    about: (process.env.COMPANY_ABOUT || "").trim() || null,
    defaultKeywords: parseKeywordList(process.env.COMPANY_KEYWORDS),
  };
}

/** Süreç boyunca sabit firma yapılandırması (env tek sefer okunur). */
export const companyConfig: CompanyConfig = loadCompanyConfig();
