import { memo } from "react";
import { ChevronLeft, ChevronRight, Loader2, Newspaper } from "lucide-react";
import type { NewsItem } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Haber satırları ayrı + memo'lu: yalnızca `items` referansı değişince
 * (yeni sayfa geldiğinde) render olur; parent'taki başka state değişimleri
 * bu listeyi yeniden çizmez.
 */
const NewsRows = memo(function NewsRows({ items }: { items: NewsItem[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((n) => (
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
  );
});

interface Props {
  news: NewsItem[];
  total: number;
  page: number;
  totalPages: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}

/** Sayfalı haber kartı: başlıkta "gösterilen / toplam", altta sayfa gezinme. */
export const NewsCard = memo(function NewsCard({
  news,
  total,
  page,
  totalPages,
  loading,
  onPageChange,
}: Props) {
  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center gap-2 border-b border-border px-6 py-4">
        <Newspaper className="size-4 text-muted-foreground" />
        <h3 className="font-semibold">Son Haberler</h3>
        {/* Gösterilen / DB'deki toplam — ör. "10 / 235" */}
        <Badge variant="muted">
          {news.length} / {total}
        </Badge>
        {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
      </div>
      <CardContent className={`py-2 ${loading ? "opacity-60" : ""}`}>
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Henüz haber yok. Kaynak ekleyip "Şimdi Tara" deneyin.
          </p>
        ) : (
          <NewsRows items={news} />
        )}
      </CardContent>
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-6 py-3">
          <span className="text-xs text-muted-foreground">
            Sayfa {page} / {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1 || loading}
            >
              <ChevronLeft /> Önceki
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages || loading}
            >
              Sonraki <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
});
