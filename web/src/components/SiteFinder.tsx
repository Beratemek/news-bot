import { memo, useState } from "react";
import { Check, CircleAlert, Globe2, Loader2, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { SiteAdvice } from "@/types";
import { hostOf } from "@/lib/url";
import { useSuggestionPicker } from "@/hooks/useSuggestionPicker";
import { PickableKeywordChips, PickableSourceCard } from "@/components/common/SuggestionPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface Props {
  tenantId: string;
  onApplied: () => void;
}

/**
 * "Belirli bir site ekle" kutusu: kullanıcı site adı yazar (ör. Bloomberg),
 * AI o site için çalışan RSS feed(ler)i + keyword önerir; sistem her feed'i
 * gerçekten çekip doğrular (kaç haber dönüyor). Kullanıcı seçip uygular.
 */
export const SiteFinder = memo(function SiteFinder({ tenantId, onApplied }: Props) {
  const [site, setSite] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SiteAdvice | null>(null);
  const picker = useSuggestionPicker();

  const find = async () => {
    if (!site.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await api.advisorSite(tenantId, { site: site.trim() });
      setResult(data);
      // Varsayılan: yalnızca DOĞRULANMIŞ (çalışan) feed'ler seçili gelsin.
      picker.reset(
        data.sources.filter((s) => s.valid).map((s) => s.url),
        data.keywords,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Site bulunamadı.");
    } finally {
      setLoading(false);
    }
  };

  const apply = async () => {
    if (!result) return;
    setApplying(true);
    setError(null);
    try {
      await api.advisorApply(tenantId, picker.buildPayload(result.sources, result.keywords));
      setResult(null);
      setSite("");
      onApplied();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Uygulanamadı.");
    } finally {
      setApplying(false);
    }
  };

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
                {result.sources.map((s) => (
                  <PickableSourceCard
                    key={s.url}
                    name={s.name}
                    url={s.url}
                    urlLabel={hostOf(s.url)}
                    reason={s.reason}
                    picked={picker.pickedSources.has(s.url)}
                    disabled={!s.valid}
                    badge={
                      s.valid ? (
                        <Badge variant="success" className="gap-1">
                          <Check className="size-3" /> {s.itemCount} haber
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1">
                          <CircleAlert className="size-3" /> çekilemedi
                        </Badge>
                      )
                    }
                    onToggle={() => picker.toggleSource(s.url)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Bu site için feed bulunamadı.</p>
            )}

            {result.keywords.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Önerilen Anahtar Kelimeler</p>
                <PickableKeywordChips
                  keywords={result.keywords}
                  picked={picker.pickedKeywords}
                  onToggle={picker.toggleKeyword}
                />
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">{picker.pickedCount} öğe seçili</span>
              <Button size="sm" onClick={apply} disabled={applying || picker.pickedCount === 0}>
                {applying && <Loader2 className="animate-spin" />}
                Ekle
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
