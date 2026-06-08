import { AggregatorService } from "./AggregatorService";
import { logger } from "../utils/logger";

export interface RandomSchedulerOptions {
  /** En kısa bekleme (dakika). */
  minMinutes: number;
  /** En uzun bekleme (dakika). */
  maxMinutes: number;
  /** Açılışta hemen bir tarama yapılsın mı? */
  runOnStartup: boolean;
}

/**
 * Aggregator'ı DÜZENSİZ aralıklarla çalıştırır: her turdan sonra
 * [min, max] dakika arasında RASTGELE bir gecikme ile bir sonrakini planlar.
 *
 * Neden sabit cron değil: aynı dakikalarda düzenli istek atmak siteler
 * tarafından bot/otomasyon olarak algılanıp IP-ban'a yol açabilir. Rastgele
 * aralık bu deseni kırar.
 *
 * Overlap koruması: bir tarama sürerken yeni tur başlatılmaz.
 */
export class RandomScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopped = false;

  constructor(
    private readonly aggregator: AggregatorService,
    private readonly options: RandomSchedulerOptions,
  ) {}

  start(): void {
    logger.info("Otomatik tarama açık (rastgele aralık)", {
      minDk: this.options.minMinutes,
      maxDk: this.options.maxMinutes,
    });
    if (this.options.runOnStartup) {
      void this.tick();
    } else {
      this.scheduleNext();
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (this.stopped) return;
    const minMs = this.options.minMinutes * 60_000;
    const maxMs = Math.max(minMs, this.options.maxMinutes * 60_000);
    const delay = Math.round(minMs + Math.random() * (maxMs - minMs));
    this.timer = setTimeout(() => void this.tick(), delay);
    logger.info("Sonraki otomatik tarama planlandı", {
      dakikaSonra: Math.round(delay / 60_000),
    });
  }

  private async tick(): Promise<void> {
    if (this.running || this.stopped) {
      this.scheduleNext();
      return;
    }
    this.running = true;
    const startedAt = Date.now();
    try {
      const results = await this.aggregator.run();
      const inserted = results.reduce((s, r) => s + r.inserted, 0);
      logger.info("Otomatik tarama tamamlandı", {
        sources: results.length,
        inserted,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      logger.error("Otomatik tarama beklenmeyen hatayla bitti", {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.running = false;
      this.scheduleNext();
    }
  }
}
