"use client";

import { useState, useCallback } from "react";
import { ChevronDown, ChevronUp, History, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Timestamp } from "@/components/shared/Timestamp";

interface CursorHistorySource {
  collection:
    | "jobs"
    | "site_visit_bookings"
    | "commission_records"
    | "offline_verifications"
    | "products"
    | "promoters"
    | "installers"
    | "audit_logs";
  label: string;
}

interface CursorHistoryDrawerProps {
  title: string;
  sources: CursorHistorySource[];
  allowStateFilter?: boolean;
}

export function CursorHistoryDrawer({
  title,
  sources,
  allowStateFilter = true,
}: CursorHistoryDrawerProps) {
  const [open, setOpen] = useState(false);
  const [activeCollection, setActiveCollection] = useState(sources[0].collection);
  const [items, setItems] = useState<any[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stateFilter, setStateFilter] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const loadPage = useCallback(
    async (opts: { col?: string; cursor?: string | null; append?: boolean; st?: string; q?: string }) => {
      const targetCol = opts.col || activeCollection;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ collection: targetCol, limit: "25" });
        if (opts.cursor) params.set("cursor", opts.cursor);
        const stVal = (opts.st ?? stateFilter).trim().toUpperCase();
        if (stVal && /^[A-Z]{2}$/.test(stVal)) params.set("state", stVal);
        const qVal = (opts.q ?? query).trim();
        if (qVal.length >= 2) params.set("q", qVal);

        const res = await fetch(`/api/admin/records/page?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error || "Could not load records");
        }
        const data = await res.json();
        const rows = Array.isArray(data?.items) ? data.items : [];
        setItems((prev) => (opts.append ? [...prev, ...rows.filter((r: any) => !prev.some((p) => p.id === r.id))] : rows));
        setNextCursor(data?.nextCursor || null);
        setHasMore(Boolean(data?.hasMore && data?.nextCursor));
        setLoadedOnce(true);
      } catch (e: any) {
        setError(e?.message || "Failed to load history");
      } finally {
        setLoading(false);
      }
    },
    [activeCollection, stateFilter, query]
  );

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !loadedOnce) {
      void loadPage({ col: activeCollection });
    }
  };

  const handleSwitchCollection = (col: CursorHistorySource["collection"]) => {
    setActiveCollection(col);
    setItems([]);
    setNextCursor(null);
    setHasMore(false);
    void loadPage({ col, cursor: null, append: false });
  };

  const rowTitle = (r: any) =>
    r.display_name || r.name || r.full_name || r.customer_name || r.customer?.name || r.action || r.id;

  const rowMeta = (r: any) => {
    const parts: string[] = [];
    if (r.status) parts.push(String(r.status).toUpperCase());
    if (r.actor_role) parts.push(`Role: ${r.actor_role}`);
    if (r.geo_state) parts.push(r.geo_state);
    if (r.hub_id && r.hub_id !== "unassigned") parts.push(r.hub_id);
    if (typeof r.amount === "number") parts.push(`₹${r.amount.toLocaleString("en-IN")}`);
    if (typeof r.commission_amount === "number") parts.push(`₹${r.commission_amount.toLocaleString("en-IN")}`);
    if (typeof r.customer_price === "number") parts.push(`₹${r.customer_price.toLocaleString("en-IN")}`);
    if (r.mobile_number || r.phone) parts.push(String(r.mobile_number || r.phone));
    return parts.join(" · ");
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        type="button"
        onClick={handleToggle}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">{title}</span>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-secondary text-muted-foreground border border-border whitespace-nowrap">
            All-India · 25/page
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>

      {open && (
        <div className="border-t border-border p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {sources.map((s) => (
                <Button
                  key={s.collection}
                  type="button"
                  size="sm"
                  variant={activeCollection === s.collection ? "default" : "outline"}
                  className="h-8 text-xs font-semibold"
                  onClick={() => handleSwitchCollection(s.collection)}
                >
                  {s.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {allowStateFilter && (
                <Input
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="State (RJ)"
                  className="h-8 w-24 text-xs font-mono"
                />
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search..."
                  className="h-8 w-40 pl-8 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                disabled={loading}
                onClick={() => void loadPage({ col: activeCollection, cursor: null, append: false })}
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                Load
              </Button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {loading && items.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">Loading full history...</div>
          ) : items.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">No records found for this filter.</div>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border max-h-[380px] overflow-y-auto">
              {items.map((r) => (
                <div key={r.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">{rowTitle(r)}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{rowMeta(r) || r.id}</div>
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground shrink-0">
                    <Timestamp value={r.occurred_at_iso || r.created_at || r.updated_at} mode="compact" fallback="—" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasMore && (
            <div className="flex justify-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-4 text-xs font-semibold"
                disabled={loading}
                onClick={() => void loadPage({ col: activeCollection, cursor: nextCursor, append: true })}
              >
                {loading ? "Loading..." : "Load More (Next 25)"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
