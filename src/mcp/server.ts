import "reflect-metadata";
import * as dotenv from "dotenv";
// Düşük seviyeli `Server` bilinçli tercih: yüksek seviyeli `McpServer.registerTool`,
// zod ile birlikte tsc'de TS2589 ("type instantiation excessively deep") hatasına
// yol açıyor. SDK, ileri seviye kullanımlar için `Server`'ı resmî olarak destekler.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { AppDataSource } from "../config/data-source";
import { logger } from "../utils/logger";
import { TOOLS, buildInstructions } from "./tools";
import { createDbToolHandler } from "./dbHandlers";

dotenv.config();

/**
 * News Bot — MCP Server (stdio, PostgreSQL'li).
 *
 * Claude Desktop / Cursor gibi stdio destekleyen istemciler içindir.
 * URL ile bağlanan platformlar için httpServerDb.ts kullanın.
 *
 * ÖNEMLI: stdout yalnızca JSON-RPC içindir. Tüm loglar stderr'e gider
 * (bkz. utils/logger.ts), aksi halde protokol bozulur.
 */
async function main(): Promise<void> {
  const callTool = createDbToolHandler(AppDataSource);

  const defaultTenant = (process.env.DEFAULT_TENANT_SLUG || "").trim() || undefined;
  const server = new Server(
    { name: "news-bot", version: "1.0.0" },
    { capabilities: { tools: {} }, instructions: buildInstructions(defaultTenant) }
  );

  // tools/list DB gerektirmez — host bağlandığı an araçları görebilir.
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async (req) =>
    callTool(req.params.name, (req.params.arguments ?? {}) as Record<string, unknown>)
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server stdio üzerinden hazır", { tools: TOOLS.map((t) => t.name) });

  const shutdown = async (): Promise<void> => {
    await AppDataSource.destroy().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  logger.error("MCP server başlatılamadı", {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
