import { useCallback, useState } from "react";
import type { SourceType } from "@/types";

interface PickableSource {
  name: string;
  url: string;
  type: SourceType;
}

export interface ApplyPayload {
  sources: PickableSource[];
  keywords: string[];
}

/**
 * AdvisorPanel ve SiteFinder'ın ortak "öneri seç → uygula" durumu.
 * İki panel de aynı Set tabanlı seçim + payload kurma mantığını paylaşıyordu;
 * tek kaynağa indirildi. Tüm fonksiyonlar referans-sabit (useCallback) —
 * memo'lu seçim bileşenleri gereksiz render olmaz.
 */
export function useSuggestionPicker() {
  const [pickedSources, setPickedSources] = useState<Set<string>>(new Set());
  const [pickedKeywords, setPickedKeywords] = useState<Set<string>>(new Set());

  const reset = useCallback((sourceUrls: string[], keywords: string[]) => {
    setPickedSources(new Set(sourceUrls));
    setPickedKeywords(new Set(keywords));
  }, []);

  const toggleSource = useCallback((url: string) => {
    setPickedSources((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }, []);

  const toggleKeyword = useCallback((kw: string) => {
    setPickedKeywords((prev) => {
      const next = new Set(prev);
      if (next.has(kw)) next.delete(kw);
      else next.add(kw);
      return next;
    });
  }, []);

  const buildPayload = useCallback(
    (sources: PickableSource[], keywords: string[]): ApplyPayload => ({
      sources: sources
        .filter((s) => pickedSources.has(s.url))
        .map((s) => ({ name: s.name, url: s.url, type: s.type })),
      keywords: keywords.filter((k) => pickedKeywords.has(k)),
    }),
    [pickedSources, pickedKeywords],
  );

  return {
    pickedSources,
    pickedKeywords,
    pickedCount: pickedSources.size + pickedKeywords.size,
    toggleSource,
    toggleKeyword,
    reset,
    buildPayload,
  };
}
