import "reflect-metadata";
import * as dotenv from "dotenv";
import express, { type Request, type Response } from "express";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { TOOLS, buildInstructions, asString, asInt } from "./tools";
import { Source, SourceType } from "../entities/Source";
import { RssFetcher } from "../fetchers/RssFetcher";
import { matchKeywords, shouldAccept } from "../utils/keywords";
import { urlHash } from "../utils/url";
import { logger } from "../utils/logger";

dotenv.config();

/**
 * News Bot — TEST MCP Server (HTTP / Streamable HTTP).
 *
 * Amaç: AI asistanı platformuna bir URL ile bağlanıp (http://host:port/mcp)
 * araçları görmek ve canlı RSS'ten haberlerle "konuşmak". VERİTABANI YOKTUR —
 * tüm veri bellekte (in-memory) tutulur. Production değildir; hızlı deneme içindir.
 *
 * Stateless mod: her istek için yeni transport (sessionIdGenerator: undefined).
 * Bu, çoğu MCP istemci platformuyla (discovery + tool çağrısı) sorunsuz çalışır.
 */

// ----------------------------------------------------------------------
// Bellek-içi konfigürasyon (DB yerine)
// ----------------------------------------------------------------------
interface TenantCfg {
  slug: string;
  name: string;
  keywords: string[];
  sources: { id: string; name: string; url: string; type: SourceType }[];
}

const TENANTS: TenantCfg[] = [
  {
    slug: "demo-maden",
    name: "Demo Madencilik",
    keywords: ["çinko", "maden", "madencilik", "cevher", "metal", "kurşun", "ruhsat"],
    sources: [
      {
        id: "demo-maden-aa",
        name: "AA Ekonomi",
        url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi",
        type: SourceType.RSS,
      },
      {
        id: "demo-maden-ntv",
        name: "NTV Ekonomi",
        url: "https://www.ntv.com.tr/ekonomi.rss",
        type: SourceType.RSS,
      },
    ],
  },
  {
    slug: "demo-mermer",
    name: "Demo Mermer",
    // "ocak"/"blok" tek başına belirsiz (ay / blokzincir) → ifadeye çevrildi.
    keywords: [
      "mermer",
      "doğal taş",
      "granit",
      "traverten",
      "mermercilik",
      "mermer ocağı",
      "taş ocağı",
      "blok mermer",
    ],
    sources: [
      {
        id: "demo-mermer-aa",
        name: "AA Ekonomi",
        url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi",
        type: SourceType.RSS,
      },
      {
        id: "demo-mermer-hur",
        name: "Hürriyet Ekonomi",
        url: "https://www.hurriyet.com.tr/rss/ekonomi",
        type: SourceType.RSS,
      },
    ],
  },
];

interface NewsView {
  title: string;
  summary: string | null;
  url: string;
  urlHash: string;
  tenantSlug: string;
  sourceName: string;
  matchedKeywords: string[];
  publishedAt: Date | null;
  archivedAt: Date;
}

// Bellek-içi haber deposu. fetch_now ile büyür; süreç kapanınca sıfırlanır.
const STORE: NewsView[] = [];

// Asistan ilk bağlandığında boş görünmesin diye birkaç örnek (mock) haber.
function seedMockNews(): void {
  if (STORE.length > 0) return;
  const now = Date.now();
  const mocks: Omit<NewsView, "urlHash" | "archivedAt">[] = [
    {
      title: "Çinko fiyatları LME'de yükselişte",
      summary: "Londra Metal Borsası'nda çinko ton fiyatı haftalık bazda arttı.",
      url: "https://example.com/demo-maden/cinko-fiyat-1",
      tenantSlug: "demo-maden",
      sourceName: "Mock Kaynak",
      matchedKeywords: ["çinko", "metal"],
      publishedAt: new Date(now - 2 * 3600 * 1000),
    },
    {
      title: "Yeni maden ruhsatı için başvurular başladı",
      summary: "Madencilik sektöründe ruhsat süreçleri hızlandırıldı.",
      url: "https://example.com/demo-maden/ruhsat-1",
      tenantSlug: "demo-maden",
      sourceName: "Mock Kaynak",
      matchedKeywords: ["maden", "ruhsat", "madencilik"],
      publishedAt: new Date(now - 26 * 3600 * 1000),
    },
    {
      title: "Mermer ihracatında traverten öne çıkıyor",
      summary: "Doğal taş ihracatında traverten ve mermer talebi sürüyor.",
      url: "https://example.com/demo-mermer/mermer-ihracat-1",
      tenantSlug: "demo-mermer",
      sourceName: "Mock Kaynak",
      matchedKeywords: ["mermer", "traverten", "doğal taş"],
      publishedAt: new Date(now - 5 * 3600 * 1000),
    },
  ];
  for (const m of mocks) {
    STORE.push({ ...m, urlHash: urlHash(m.url), archivedAt: new Date() });
  }
}

