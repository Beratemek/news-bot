/** URL'den `www.` önekini atılmış hostname döndürür; geçersizse girdiyi aynen verir. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
