import { memo, useState } from "react";
import { Globe, Loader2, Pencil, Plus, Rss, Trash2 } from "lucide-react";
import type { Source, SourceType } from "@/types";
import { hostOf } from "@/lib/url";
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

interface Props {
  sources: Source[];
  loading: boolean;
  onAdd: (input: { name: string; url: string; type: SourceType }) => Promise<void>;
  onToggle: (source: Source, isActive: boolean) => void;
  onRemove: (id: string) => void;
  onUpdate: (id: string, input: { name: string; url: string; type: SourceType }) => Promise<void>;
}

/**
 * Takip edilen siteler kartı + düzenleme dialog'u. Ekleme/düzenleme taslak
 * state'i bu bileşende; memo + sabit prop'larla yazarken yalnızca bu kart
 * render olur. Liste verisi (sources) ve kalıcı işlemler parent'ta.
 */
export const SourcesCard = memo(function SourcesCard({
  sources,
  loading,
  onAdd,
  onToggle,
  onRemove,
  onUpdate,
}: Props) {
  const [srcName, setSrcName] = useState("");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcType, setSrcType] = useState<SourceType>("rss");
  const [adding, setAdding] = useState(false);

  // Düzenleme dialog'u
  const [editSource, setEditSource] = useState<Source | null>(null);
  const [eName, setEName] = useState("");
  const [eUrl, setEUrl] = useState("");
  const [eType, setEType] = useState<SourceType>("rss");
  const [saving, setSaving] = useState(false);

  const add = async () => {
    if (!srcName.trim() || !srcUrl.trim() || adding) return;
    setAdding(true);
    try {
      await onAdd({ name: srcName.trim(), url: srcUrl.trim(), type: srcType });
      setSrcName("");
      setSrcUrl("");
    } catch {
      // Parent hata mesajını gösterdi; girdiler korunur (kullanıcı tekrar denesin).
    } finally {
      setAdding(false);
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
      await onUpdate(editSource.id, { name: eName.trim(), url: eUrl.trim(), type: eType });
      setEditSource(null);
    } catch {
      // Parent hata mesajını gösterdi; dialog açık kalsın ki kullanıcı tekrar denesin.
    } finally {
      setSaving(false);
    }
  };

  return (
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
              onKeyDown={(e) => e.key === "Enter" && add()}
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
            <Button size="icon" onClick={add} disabled={adding}>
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
                  onCheckedChange={(c) => onToggle(s, c)}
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
                  onClick={() => onRemove(s.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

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
    </Card>
  );
});
