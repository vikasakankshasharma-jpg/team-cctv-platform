"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Building2,
  RefreshCw,
  Search,
  Phone,
  HardDrive,
  Camera,
  MessageSquare,
  FilePlus2,
  MapPin,
  X,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Timestamp } from "@/components/shared/Timestamp";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import { isDemoRecord, matchesDemoFilter, type DemoDataFilter } from "@/lib/demo/demo-flags";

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
  city?: string | null;
  state?: string | null;
  state_abbr?: string | null;
  pincode?: string | null;
  area?: string | null;
  is_demo?: boolean;
  demo_batch?: string | null;
}

function getStageBadge(status: string) {
  const s = String(status || "new").toUpperCase();
  if (s === "WON" || s === "PAID" || s === "CONVERTED") {
    return <Badge className="bg-emerald-600 text-white text-[11px] font-semibold whitespace-nowrap">Won / Paid</Badge>;
  }
  if (s === "QUOTED" || s === "QUOTE_SENT") {
    return (
      <Badge variant="outline" className="border-blue-300 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 text-[11px] font-semibold whitespace-nowrap">
        Quoted
      </Badge>
    );
  }
  if (s === "CONTACTED") {
    return <Badge className="bg-blue-600 text-white text-[11px] font-semibold whitespace-nowrap">Contacted</Badge>;
  }
  return <Badge variant="secondary" className="text-[11px] font-semibold whitespace-nowrap">New</Badge>;
}

