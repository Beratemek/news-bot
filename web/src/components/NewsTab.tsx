import { useEffect, useState } from "react";
import { Loader2, Play, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { NewsItem } from "@/types";
import { SearchBox } from "./SearchBox";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PAGE = 20;

export function NewsTab() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [scraping, setScraping] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = async (q: string, lim: number) => {
    const page = await api.listNews({ q: q.trim() || undefined, limit: lim });
    setNews(page.items);
    setTotal(page.total);
  };

  // Dinamik arama: yazdıkça (debounce) başlık/özet/kaynak içinde arar.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        await load(query, PAGE);
        if (!cancelled) setLimit(PAGE);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const loadMore = async () => {
    const next = limit + PAGE;
    setLimit(next);
    await load(query, next);
  };

  const clearAll = async () => {
    setClearing(true);
    setMsg(null);
    try {
      await api.deleteAllNews();
      setNews([]);
      setTotal(0);
      setMsg("Tüm haberler silindi.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Silme başarısız.");
    } finally {
      setClearing(false);
    }
  };

  const scrape = async () => {
    setScraping(true);
    setMsg(null);
    try {
      const r = await api.scrapeNow();
      setMsg(`Tarama bitti: ${r.inserted} yeni haber (${r.sources} kaynak, eşleşen tüm haberler).`);
      await load(query, limit);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Tarama başarısız.");
    } finally {
      setScraping(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={query}
          onChange={setQuery}
          busy={loading}
          placeholder="Başlık, özet veya kaynak ara…"
          className="min-w-64 flex-1"
        />
        <Button onClick={scrape} disabled={scraping}>
          {scraping ? <Loader2 className="animate-spin" /> : <Play />} Haber Çek
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          {msg}
        </div>
      )}

      <Card className="gap-0 py-0">
        <div className="flex items-center justify-between border-b border-border px-6 py-3">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">Haberler</h3>
            <Badge variant="muted">{total}</Badge>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {news.length} / {total} gösteriliyor
            </span>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setConfirmClear(true)}
              disabled={total === 0 || clearing}
              title="Tüm haberleri sil"
            >
              {clearing ? <Loader2 className="animate-spin" /> : <Trash2 />} Tüm Haberleri Sil
            </Button>
          </div>
        </div>
        <CardContent className="py-2">
          {loading && news.length === 0 ? (
            <div className="flex justify-center py-8">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : news.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {query.trim() ? "Eşleşen haber yok." : 'Henüz haber yok. "Haber Çek" deneyin.'}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {news.map((n) => (
                  <li key={n.id} className="py-3">
                    <a
                      href={n.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium hover:text-primary"
                    >
                      {n.title}
                    </a>
                    {n.summary && (
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{n.summary}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {(n.publisher || n.source?.name) && (
                        <span className="text-xs font-medium text-muted-foreground">
                          {n.publisher || n.source?.name}
                        </span>
                      )}
                      {n.publishedAt && (
                        <span className="text-xs text-muted-foreground">
                          · {new Date(n.publishedAt).toLocaleString("tr-TR")}
                        </span>
                      )}
                      {(n.matchedKeywords ?? []).slice(0, 8).map((k) => (
                        <Badge key={k} variant="success" className="text-xs px-2.5 py-1">
                          {k}
                        </Badge>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
              {news.length < total && (
                <div className="flex justify-center py-3">
                  <Button size="sm" variant="outline" onClick={loadMore}>
                    Daha fazla ({news.length}/{total})
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tüm haberleri sil?</AlertDialogTitle>
            <AlertDialogDescription>
              Arşivdeki {total} haberin tümü kalıcı olarak silinecek. Kaynaklar ve anahtar
              kelimeler korunur. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>İptal</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => void clearAll()}
            >
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
