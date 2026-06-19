import { useEffect, useState } from "react";
import { Loader2, Newspaper, Radar, Rss, Sparkles, Tag } from "lucide-react";
import { api } from "@/lib/api";
import type { CompanyConfig } from "@/types";
import { NewsTab } from "@/components/NewsTab";
import { SourcesTab } from "@/components/SourcesTab";
import { KeywordsTab } from "@/components/KeywordsTab";
import { AdvisorTab } from "@/components/AdvisorTab";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

type TabId = "haberler" | "kaynaklar" | "keywords" | "danisman";

const TABS: { id: TabId; label: string; icon: typeof Newspaper }[] = [
  { id: "haberler", label: "Haberler", icon: Newspaper },
  { id: "kaynaklar", label: "Kaynaklar", icon: Rss },
  { id: "keywords", label: "Anahtar Kelimeler", icon: Tag },
  { id: "danisman", label: "Öneri Al", icon: Sparkles },
];

export function App() {
  const [company, setCompany] = useState<CompanyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("haberler");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cfg = await api.getConfig();
        if (active) setCompany(cfg);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "API'ye ulaşılamadı.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* ───────── Üst bar ───────── */}
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
            <Radar className="size-5" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">
              {company?.name ?? "Haber Botu"}
            </div>
            <div className="text-[11px] text-muted-foreground">Sektörel Haber Platformu</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
            </span>
            Otomatik tarama aktif
          </span>
          <ThemeToggle />
        </div>
      </header>

      {/* ───────── Sekmeler ───────── */}
      <nav className="flex gap-1 border-b border-border px-4">
        {TABS.map((t) => {
          const active = t.id === tab;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* ───────── İçerik ───────── */}
      <main className="relative flex-1 overflow-y-auto px-6 py-6">
        {error && (
          <div className="mx-auto mb-6 max-w-5xl">
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error} — API çalışıyor mu? (<code className="font-mono">npm run dev</code>, port 3020)
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : company ? (
          <div className="mx-auto max-w-5xl">
            {tab === "haberler" && <NewsTab />}
            {tab === "kaynaklar" && <SourcesTab />}
            {tab === "keywords" && <KeywordsTab />}
            {tab === "danisman" && (
              <AdvisorTab company={company} onCompanyChange={setCompany} />
            )}
          </div>
        ) : (
          !error && (
            <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
              Firma yapılandırması okunamadı.
            </div>
          )
        )}
      </main>
    </div>
  );
}
