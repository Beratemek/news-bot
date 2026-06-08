import { createHash } from "crypto";

/**
 * URL'yi mükerrer kontrolü için normalize eder. Amaç: aynı haberin farklı
 * takip parametreleriyle (utm_*, fbclid...) iki kez kaydedilmesini önlemek.
 */
export function normalizeUrl(input: string): string {
  try {
    const u = new URL(input);
    u.hash = "";
    u.protocol = u.protocol.toLowerCase();
    u.hostname = u.hostname.toLowerCase();

    const stripPrefixes = ["utm_", "fbclid", "gclid", "mc_", "ref"];
    const params = u.searchParams;
    for (const key of Array.from(params.keys())) {
      const lower = key.toLowerCase();
      if (stripPrefixes.some((p) => lower === p || lower.startsWith(p))) {
        params.delete(key);
      }
    }

    // Sondaki "/" farkını yok say (kök hariç).
    if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.slice(0, -1);
    }
    return u.toString();
  } catch {
    return input.trim();
  }
}

/** Normalize edilmiş URL'nin SHA-256 hash'i (unique index anahtarı). */
export function urlHash(input: string): string {
  return createHash("sha256").update(normalizeUrl(input)).digest("hex");
}
