import type { AdvisorSuggestion, NewsItem, SiteAdvice, Source, SourceType, Tenant } from "../types";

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
  // Tenants
  listTenants: () => req<Tenant[]>("/tenants"),
  createTenant: (input: { name: string; defaultKeywords?: string[] }) =>
    req<Tenant>("/tenants", { method: "POST", body: JSON.stringify(input) }),
  getTenant: (id: string) => req<Tenant & { sources: Source[] }>(`/tenants/${id}`),
  updateTenant: (
    id: string,
    patch: Partial<Pick<Tenant, "name" | "isActive" | "defaultKeywords" | "about">>,
  ) => req<Tenant>(`/tenants/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteTenant: (id: string) => req(`/tenants/${id}`, { method: "DELETE" }),

  // Sources
  listSources: (tenantId: string) => req<Source[]>(`/tenants/${tenantId}/sources`),
  addSource: (tenantId: string, input: { name: string; url: string; type: SourceType }) =>
    req<Source>(`/tenants/${tenantId}/sources`, { method: "POST", body: JSON.stringify(input) }),
  updateSource: (id: string, input: { name?: string; url?: string; type?: SourceType }) =>
    req<Source>(`/sources/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  toggleSource: (id: string, isActive: boolean) =>
    req<Source>(`/sources/${id}/toggle`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
  deleteSource: (id: string) => req(`/sources/${id}`, { method: "DELETE" }),

  // Keywords
  addKeyword: (tenantId: string, value: string) =>
    req<string[]>(`/tenants/${tenantId}/keywords`, { method: "POST", body: JSON.stringify({ value }) }),
  removeKeyword: (tenantId: string, value: string) =>
    req<string[]>(`/tenants/${tenantId}/keywords/${encodeURIComponent(value)}`, { method: "DELETE" }),

  // News + scrape — sayfalı: { items, total } döner
  listNews: (tenantId: string, opts?: { page?: number; limit?: number; q?: string }) => {
    const p = new URLSearchParams();
    if (opts?.page) p.set("page", String(opts.page));
    if (opts?.limit) p.set("limit", String(opts.limit));
    if (opts?.q) p.set("q", opts.q);
    const qs = p.toString();
    return req<{ items: NewsItem[]; total: number; page: number; limit: number }>(
      `/tenants/${tenantId}/news${qs ? `?${qs}` : ""}`,
    );
  },
  scrapeNow: (tenantId: string) =>
    req<{ sources: number; inserted: number }>(`/tenants/${tenantId}/scrape-now`, { method: "POST" }),

  // Advisor
  advisorSuggest: (tenantId: string, input: { sector: string; context?: string }) =>
    req<AdvisorSuggestion>(`/tenants/${tenantId}/advisor/suggest`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  advisorApply: (
    tenantId: string,
    input: { sources: { name: string; url: string; type: SourceType }[]; keywords: string[] },
  ) =>
    req<{ addedSources: number; addedKeywords: number }>(`/tenants/${tenantId}/advisor/apply`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Belirli bir site için doğrulanmış RSS feed(ler)i + keyword'ler. */
  advisorSite: (tenantId: string, input: { site: string }) =>
    req<SiteAdvice>(`/tenants/${tenantId}/advisor/site`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
};