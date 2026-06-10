import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Loader2, Save, Sparkles, Wand2 } from "lucide-react";
import { api } from "@/lib/api";
import type { AdvisorSuggestion } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Props {
  tenantId: string;
  about: string;
  onApplied: () => void;
}

export function AdvisorPanel({ tenantId, about: initialAbout, onApplied }: Props) {
  const [about, setAbout] = useState(initialAbout);
  const [savedAbout, setSavedAbout] = useState(initialAbout);
  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<AdvisorSuggestion | null>(null);
  const [pickedSources, setPickedSources] = useState<Set<string>>(new Set());
  const [pickedKeywords, setPickedKeywords] = useState<Set<string>>(new Set());

  const dirty = about !== savedAbout;

  // "Firma Hakkında" alanı içeriğe göre aşağı doğru otomatik büyür.
  const aboutRef = useRef<HTMLTextAreaElement>(null);
  const autoGrowAbout = () => {
    const el = aboutRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(autoGrowAbout, [about]);

  const saveAbout = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.updateTenant(tenantId, { about });
      setSavedAbout(about);
      onApplied();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  const suggest = async () => {
    if (!about.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.advisorSuggest(tenantId, { sector: about });
      setSuggestion(data);
      setPickedSources(new Set(data.sources.map((s) => s.url)));
      setPickedKeywords(new Set(data.keywords));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Öneri alınamadı.");
    } finally {
      setLoading(false);
    }
  };

  const apply = async () => {
    if (!suggestion) return;
    setApplying(true);
    try {
      const sources = suggestion.sources
        .filter((s) => pickedSources.has(s.url))
        .map((s) => ({ name: s.name, url: s.url, type: s.type }));
      const keywords = suggestion.keywords.filter((k) => pickedKeywords.has(k));
      await api.advisorApply(tenantId, { sources, keywords });
      setSuggestion(null);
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
      <div className="flex items-center gap-3 border-b border-border bg-gradient-to-r from-primary/8 to-transparent px-6 py-5">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
          <Sparkles className="size-5 text-primary" />
        </div>
        <div>
          <h3 className="font-semibold">Firma Hakkında &amp; AI Danışman</h3>
          <p className="text-sm text-muted-foreground">
            Firmayı tanımla ve kaydet; danışman bu bilgiye göre site ve anahtar kelime önersin.
          </p>
        </div>
      </div>

      <CardContent className="space-y-4 py-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Firma Hakkında</Label>
            {!dirty && savedAbout.trim() && (
              <span className="flex items-center gap-1 text-xs text-emerald-600">
                <Check className="size-3" /> Kaydedildi
              </span>
            )}
          </div>
          <Textarea
            ref={aboutRef}
            placeholder="Firmanı uzunca anlat: ne iş yapar, hangi ürün/hizmetler, hedef pazar, rakipler, ilgilendiği konular..."
            value={about}
            onChange={(e) => {
              setAbout(e.target.value);
              autoGrowAbout();
            }}
            className="min-h-44 max-h-[70vh] resize-none overflow-y-auto"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={saveAbout} disabled={saving || !dirty}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Kaydet
            </Button>
            <Button onClick={suggest} disabled={loading || !about.trim()}>
              {loading ? <Loader2 className="animate-spin" /> : <Wand2 />}
              {loading ? "Analiz ediliyor..." : "Öneri Al"}
            </Button>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {suggestion && (
          <div className="space-y-4 rounded-lg border border-border bg-muted/40 p-4">
            {suggestion.summary && (
              <p className="text-sm text-muted-foreground">{suggestion.summary}</p>
            )}

            {suggestion.sources.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Önerilen Kaynaklar</p>
                <div className="space-y-2">
                  {suggestion.sources.map((s) => {
                    const on = pickedSources.has(s.url);
                    return (
                      <button
                        key={s.url}
                        type="button"
                        onClick={() => toggle(pickedSources, s.url, setPickedSources)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                          on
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
                            <Badge variant="muted" className="uppercase">{s.type}</Badge>
                          </div>
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(s.url, "_blank");
                            }}
                            className="mt-0.5 flex items-center gap-1 truncate font-mono text-xs text-muted-foreground hover:text-primary"
                          >
                            <span className="truncate">{s.url}</span>
                            <ExternalLink className="size-3 shrink-0" />
                          </span>
                          {s.reason && (
                            <p className="mt-1 text-xs text-muted-foreground">{s.reason}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {suggestion.keywords.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Önerilen Anahtar Kelimeler</p>
                <div className="flex flex-wrap gap-2">
                  {suggestion.keywords.map((kw) => {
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
                Önerileri Uygula
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
