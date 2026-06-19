# Sektörel Haber & Agent Platformu (news-bot)

**Tek firma** için sektörel haber takip botu. Hangi firma için çalışacağı ve hangi
anahtar kelimelerle ilgilendiği **`.env`** dosyasından gelir (multi-tenant kaldırıldı).
Sistem tanımlı **RSS/HTML kaynaklarını** periyodik tarar, mükerrerleri eler, **her haber
için LLM (Claude) ile anahtar kelime üretir** ve arşivler. AI asistanı, kullanıcının
doğal dildeki sorusundan anahtar kelime türetip bu kelimeleri haberlerin anahtar
kelimeleriyle eşleştirerek **akıllı arama** yapar.

## Bileşenler

| Bileşen | Klasör | Ne yapar |
|---|---|---|
| **Backend API + Zamanlayıcı** | `src/api`, `src/services` | REST API (kaynak/haber/danışman) + otomatik tarama |
| **Keyword Servisi** | `src/services/KeywordService.ts` | LLM ile haber/sorgu anahtar kelime üretimi (Claude, Haiku) |
| **AI Danışman** | `src/services/AdvisorService.ts` | Anthropic (Claude) ile kaynak + keyword önerisi |
| **MCP Sunucuları** | `src/mcp/` | Haber arşivini Claude gibi AI asistanlarına sunar (akıllı arama dahil) |
| **Yönetim Paneli** | `web/` | React + Vite arayüz — ⚠️ henüz tek-firma'ya uyarlanmadı (aşağıdaki nota bak) |

> ⚠️ **`web/` paneli bu refactor kapsamı dışındaydı.** Hâlâ eski tenant tabanlı REST
> uçlarını (`/api/tenants...`) bekliyor; bu backend'le çalışmaz. Ayrı bir iş olarak
> tek-firma uçlarına (`/api/config`, `/api/sources`, `/api/news`) uyarlanmalı.

## Teknolojiler
Node.js · TypeScript · PostgreSQL · TypeORM · Express · rss-parser · cheerio ·
Anthropic SDK (Claude) · MCP SDK

---

## Hızlı Başlangıç

```bash
npm install
cp .env.example .env          # COMPANY_NAME / COMPANY_KEYWORDS + ANTHROPIC_API_KEY gir
npm run db:up                 # PostgreSQL'i Docker'da başlatır
npm run seed                  # tabloları oluşturur + örnek RSS kaynakları (opsiyonel)
npm run dev                   # API: http://localhost:3020 (+ otomatik tarama)
# prod: npm run build && npm start
```

> Production'da `DB_SYNCHRONIZE=false` yapıp migration kullanın:
> `npm run migration:generate -- src/migrations/Init` → `npm run migration:run`

> Birden çok firma takip edeceksen: **her firma için AYRI `.env` (COMPANY_*) + AYRI PORT +
> AYRI veritabanı** ile ayrı bir instance çalıştır. Bot artık tek instance = tek firmadır.

## Ortam Değişkenleri (`.env`)

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `COMPANY_NAME` | `Firma` | Firma adı (asistan talimatlarında kullanılır) |
| `COMPANY_ABOUT` | — | Firma hakkında metin (AI Danışman bağlamı) |
| `COMPANY_KEYWORDS` | — | Firma geneli varsayılan anahtar kelimeler (virgülle) |
| `DB_HOST/PORT/USERNAME/PASSWORD/NAME` | localhost/5432/postgres/postgres/news_bot | PostgreSQL |
| `DB_SYNCHRONIZE` | `true` (dev) | Şemayı otomatik oluştur (prod: false + migration) |
| `API_PORT` | `3020` | REST API portu |
| `PORT` / `MCP_HTTP_PORT` | `3013` | MCP HTTP sunucu portu (`MCP_HTTP_PORT` önceliklidir) |
| `ANTHROPIC_API_KEY` | — | Boşsa AI Danışman + LLM keyword kapalı (bot çalışır) |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | AI Danışman modeli |
| `KEYWORD_MODEL` | `claude-haiku-4-5` | Anahtar kelime üretimi/çıkarımı modeli (en ucuz/hızlı) |
| `KEYWORD_CONCURRENCY` | `3` | Çekimde eş zamanlı LLM keyword çağrısı sınırı |
| `AUTO_SCRAPE` | `true` | Otomatik taramayı aç/kapa |
| `SCRAPE_MIN_MINUTES` / `SCRAPE_MAX_MINUTES` | `60` / `90` | Rastgele tarama aralığı (anti-ban) |
| `FETCH_CONCURRENCY` / `REQUEST_DELAY_MS` / `HTTP_TIMEOUT_MS` | 4 / 500 / 15000 | Fetcher ayarları |

---

## Mimari

