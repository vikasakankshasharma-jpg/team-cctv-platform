"use client";

import { useState, useEffect, useCallback } from "react";
import { Building2, RefreshCw, Search, Phone, HardDrive, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Timestamp } from "@/components/shared/Timestamp";
import { DemoBadge } from "@/components/admin/shared/DemoBadge";

interface IndustrialLeadRow {
  id: string;
  source: string;
  lead_id: string | null;
  customer_name: string;
  phone: string;
  requested_camera_count: number;
  property_type: string | null;
  technology: string | null;
  required_storage_tb: number | null;
  shortfall_tb: number | null;
  status: string;
  created_at: string;
  is_demo?: boolean;
  demo_batch?: string | null;
}

export function IndustrialLeadsTab() {
  const [items, setItems] = useState<IndustrialLeadRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (opts: { cursor?: string | null; q?: string; append?: boolean }) => {
    try {
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        collection: "industrial_leads",
        limit: "25",
      });
      if (opts.cursor) params.set("cursor", opts.cursor);
      if (opts.q && opts.q.trim().length >= 2) params.set("q", opts.q.trim());

      const res = await fetch(`/api/admin/leads/page?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || "Could not load B2B / Industrial inquiries");
      }
      const data = await res.json();
      const rows: IndustrialLeadRow[] = Array.isArray(data?.items) ? data.items : [];
      setItems((prev) => (opts.append ? [...prev, ...rows.filter((r) => !prev.some((p) => p.id === r.id))] : rows));
      setNextCursor(data?.nextCursor || null);
      setHasMore(Boolean(data?.hasMore && data?.nextCursor));
    } catch (e: any) {
      setError(e?.message || "Failed to load inquiries");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void loadPage({ q: activeQuery });
  }, [activeQuery, loadPage]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search phone, property, or inquiry ID..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <Button type="submit" size="sm" variant="outline" className="h-9 text-xs font-semibold">
            Search
          </Button>
          {activeQuery && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 text-xs"
              onClick={() => {
                setSearchInput("");
                setActiveQuery("");
              }}
            >
              Clear
            </Button>
          )}
        </form>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 text-xs gap-1.5"
          disabled={loading}
          onClick={() => void loadPage({ q: activeQuery })}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">Loading B2B &amp; Industrial inquiries...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Building2 className="w-8 h-8 text-muted-foreground mx-auto opacity-60" />
            <p className="text-sm font-medium text-foreground">No industrial inquiries found</p>
            <p className="text-xs text-muted-foreground">
              16+ camera projects and storage-overflow requests appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {items.map((row) => (
              <div key={row.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
                <div className="space-y-1 min-w-[220px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">
                      {row.customer_name || "Industrial Inquiry"}
                    </span>
                    <DemoBadge record={row} />
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                      {row.source === "storage_overflow" ? "Storage Overflow" : "B2B / 16+ Cam"}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary text-muted-foreground border border-border uppercase">
                      {row.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {row.phone && row.phone !== "N/A" && (
                      <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 font-mono text-foreground hover:underline">
                        <Phone className="w-3 h-3" />
                        {row.phone}
                      </a>
                    )}
                    <span className="font-mono text-[11px]">{row.id.slice(0, 12)}</span>
                    <Timestamp value={row.created_at} mode="compact" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {row.requested_camera_count > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-muted border border-border font-semibold">
                      <Camera className="w-3.5 h-3.5 text-primary" />
                      {row.requested_camera_count} Cams{row.technology ? ` · ${row.technology}` : ""}
                    </span>
                  )}
                  {row.required_storage_tb !== null && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-semibold">
                      <HardDrive className="w-3.5 h-3.5" />
                      {row.required_storage_tb} TB needed
                    </span>
                  )}
                  {row.property_type && (
                    <span className="px-2 py-1 rounded-md bg-secondary border border-border text-muted-foreground capitalize">
                      {row.property_type}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {hasMore && (
        <div className="flex justify-center pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 px-5 text-xs font-semibold"
            disabled={loadingMore}
            onClick={() => void loadPage({ cursor: nextCursor, q: activeQuery, append: true })}
          >
            {loadingMore ? "Loading more..." : "Load More Inquiries"}
          </Button>
        </div>
      )}
    </div>
  );
}
