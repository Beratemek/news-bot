import { type Tool } from "@modelcontextprotocol/sdk/types.js";

/**
 * Sunucu talimatları (instructions). MCP initialize cevabıyla asistana iletilir
 * ve asistanın sistem bağlamına eklenir — yani YÖNLENDİRME PROJENİN İÇİNDE durur,
 * ana asistan ayarına gerek kalmaz. Asistanı haber sorularında bu sunucunun
 * araçlarına yönlendirir; web araması / kod çalıştırmasını engeller.
 *
 * `defaultTenant` verilirse (DEFAULT_TENANT_SLUG): sunucu TEK BİR FİRMAYA kilitlenir.
 * Kullanıcı o firmanın asistanı içindedir; "son haberler" der, firma adı söylemez.
 */
export function buildInstructions(defaultTenant?: string): string {
  if (defaultTenant) {
    return `Bu, "${defaultTenant}" FİRMASINA ÖZEL bir haber asistanısın. Kullanıcı bu firmanın çalışanıdır; tüm haberler otomatik olarak "${defaultTenant}" firmasına göre filtrelenir.

KESİN KURALLAR:
1. Haber/güncel/son dakika/flaş isteğinde DAİMA bu sunucunun araçlarını kullan; tenantSlug'ı BOŞ bırak:
   - "güncel/son haberler, son dakika, flaş, bugün ne var" → latest_news
   - "<konu> haberleri / <konu> hakkında ne var" → search_news (query veya keyword)
   - "hangi kaynaklardan / neye göre çekiyoruz" → list_sources
   - "yeni haber çek / güncelle / tara" → fetch_now
   - "bu sektör için kaynak öner / hangi sitelerden takip etmeliyim" → suggest_news_sources
   - "<kelime>yi takibe ekle / şu konuyu da izle" → add_keyword_to_tracker
   Kullanıcı firma adını söylese de ("${defaultTenant} haberleri") söylemese de ("güncel haberler") AYNI araçları kullan.
2. Bu isteklerde, ekranda web araması AÇIK OLSA BİLE: WEB ARAMASI YAPMA, kod ÇALIŞTIRMA (python, curl, requests, find, grep), ve DOSYA/DİZİN TARAMA (ls, /mnt/uploads gibi). Haberler bu sunucunun veritabanındadır, dosyalarda değil.
3. SADECE kullanıcı açıkça "web'de ara / internette araştır / şu siteye bak" derse bu araçları kullanma — o, bu botun işlevi değil, platformun web aramasıdır.
4. Araç boş dönerse "arşivde haber yok" de ve fetch_now öner; web/dosyaya KAÇMA.`;
  }

  // Çoklu firma (default ayarlı değil) — tenantSlug gerekir.
  return `Bu sunucu bir MÜŞTERİ HABER ARŞİVİ botudur. Takip edilen müşteriler (firmalar) ve ilgi alanları veritabanından gelir; tam listeyi list_tenants ile alabilirsin. Bu sistemde müşteri slug'ları GENEL kelimeler değil, MÜŞTERİ ADLARIDIR.

KESİN KURALLAR:
1. Bir müşterinin haberleri/son dakika/konu haberi sorulduğunda DAİMA bu sunucunun araçlarını kullan:
   - "X için son haberler" → latest_news (tenantSlug: X)
   - "X için <konu> haberleri" → search_news (tenantSlug: X, query/keyword)
   - "hangi müşteriler var" → list_tenants
   - "X hangi sitelerden çekiyor" → list_sources (tenantSlug: X)
   - "X için yeni haber çek" → fetch_now (tenantSlug: X)
   - "X için kaynak öner / hangi sitelerden takip etmeli" → suggest_news_sources
   - "X takibine <kelime> ekle" → add_keyword_to_tracker (tenantSlug: X)
2. Bu isteklerde, ekranda web araması AÇIK OLSA BİLE: WEB ARAMASI YAPMA, kod ÇALIŞTIRMA (python, curl, find, grep) ve DOSYA/DİZİN TARAMA (ls, /mnt/uploads gibi) yapma. Haberler bu sunucunun veritabanındadır.
3. SADECE kullanıcı açıkça "web'de ara / internette araştır" derse bu araçları kullanma — o, bu botun işlevi değildir.
4. Araç boş dönerse "arşivde haber yok" de ve fetch_now öner; web/dosyaya KAÇMA.`;
}

/**
 * MCP araç tanımları (JSON Schema). stdio ve HTTP server'ların ortak kaynağı.
 * Yalnızca şema/açıklama içerir — iş mantığı yoktur, dolayısıyla DB'ye bağımsızdır.
 */
