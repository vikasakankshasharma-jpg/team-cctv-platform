"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Search,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  Phone,
  MessageSquare,
  ArrowUpRight,
  ShieldAlert,
  TrendingDown,
  MapPin,
} from "lucide-react";
import type { PriceMatchRequest } from "@/types";
import { normalizeStorageUrl } from "@/lib/storage-url";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import {
  isDemoRecord,
  matchesDemoFilter,
  type DemoDataFilter,
} from "@/lib/demo/demo-flags";
import { Timestamp } from "@/components/shared/Timestamp";

type RequestWithLead = PriceMatchRequest & {
  created_at?: string;
  reviewed_at?: string;
  our_package_price?: number | null;
  our_package_title?: string | null;
  customer_name?: string | null;
  customer_mobile?: string | null;
  customer_city?: string | null;
  customer_pincode?: string | null;
  uploaded_by?: "customer" | "salesperson" | string;
  requires_manager_approval?: boolean;
  discount_requested?: number | null;
  discount_percent?: number | null;
  is_demo?: boolean;
  demo_batch?: string | null;
};

function getDaysAgo(iso?: string): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
}

function formatINR(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

export default function PriceMatchHubClient({
  onPendingCountChange,
}: {
  onPendingCountChange?: (count: number) => void;
} = {}) {
  const [requests, setRequests] = useState<RequestWithLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"pending" | "under_review" | "resolved">("pending");
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedReq, setSelectedReq] = useState<RequestWithLead | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Form State
  const [reviewNotes, setReviewNotes] = useState("");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [discountValue, setDiscountValue] = useState("");

  const syncFormForReq = (req: RequestWithLead | null) => {
    if (!req) {
      setReviewNotes("");
      setDiscountType("flat");
      setDiscountValue("");
      return;
    }
    setReviewNotes(req.review_notes || "");
    if (req.approved_discount_percent && !req.approved_discount_flat) {
      setDiscountType("percent");
      setDiscountValue(String(req.approved_discount_percent));
    } else if (req.approved_discount_flat) {
      setDiscountType("flat");
      setDiscountValue(String(req.approved_discount_flat));
    } else if (req.discount_requested && req.discount_requested > 0) {
      setDiscountType("flat");
      setDiscountValue(String(req.discount_requested));
    } else {
      setDiscountType("flat");
      setDiscountValue("");
    }
  };

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/price-match?_t=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to fetch requests");
      const data = await res.json();
      const list: RequestWithLead[] = data.requests || [];
      setRequests(list);
      const pendingCount = list.filter((r) => r.status === "pending").length;
      onPendingCountChange?.(pendingCount);
      setSelectedReq((prev) => {
        if (prev && list.some((r) => r.id === prev.id)) {
          const fresh = list.find((r) => r.id === prev.id) || prev;
          return fresh;
        }
        if (typeof window !== "undefined" && window.innerWidth >= 768) {
          const firstMatch = list.find((r) => r.status === "pending") || list[0] || null;
          syncFormForReq(firstMatch);
          return firstMatch;
        }
        return null;
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const r of requests) if (isDemoRecord(r)) demo++;
    return { all: requests.length, real: requests.length - demo, demo };
  }, [requests]);

  const tabCounts = useMemo(() => {
    const scoped = requests.filter((r) => matchesDemoFilter(r, demoFilter));
    return {
      pending: scoped.filter((r) => r.status === "pending").length,
      under_review: scoped.filter((r) => r.status === "under_review").length,
      resolved: scoped.filter((r) => r.status !== "pending" && r.status !== "under_review").length,
    };
  }, [requests, demoFilter]);

  const filteredReqs = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (!matchesDemoFilter(r, demoFilter)) return false;
      if (activeTab === "pending" && r.status !== "pending") return false;
      if (activeTab === "under_review" && r.status !== "under_review") return false;
      if (activeTab === "resolved" && (r.status === "pending" || r.status === "under_review"))
        return false;

      if (term) {
        const hay = [
          r.competitor_name,
          r.uploaded_by_name,
          r.customer_name,
          r.customer_mobile,
          r.customer_pincode,
          r.customer_city,
          r.lead_id,
          r.our_package_title,
          r.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(term);
      }
      return true;
    });
  }, [requests, demoFilter, activeTab, search]);

  const livePreview = useMemo(() => {
    if (!selectedReq) return null;
    const ourPrice = Number(selectedReq.our_package_price || 0);
    const trimmed = discountValue.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return { error: "Enter a valid non-negative number." };
    if (discountType === "percent") {
      if (num > 60) return { error: "Percentage cannot exceed 60%." };
      const flat = ourPrice > 0 ? Math.round((ourPrice * num) / 100) : 0;
      const finalPrice = ourPrice > 0 ? Math.max(0, ourPrice - flat) : null;
      return { flat, pct: num, finalPrice, ourPrice, error: null };
    }
    if (ourPrice > 0 && num > ourPrice) {
      return { error: `Flat discount cannot exceed our quote (${formatINR(ourPrice)}).` };
    }
    const pct = ourPrice > 0 ? Math.round((num / ourPrice) * 1000) / 10 : 0;
    const finalPrice = ourPrice > 0 ? Math.max(0, Math.round(ourPrice - num)) : null;
    return { flat: Math.round(num), pct, finalPrice, ourPrice, error: null };
  }, [selectedReq, discountType, discountValue]);

  const handleAction = async (status: "approved" | "rejected" | "counter_offered" | "under_review") => {
    if (!selectedReq) return;
    if ((status === "approved" || status === "counter_offered") && livePreview?.error) {
      toast.error(livePreview.error);
      return;
    }
    setActionLoading(true);

    const payload: any = { status, review_notes: reviewNotes, lead_id: selectedReq.lead_id };

    if (status === "approved" || status === "counter_offered") {
      const trimmed = discountValue.trim();
      if (trimmed) {
        const val = Number(trimmed);
        if (discountType === "flat") payload.approved_discount_flat = val;
        if (discountType === "percent") payload.approved_discount_percent = val;
      }
    }

    try {
      const res = await fetch(`/api/admin/price-match/${selectedReq.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update status");

      toast.success(`Price match marked as ${status.replace(/_/g, " ")}`);
      await fetchRequests();
      setSelectedReq(null);
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-md whitespace-nowrap">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case "under_review":
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-md whitespace-nowrap">
            <AlertCircle className="w-3 h-3" /> Reviewing
          </span>
        );
      case "approved":
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-md whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" /> Approved
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-md whitespace-nowrap">
            <XCircle className="w-3 h-3" /> Rejected
          </span>
        );
      case "counter_offered":
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded-md whitespace-nowrap">
            <FileText className="w-3 h-3" /> Countered
          </span>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="text-center py-10 md:py-20 animate-pulse text-muted-foreground font-semibold text-sm">
        Loading price match queue...
      </div>
    );
  }
  if (error) {
    return <div className="text-center py-10 md:py-20 text-destructive font-bold">{error}</div>;
  }

  const selOur = Number(selectedReq?.our_package_price || 0);
  const selComp = Number(selectedReq?.competitor_total || 0);
  const selGap = selOur > 0 && selComp > 0 ? selOur - selComp : null; // >0 means competitor cheaper, <=0 means WE are already cheaper!
  const selUploaderLabel =
    selectedReq?.uploaded_by === "customer" ? "Customer" : "Salesperson";

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs flex flex-col md:flex-row min-h-[600px] relative">
      {/* LEFT PANE - Queue List */}
      <div
        className={`flex-1 flex flex-col ${
          selectedReq ? "hidden md:flex md:max-w-[360px] lg:max-w-[390px] border-r border-border" : ""
        }`}
      >
        {/* Header & Filters */}
        <div className="p-3.5 border-b border-border bg-muted/20 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search competitor, customer, PIN, mobile..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-border bg-background text-xs sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {demoCounts.demo > 0 && (
            <DemoFilterToggle
              value={demoFilter}
              onChange={setDemoFilter}
              counts={demoCounts}
            />
          )}

          <div className="flex bg-muted/50 rounded-lg p-1 border border-border gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === "pending"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Pending ({tabCounts.pending})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("under_review")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === "under_review"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Reviewing ({tabCounts.under_review})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("resolved")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === "resolved"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Resolved ({tabCounts.resolved})
            </button>
          </div>
        </div>

        {/* List Cards */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-muted/10">
          {filteredReqs.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-xs">
              No price match requests in this queue.
            </div>
          ) : (
            filteredReqs.map((req) => {
              const daysAgo = getDaysAgo(req.created_at);
              const ourP = Number(req.our_package_price || 0);
              const compP = Number(req.competitor_total || 0);
              const gap = ourP > 0 && compP > 0 ? ourP - compP : null;
              const roleTag = req.uploaded_by === "customer" ? "Customer" : "Salesperson";

              return (
                <div
                  key={req.id}
                  onClick={() => {
                    setSelectedReq(req);
                    syncFormForReq(req);
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all hover:border-primary/50 ${
                    selectedReq?.id === req.id
                      ? "bg-primary/5 border-primary ring-1 ring-primary/20 shadow-xs"
                      : "bg-card border-border hover:bg-muted/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
                      <Timestamp value={req.created_at} mode="date" />
                      {daysAgo !== null && (
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold ${
                            daysAgo > 14
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {daysAgo}d ago
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <DemoBadge record={req} />
                      {getStatusBadge(req.status)}
                    </div>
                  </div>

                  <h4 className="font-bold text-foreground text-sm leading-snug">
                    {req.competitor_name || "Competitor Quotation"}
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    {req.customer_name || "Customer"}
                    {req.customer_city ? ` · ${req.customer_city}` : ""}
                    {req.customer_pincode ? ` ${req.customer_pincode}` : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {roleTag}:{" "}
                    <span className="font-semibold text-foreground">
                      {req.uploaded_by_name || "—"}
                    </span>
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {compP > 0 && (
                      <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 text-foreground border border-border px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums">
                        Comp: {formatINR(compP)}
                      </span>
                    )}
                    {gap !== null &&
                      (gap <= 0 ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums">
                          Already {formatINR(Math.abs(gap))} cheaper!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums">
                          Gap: {formatINR(gap)} ({((gap / ourP) * 100).toFixed(1)}%)
                        </span>
                      ))}
                    {req.requires_manager_approval && (
                      <span className="inline-flex items-center gap-0.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                        Escalated
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT PANE - Comparison & Decision */}
      {selectedReq ? (
        <div className="flex-1 flex flex-col bg-background">
          {/* Mobile Back Button */}
          <div className="md:hidden p-3.5 border-b border-border">
            <button
              type="button"
              onClick={() => setSelectedReq(null)}
              className="text-xs font-semibold text-primary flex items-center gap-1.5 cursor-pointer"
            >
              ← Back to Queue
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 lg:p-6 space-y-4">
            {/* Header + Action Shortcuts */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center flex-wrap gap-2">
                  <h2 className="text-xl font-bold text-foreground tracking-tight">
                    {selectedReq.competitor_name || "Competitor Quotation"}
                  </h2>
                  <DemoBadge record={selectedReq} />
                  {getStatusBadge(selectedReq.status)}
                  {selectedReq.requires_manager_approval && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-md">
                      <ShieldAlert className="w-3 h-3" /> Exceeds Sales Limit
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {selUploaderLabel}:{" "}
                    <strong className="text-foreground">{selectedReq.uploaded_by_name || "—"}</strong>
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#0057D9]" />
                    <strong className="text-foreground">{selectedReq.customer_name || "Customer"}</strong>
                    {(selectedReq.customer_city || selectedReq.customer_pincode) && (
                      <span>
                        ({[selectedReq.customer_city, selectedReq.customer_pincode].filter(Boolean).join(" ")})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {selectedReq.customer_mobile && (
                  <>
                    <a
                      href={`tel:+91${selectedReq.customer_mobile}`}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#0057D9]" />
                      <span>Call</span>
                    </a>
                    <Link
                      href={`/admin/whatsapp?phone=91${selectedReq.customer_mobile}`}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </Link>
                  </>
                )}
                {selectedReq.competitor_quote_url && (
                  <a
                    href={normalizeStorageUrl(selectedReq.competitor_quote_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15 text-xs font-semibold"
                  >
                    <span>View PDF</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <Link
                  href={`/admin/leads/${selectedReq.lead_id}`}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#0057D9] hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <span>Open Deal</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Already Cheaper Warning Banner */}
            {selGap !== null && selGap <= 0 && (
              <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 p-3.5 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  <strong>Our quote is already {formatINR(Math.abs(selGap))} cheaper!</strong>{" "}
                  Our quoted price ({formatINR(selOur)}) is lower than {selectedReq.competitor_name} ({formatINR(selComp)}). No discount is needed unless matching specific hardware terms.
                </div>
              </div>
            )}

            {/* 3-Column Comparison Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-card border border-border p-4 rounded-xl">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                  Our Quote (Incl. GST)
                </p>
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {selOur > 0 ? formatINR(selOur) : "Not Quoted"}
                </p>
                {selOur > 0 && (
                  <p className="text-[11px] text-muted-foreground tabular-nums mt-1">
                    Base: {formatINR(selOur / 1.18)} + GST: {formatINR(selOur - Math.round(selOur / 1.18))}
                  </p>
                )}
                {selectedReq.our_package_title && (
                  <p className="text-[10px] text-muted-foreground mt-1.5 line-clamp-2">
                    {selectedReq.our_package_title}
                  </p>
                )}
              </div>

              <div className="bg-card border border-border p-4 rounded-xl">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                  Competitor (Incl. GST)
                </p>
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {selComp > 0 ? formatINR(selComp) : "Not Specified"}
                </p>
                {selComp > 0 && (
                  <p className="text-[11px] text-muted-foreground tabular-nums mt-1">
                    Base: {formatINR(selComp / 1.18)} + GST: {formatINR(selComp - Math.round(selComp / 1.18))}
                  </p>
                )}
              </div>

              <div className="bg-card border border-border p-4 rounded-xl flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                    Price Gap &amp; Deal ID
                  </p>
                  {selGap !== null ? (
                    <p
                      className={`text-xl font-bold tabular-nums flex items-center gap-1 ${
                        selGap <= 0
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {selGap > 0 && <TrendingDown className="w-4 h-4 shrink-0" />}
                      {selGap <= 0
                        ? `+${formatINR(Math.abs(selGap))} cheaper`
                        : `-${formatINR(selGap)} (${((selGap / selOur) * 100).toFixed(1)}%)`}
                    </p>
                  ) : (
                    <p className="text-base font-bold text-muted-foreground">—</p>
                  )}
                </div>
                <Link
                  href={`/admin/leads/${selectedReq.lead_id}`}
                  className="text-[11px] font-mono font-semibold text-[#0057D9] hover:underline mt-2 inline-flex items-center gap-1 break-all"
                >
                  <span>{selectedReq.lead_id}</span>
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                </Link>
              </div>
            </div>

            {selectedReq.notes && (
              <div className="p-3.5 bg-muted/30 rounded-xl border border-border">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                  {selUploaderLabel} Notes
                </p>
                <p className="text-xs sm:text-sm text-foreground leading-relaxed">{selectedReq.notes}</p>
              </div>
            )}

            {/* Action Area */}
            {selectedReq.status === "pending" || selectedReq.status === "under_review" ? (
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-foreground">Review &amp; Decide</h3>

                <div className="space-y-3.5">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                      Review Notes (Sent to {selUploaderLabel})
                    </label>
                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:ring-2 focus:ring-primary/20 outline-none"
                      placeholder="e.g., Matched price while keeping 100% pure copper cable & genuine surveillance HDD."
                      rows={2}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                        Discount Type
                      </label>
                      <select
                        value={discountType}
                        onChange={(e) => setDiscountType(e.target.value as "flat" | "percent")}
                        className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:ring-2 focus:ring-primary/20 outline-none"
                      >
                        <option value="flat">Flat Amount (₹)</option>
                        <option value="percent">Percentage (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                        {discountType === "percent" ? "Discount Percentage (%)" : "Discount Amount (₹)"}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={discountType === "percent" ? "0.1" : "1"}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground tabular-nums focus:ring-2 focus:ring-primary/20 outline-none"
                        placeholder={discountType === "percent" ? "e.g., 5 or 10" : "e.g., 2500"}
                      />
                    </div>
                  </div>

                  {/* Live Final Price Preview */}
                  {livePreview && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                        livePreview.error
                          ? "border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
                          : "border-blue-200 bg-[#EFF6FF] text-[#0F172A] dark:bg-blue-950/30 dark:text-zinc-100 dark:border-blue-800"
                      }`}
                    >
                      {livePreview.error ? (
                        <span className="font-semibold">{livePreview.error}</span>
                      ) : livePreview.ourPrice && livePreview.finalPrice !== null ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                          <span>
                            Quote <strong>{formatINR(livePreview.ourPrice)}</strong> − Discount{" "}
                            <strong>
                              {formatINR(livePreview.flat || 0)} ({livePreview.pct}%)
                            </strong>
                          </span>
                          <span className="font-bold text-[#0057D9] dark:text-blue-300">
                            New Final (Incl. GST): {formatINR(livePreview.finalPrice)}
                          </span>
                        </div>
                      ) : (
                        <span>
                          Discount queued: <strong>{discountType === "percent" ? `${livePreview.pct}%` : formatINR(livePreview.flat || 0)}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={actionLoading || Boolean(livePreview?.error)}
                    onClick={() => handleAction("approved")}
                    className="flex-1 bg-emerald-600 text-white text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-emerald-700 transition-colors flex justify-center items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approve Request
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading || Boolean(livePreview?.error)}
                    onClick={() => handleAction("counter_offered")}
                    className="flex-1 bg-[#0057D9] text-white text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-blue-700 transition-colors flex justify-center items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" /> Send Counter-Offer
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleAction("rejected")}
                    className="px-4 py-2.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-semibold rounded-lg hover:bg-red-100 transition-colors flex justify-center items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>

                {selectedReq.status === "pending" && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleAction("under_review")}
                    className="w-full py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Mark as &ldquo;Under Review&rdquo; for later
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl p-6 text-center">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold text-foreground capitalize">
                  Request {selectedReq.status.replace(/_/g, " ")}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">No further actions required.</p>
                {selectedReq.review_notes && (
                  <div className="mt-4 p-3.5 bg-muted/30 rounded-lg border border-border text-left">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">
                      Review Notes
                    </p>
                    <p className="text-xs sm:text-sm text-foreground">{selectedReq.review_notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center text-muted-foreground p-6">
          <FileText className="w-12 h-12 mb-3 opacity-25" />
          <p className="text-sm font-medium">Select a request from the list to review it.</p>
        </div>
      )}
    </div>
  );
}
