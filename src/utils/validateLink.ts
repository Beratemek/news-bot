/**
 * Bir haber (makale) URL'inin GERÇEKTEN açılıp açılmadığını doğrular. Feed'lerde
 * bazen ölü/yanlış linkler (404, kaldırılmış sayfa, ulaşılamayan host) gelir;
 * bunları DB'ye yazmamak için kayıttan ÖNCE bu kontrol uygulanır.
 *
 * Kasıtlı olarak TUTUCU: yalnızca kesin "ölü" sinyallerde (ulaşılamıyor / zaman
 * aşımı / 404 / 410) link bozuk sayılır. 401/403/405/429/5xx genelde bot-engeli
 * ya da geçici sorundur — bunlarda haberi ELEMEYİZ (geçerli haberi yanlışlıkla
 * kaybetmemek için).
 */

export interface LinkCheck {
  /** Link açıldı (veya kesin-ölü değil) → kaydedilebilir. */
  ok: boolean;
  /** Dönen HTTP durum kodu (ulaşılabildiyse). */
  status?: number;
  /** Bozuksa kısa neden. */
  error?: string;
}

export interface LinkCheckOptions {
  timeoutMs: number;
  userAgent: string;
}

/** Kesin "ölü/kaldırılmış" sayılan durumlar. Diğerleri tutucu biçimde KORUNUR. */
const DEAD_STATUSES = new Set([404, 410]);

/**
 * Tek bir GET isteğiyle (yönlendirmeleri takip ederek) linki kontrol eder.
 * Gövde indirilmez; sadece son durum kodu/erişilebilirlik yeterli.
 */
export async function checkLink(url: string, options: LinkCheckOptions): Promise<LinkCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": options.userAgent,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    // Sadece durum kodu lazım; gövdeyi indirmeden bağlantıyı serbest bırak.
    try {
      await res.body?.cancel();
    } catch {
      /* yoksay */
    }
    if (DEAD_STATUSES.has(res.status)) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      error: aborted
        ? `zaman aşımı (${options.timeoutMs}ms)`
        : err instanceof Error
          ? err.message
          : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}
