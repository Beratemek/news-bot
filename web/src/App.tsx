import { useEffect, useMemo, useState } from "react";
import { Building2, Loader2, Plus, Radar, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { Tenant } from "@/types";
import { TenantDetail } from "@/components/TenantDetail";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function App() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const selected = useMemo(
    () => tenants.find((t) => t.id === selectedId) ?? null,
    [tenants, selectedId],
  );

  const loadTenants = async (keepSelection = true) => {
    setError(null);
    try {
      const data = await api.listTenants();
      setTenants(data);
      if (!keepSelection || !data.some((t) => t.id === selectedId)) {
        setSelectedId((prev) => (data.some((t) => t.id === prev) ? prev : null));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "API'ye ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTenants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createTenant = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await api.createTenant({ name: newName.trim() });
      setNewName("");
      setAddOpen(false);
      await loadTenants();
      setSelectedId(created.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Firma oluşturulamadı.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      {/* ───────── Sidebar ───────── */}
      <aside className="relative flex w-64 shrink-0 flex-col border-r border-border bg-card/30">
        <div className="glow-accent pointer-events-none absolute inset-x-0 top-0 h-44" />

        <div className="relative flex items-center gap-2.5 px-5 pb-4 pt-5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
            <Radar className="size-5" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">Haber Botu</div>
            <div className="text-[11px] text-muted-foreground">Sektörel Haber Platformu</div>
          </div>
        </div>

        <div className="relative flex items-center justify-between px-5 pb-2 pt-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Firmalar
          </span>
          <button
            onClick={() => setAddOpen(true)}
            title="Firma ekle"
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Plus className="size-4" />
          </button>
        </div>

        <nav className="relative flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <Skeleton className="size-8 rounded-md" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-2.5 w-16" />
                </div>
              </div>
            ))
          ) : tenants.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              Henüz firma yok.
            </p>
          ) : (
            tenants.map((t) => {
              const active = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-md transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                        : "bg-foreground/[0.06] text-muted-foreground group-hover:text-foreground",
                    )}
                  >
                    <Building2 className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{t.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {t.sourceCount ?? 0} kaynak · {t.defaultKeywords?.length ?? 0} kelime
                    </div>
                  </div>
                  {active && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                </button>
              );
            })
          )}
        </nav>

        <div className="relative space-y-3 border-t border-border px-5 py-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Tema
            </span>
            <ThemeToggle />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/60" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              Otomatik tarama aktif
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground/70">Rastgele 60–90 dk arayla</div>
          </div>
        </div>
      </aside>

      {/* ───────── Main ───────── */}
      <main className="relative min-w-0 flex-1 overflow-y-auto">
        {error && (
          <div className="mx-auto mt-6 max-w-3xl px-8">
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error} — API çalışıyor mu? (<code className="font-mono">npm run dev</code>, port 3020)
            </div>
          </div>
        )}

        {selected ? (
          <TenantDetail
            key={selected.id}
            tenant={selected}
            onBack={() => setSelectedId(null)}
            onDeleted={() => {
              setSelectedId(null);
              void loadTenants(false);
            }}
          />
        ) : (
          <Welcome count={tenants.length} loading={loading} onAdd={() => setAddOpen(true)} />
        )}
      </main>

      {/* Firma ekle dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni Firma</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            placeholder="Firma adı (ör. Demo Mermer)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createTenant()}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={creating}>
              İptal
            </Button>
            <Button onClick={createTenant} disabled={creating || !newName.trim()}>
              {creating ? <Loader2 className="animate-spin" /> : <Plus />} Oluştur
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Welcome({
  count,
  loading,
  onAdd,
}: {
  count: number;
  loading: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="relative flex min-h-full items-center justify-center px-8 py-16">
      <div className="glow-accent pointer-events-none absolute inset-x-0 top-0 h-72" />
      <div className="relative max-w-md text-center">
        <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-2xl border border-border bg-card shadow-xl">
          <Sparkles className="size-7 text-primary" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Sektörel Haber & Agent Platformu</h1>
        <p className="mx-auto mt-2.5 max-w-sm text-sm text-muted-foreground">
          Firma bazlı haber kaynaklarını ve anahtar kelimeleri yönet; AI Danışman senin için en
          iyi kaynakları bulsun, sistem otomatik tarasın.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button onClick={onAdd}>
            <Plus /> Firma Ekle
          </Button>
          {!loading && count > 0 && (
            <span className="text-sm text-muted-foreground">
              veya soldan bir firma seç ({count})
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
