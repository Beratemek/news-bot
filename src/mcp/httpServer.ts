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
import { buildMatchedKeywords } from "../utils/contentKeywords";
import { verifyJwtHS256 } from "./auth";
import { companyConfig } from "../config/company";
import { urlHash } from "../utils/url";
import { logger } from "../utils/logger";

dotenv.config();

/**
 * News Bot — TEST MCP Server (HTTP), TEK FİRMA, VERİTABANISIZ (in-memory).
 * Hızlı deneme içindir. Anahtar kelimeler .env COMPANY_KEYWORDS'ten; etiketleme
 * LLM'siz algoritmik. Production: httpServerDb.ts (PostgreSQL).
 */

const SOURCES: { name: string; url: string; type: SourceType }[] = [
  { name: "AA Ekonomi", url: "https://www.aa.com.tr/tr/rss/default?cat=ekonomi", type: SourceType.RSS },
  { name: "NTV Ekonomi", url: "https://www.ntv.com.tr/ekonomi.rss", type: SourceType.RSS },
];

interface NewsView {
  title: string;
  summary: string | null;
  url: string;
  urlHash: string;
  sourceName: string;
  publisher: string | null;
  matchedKeywords: string[];
  publishedAt: Date | null;
  archivedAt: Date;
}

const STORE: NewsView[] = [];

function seedMockNews(): void {
  if (STORE.length > 0) return;
  const now = Date.now();
  const mocks: Omit<NewsView, "urlHash" | "archivedAt">[] = [
    {
      title: "Çinko fiyatları LME'de yükselişte",
      summary: "Londra Metal Borsası'nda çinko ton fiyatı haftalık bazda arttı.",
      url: "https://example.com/cinko-fiyat-1",
      sourceName: "Mock Kaynak",
      publisher: null,
      matchedKeywords: ["çinko", "metal", "fiyat", "borsa", "yükseliş"],
      publishedAt: new Date(now - 2 * 3600 * 1000),
    },
    {
      title: "Hurda metal ithalatında yeni düzenleme",
      summary: "Hurda eritme tesisleri için ithalat kuralları güncellendi.",
      url: "https://example.com/hurda-1",
      sourceName: "Mock Kaynak",
      publisher: null,
      matchedKeywords: ["hurda", "metal", "ithalat", "tesis", "düzenleme"],
      publishedAt: new Date(now - 26 * 3600 * 1000),
    },
  ];
  for (const m of mocks) STORE.push({ ...m, urlHash: urlHash(m.url), archivedAt: new Date() });
}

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

