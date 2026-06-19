/**
 * Google News RSS linki çözücü. Google News arama feed'lerindeki haber linkleri
 * gerçek yayıncı URL'i DEĞİL, `news.google.com/.../articles/CBMi...` biçiminde
 * şifreli bir yönlendirmedir. Bu linkler:
 *   - curl/fetch ile takip edildiğinde Google'da kalır (HTTP redirect yok, JS var),
 *   - bu yüzden AI asistanı (Morf) gerçek makale içeriğini OKUYAMAZ.
 *
 * Çözüm: makale sayfasından imza alanlarını (data-n-a-id/ts/sg) çekip Google'ın
 * `batchexecute` RPC'sine sorarak GERÇEK yayıncı URL'ini elde ederiz.
 */

// Google bazı yanıtları yalnızca tarayıcı UA'sına döndürür.
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export function isGoogleNewsUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname.endsWith("news.google.com") && u.pathname.includes("/articles/");
  } catch {
    return false;
  }
}

async function fetchText(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { redirect: "follow", signal: controller.signal, ...init });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** batchexecute yanıtından ilk Google-dışı http(s) URL'ini ayıklar. */
function extractRealUrl(resp: string): string | null {
  const idx = resp.indexOf("garturlres");
  const hay = idx >= 0 ? resp.slice(idx) : resp;
  const matches = hay.match(/https?:\/\/[^\\"]+/g) ?? [];
  for (const m of matches) {
    try {
      const host = new URL(m).hostname;
      if (/(^|\.)(google|gstatic|googleusercontent)\.com$/.test(host)) continue;
      if (/(^|\.)(schema\.org|w3\.org)$/.test(host)) continue;
      return m;
    } catch {
      /* geçersiz URL, atla */
    }
  }
  return null;
}

/**
 * Bir Google News makale linkini gerçek yayıncı URL'ine çözer. Çözemezse null
 * döner (çağıran orijinal linki korur). İki ağ çağrısı yapar (sayfa + RPC).
 */
export async function resolveGoogleNewsUrl(
  url: string,
  opts: { timeoutMs: number },
): Promise<string | null> {
  // 1) Makale sayfasını çek, imza alanlarını ayıkla.
  const html = await fetchText(
    url,
    { method: "GET", headers: { "user-agent": BROWSER_UA, accept: "text/html" } },
    opts.timeoutMs,
  );
  if (!html) return null;

  const id = html.match(/data-n-a-id="([^"]+)"/)?.[1];
  const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
  const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  if (!id || !ts || !sg) return null;

  // 2) batchexecute RPC ile gerçek URL'i çöz.
  const inner = JSON.stringify([
    "garturlreq",
    [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1],
     "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    Number(ts),
    sg,
  ]);
  const freq = JSON.stringify([[["Fbv4je", inner, null, "generic"]]]);

  const resp = await fetchText(
    "https://news.google.com/_/DotsSplashUi/data/batchexecute",
    {
      method: "POST",
      headers: {
        "user-agent": BROWSER_UA,
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: "f.req=" + encodeURIComponent(freq),
    },
    opts.timeoutMs,
  );
  if (!resp) return null;

  return extractRealUrl(resp);
}
