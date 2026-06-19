import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Tag, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { SearchBox } from "./SearchBox";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

const norm = (s: string) => s.toLocaleLowerCase("tr-TR");

export function KeywordsTab() {
  const [keywords, setKeywords] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [value, setValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setKeywords(await api.listKeywords());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const add = async () => {
    const v = value.trim();
    if (!v || adding) return;
    setAdding(true);
    try {
      setKeywords(await api.addKeyword(v));
      setValue("");
    } finally {
      setAdding(false);
    }
  };

  const remove = async (kw: string) => {
    setKeywords((p) => p.filter((k) => k !== kw)); // optimistik
    try {
      setKeywords(await api.removeKeyword(kw));
    } catch {
      setKeywords(await api.listKeywords());
    }
  };

  const clearAll = async () => {
    const snapshot = keywords;
    setClearing(true);
    setKeywords([]); // optimistik
    try {
      setKeywords(await api.clearKeywords());
    } catch {
      setKeywords(snapshot);
    } finally {
      setClearing(false);
    }
  };

  const shown = useMemo(() => {
    const f = norm(filter.trim());
    return [...keywords]
      .filter((k) => !f || norm(k).includes(f))
      .sort((a, b) => a.localeCompare(b, "tr"));
  }, [keywords, filter]);

  return (
   <>
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
        <Tag className="size-4 text-muted-foreground" />
        <h3 className="font-semibold">Anahtar Kelimeler</h3>
        <Badge variant="muted">{keywords.length}</Badge>
        <div className="ml-auto flex items-center gap-2">
          {keywords.length > 8 && (
            <SearchBox
              value={filter}
              onChange={setFilter}
              placeholder="Kelime ara…"
              className="w-44"
            />
          )}
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmClear(true)}
            disabled={keywords.length === 0 || clearing}
            title="Tüm anahtar kelimeleri sil"
          >
            {clearing ? <Loader2 className="animate-spin" /> : <Trash2 />} Tümünü Sil
          </Button>
        </div>
      </div>
      <CardContent className="space-y-4 py-5">
        <div className="flex gap-2">
          <Input
            placeholder="Yeni anahtar kelime (kısa/geniş — ör. çinko, hurda)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Button onClick={add} disabled={adding || !value.trim()}>
            {adding ? <Loader2 className="animate-spin" /> : <Plus />} Ekle
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Kelimeler KISA/GENİŞ olmalı (ör. "çinko" — "çinko oksit fiyatı" değil); uzun ifadeler
          haber başlıklarında nadiren eşleşir. Filtre bu kelimelere göre yapılır.
        </p>

        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : keywords.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Henüz anahtar kelime yok. Filtre uygulanmaz; tüm haberler alınır.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Eşleşen kelime yok.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {shown.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm text-primary"
              >
                {kw}
                <button
                  onClick={() => remove(kw)}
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

    <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tüm anahtar kelimeleri sil?</AlertDialogTitle>
          <AlertDialogDescription>
            {keywords.length} anahtar kelimenin tümü silinecek. Kelime kalmazsa çekimde filtre
            uygulanmaz (tüm haberler alınır). Bu işlem geri alınamaz.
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
   </>
  );
}