| Katman | Dosya | Sorumluluk |
|---|---|---|
| Config | `config/company.ts` | `.env`'ten firma yapılandırması (ad, hakkında, keyword'ler) |
| Entity | `entities/{Source,News}.ts` | Şema + ilişkiler + unique index'ler (tenant yok) |
| Fetcher | `fetchers/BaseFetcher.ts` | Abstract: ortak HTTP + Template Method |
| Fetcher | `fetchers/{Rss,Html}Fetcher.ts` | Kaynağa özel ayrıştırma |
| Fetcher | `fetchers/FetcherFactory.ts` | `Source.type` → doğru fetcher (Open/Closed) |
| Servis | `services/AggregatorService.ts` | Döngü + filtre + dedupe + **LLM keyword** + kayıt |
| Servis | `services/KeywordService.ts` | LLM ile haber/sorgu anahtar kelime üretimi (Claude) |
| Servis | `services/RandomScheduler.ts` | Rastgele aralıklı otomatik tarama |
| Servis | `services/AdvisorService.ts` | AI Danışman (Claude, structured output + fallback) |
| API | `api/{server,routes,index}.ts` | Express REST + panelin tükettiği uçlar |

### Akış: çekim → LLM keyword → kayıt
1. Aktif kaynaklar taranır, `COMPANY_KEYWORDS` + kaynak keyword'leriyle filtrelenir.
2. Arşivde zaten olan haberler (urlHash) **LLM'e gönderilmeden** elenir (maliyet).
3. Yeni her haber için `KeywordService.extractFromArticle` 5-10 anahtar kelime üretir →
   `News.keywords`. (LLM yoksa filtre etiketlerine `matchedKeywords` düşülür.)
4. Haber `keywords` ile birlikte kaydedilir.

### Akış: akıllı arama (`search_news_by_query`)
1. Kullanıcının doğal dildeki sorusu alınır.
2. `KeywordService.extractFromQuery` ile sorudan anahtar kelimeler türetilir.
3. Bu kelimeler, `News.keywords` dizisi + başlık/özet ile (Postgres `ILIKE` / dizi
   örtüşmesi) eşleştirilir; en çok eşleşen haberler skora göre döner.

### REST API uçları (özet, tek-firma)
```
GET                   /api/config                # firma bilgisi (.env)
GET/POST/PATCH/DELETE /api/sources[...]          # kaynaklar
GET                   /api/news?page&limit&q     # haber arşivi (sayfalı)
POST                  /api/scrape-now            # anlık tarama
POST                  /api/advisor/{suggest,site,apply}  # AI Danışman
```

## Önemli Tasarım Kararları

- **Mükerrer kontrolü**: `urlHash` global unique + tek INSERT'te `ON CONFLICT DO NOTHING`
  (tenant kırılımı yok). Yarış koşulu (race condition) açığı kapalıdır.
- **LLM keyword**: haber kaydedilmeden önce üretilir; mükerrerler LLM'e gönderilmez.
  Anahtar yoksa bot yine çalışır (keywords → matchedKeywords yedeği).
- **URL normalizasyonu**: `utm_*`, `fbclid`, sondaki `/` temizlenir (`utils/url.ts`).
- **Anti-ban**: rastgele tarama aralığı (60-90 dk) + `FETCH_CONCURRENCY` paralellik
  sınırı + kaynaklar arası `REQUEST_DELAY_MS` gecikme + `HTTP_TIMEOUT_MS` timeout.
- **Hata izolasyonu**: bir kaynağın hatası diğerlerini etkilemez; eşik aşılınca pasifleşir.
- **Türkçe keyword eşleşmesi**: diyakritik-duyarsız (`çelik` ≈ `celik`).

---

## MCP Server (AI asistanı entegrasyonu)

Haber arşiviyle bir AI asistanı MCP üzerinden "konuşabilir". Yayınlanan araçlar:

| Tool | Ne işe yarar |
|---|---|
| `list_sources` | Hangi sitelerden, hangi kelimelere göre çekiliyor |
| `search_news_by_query` | **Akıllı arama**: doğal dil soru → LLM keyword → arşiv eşleşmesi |
| `search_news` | Tam metin / kelime / zaman filtresiyle arama |
| `latest_news` | En güncel haberler |
| `fetch_now` | Anlık tarama tetikle |

| Mod | Komut | Transport | DB |
|---|---|---|---|
| **Kalıcı (önerilen)** | `npm run mcp:http:db` | HTTP (`/mcp`, 3013) | PostgreSQL |
| Test | `npm run mcp:http` | HTTP (`/mcp`, 3013) | Bellek-içi |
| stdio | `npm run mcp` | stdio | PostgreSQL |

Kalıcı modda URL: `http://host.docker.internal:3013/mcp` (platform Docker'daysa) veya
`http://localhost:3013/mcp` (aynı makinede). stdio için `mcp.config.example.json`'a bak.

> stdio'da **stdout yalnızca JSON-RPC içindir**; loglar stderr'e gider.
> Akıllı arama ve LLM keyword için `ANTHROPIC_API_KEY` gerekir (yoksa kelime-ayırma yedeği).

## Yeni kaynak tipi eklemek
`SourceType` enum'una değer + yeni bir `BaseFetcher` alt sınıfı + `FetcherFactory` içine
bir `case`. Çağıran kod (Aggregator/Scheduler) değişmez.
