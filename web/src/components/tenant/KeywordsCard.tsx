import { memo, useState } from "react";
import { Plus, Tag, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface Props {
  keywords: string[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}

/**
 * Anahtar kelime kartı. Taslak metin state'i (newKeyword) bu bileşende yaşar;
 * memo + sabit prop'lar sayesinde yazarken yalnızca bu kart render olur,
 * TenantDetail ve kardeş kartlar değil.
 */
export const KeywordsCard = memo(function KeywordsCard({ keywords, onAdd, onRemove }: Props) {
  const [newKeyword, setNewKeyword] = useState("");

  const add = () => {
    const v = newKeyword.trim();
    if (!v) return;
    setNewKeyword("");
    onAdd(v);
  };

  return (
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
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Button size="icon" onClick={add}>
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
                  onClick={() => onRemove(kw)}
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
  );
});
