import { useState } from "react";
import { api } from "@/lib/api";
import type { CompanyConfig } from "@/types";
import { AdvisorPanel } from "./AdvisorPanel";
import { SiteFinder } from "./SiteFinder";

export function AdvisorTab({
  company,
  onCompanyChange,
}: {
  company: CompanyConfig;
  onCompanyChange: (c: CompanyConfig) => void;
}) {
  const [msg, setMsg] = useState<string | null>(null);

  const applied = (added: { addedSources: number; addedKeywords: number }) => {
    setMsg(
      `Uygulandı: ${added.addedSources} kaynak, ${added.addedKeywords} anahtar kelime eklendi ` +
        `(Kaynaklar / Anahtar Kelimeler sekmelerinde görünür).`,
    );
  };

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          {msg}
        </div>
      )}

      <AdvisorPanel
        about={company.about ?? ""}
        onApplied={applied}
        onSaveAbout={async (about) => {
          const updated = await api.updateConfig({ about: about.trim() || null });
          onCompanyChange(updated);
        }}
      />

      <SiteFinder onApplied={applied} />
    </div>
  );
}
