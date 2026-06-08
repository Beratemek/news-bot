import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Globe,
  Loader2,
  Newspaper,
  Pencil,
  Play,
  Plus,
  Rss,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { NewsItem, Source, SourceType, Tenant } from "@/types";
import { AdvisorPanel } from "./AdvisorPanel";
import { SiteFinder } from "./SiteFinder";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

interface Props {
  tenant: Tenant;
  onBack: () => void;
  onDeleted: () => void;
}

export function TenantDetail({ tenant, onBack, onDeleted }: Props) {
  const [keywords, setKeywords] = useState<string[]>(tenant.defaultKeywords ?? []);
  const [sources, setSources] = useState<Source[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true); // yalnızca ilk yüklemede spinner
  const [scraping, setScraping] = useState(false);
  const [newKeyword, setNewKeyword] = useState("");
  const [srcName, setSrcName] = useState("");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcType, setSrcType] = useState<SourceType>("rss");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Kaynak düzenleme dialog'u
  const [editSource, setEditSource] = useState<Source | null>(null);
  const [eName, setEName] = useState("");
  const [eUrl, setEUrl] = useState("");
  const [eType, setEType] = useState<SourceType>("rss");
  const [saving, setSaving] = useState(false);

  // Firma silme onayı
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /**
   * Verileri yeniden çeker. showSpinner yalnızca ilk yüklemede true —
   * sonraki tazelemeler (tarama, danışman uygula) listeyi yerinde günceller,
   * tüm ekranı spinner'a çevirmez.
   */
  const reload = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [t, s, n] = await Promise.all([
        api.getTenant(tenant.id),
        api.listSources(tenant.id),
        api.listNews(tenant.id),
      ]);
      setKeywords(t.defaultKeywords ?? []);
      setSources(s);
      setNews(n);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    void reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.id]);

  // --- Anahtar kelimeler (zaten yerinde güncelleniyor) ---
  const addKeyword = async () => {
    const v = newKeyword.trim();
    if (!v) return;
    setNewKeyword("");
    setKeywords(await api.addKeyword(tenant.id, v));
  };
  const removeKeyword = async (v: string) => {
    setKeywords((prev) => prev.filter((k) => k !== v)); // optimistik
    try {
      setKeywords(await api.removeKeyword(tenant.id, v));
    } catch {
      void reload();
    }
  };

  // --- Kaynaklar: optimistik, tam-reload YOK ---
  const addSource = async () => {
    if (!srcName.trim() || !srcUrl.trim() || adding) return;
    setAdding(true);
    try {
      const created = await api.addSource(tenant.id, {
        name: srcName.trim(),
        url: srcUrl.trim(),
        type: srcType,
      });
      setSources((prev) => [created, ...prev]);
      setSrcName("");
      setSrcUrl("");
    } finally {
      setAdding(false);
    }
  };

  const toggleSource = async (s: Source, isActive: boolean) => {
    // Anında yerinde güncelle (sıra değişmez, reload yok).
    setSources((prev) => prev.map((x) => (x.id === s.id ? { ...x, isActive } : x)));
    try {
      await api.toggleSource(s.id, isActive);
    } catch {
      setSources((prev) => prev.map((x) => (x.id === s.id ? { ...x, isActive: !isActive } : x)));
    }
  };

  const removeSource = async (id: string) => {
    const snapshot = sources;
    setSources((prev) => prev.filter((x) => x.id !== id)); // optimistik kaldır
    try {
      await api.deleteSource(id);
    } catch {
      setSources(snapshot); // hata olursa geri al
    }
  };

  const openEdit = (s: Source) => {
    setEditSource(s);
    setEName(s.name);
    setEUrl(s.url);
    setEType(s.type);
  };

  const saveEdit = async () => {
    if (!editSource || !eName.trim() || !eUrl.trim()) return;
    setSaving(true);
    try {
      const updated = await api.updateSource(editSource.id, {
        name: eName.trim(),
        url: eUrl.trim(),
        type: eType,
      });
      setSources((prev) => prev.map((x) => (x.id === editSource.id ? { ...x, ...updated } : x)));
      setEditSource(null);
    } finally {
      setSaving(false);
    }
  };

  const scrapeNow = async () => {
    setScraping(true);
    setMsg(null);
    try {
      const r = await api.scrapeNow(tenant.id);
      setMsg(`Tarama bitti: ${r.inserted} yeni haber (${r.sources} kaynak).`);
      await reload(); // spinner yok, haberleri yerinde tazele
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Tarama başarısız.");
    } finally {
      setScraping(false);
    }
  };

  const deleteFirm = async () => {
    setDeleting(true);
    try {
      await api.deleteTenant(tenant.id);
      setDeleteOpen(false);
      onDeleted();
    } finally {
      setDeleting(false);
    }
  };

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

      {msg && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          {msg}
        </div>
      )}

      <AdvisorPanel tenantId={tenant.id} about={tenant.about ?? ""} onApplied={() => reload()} />

      <SiteFinder tenantId={tenant.id} onApplied={() => reload()} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Kaynaklar */}
        <Card className="gap-0 py-0">
          <div className="flex items-center gap-2 border-b border-border px-6 py-4">
            <Rss className="size-4 text-muted-foreground" />
            <h3 className="font-semibold">Takip Edilen Siteler</h3>
            <Badge variant="muted">{sources.length}</Badge>
          </div>
          <CardContent className="space-y-4 py-5">
            <div className="space-y-2">
              <Input
                placeholder="Kaynak adı (ör. Hürriyet Ekonomi)"
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
              />
              <div className="flex gap-2">
                <Input
                  placeholder="https://site.com/rss"
                  value={srcUrl}
                  onChange={(e) => setSrcUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addSource()}
                />
                <Select value={srcType} onValueChange={(v) => setSrcType(v as SourceType)}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rss">RSS</SelectItem>
                    <SelectItem value="html">HTML</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="icon" onClick={addSource} disabled={adding}>
                  {adding ? <Loader2 className="animate-spin" /> : <Plus />}
                </Button>
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : sources.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Henüz site yok. AI Danışman'dan öneri alabilirsin.
              </p>
            ) : (
              <ul className="-mx-2 divide-y divide-border">
                {sources.map((s) => (
                  <li
                    key={s.id}
                    className="group flex items-center gap-2 rounded-md px-2 py-2.5 hover:bg-accent/50"
                  >
                    <Globe className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{s.name}</span>
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] uppercase">
                          {s.type}
                        </Badge>
                      </div>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        title={s.url}
                        className="block truncate text-xs text-muted-foreground hover:text-primary"
                      >
                        {hostOf(s.url)}
                      </a>
                    </div>
                    <Switch
                      checked={s.isActive}
                      onCheckedChange={(c) => toggleSource(s, c)}
                      title={s.isActive ? "Aktif — kapatmak için tıkla" : "Pasif — açmak için tıkla"}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-primary"
                      title="Düzenle"
                      onClick={() => openEdit(s)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
                      title="Sil"
                      onClick={() => removeSource(s.id)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Keyword'ler */}
        <Card className="gap-0 py-0">
          <div className="flex items-center gap-2 border-b border-border px-6 py-4">
            <Tag className="size-4 text-muted-foreground" />
            <h3 className="font-semibold">Anahtar Kelimeler</h3>
            <Badge variant="muted">{keywords.length}</Badge>
          </div>
          <CardContent className="space-y-4 py-5">
            <div className="flex gap-2">
              <Input
                placeholder="Yeni anahtar kelime"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addKeyword()}
              />
              <Button size="icon" onClick={addKeyword}>
                <Plus />
              </Button>
            </div>
            {keywords.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Henüz anahtar kelime yok.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pr-1 pl-3 text-sm text-primary"
                  >
                    {kw}
                    <button
                      onClick={() => removeKeyword(kw)}
                      className="flex size-5 items-center justify-center rounded-full hover:bg-primary/20"
                      title="Sil"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Haberler */}
      <Card className="gap-0 py-0">
        <div className="flex items-center gap-2 border-b border-border px-6 py-4">
          <Newspaper className="size-4 text-muted-foreground" />
          <h3 className="font-semibold">Son Haberler</h3>
          <Badge variant="muted">{news.length}</Badge>
        </div>
        <CardContent className="py-2">
          {news.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Henüz haber yok. Kaynak ekleyip "Şimdi Tara" deneyin.
            </p>
          ) : (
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
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {n.publishedAt && (
                      <span className="text-xs text-muted-foreground">
                        {new Date(n.publishedAt).toLocaleString("tr-TR")}
                      </span>
                    )}
                    {n.matchedKeywords.map((k) => (
                      <Badge key={k} variant="success" className="text-[10px]">
                        {k}
                      </Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Kaynak düzenleme dialog'u */}
      <Dialog open={!!editSource} onOpenChange={(o) => !o && setEditSource(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kaynağı Düzenle</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Kaynak Adı</Label>
              <Input value={eName} onChange={(e) => setEName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>URL</Label>
              <Input value={eUrl} onChange={(e) => setEUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Tip</Label>
              <Select value={eType} onValueChange={(v) => setEType(v as SourceType)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rss">RSS Feed</SelectItem>
                  <SelectItem value="html">HTML Sayfa</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditSource(null)} disabled={saving}>
              İptal
            </Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Firma silme onayı */}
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
