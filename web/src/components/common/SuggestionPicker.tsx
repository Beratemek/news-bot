import { memo, type ReactNode } from "react";
import { Check, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

interface SourceCardProps {
  name: string;
  url: string;
  /** Bağlantı metni — tam URL (AdvisorPanel) ya da sadece host (SiteFinder). */
  urlLabel: string;
  reason?: string;
  picked: boolean;
  disabled?: boolean;
  /** Sağdaki rozet (ör. tip / "12 haber" / "çekilemedi"). */
  badge: ReactNode;
  onToggle: () => void;
}

/** Seçilebilir kaynak kartı — AdvisorPanel ve SiteFinder ortak kullanır. */
export const PickableSourceCard = memo(function PickableSourceCard({
  name,
  url,
  urlLabel,
  reason,
  picked,
  disabled,
  badge,
  onToggle,
}: SourceCardProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
        disabled
          ? "cursor-not-allowed border-border bg-background opacity-60"
          : picked
            ? "border-primary/40 bg-primary/5"
            : "border-border bg-background hover:bg-accent",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
          picked ? "border-primary bg-primary text-primary-foreground" : "border-input",
        )}
      >
        {picked && <Check className="size-3" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{name}</span>
          {badge}
        </div>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="mt-0.5 flex items-center gap-1 truncate font-mono text-xs text-muted-foreground hover:text-primary"
        >
          <span className="truncate">{urlLabel}</span>
          <ExternalLink className="size-3 shrink-0" />
        </a>
        {reason && <p className="mt-1 text-xs text-muted-foreground">{reason}</p>}
      </div>
    </button>
  );
});

interface KeywordChipsProps {
  keywords: string[];
  picked: Set<string>;
  onToggle: (kw: string) => void;
}

/** Seçilebilir anahtar kelime çipleri — AdvisorPanel ve SiteFinder ortak kullanır. */
export const PickableKeywordChips = memo(function PickableKeywordChips({
  keywords,
  picked,
  onToggle,
}: KeywordChipsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {keywords.map((kw) => {
        const on = picked.has(kw);
        return (
          <button
            key={kw}
            type="button"
            onClick={() => onToggle(kw)}
            className={cn(
              "flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
              on
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {on && <Check className="size-3" />}
            {kw}
          </button>
        );
      })}
    </div>
  );
});
