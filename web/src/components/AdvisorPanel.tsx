import { memo, useEffect, useRef, useState } from "react";
import { Check, Loader2, Save, Sparkles, Wand2 } from "lucide-react";
import { api } from "@/lib/api";
import type { AdvisorSuggestion } from "@/types";
import { useSuggestionPicker } from "@/hooks/useSuggestionPicker";
import { PickableKeywordChips, PickableSourceCard } from "@/components/common/SuggestionPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  tenantId: string;
  about: string;
  onApplied: () => void;
}

export const AdvisorPanel = memo(function AdvisorPanel({
  tenantId,
  about: initialAbout,
  onApplied,
}: Props) {
  const [about, setAbout] = useState(initialAbout);
  const [savedAbout, setSavedAbout] = useState(initialAbout);
  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<AdvisorSuggestion | null>(null);
  const picker = useSuggestionPicker();

  const dirty = about !== savedAbout;

  // "Firma Hakkında" alanı içeriğe göre büyür. Ölçüm/yazma yalnızca render
  // sonrası bu effect'te yapılır (onChange içinde TEKRAR çağırmak her tuşta
  // çift forced-reflow yaratıyordu — kaldırıldı).
  const aboutRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = aboutRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [about]);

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
      picker.reset(
        data.sources.map((s) => s.url),
        data.keywords,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Öneri alınamadı.");
    } finally {
      setLoading(false);
    }
  };

  const apply = async () => {
    if (!suggestion) return;
    setApplying(true);
    setError(null);
    try {
      await api.advisorApply(tenantId, picker.buildPayload(suggestion.sources, suggestion.keywords));
      setSuggestion(null);
      onApplied();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Uygulanamadı.");
    } finally {
      setApplying(false);
    }
  };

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
            onChange={(e) => setAbout(e.target.value)}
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
                  {suggestion.sources.map((s) => (
                    <PickableSourceCard
                      key={s.url}
                      name={s.name}
                      url={s.url}
                      urlLabel={s.url}
                      reason={s.reason}
                      picked={picker.pickedSources.has(s.url)}
                      badge={
                        <Badge variant="muted" className="uppercase">
                          {s.type}
                        </Badge>
                      }
                      onToggle={() => picker.toggleSource(s.url)}
                    />
                  ))}
                </div>
              </div>
            )}

            {suggestion.keywords.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Önerilen Anahtar Kelimeler</p>
                <PickableKeywordChips
                  keywords={suggestion.keywords}
                  picked={picker.pickedKeywords}
                  onToggle={picker.toggleKeyword}
                />
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">{picker.pickedCount} öğe seçili</span>
              <Button size="sm" onClick={apply} disabled={applying || picker.pickedCount === 0}>
                {applying && <Loader2 className="animate-spin" />}
                Önerileri Uygula
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
