export type SourceType = "rss" | "html";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  about?: string | null;
  defaultKeywords: string[];
  sourceCount?: number;
  createdAt: string;
}

export interface Source {
  id: string;
  tenantId: string;
  name: string;
  url: string;
  type: SourceType;
  isActive: boolean;
  keywords: string[];
  createdAt: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string | null;
  url: string;
  publishedAt: string | null;
  matchedKeywords: string[];
  createdAt: string;
}

export interface AdvisorSource {
  name: string;
  url: string;
  type: SourceType;
  reason: string;
}

export interface AdvisorSuggestion {
  summary: string;
  sources: AdvisorSource[];
  keywords: string[];
}

/** Belirli-site danışmanının doğrulanmış kaynağı. */
export interface AdvisorSiteSource extends AdvisorSource {
  valid: boolean;
  itemCount: number;
}

export interface SiteAdvice {
  summary: string;
  keywords: string[];
  sources: AdvisorSiteSource[];
}