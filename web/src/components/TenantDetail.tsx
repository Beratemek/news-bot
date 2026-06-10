import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2, Play, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { NewsItem, Source, SourceType } from "@/types";
import { AdvisorPanel } from "./AdvisorPanel";
import { SiteFinder } from "./SiteFinder";
import { SourcesCard } from "./tenant/SourcesCard";
import { KeywordsCard } from "./tenant/KeywordsCard";
import { NewsCard } from "./tenant/NewsCard";
import { Button } from "@/components/ui/button";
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

/** Sayfa başına gösterilen haber adedi (backend default limit ile aynı). */
const PAGE_SIZE = 10;

interface Props {
  tenant: { id: string; name: string; slug: string; about?: string | null };
  onBack: () => void;
  onDeleted: () => void;
}

export function TenantDetail({ tenant, onBack, onDeleted }: Props) {
  const tenantId = tenant.id;

  const [keywords, setKeywords] = useState<string[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsTotal, setNewsTotal] = useState(0);
  const [newsPage, setNewsPage] = useState(1);
  const [newsLoading, setNewsLoading] = useState(false);
  const [loading, setLoading] = useState(true); // yalnızca ilk yükleme
  const [scraping, setScraping] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(newsTotal / PAGE_SIZE));

  // --- Veri yükleme ---
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [t, s, n] = await Promise.all([
        api.getTenant(tenantId),
        api.listSources(tenantId),
        api.listNews(tenantId, { page: 1, limit: PAGE_SIZE }),
      ]);
      setKeywords(t.defaultKeywords ?? []);
      setSources(s);
      setNews(n.items);
      setNewsTotal(n.total);
      setNewsPage(1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Veriler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Kaynak + keyword'leri tazeler (danışman/site uygula, hata sonrası).
  // Haber sayfasına dokunmaz — kullanıcı bulunduğu sayfada kalır.
  const refetchConfig = useCallback(async () => {
    const [t, s] = await Promise.all([api.getTenant(tenantId), api.listSources(tenantId)]);
    setKeywords(t.defaultKeywords ?? []);
    setSources(s);
  }, [tenantId]);

  const loadNews = useCallback(
    async (page: number) => {
      setNewsLoading(true);
      try {
        const r = await api.listNews(tenantId, { page, limit: PAGE_SIZE });
        setNews(r.items);
        setNewsTotal(r.total);
        setNewsPage(page);
      } finally {
        setNewsLoading(false);
      }
    },
    [tenantId],
  );

  const goToPage = useCallback(
    (p: number) => {
      const clamped = Math.min(Math.max(p, 1), totalPages);
      if (clamped !== newsPage && !newsLoading) void loadNews(clamped);
    },
    [totalPages, newsPage, newsLoading, loadNews],
  );

  // --- Anahtar kelimeler ---
  const addKeyword = useCallback(
    async (v: string) => {
      try {
        setKeywords(await api.addKeyword(tenantId, v));
      } catch {
        setMessage("Anahtar kelime eklenemedi.");
      }
    },
    [tenantId],
  );

  const removeKeyword = useCallback(
    async (v: string) => {
      setKeywords((prev) => prev.filter((k) => k !== v)); // optimistik
      try {
        setKeywords(await api.removeKeyword(tenantId, v));
      } catch {
        setMessage("Anahtar kelime silinemedi.");
        void refetchConfig();
      }
    },
    [tenantId, refetchConfig],
  );

  // --- Kaynaklar ---
  const addSource = useCallback(
    async (input: { name: string; url: string; type: SourceType }) => {
      try {
        const created = await api.addSource(tenantId, input);
        setSources((prev) => [created, ...prev]);
      } catch (e) {
        setMessage("Kaynak eklenemedi.");
        throw e; // SourcesCard girdileri temizlemesin
      }
    },
    [tenantId],
  );

  const updateSource = useCallback(
    async (id: string, input: { name: string; url: string; type: SourceType }) => {
      try {
        const updated = await api.updateSource(id, input);
        setSources((prev) => prev.map((x) => (x.id === id ? { ...x, ...updated } : x)));
      } catch (e) {
        setMessage("Kaynak güncellenemedi.");
        throw e; // dialog açık kalsın
      }
    },
    [],
  );

  const toggleSource = useCallback(async (s: Source, isActive: boolean) => {
    setSources((prev) => prev.map((x) => (x.id === s.id ? { ...x, isActive } : x))); // optimistik
    try {
      await api.toggleSource(s.id, isActive);
    } catch {
      setSources((prev) => prev.map((x) => (x.id === s.id ? { ...x, isActive: !isActive } : x)));
      setMessage("Kaynak durumu değiştirilemedi.");
    }
  }, []);

  const removeSource = useCallback(
    async (id: string) => {
      setSources((prev) => prev.filter((x) => x.id !== id)); // optimistik
      try {
        await api.deleteSource(id);
      } catch {
        setMessage("Kaynak silinemedi.");
        void refetchConfig();
      }
    },
    [refetchConfig],
  );

  // --- Tarama / silme ---
  const scrapeNow = useCallback(async () => {
    setScraping(true);
    setMessage(null);
    try {
      const r = await api.scrapeNow(tenantId);
      setMessage(`Tarama bitti: ${r.inserted} yeni haber (${r.sources} kaynak).`);
      if (r.inserted > 0) await loadNews(1); // yalnızca yeni haber varsa 1. sayfayı tazele
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Tarama başarısız.");
    } finally {
      setScraping(false);
    }
  }, [tenantId, loadNews]);

  const deleteFirm = useCallback(async () => {
    setDeleting(true);
    try {
      await api.deleteTenant(tenantId);
      setDeleteOpen(false);
      onDeleted();
    } catch {
      setMessage("Firma silinemedi.");
    } finally {
      setDeleting(false);
    }
  }, [tenantId, onDeleted]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft /> Geri
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{tenant.name}</h1>
            <p className="text-sm text-muted-foreground">/{tenant.slug}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Firmayı Sil
          </Button>
          <Button onClick={scrapeNow} disabled={scraping}>
            {scraping ? <Loader2 className="animate-spin" /> : <Play />}
            Şimdi Tara
          </Button>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          {message}
        </div>
      )}

      <AdvisorPanel tenantId={tenantId} about={tenant.about ?? ""} onApplied={refetchConfig} />

      <SiteFinder tenantId={tenantId} onApplied={refetchConfig} />

      <div className="grid gap-6 lg:grid-cols-2">
        <SourcesCard
          sources={sources}
          loading={loading}
          onAdd={addSource}
          onToggle={toggleSource}
          onRemove={removeSource}
          onUpdate={updateSource}
        />
        <KeywordsCard keywords={keywords} onAdd={addKeyword} onRemove={removeKeyword} />
      </div>

      <NewsCard
        news={news}
        total={newsTotal}
        page={newsPage}
        totalPages={totalPages}
        loading={newsLoading}
        onPageChange={goToPage}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Firmayı sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{tenant.name}</strong> firmasını silmek üzeresin. Tüm kaynakları, anahtar
              kelimeleri ve arşivlenen haberleri kalıcı olarak silinir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>İptal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void deleteFirm();
              }}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />} Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
