import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** İçine arama ikonu (ve opsiyonel yükleniyor spinner'ı) gömülü input. */
export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
  busy,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
  busy?: boolean;
}) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 pl-8 pr-8"
      />
      {busy && (
        <Loader2 className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}
    </div>
  );
}