export const TOOLS: Tool[] = [
  {
    name: "list_tenants",
    description:
      "Müşteri (firma) haber takip botunun yönettiği TÜM müşterileri ve ilgi alanlarını " +
      "döndürür. 'Hangi müşteriler var, neyle ilgileniyorlar?' için. " +
      "Bu bilgi bu botun veritabanındadır — web araması veya dosya araması YAPMA.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_sources",
    description:
      "Bir müşterinin (veya tümünün) hangi haber sitelerinden, hangi tipte (RSS/HTML) ve " +
      "hangi anahtar kelimelere göre haber çektiğini gösterir. " +
      "'Bir müşteri şu an hangi sitelerden neye göre haber çekiyor?' sorusunun cevabı. " +
      "Bu bilgi bu botun veritabanındadır — web araması veya dosya araması YAPMA.",
    inputSchema: {
      type: "object",
      properties: {
        tenantSlug: {
          type: "string",
          description:
            "Müşteri slug'ı. Boş: varsayılan firma (ayarlıysa), yoksa tüm kaynaklar.",
        },
      },
    },
  },
  {
    name: "search_news",
    description:
      "Bu haber botunun ARŞİVİNDE haber arar (müşteri/firma haberleri). Müşteri, serbest " +
      "metin, anahtar kelime ve zaman aralığına göre filtrelenir; en güncelden eskiye sıralıdır. " +
      "Bir müşteri için haber/konu sorulduğunda BU aracı kullan — " +
      "web araması veya bilgisayarda dosya araması (find/grep) YAPMA.",
    inputSchema: {
      type: "object",
      properties: {
        tenantSlug: {
          type: "string",
          description:
            "Müşteri slug'ı. Tek-firma modunda BOŞ BIRAK; varsayılan firma otomatik uygulanır.",
        },
        query: {
          type: "string",
          description: "Başlık/özette geçen serbest metin (örn. 'çinko fiyat').",
        },
        keyword: {
          type: "string",
          description: "Haberin yakalandığı tam anahtar kelime etiketi (örn. 'mermer').",
        },
        sinceHours: {
          type: "integer",
          minimum: 1,
          description: "Son kaç saatlik haberler (örn. 24).",
        },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      },
    },
  },
  {
    name: "latest_news",
    description:
      "Bu haber botunun arşivindeki EN SON haberleri döndürür. " +
      "'Bir müşteri için son haberleri göster', 'flash haber akışı', 'son dakika ne var?' " +
      "gibi sorular için BU aracı kullan — web araması veya dosya araması (find/grep) YAPMA.",
    inputSchema: {
      type: "object",
      properties: {
        tenantSlug: {
          type: "string",
          description:
            "Müşteri slug'ı. Tek-firma modunda BOŞ BIRAK; varsayılan firma otomatik uygulanır.",
        },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      },
    },
  },
  {
    name: "fetch_now",
    description:
      "Anlık tarama tetikler: kaynakların RSS'lerini canlı çeker, anahtar kelimeye göre " +
      "filtreler, mükerrerleri eler ve yeni haberleri arşive ekler. Kaç yeni haber " +
      "eklendiğini özetler. 'Yeni haber çek', 'haberleri güncelle' için kullan.",
    inputSchema: {
      type: "object",
      properties: {
        tenantSlug: {
          type: "string",
          description:
            "Taranacak müşteri. Boş: varsayılan firma (ayarlıysa), yoksa tüm müşteriler.",
        },
      },
    },
  },
  {
    name: "suggest_news_sources",
    description:
      "Bir SEKTÖR/firma tanımına göre taranması verimli haber kaynaklarını (RSS) ve sektörel " +
      "anahtar kelimeleri ÖNERİR (AI Danışman). 'Bu sektör için hangi kaynaklardan/kelimelerden " +
      "takip etmeliyim, kaynak öner' için kullan. Bu yalnızca ÖNERİDİR — kaynakları otomatik " +
      "EKLEMEZ. Çalışması için sunucuda ANTHROPIC_API_KEY tanımlı olmalı.",
    inputSchema: {
      type: "object",
      properties: {
        sector: {
          type: "string",
          description:
            "Sektör veya firma tanımı (örn. 'mermer ihracatı', 'çinko madenciliği').",
        },
        context: {
          type: "string",
          description:
            "İsteğe bağlı ek bağlam (firma hakkında kısa bilgi, odaklanılacak konular).",
        },
      },
      required: ["sector"],
    },
  },
  {
    name: "add_keyword_to_tracker",
    description:
      "Bir müşterinin (firma) takip listesine (defaultKeywords) yeni bir anahtar kelime ekler. " +
      "Sonraki taramalarda bu kelimeye uyan haberler de yakalanır. '<kelime>yi takibe ekle', " +
      "'şu konuyu da izle' için kullan. Kelime zaten listedeyse tekrar eklemez (alreadyTracked döner).",
    inputSchema: {
      type: "object",
      properties: {
        tenantSlug: {
          type: "string",
          description:
            "Müşteri slug'ı. Tek-firma modunda BOŞ BIRAK; varsayılan firma otomatik uygulanır.",
        },
        keyword: {
          type: "string",
          description: "Takip listesine eklenecek anahtar kelime (örn. 'ihracat teşviki').",
        },
      },
      required: ["keyword"],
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
