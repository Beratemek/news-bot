export type SourceType = "rss" | "html";

/** Tek firma yapılandırması (firma adı .env'ten; gerisi DB'den). */
export interface CompanyConfig {
  name: string;
  about: string | null;
  defaultKeywords: string[];
  fetchLimit?: number;
}

export interface Source {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  isActive: boolean;
  keywords: string[];
  createdAt: string;
}

/** Haber listesinde gösterilen kaynak özeti (join'den gelir). */
export interface NewsSource {
  id: string;
  name: string;
  url: string;
  type: SourceType;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string | null;
  url: string;
  publisher: string | null;
  publishedAt: string | null;
  /** Haberi tanımlayan anahtar kelimeler (küratörlü ⊕ içerik). */
  matchedKeywords: string[];
  createdAt: string;
  source?: NewsSource | null;
}

/** Sayfalı haber yanıtı. */
export interface NewsPage {
  items: NewsItem[];
  total: number;
  page: number;
  limit: number;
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
