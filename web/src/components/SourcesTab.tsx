import { useEffect, useState } from "react";
import { Globe, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { Source, SourceType } from "@/types";
import { SearchBox } from "./SearchBox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { buttonVariants } from "@/components/ui/button";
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

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const norm = (s: string) => s.toLocaleLowerCase("tr-TR");

export function SourcesTab() {
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState<SourceType>("rss");
  const [adding, setAdding] = useState(false);

  const [edit, setEdit] = useState<Source | null>(null);
  const [eName, setEName] = useState("");
  const [eUrl, setEUrl] = useState("");
  const [eType, setEType] = useState<SourceType>("rss");
  const [saving, setSaving] = useState(false);

  // Silme onayı: tek kaynak ("one") ya da tümü ("all").
  const [confirm, setConfirm] = useState<{ type: "one"; src: Source } | { type: "all" } | null>(
    null,
  );
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setSources(await api.listSources());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const add = async () => {
    if (!name.trim() || !url.trim() || adding) return;
    setAdding(true);
    try {
      const created = await api.addSource({ name: name.trim(), url: url.trim(), type });
      setSources((p) => [created, ...p]);
      setName("");
      setUrl("");
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (s: Source, isActive: boolean) => {
    setSources((p) => p.map((x) => (x.id === s.id ? { ...x, isActive } : x)));
    try {
      await api.toggleSource(s.id, isActive);
    } catch {
      setSources((p) => p.map((x) => (x.id === s.id ? { ...x, isActive: !isActive } : x)));
    }
  };

  const remove = async (id: string) => {
    const snapshot = sources;
    setSources((p) => p.filter((x) => x.id !== id));
    try {
      await api.deleteSource(id);
    } catch {
      setSources(snapshot);
    }
  };

  const removeAll = async () => {
    const snapshot = sources;
    setClearing(true);
    setSources([]); // optimistik
    try {
      await api.deleteAllSources();
    } catch {
      setSources(snapshot);
    } finally {
      setClearing(false);
    }
  };

  const openEdit = (s: Source) => {
    setEdit(s);
    setEName(s.name);
    setEUrl(s.url);
    setEType(s.type);
  };

  const saveEdit = async () => {
    if (!edit || !eName.trim() || !eUrl.trim()) return;
    setSaving(true);
    try {
      const updated = await api.updateSource(edit.id, {
        name: eName.trim(),
        url: eUrl.trim(),
        type: eType,
      });
      setSources((p) => p.map((x) => (x.id === edit.id ? { ...x, ...updated } : x)));
      setEdit(null);
    } finally {
      setSaving(false);
    }
  };

  const fq = norm(filter.trim());
  const filtered = fq
    ? sources.filter(
        (s) =>
          norm(s.name).includes(fq) ||
          norm(s.url).includes(fq) ||
          (s.keywords ?? []).some((k) => norm(k).includes(fq)),
      )
    : sources;

  return (
    <div className="space-y-4">
      {/* Kaynak ekle (listeden ayrı) */}
      <Card className="gap-0 py-0">
        <div className="flex items-center gap-2 border-b border-border px-6 py-3">
          <Plus className="size-4 text-muted-foreground" />
          <h3 className="font-semibold">Kaynak Ekle</h3>
        </div>
        <CardContent className="py-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="Kaynak adı (ör. Hürriyet Ekonomi)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:flex-1"
            />
            <Input
              placeholder="https://site.com/rss"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              className="sm:flex-1"
            />
            <Select value={type} onValueChange={(v) => setType(v as SourceType)}>
              <SelectTrigger className="w-full sm:w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rss">RSS</SelectItem>
                <SelectItem value="html">HTML</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={add} disabled={adding}>
              {adding ? <Loader2 className="animate-spin" /> : <Plus />} Ekle
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Takip edilen siteler */}
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
          <h3 className="font-semibold">Takip Edilen Siteler</h3>
          <Badge variant="muted">{sources.length}</Badge>
          <SearchBox
            value={filter}
            onChange={setFilter}
            placeholder="Ad / URL / kelime ara…"
            className="ml-auto w-56"
          />
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirm({ type: "all" })}
            disabled={sources.length === 0 || clearing}
            title="Tüm siteleri sil"
          >
            {clearing ? <Loader2 className="animate-spin" /> : <Trash2 />} Tümünü Sil
          </Button>
        </div>
        <CardContent className="py-2">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : sources.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Henüz site yok. Yukarıdan ekle veya "Öneri Al" sekmesinden öneri al.
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Eşleşen site yok.</p>
          ) : (
            <ul className="-mx-2 divide-y divide-border">
              {filtered.map((s) => (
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
                  <Switch checked={s.isActive} onCheckedChange={(c) => toggle(s, c)} />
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
                    onClick={() => setConfirm({ type: "one", src: s })}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Düzenleme dialog'u */}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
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
            <Button variant="outline" onClick={() => setEdit(null)} disabled={saving}>
              İptal
            </Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Silme onayı (tek kaynak / tümü) */}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.type === "all" ? "Tüm siteleri sil?" : "Bu siteyi sil?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.type === "all"
                ? `${sources.length} takip edilen site ve bu sitelere ait arşivlenmiş haberler kalıcı olarak silinecek. Bu işlem geri alınamaz.`
                : confirm?.type === "one"
                  ? `"${confirm.src.name}" silinecek ve bu kaynağa ait arşivlenmiş haberler de kaldırılacak. Bu işlem geri alınamaz.`
                  : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>İptal</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => {
                if (confirm?.type === "all") void removeAll();
                else if (confirm?.type === "one") void remove(confirm.src.id);
              }}
            >
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
