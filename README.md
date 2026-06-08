# Sektörel Haber & Agent Platformu (news-bot)

Firma bazlı, çok-kiracılı (multi-tenant) sektörel haber takip platformu. Her firma için
takip edilecek **RSS/HTML kaynakları** ve **anahtar kelimeler** tanımlanır; sistem bunları
periyodik tarar, mükerrerleri eleyip yeni haberleri arşivler. Yönetim **web panelinden**
yapılır; **AI Danışman** (Claude) sektöre göre kaynak ve keyword önerir.

## Bileşenler

| Bileşen | Klasör | Ne yapar |
|---|---|---|
| **Backend API + Zamanlayıcı** | `src/api`, `src/services` | REST API (firma/kaynak/keyword/haber) + otomatik tarama |
| **Yönetim Paneli** | `web/` | React + Vite + Tailwind + shadcn/ui arayüz |
| **AI Danışman** | `src/services/AdvisorService.ts` | Anthropic (Claude) ile kaynak + keyword önerisi |
| **MCP Sunucuları** | `src/mcp/` | Haber arşivini Claude Desktop gibi AI asistanlarına sunar |

## Teknolojiler
Node.js · TypeScript · PostgreSQL · TypeORM · Express · rss-parser · cheerio ·
Anthropic SDK · React + Vite + Tailwind + shadcn/ui · MCP SDK

---

## Hızlı Başlangıç

### 1) Backend (API + zamanlayıcı)
```bash
npm install
cp .env.example .env          # ANTHROPIC_API_KEY'i gir (danışman için)
npm run db:up                 # PostgreSQL'i Docker'da başlatır
npm run seed                  # tabloları oluşturur + örnek firmalar (opsiyonel)
npm run dev                   # API: http://localhost:3020 (+ otomatik tarama)
# prod: npm run build && npm start
```

### 2) Yönetim Paneli
```bash
cd web
npm install
npm run dev                   # Panel: http://localhost:5174
```

Panelde firma seç → **Firma Hakkında** yaz → **Öneri Al** (AI) → kaynak/keyword ekle →
**Şimdi Tara** (veya otomatik tarama bekle).

> Production'da `DB_SYNCHRONIZE=false` yapıp migration kullanın:
> `npm run migration:generate -- src/migrations/Init` → `npm run migration:run`

## Ortam Değişkenleri (`.env`)

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `DB_HOST/PORT/USERNAME/PASSWORD/NAME` | localhost/5432/postgres/postgres/news_bot | PostgreSQL |
| `DB_SYNCHRONIZE` | `true` (dev) | Şemayı otomatik oluştur (prod: false + migration) |
| `API_PORT` | `3020` | Panelin konuştuğu REST API portu |
| `ANTHROPIC_API_KEY` | — | Boşsa AI Danışman kapalı (gerisi çalışır) |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | Danışman modeli (ucuz için `claude-haiku-4-5`) |
| `AUTO_SCRAPE` | `true` | Otomatik taramayı aç/kapa |
| `SCRAPE_MIN_MINUTES` / `SCRAPE_MAX_MINUTES` | `60` / `90` | Rastgele tarama aralığı (anti-ban) |
| `SCRAPE_RUN_ON_STARTUP` | `false` | Açılışta hemen tara |
| `FETCH_CONCURRENCY` / `REQUEST_DELAY_MS` / `HTTP_TIMEOUT_MS` | 4 / 500 / 15000 | Fetcher ayarları |
| `MCP_HTTP_PORT` / `DEFAULT_TENANT_SLUG` | 3013 / — | MCP sunucu ayarları |

---

## Mimari

| Katman | Dosya | Sorumluluk |
|---|---|---|
| Entity | `entities/{Tenant,Source,News}.ts` | Şema + ilişkiler + unique index'ler |
| Fetcher | `fetchers/BaseFetcher.ts` | Abstract: ortak HTTP + Template Method |
| Fetcher | `fetchers/{Rss,Html}Fetcher.ts` | Kaynağa özel ayrıştırma |
| Fetcher | `fetchers/FetcherFactory.ts` | `Source.type` → doğru fetcher (Open/Closed) |
| Servis | `services/AggregatorService.ts` | Döngü + filtre + dedupe + kayıt |
| Servis | `services/RandomScheduler.ts` | Rastgele aralıklı otomatik tarama |
| Servis | `services/AdvisorService.ts` | AI Danışman (Claude, structured output + fallback) |
| API | `api/{server,routes,index}.ts` | Express REST + panelin tükettiği uçlar |

### REST API uçları (özet)
```
GET/POST/PATCH/DELETE /api/tenants[...]          # firmalar
GET/POST/PATCH/DELETE /api/.../sources[...]      # kaynaklar
POST/DELETE           /api/tenants/:id/keywords  # anahtar kelimeler
GET                   /api/tenants/:id/news       # haber arşivi
POST                  /api/tenants/:id/scrape-now # anlık tarama
POST                  /api/tenants/:id/advisor/{suggest,apply}  # AI Danışman
```

## Önemli Tasarım Kararları

- **Mükerrer kontrolü**: `(tenantId, urlHash)` unique kısıtı + tek INSERT'te
  `ON CONFLICT DO NOTHING`. Yarış koşulu (race condition) açığı kapalıdır.
- **URL normalizasyonu**: `utm_*`, `fbclid`, sondaki `/` temizlenir (`utils/url.ts`).
- **Anti-ban**: rastgele tarama aralığı (60-90 dk) + `FETCH_CONCURRENCY` paralellik
  sınırı + kaynaklar arası `REQUEST_DELAY_MS` gecikme + `HTTP_TIMEOUT_MS` timeout.
- **Hata izolasyonu**: bir kaynağın hatası diğerlerini etkilemez; `errorCount` artar,
  eşik aşılınca kaynak otomatik pasifleşir (`disableAfterErrors`).
- **Overlap koruması**: süren tarama bir sonraki turu engellemez (kilit).
- **Türkçe keyword eşleşmesi**: diyakritik-duyarsız (`çelik` ≈ `celik`).
- **AI Danışman**: yalnızca çalışan RSS önerir; RSS'i olmayan site için Google News
  RSS üretir. Structured output desteklemeyen modeller için ham-JSON fallback.

---

## MCP Server (AI asistanı entegrasyonu)

Haber arşiviyle bir AI asistanı MCP üzerinden "konuşabilir". Yayınlanan araçlar:

| Tool | Ne işe yarar |
|---|---|
| `list_tenants` | Müşteriler ve takip ettikleri konular |
| `list_sources` | Bir müşteri hangi sitelerden, hangi kelimelere göre çekiyor |
| `search_news` | Müşteri / metin / kelime / zaman filtresiyle haber arama |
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

## Yeni kaynak tipi eklemek
`SourceType` enum'una değer + yeni bir `BaseFetcher` alt sınıfı + `FetcherFactory` içine
bir `case`. Çağıran kod (Aggregator/Scheduler) değişmez.
