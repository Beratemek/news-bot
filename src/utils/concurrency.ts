/**
 * Harici bağımlılık olmadan paralellik (concurrency) sınırlayıcı.
 * Kaynakları aynı anda sınırsız taramak yerine FETCH_CONCURRENCY kadar
 * eşzamanlı işle çalıştırır — bu hem hedef siteler hem de DB için rate-limit
 * koruması sağlar.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const size = Math.max(1, Math.min(limit, items.length || 1));

  async function runNext(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: size }, () => runNext()));
  return results;
}

/** Belirtilen süre kadar bekler (istekler arası gecikme için). */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
