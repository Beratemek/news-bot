/**
 * Bağımlılık eklemeden minimal, yapılandırılmış (structured) logger.
 * İleride pino/winston'a geçilecekse tek nokta burası.
 */
type LogLevel = "debug" | "info" | "warn" | "error";

function emit(level: LogLevel, msg: string, meta?: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...(meta ?? {}),
  };
  // TÜM loglar stderr'e yazılır. Bu, MCP stdio modunda stdout'un yalnızca
  // JSON-RPC mesajları için kalmasını (protokolün bozulmamasını) garanti eder.
  process.stderr.write(JSON.stringify(entry) + "\n");
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) =>
    process.env.DB_LOGGING === "true" && emit("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};
