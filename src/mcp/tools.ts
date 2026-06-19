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
   - "güncel/son haberler, son dakika, bugün ne var" → latest_news (veya keywords'süz get_news)
   - "hangi kaynaklardan / neye göre çekiyoruz" → list_sources
   - "yeni haber çek / güncelle / tara" → fetch_now
2. get_news için anahtar kelimeleri KISA ve GENİŞ tut (ör. "çinko" — "çinko oksit fiyatı" DEĞİL); uzun ifadeler haber etiketlerinde nadiren eşleşir.
3. limit = GETİRİLECEK AZAMİ haber sayısı (ÜST SINIR, 5-100), HEDEF DEĞİL. Soruya göre uygun bir sayıya KARAR ver. Eşleşen haber azsa az getir; eşleşme YOKSA hiç getirme — sayıyı doldurmak için ALAKASIZ haber EKLEME.
4. Belirli bir KONU sorulduğunda get_news BOŞ dönerse: "arşivde '<konu>' ile ilgili güncel haber yok" de ve fetch_now öner. Kullanıcı açıkça "son/güncel haberler" demediyse, boşluğu doldurmak için latest_news ÇAĞIRMA ve alakasız haber DÖKME.
5. HABER DETAYI / TAM METİN / ÖZET GENİŞLETME: Kullanıcı bir haberin detayını, tamamını, içeriğini ya da daha geniş özetini isterse ("bu haberi detaylandır", "özetini genişlet", "içinde ne diyor", "tamamını oku" vb.) → o haberin 'url' alanındaki bağlantıyı GETİR (fetch/curl) ve makalenin TAM içeriğinden yararlanarak yanıtla. Linkler GERÇEK yayıncı adresidir, Google yönlendirmesi DEĞİLDİR. Sayfa açılmaz/paywall/engelliyse başlık+özetle yetin ve bunu kullanıcıya belirt. Bu, izin verilen TEK getirme'dir.
6. Bunun DIŞINDA, ekranda web araması AÇIK OLSA BİLE: GENEL WEB ARAMASI YAPMA, alakasız kod ÇALIŞTIRMA (find, grep vb.) ve DOSYA/DİZİN TARAMA YAPMA. Haberler bu sunucunun veritabanındadır; getireceğin tek dış kaynak bir haberin kendi 'url' bağlantısıdır (kural 5).
7. SADECE kullanıcı açıkça "web'de ara / internette araştır" derse genel arama yapabilirsin.`;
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
      "güncel haberler döner. SADECE eşleşen haberleri getirir; eşleşme yoksa BOŞ döner (alakasız " +
      "haberle doldurmaz). Bir konu/haber sorulduğunda BU aracı kullan — web/dosya araması YAPMA. " +
      "Dönen her haberin 'url' alanı GERÇEK yayıncı bağlantısıdır (Google yönlendirmesi değil); " +
      "kullanıcı bir haberin DETAYINI/TAM METNİNİ/GENİŞ ÖZETİNİ isterse bu 'url' getirilerek (fetch) " +
      "makalenin tam içeriği okunabilir.",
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
        limit: {
          type: "integer",
          minimum: 5,
          maximum: 100,
          default: 20,
          description:
            "Getirilecek AZAMİ haber sayısı (üst sınır, hedef değil). Soruya göre 5-100 arası KARAR ver.",
        },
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
        limit: {
          type: "integer",
          minimum: 5,
          maximum: 100,
          default: 20,
          description: "Getirilecek AZAMİ haber sayısı (üst sınır, 5-100).",
        },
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
