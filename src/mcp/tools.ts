import { type Tool } from "@modelcontextprotocol/sdk/types.js";

/**
 * Sunucu talimatları (instructions). MCP initialize cevabıyla asistana iletilir.
 * TEK FİRMA: sunucu yalnızca bir firma için çalışır (firma bilgisi .env'ten).
 */
export function buildInstructions(companyName: string): string {
  return `Bu, "${companyName}" FİRMASINA ÖZEL bir haber asistanısın. Kullanıcı bu firmanın çalışanıdır; tüm haberler "${companyName}" firmasının arşivinden gelir.

KESİN KURALLAR:
1. Haber/güncel/son dakika/konu isteğinde DAİMA bu sunucunun araçlarını kullan:
   - "<konu> hakkında ne var / <konu> haberleri" → get_news (konudan 1-2 kelimelik ANAHTAR KELİMELER üret, virgülle ayır; ör. "çinko, hurda")
   - "güncel/son haberler, son dakika, bugün ne var" → get_news (keywords boş bırak → en güncel)
   - "hangi kaynaklardan / neye göre çekiyoruz" → list_sources
   - "yeni haber çek / güncelle / tara" → fetch_now
2. get_news için anahtar kelimeleri KISA ve GENİŞ tut (ör. "çinko" — "çinko oksit fiyatı" DEĞİL); uzun ifadeler haber etiketlerinde nadiren eşleşir.
3. Bu isteklerde, ekranda web araması AÇIK OLSA BİLE: WEB ARAMASI YAPMA, kod ÇALIŞTIRMA (python, curl, find, grep) ve DOSYA/DİZİN TARAMA YAPMA. Haberler bu sunucunun veritabanındadır.
4. SADECE kullanıcı açıkça "web'de ara / internette araştır" derse bu araçları kullanma.
5. Araç boş dönerse "arşivde haber yok" de ve fetch_now öner; web/dosyaya KAÇMA.`;
}

/**
 * MCP araç tanımları (JSON Schema). stdio ve HTTP server'ların ortak kaynağı.
 */
export const TOOLS: Tool[] = [
  {
    name: "get_news",
    description:
      "Firmanın haber arşivinde ANAHTAR KELİMEYE göre haber bulur (ASIL ARAÇ). Asistan, " +
      "kullanıcının sorusundan kısa/geniş anahtar kelimeler üretir (virgülle ayrılmış) ve bu " +
      "kelimeler haberlerin etiketleriyle (matched_keywords) eşleştirilir. keywords boşsa en " +
      "güncel haberler döner. Bir konu/haber sorulduğunda BU aracı kullan — web/dosya araması YAPMA.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: {
          type: "string",
          description:
            "Virgülle ayrılmış kısa anahtar kelimeler (ör. 'çinko, hurda, çelik'). Sorudan üretilir.",
        },
        query: {
          type: "string",
          description: "Opsiyonel serbest metin — başlık/özette geçen ifade.",
        },
        sinceHours: {
          type: "integer",
          minimum: 1,
          description: "Son kaç saatlik haberler (ör. 24).",
        },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
      },
    },
  },
  {
    name: "latest_news",
    description:
      "Arşivdeki EN SON haberleri döndürür. 'Son haberleri göster', 'bugün ne var?' için BU " +
      "aracı kullan — web/dosya araması YAPMA.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
      },
    },
  },
  {
    name: "list_sources",
    description:
      "Firmanın hangi haber sitelerinden, hangi tipte (RSS/HTML) ve hangi anahtar kelimelere " +
      "göre haber çektiğini gösterir. Bu bilgi bu botun veritabanındadır — web araması YAPMA.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "fetch_now",
    description:
      "Anlık tarama tetikler: kaynakları canlı çeker, anahtar kelimeye göre filtreler, her haberi " +
      "etiketler ve yeni haberleri arşive ekler. Kaç yeni haber eklendiğini özetler. " +
      "'Yeni haber çek', 'güncelle' için kullan.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          minimum: 5,
          maximum: 100,
          description: "Bu turda eklenecek azami haber (5-100, varsayılan ayarlardan).",
        },
      },
    },
  },
];

// --- Argüman yardımcıları (JSON Schema doğrulamayı tamamlayan hafif coercion) ---
export function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

export function asInt(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}
