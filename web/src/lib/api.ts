import type {
  AdvisorSuggestion,
  CompanyConfig,
  NewsPage,
  SiteAdvice,
  Source,
  SourceType,
} from "../types";

// Bu panel TEK FİRMA içindir. Farklı firmalar = farklı portlar: her firma kendi
// backend'ini ayrı API_PORT'ta çalıştırır; panel VITE_API_URL ile o porta bağlanır
// (ör. ikinci firma: VITE_API_URL=http://localhost:3021/api).
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:3020/api";

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error ?? `İstek başarısız (${res.status})`);
  }
  return body.data as T;
}

export const api = {
  // Firma yapılandırması (name + keywords .env'ten; about kaydedilebilir)
  getConfig: () => req<CompanyConfig>("/config"),
  updateConfig: (input: { about: string | null }) =>
    req<CompanyConfig>("/config", { method: "PATCH", body: JSON.stringify(input) }),

  // Kaynaklar
  listSources: () => req<Source[]>("/sources"),
  addSource: (input: { name: string; url: string; type: SourceType }) =>
    req<Source>("/sources", { method: "POST", body: JSON.stringify(input) }),
  updateSource: (id: string, input: { name?: string; url?: string; type?: SourceType }) =>
    req<Source>(`/sources/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  toggleSource: (id: string, isActive: boolean) =>
    req<Source>(`/sources/${id}/toggle`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
  deleteSource: (id: string) => req(`/sources/${id}`, { method: "DELETE" }),
  deleteAllSources: () => req<{ deleted: boolean }>("/sources", { method: "DELETE" }),

  // Anahtar kelimeler (global, DB-yönetimli)
  listKeywords: () => req<string[]>("/keywords"),
  addKeyword: (value: string) =>
    req<string[]>("/keywords", { method: "POST", body: JSON.stringify({ value }) }),
  removeKeyword: (value: string) =>
    req<string[]>(`/keywords/${encodeURIComponent(value)}`, { method: "DELETE" }),
  clearKeywords: () => req<string[]>("/keywords", { method: "DELETE" }),

  // Haberler + tarama
  listNews: (params?: { q?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<NewsPage>(`/news${suffix}`);
  },
  deleteAllNews: () => req<{ deleted: boolean }>("/news", { method: "DELETE" }),
  scrapeNow: (input?: { limit?: number }) =>
    req<{ sources: number; inserted: number; accepted: number; limit: number | null }>("/scrape-now", {
      method: "POST",
      body: JSON.stringify(input ?? {}),
    }),

  // AI Danışman — kaynak + anahtar kelime önerir; apply ikisini de ekler.
  advisorSuggest: (input: { sector: string; context?: string }) =>
    req<AdvisorSuggestion>("/advisor/suggest", { method: "POST", body: JSON.stringify(input) }),
  advisorSite: (input: { site: string }) =>
    req<SiteAdvice>("/advisor/site", { method: "POST", body: JSON.stringify(input) }),
  advisorApply: (input: {
    sources: { name: string; url: string; type: SourceType }[];
    keywords: string[];
  }) =>
    req<{ addedSources: number; addedKeywords: number }>("/advisor/apply", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};