export function IndustrialLeadsTab() {
  const searchRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<IndustrialLeadRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const loadPage = useCallback(async (opts: { cursor?: string | null; append?: boolean }) => {
    try {
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        collection: "industrial_leads",
        limit: "50",
      });
      if (opts.cursor) params.set("cursor", opts.cursor);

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
    void loadPage({});
  }, [loadPage]);

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const r of items) if (isDemoRecord(r)) demo++;
    return { all: items.length, real: items.length - demo, demo };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return items.filter((row) => {
      if (!matchesDemoFilter(row, demoFilter)) return false;
      if (statusFilter !== "all" && String(row.status || "new").toLowerCase() !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        row.id,
        row.customer_name,
        row.phone,
        row.property_type,
        row.technology,
        row.source,
        row.city,
        row.state,
        row.pincode,
        row.area,
        row.requested_camera_count ? `${row.requested_camera_count} cams` : "",
        row.required_storage_tb ? `${row.required_storage_tb} tb` : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchInput, statusFilter, demoFilter]);

  const cleanPhone10 = (raw?: string | null) => {
    const d = String(raw || "").replace(/\D/g, "");
    return d.length >= 10 ? d.slice(-10) : "";
  };

  return (
    <div className="space-y-3 min-w-0">
      {/* Row 2 Toolbar — matches Pipeline & Deals visual rhythm */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-white dark:bg-zinc-900 p-0.5 text-[11px] font-semibold shadow-xs">
            {[
              { id: "all", label: `All (${items.length})` },
              { id: "new", label: "New" },
              { id: "contacted", label: "Contacted" },
              { id: "quoted", label: "Quoted" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  statusFilter === st.id
                    ? "bg-[#0057D9] text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {demoCounts.demo > 0 && (
            <DemoFilterToggle value={demoFilter} onChange={setDemoFilter} counts={demoCounts} />
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs gap-1.5"
          disabled={loading}
          onClick={() => void loadPage({})}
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

      {/* Unified Card: Instant Search + 6-Column Executive Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="p-3 sm:px-4 border-b border-border bg-white dark:bg-[#121721] flex items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search company, phone, city, PIN, property, cameras, TB..."
              className="w-full h-9 pl-8 pr-9 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center justify-center w-5 h-5 rounded border border-border bg-muted/60 text-[10px] font-mono text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                /
              </kbd>
            )}
          </div>
          <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap shrink-0">
            {filteredItems.length} of {items.length}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">Loading B2B &amp; Industrial inquiries...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Building2 className="w-8 h-8 text-muted-foreground mx-auto opacity-60" />
            <p className="text-sm font-medium text-foreground">No industrial inquiries match</p>
            <p className="text-xs text-muted-foreground">
              16+ camera projects and storage-overflow requests appear here automatically.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop 6-Column Executive Table */}
            <div className="hidden lg:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/90 dark:bg-zinc-900/60 hover:bg-slate-50/90 border-b border-border">
                    <TableHead className="px-4 text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Company &amp; Contact</TableHead>
                    <TableHead className="px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Location &amp; Site</TableHead>
                    <TableHead className="px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Project Specs</TableHead>
                    <TableHead className="px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Inquiry Type</TableHead>
                    <TableHead className="px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Stage</TableHead>
                    <TableHead className="px-4 text-right text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((row) => {
                    const p10 = cleanPhone10(row.phone);
                    const locLabel = [row.city, row.state_abbr || row.state].filter(Boolean).join(", ");
                    return (
                      <TableRow key={row.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="py-3 px-4 align-middle">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-foreground">{row.customer_name || "Industrial Inquiry"}</span>
                            <DemoBadge record={row} />
                          </div>
                          <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                            {row.phone || "—"} · <span className="text-[10px]">{row.id.slice(0, 12)}</span>
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            <Timestamp value={row.created_at} mode="compact" className="font-mono" />
                          </div>
                        </TableCell>

                        <TableCell className="py-3 px-3 align-middle">
                          {locLabel || row.pincode ? (
                            <div className="text-xs font-medium text-foreground whitespace-nowrap">
                              {locLabel || "India"}{row.pincode ? ` · ${row.pincode}` : ""}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Pending PIN</span>
                          )}
                          <div className="mt-1 flex items-center gap-1.5">
                            {row.property_type && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-secondary border border-border text-foreground capitalize whitespace-nowrap">
                                {row.property_type}
                              </span>
                            )}
                            {row.area && (
                              <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">{row.area}</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="py-3 px-3 align-middle">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {row.requested_camera_count > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 border border-border text-foreground whitespace-nowrap">
                                <Camera className="w-3 h-3 text-[#0057D9]" />
                                {row.requested_camera_count} Cams{row.technology ? ` · ${row.technology}` : ""}
                              </span>
                            )}
                            {row.required_storage_tb !== null && row.required_storage_tb > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-[#B45309] border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 whitespace-nowrap">
                                <HardDrive className="w-3 h-3" />
                                {row.required_storage_tb} TB needed
                              </span>
                            )}
                          </div>
                          {row.shortfall_tb !== null && row.shortfall_tb > 0 && (
                            <div className="text-[10px] text-[#B45309] font-medium mt-1">
                              +{row.shortfall_tb} TB expansion shortfall
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="py-3 px-3 align-middle">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EFF6FF] text-[#0057D9] border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 whitespace-nowrap">
                            {row.source === "storage_overflow" ? "Storage Overflow" : "B2B / 16+ Cam"}
                          </span>
                        </TableCell>

                        <TableCell className="py-3 px-3 align-middle">
                          {getStageBadge(row.status)}
                        </TableCell>

                        <TableCell className="py-3 px-4 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {p10 && (
                              <>
                                <a
                                  href={`tel:+91${p10}`}
                                  title="Call Customer"
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-border bg-background hover:bg-muted text-foreground"
                                >
                                  <Phone className="w-3.5 h-3.5 text-[#0057D9]" />
                                </a>
                                <Link
                                  href={`/admin/whatsapp?phone=91${p10}`}
                                  title="Open WhatsApp Chat"
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[#0F7B4D] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </Link>
                              </>
                            )}
                            {row.lead_id ? (
                              <Link href={`/admin/leads/${row.lead_id}`}>
                                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs font-semibold whitespace-nowrap">
                                  Details <ArrowUpRight className="w-3 h-3 ml-1" />
                                </Button>
                              </Link>
                            ) : (
                              <Link href="/admin/wizard">
                                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs font-semibold whitespace-nowrap border-blue-200 bg-[#EFF6FF] text-[#0057D9] hover:bg-blue-100">
                                  <FilePlus2 className="w-3.5 h-3.5 mr-1" /> Quote
                                </Button>
                              </Link>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile & Tablet Cards (< lg) */}
            <div className="lg:hidden divide-y divide-border">
              {filteredItems.map((row) => {
                const p10 = cleanPhone10(row.phone);
                const locLabel = [row.city, row.state_abbr || row.state].filter(Boolean).join(", ");
                return (
                  <div key={row.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-foreground">{row.customer_name || "Industrial Inquiry"}</span>
                          <DemoBadge record={row} />
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {row.phone || "—"} · <Timestamp value={row.created_at} mode="compact" />
                        </div>
                      </div>
                      {getStageBadge(row.status)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {(locLabel || row.pincode) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary border border-border">
                          <MapPin className="w-3 h-3 text-[#0057D9]" />
                          {locLabel || "India"}{row.pincode ? ` · ${row.pincode}` : ""}
                        </span>
                      )}
                      {row.requested_camera_count > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-muted border border-border font-semibold">
                          <Camera className="w-3 h-3 text-[#0057D9]" />
                          {row.requested_camera_count} Cams{row.technology ? ` · ${row.technology}` : ""}
                        </span>
                      )}
                      {row.required_storage_tb !== null && row.required_storage_tb > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-[#B45309] border border-amber-200 font-semibold">
                          <HardDrive className="w-3 h-3" />
                          {row.required_storage_tb} TB
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1.5 border-t border-border">
                      {p10 && (
                        <>
                          <a href={`tel:+91${p10}`} className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-border text-xs font-semibold">
                            <Phone className="w-3.5 h-3.5 mr-1 text-[#0057D9]" /> Call
                          </a>
                          <Link href={`/admin/whatsapp?phone=91${p10}`} className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-[#0F7B4D] text-xs font-semibold">
                            <MessageSquare className="w-3.5 h-3.5 mr-1" /> Chat
                          </Link>
                        </>
                      )}
                      <Link href={row.lead_id ? `/admin/leads/${row.lead_id}` : "/admin/wizard"} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full h-8 text-xs font-semibold">
                          {row.lead_id ? "Details" : "Create Quote"}
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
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
            onClick={() => void loadPage({ cursor: nextCursor, append: true })}
          >
            {loadingMore ? "Loading more..." : "Load More Inquiries"}
          </Button>
        </div>
      )}
    </div>
  );
}
