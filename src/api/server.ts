import express, { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import { ApiDeps, createApiRouter } from "./routes";
import { logger } from "../utils/logger";

/**
 * Yönetim panelinin konuştuğu REST API'yi kuran factory.
 * Vite dev sunucusu (web) farklı portta olduğu için CORS açık.
 */
export function createApiServer(deps: ApiDeps): Express {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api", createApiRouter(deps));

  // Merkezi hata yakalayıcı.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : "Beklenmeyen hata";
    logger.error("API hatası", { error: message });
    res.status(500).json({ error: message });
  });

  return app;
}