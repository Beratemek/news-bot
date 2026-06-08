import "reflect-metadata";
import * as dotenv from "dotenv";
import express, { type Request, type Response } from "express";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { AppDataSource } from "../config/data-source";
import { TOOLS, buildInstructions } from "./tools";
import { createDbToolHandler } from "./dbHandlers";
import { logger } from "../utils/logger";

dotenv.config();

/**
 * News Bot — PRODUCTION MCP Server (HTTP / Streamable HTTP + PostgreSQL).
 *
 * URL ile bağlanan platformlar (örn. host.docker.internal:PORT/mcp) içindir
 * ve haberleri KALICI olarak PostgreSQL'e yazar.
 *
 * Bellek-içi test sürümü için: httpServer.ts (DB gerektirmez).
 */
async function main(): Promise<void> {
  const callTool = createDbToolHandler(AppDataSource);
  const defaultTenant = (process.env.DEFAULT_TENANT_SLUG || "").trim() || undefined;
  const instructions = buildInstructions(defaultTenant);

  const app = express();
  app.use(express.json());

  // Sağlık kontrolü (tarayıcıdan açıp doğrulayabilirsin).
  app.get("/", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      server: "news-bot",
      mode: "postgresql",
      tools: TOOLS.map((t) => t.name),
    });
  });

  app.post("/mcp", async (req: Request, res: Response) => {
    try {
      const server = new Server(
        { name: "news-bot", version: "1.0.0" },
        { capabilities: { tools: {} }, instructions }
      );
      server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
      server.setRequestHandler(CallToolRequestSchema, async (r) =>
        callTool(r.params.name, (r.params.arguments ?? {}) as Record<string, unknown>)
      );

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
    logger.info("Production MCP HTTP server hazır (PostgreSQL)", {
      url: `http://localhost:${port}/mcp`,
      dockerUrl: `http://host.docker.internal:${port}/mcp`,
      tools: TOOLS.map((t) => t.name),
    });
  });
}

main().catch((err) => {
  logger.error("HTTP-DB MCP server başlatılamadı", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
