import { createHmac, timingSafeEqual } from "crypto";

/**
 * Bağımlılıksız HS256 JWT doğrulaması (spec §9). Bir AI istemci (Morf) get_news'i
 * çağırırken kullanıcının JWT'sini `Authorization: Bearer <jwt>` ile yollar;
 * sunucu bunu PAYLAŞILAN secret (MCP_JWT_SECRET, Morf'unkiyle AYNI) ile doğrular.
 * Secret set DEĞİLSE doğrulama yapılmaz (yerel geliştirme).
 */

function b64urlDecode(input: string): Buffer {
  let s = input.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Buffer.from(s, "base64");
}

export interface JwtResult {
  ok: boolean;
  error?: string;
  payload?: Record<string, unknown>;
}

export function verifyJwtHS256(token: string, secret: string): JwtResult {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, error: "malformed token" };
  const [h, p, sig] = parts;

  let header: { alg?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(b64urlDecode(h).toString("utf8"));
    payload = JSON.parse(b64urlDecode(p).toString("utf8"));
  } catch {
    return { ok: false, error: "invalid token encoding" };
  }

  if (header?.alg !== "HS256") return { ok: false, error: `unsupported alg: ${header?.alg}` };

  const expected = createHmac("sha256", secret).update(`${h}.${p}`).digest();
  const got = b64urlDecode(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) {
    return { ok: false, error: "invalid signature" };
  }

  const exp = payload?.exp;
  if (typeof exp === "number" && Date.now() / 1000 > exp) {
    return { ok: false, error: "token expired" };
  }

  return { ok: true, payload };
}