async function fetchAll() {
  const keywords = companyConfig.defaultKeywords;
  let fetched = 0;
  let inserted = 0;
  const perSource: Record<string, unknown>[] = [];

  for (const src of SOURCES) {
    const row: Record<string, unknown> = { source: src.name, fetched: 0, inserted: 0 };
    try {
      const items = await new RssFetcher(src as unknown as Source, fetcherOptions()).fetch();
      row.fetched = items.length;
      fetched += items.length;
      for (const item of items) {
        const matched = matchKeywords(item, keywords);
        if (!shouldAccept(matched, keywords)) continue;
        const hash = urlHash(item.url);
        if (STORE.some((n) => n.urlHash === hash)) continue;
        STORE.push({
          title: item.title,
          summary: item.summary,
          url: item.url,
          urlHash: hash,
          sourceName: src.name,
          publisher: item.publisher,
          matchedKeywords: buildMatchedKeywords(matched, item.title, item.summary),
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
  return { fetched, inserted, perSource };
}

function viewNews(items: NewsView[]) {
  return {
    count: items.length,
    items: items.map((n) => ({
      title: n.title,
      summary: n.summary,
      url: n.url,
      publisher: n.publisher ?? n.sourceName,
      source: n.sourceName,
      matchedKeywords: n.matchedKeywords,
      publishedAt: n.publishedAt,
    })),
  };
}

const recency = (n: NewsView) => (n.publishedAt ?? n.archivedAt).getTime();

async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case "get_news": {
      const keywords = (asString(args.keywords) ?? "")
        .split(",")
        .map((k) => k.trim().toLocaleLowerCase("tr-TR"))
        .filter((k) => k.length >= 2);
      const query = asString(args.query)?.toLocaleLowerCase("tr-TR");
      const limit = asInt(args.limit, 20, 5, 100);
      const sinceHours =
        args.sinceHours != null ? asInt(args.sinceHours, 24, 1, 24 * 365) : undefined;
      const since = sinceHours ? Date.now() - sinceHours * 3600 * 1000 : undefined;

      const scored = STORE.map((n) => {
        const hay = `${n.title} ${n.summary ?? ""} ${n.matchedKeywords.join(" ")}`.toLocaleLowerCase(
          "tr-TR",
        );
        let score = 0;
        for (const kw of keywords) if (n.matchedKeywords.includes(kw) || hay.includes(kw)) score++;
        if (query && hay.includes(query)) score++;
        return { n, score };
      });

      const hasFilter = keywords.length > 0 || !!query;
      let items = scored
        .filter((x) => (hasFilter ? x.score > 0 : true))
        .filter((x) => (since != null ? recency(x.n) >= since : true))
        .sort((a, b) => b.score - a.score || recency(b.n) - recency(a.n))
        .map((x) => x.n);
      items = items.slice(0, limit);
      return text(viewNews(items));
    }

    case "latest_news": {
      const limit = asInt(args.limit, 20, 5, 100);
      const items = STORE.slice().sort((a, b) => recency(b) - recency(a));
      return text(viewNews(items.slice(0, limit)));
    }

    case "list_sources":
      return text(
        SOURCES.map((s) => ({
          name: s.name,
          type: s.type,
          url: s.url,
          effectiveKeywords: companyConfig.defaultKeywords,
        })),
      );

    case "fetch_now": {
      const r = await fetchAll();
      return text({
        scannedSources: SOURCES.length,
        totalInserted: r.inserted,
        storeSize: STORE.length,
        perSource: r.perSource,
      });
    }

    default:
      return text(`Bilinmeyen araç: ${name}`, true);
  }
}

function createMcpServer(): Server {
  const server = new Server(
    { name: "news-bot", version: "1.0.0" },
    { capabilities: { tools: {} }, instructions: buildInstructions(companyConfig.name) },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const args = (req.params.arguments ?? {}) as Record<string, unknown>;
    try {
      return await callTool(req.params.name, args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error("Araç hatası", { tool: req.params.name, error: message });
      return text(`Hata (${req.params.name}): ${message}`, true);
    }
  });
  return server;
}

async function main(): Promise<void> {
  seedMockNews();
  const jwtSecret = (process.env.MCP_JWT_SECRET || "").trim();

  const app = express();
  app.use(express.json());

  app.get("/", (_req: Request, res: Response) => {
    res.json({ status: "ok", server: "news-bot", company: companyConfig.name, tools: TOOLS.map((t) => t.name) });
  });

  app.post("/mcp", async (req: Request, res: Response) => {
    try {
      if (jwtSecret) {
        const header = req.headers.authorization;
        const match = typeof header === "string" ? header.match(/^Bearer\s+(.+)$/i) : null;
        const fail = (message: string) =>
          res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null });
        if (!match) return fail("Authorization: Bearer <jwt> gerekli");
        const verdict = verifyJwtHS256(match[1], jwtSecret);
        if (!verdict.ok) return fail(`invalid token: ${verdict.error}`);
      }

      const server = createMcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error("MCP istek hatası", { error: err instanceof Error ? err.message : String(err) });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  const methodNotAllowed = (_req: Request, res: Response) =>
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed (stateless mod)." },
      id: null,
    });
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);

  const port = Number(process.env.MCP_HTTP_PORT ?? process.env.PORT ?? 3013);
  app.listen(port, () => {
    logger.info("Test MCP HTTP server hazır (TEK FİRMA, in-memory)", {
      company: companyConfig.name,
      url: `http://localhost:${port}/mcp`,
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