// ----------------------------------------------------------------------
// Araç çalıştırma (bellek-içi)
// ----------------------------------------------------------------------
type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function text(value: unknown, isError = false): ToolResult {
  return {
    content: [
      { type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

function fetcherOptions() {
  return {
    timeoutMs: Number(process.env.HTTP_TIMEOUT_MS ?? 15000),
    userAgent: process.env.HTTP_USER_AGENT ?? "NewsBot/1.0",
  };
}

async function fetchTenant(tenant: TenantCfg) {
  let fetched = 0;
  let inserted = 0;
  let duplicates = 0;
  const perSource: Record<string, unknown>[] = [];

  for (const src of tenant.sources) {
    const row: Record<string, unknown> = { source: src.name, fetched: 0, inserted: 0 };
    try {
      const fetcher = new RssFetcher(src as unknown as Source, fetcherOptions());
      const items = await fetcher.fetch();
      row.fetched = items.length;
      fetched += items.length;

      for (const item of items) {
        const matched = matchKeywords(item, tenant.keywords);
        if (!shouldAccept(matched, tenant.keywords)) continue;

        const hash = urlHash(item.url);
        if (STORE.some((n) => n.urlHash === hash)) {
          duplicates++;
          continue;
        }
        STORE.push({
          title: item.title,
          summary: item.summary,
          url: item.url,
          urlHash: hash,
          tenantSlug: tenant.slug,
          sourceName: src.name,
          matchedKeywords: matched,
          publishedAt: item.publishedAt,
          archivedAt: new Date(),
        });
        inserted++;
        (row.inserted as number)++;
      }
    } catch (err) {
      row.error = err instanceof Error ? err.message : String(err);
    }
    perSource.push(row);
  }

  return { tenant: tenant.slug, fetched, inserted, duplicates, perSource };
}

function viewNews(items: NewsView[]) {
  return {
    count: items.length,
    items: items.map((n) => ({
      title: n.title,
      summary: n.summary,
      url: n.url,
      tenant: n.tenantSlug,
      source: n.sourceName,
      matchedKeywords: n.matchedKeywords,
      publishedAt: n.publishedAt,
      archivedAt: n.archivedAt,
    })),
  };
}

// Tek-firma modu: ayarlıysa tenantSlug verilmediğinde bu firma kullanılır.
const DEFAULT_TENANT = (process.env.DEFAULT_TENANT_SLUG || "").trim() || undefined;

async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case "list_tenants":
      return text(
        TENANTS.map((t) => ({
          slug: t.slug,
          name: t.name,
          keywords: t.keywords,
          sourceCount: t.sources.length,
          newsCount: STORE.filter((n) => n.tenantSlug === t.slug).length,
        }))
      );

    case "list_sources": {
      const slug = asString(args.tenantSlug) ?? DEFAULT_TENANT;
      const tenants = slug ? TENANTS.filter((t) => t.slug === slug) : TENANTS;
      if (slug && tenants.length === 0) return text(`Müşteri bulunamadı: ${slug}`, true);
      const rows = tenants.flatMap((t) =>
        t.sources.map((s) => ({
          tenant: t.slug,
          name: s.name,
          type: s.type,
          url: s.url,
          effectiveKeywords: t.keywords,
        }))
      );
      return text(rows);
    }

    case "search_news": {
      const slug = asString(args.tenantSlug) ?? DEFAULT_TENANT;
      const query = asString(args.query)?.toLocaleLowerCase("tr-TR");
      const keyword = asString(args.keyword);
      const limit = asInt(args.limit, 10, 1, 50);
      const sinceHours =
        args.sinceHours != null ? asInt(args.sinceHours, 24, 1, 24 * 365) : undefined;
      const since = sinceHours ? Date.now() - sinceHours * 3600 * 1000 : undefined;

      let items = STORE.slice();
      if (slug) items = items.filter((n) => n.tenantSlug === slug);
      if (keyword) items = items.filter((n) => n.matchedKeywords.includes(keyword));
      if (query) {
        items = items.filter((n) =>
          `${n.title} ${n.summary ?? ""}`.toLocaleLowerCase("tr-TR").includes(query)
        );
      }
      if (since != null) {
        items = items.filter((n) => {
          const t = (n.publishedAt ?? n.archivedAt).getTime();
          return t >= since;
        });
      }
      items.sort(
        (a, b) =>
          (b.publishedAt ?? b.archivedAt).getTime() - (a.publishedAt ?? a.archivedAt).getTime()
      );
      return text(viewNews(items.slice(0, limit)));
    }

    case "latest_news": {
      const slug = asString(args.tenantSlug) ?? DEFAULT_TENANT;
      const limit = asInt(args.limit, 10, 1, 50);
      let items = STORE.slice();
      if (slug) items = items.filter((n) => n.tenantSlug === slug);
      items.sort((a, b) => b.archivedAt.getTime() - a.archivedAt.getTime());
      return text(viewNews(items.slice(0, limit)));
    }

    case "fetch_now": {
      const slug = asString(args.tenantSlug) ?? DEFAULT_TENANT;
      const targets = slug ? TENANTS.filter((t) => t.slug === slug) : TENANTS;
      if (slug && targets.length === 0) return text(`Müşteri bulunamadı: ${slug}`, true);

      const results = [];
      for (const t of targets) results.push(await fetchTenant(t));

      return text({
        scannedTenants: targets.map((t) => t.slug),
        totalInserted: results.reduce((s, r) => s + r.inserted, 0),
        totalDuplicates: results.reduce((s, r) => s + r.duplicates, 0),
        storeSize: STORE.length,
        perTenant: results,
      });
    }

    default:
      return text(`Bilinmeyen araç: ${name}`, true);
  }
}

// ----------------------------------------------------------------------
// MCP Server fabrikası + HTTP katmanı
// ----------------------------------------------------------------------
function createMcpServer(): Server {
  const server = new Server(
    { name: "news-bot", version: "1.0.0" },
    { capabilities: { tools: {} }, instructions: buildInstructions(DEFAULT_TENANT) }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const name = req.params.name;
    const args = (req.params.arguments ?? {}) as Record<string, unknown>;
    try {
      return await callTool(name, args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error("Araç hatası", { tool: name, error: message });
      return text(`Hata (${name}): ${message}`, true);
    }
  });

  return server;
}

async function main(): Promise<void> {
  seedMockNews();

  const app = express();
  app.use(express.json());

  // Basit sağlık kontrolü (tarayıcıdan açıp doğrulayabilirsin).
  app.get("/", (_req: Request, res: Response) => {
    res.json({ status: "ok", server: "news-bot", tools: TOOLS.map((t) => t.name) });
  });

  // MCP Streamable HTTP endpoint'i — platforma vereceğin URL: .../mcp
  app.post("/mcp", async (req: Request, res: Response) => {
    try {
      const server = createMcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error("MCP istek hatası", {
        error: err instanceof Error ? err.message : String(err),
      });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  // Stateless modda GET/DELETE (SSE stream / session) gerekmez.
  const methodNotAllowed = (_req: Request, res: Response) =>
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed (stateless mod)." },
      id: null,
    });
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);

  const port = Number(process.env.MCP_HTTP_PORT ?? 3013);
  app.listen(port, () => {
    logger.info("Test MCP HTTP server hazır", {
      url: `http://localhost:${port}/mcp`,
      dockerUrl: `http://host.docker.internal:${port}/mcp`,
      tools: TOOLS.map((t) => t.name),
    });
  });
}

main().catch((err) => {
  logger.error("HTTP MCP server başlatılamadı", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
