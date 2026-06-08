import { useState } from "react";
import { Check, CircleAlert, ExternalLink, Globe2, Loader2, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { SiteAdvice } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * "Belirli bir site ekle" kutusu: kullanıcı site adı yazar (ör. Bloomberg),
 * AI o site için çalışan RSS feed(ler)i + keyword önerir; sistem her feed'i
 * gerçekten çekip doğrular (kaç haber dönüyor). Kullanıcı seçip uygular.
 */
export function SiteFinder({ tenantId, onApplied }: { tenantId: string; onApplied: () => void }) {
  const [site, setSite] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SiteAdvice | null>(null);
  const [pickedSources, setPickedSources] = useState<Set<string>>(new Set());
  const [pickedKeywords, setPickedKeywords] = useState<Set<string>>(new Set());

  const find = async () => {
    if (!site.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await api.advisorSite(tenantId, { site: site.trim() });
      setResult(data);
      // Varsayılan: yalnızca DOĞRULANMIŞ (çalışan) feed'ler seçili gelsin.
      setPickedSources(new Set(data.sources.filter((s) => s.valid).map((s) => s.url)));
      setPickedKeywords(new Set(data.keywords));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Site bulunamadı.");
    } finally {
      setLoading(false);
    }
  };

  const apply = async () => {
    if (!result) return;
    setApplying(true);
    try {
      const sources = result.sources
        .filter((s) => pickedSources.has(s.url))
        .map((s) => ({ name: s.name, url: s.url, type: s.type }));
      const keywords = result.keywords.filter((k) => pickedKeywords.has(k));
      await api.advisorApply(tenantId, { sources, keywords });
      setResult(null);
      setSite("");
      onApplied();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Uygulanamadı.");
    } finally {
      setApplying(false);
    }
  };

  const toggle = (set: Set<string>, key: string, update: (s: Set<string>) => void) => {
    const next = new Set(set);
    next.has(key) ? next.delete(key) : next.add(key);
    update(next);
  };

  const pickedCount = pickedSources.size + pickedKeywords.size;

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center gap-3 border-b border-border px-6 py-5">
        <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
          <Globe2 className="size-5 text-muted-foreground" />
        </div>
        <div>
          <h3 className="font-semibold">Belirli Bir Site Ekle</h3>
          <p className="text-sm text-muted-foreground">
            Site adını yaz (ör. Bloomberg); AI çalışan feed'ini bulup doğrular, ekle.
          </p>
        </div>
      </div>

      <CardContent className="space-y-4 py-6">
        <div className="flex gap-2">
          <Input
            placeholder="Site adı veya adresi — ör. Bloomberg, bloomberght.com"
            value={site}
            onChange={(e) => setSite(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && find()}
          />
          <Button onClick={find} disabled={loading || !site.trim()}>
            {loading ? <Loader2 className="animate-spin" /> : <Search />}
            {loading ? "Aranıyor..." : "Bul"}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {result && (
          <div className="space-y-4 rounded-lg border border-border bg-muted/40 p-4">
            {result.summary && <p className="text-sm text-muted-foreground">{result.summary}</p>}

            {result.sources.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Bulunan Feed(ler)</p>
                {result.sources.map((s) => {
                  const on = pickedSources.has(s.url);
                  return (
                    <button
                      key={s.url}
                      type="button"
                      disabled={!s.valid}
                      onClick={() => toggle(pickedSources, s.url, setPickedSources)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                        !s.valid
                          ? "cursor-not-allowed border-border bg-background opacity-60"
                          : on
                            ? "border-primary/40 bg-primary/5"
                            : "border-border bg-background hover:bg-accent",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                          on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                        )}
                      >
                        {on && <Check className="size-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{s.name}</span>
                          {s.valid ? (
                            <Badge variant="success" className="gap-1">
                              <Check className="size-3" /> {s.itemCount} haber
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <CircleAlert className="size-3" /> çekilemedi
                            </Badge>
                          )}
                        </div>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-0.5 flex items-center gap-1 truncate font-mono text-xs text-muted-foreground hover:text-primary"
                        >
                          <span className="truncate">{hostOf(s.url)}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                        {s.reason && <p className="mt-1 text-xs text-muted-foreground">{s.reason}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Bu site için feed bulunamadı.</p>
            )}

            {result.keywords.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Önerilen Anahtar Kelimeler</p>
                <div className="flex flex-wrap gap-2">
                  {result.keywords.map((kw) => {
                    const on = pickedKeywords.has(kw);
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => toggle(pickedKeywords, kw, setPickedKeywords)}
                        className={cn(
                          "flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
                          on
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border text-muted-foreground hover:bg-accent",
                        )}
                      >
                        {on && <Check className="size-3" />}
                        {kw}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">{pickedCount} öğe seçili</span>
              <Button size="sm" onClick={apply} disabled={applying || pickedCount === 0}>
                {applying && <Loader2 className="animate-spin" />}
                Ekle
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
