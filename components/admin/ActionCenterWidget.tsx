"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { emitAdminSync, useAdminSyncListener } from "@/lib/admin/sync-bus";
import {
  DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
  readSnapshot,
  readSnapshotSync,
  subscribeSnapshotEvents,
  writeSnapshot,
} from "@/lib/client/snapshot-cache";
import {
  Banknote,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  UploadCloud,
  PackageX,
  Truck,
  Tag,
  Clock,
  Coins,
  ShieldCheck,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

const ACTION_CENTER_CACHE_KEY = "admin:action-center:snapshot";
const ACTION_CENTER_SCHEMA_VERSION = 1;

interface ActionCenterCachedPayload {
  pendingCash: any[];
  data: any;
}

const EMPTY_ACTION_DATA = {
  finance: { offline: [], commissions: [], pendingCash: [] },
  operations: { lowStock: [], stalledDispatches: [], pendingDeliveries: [], unacknowledgedJobs: [] },
  sales: { priceMatches: [], staleLeads: [], escalatedLeads: [] },
};

export default function ActionCenterWidget({
  compact = false,
  scopeKey,
}: {
  compact?: boolean;
  scopeKey?: string;
}) {
  const initialHit =
    typeof window !== "undefined"
      ? readSnapshotSync<ActionCenterCachedPayload>(ACTION_CENTER_CACHE_KEY, {
          scopeKey,
          schemaVersion: ACTION_CENTER_SCHEMA_VERSION,
        })
      : null;

  const [loading, setLoading] = useState(!initialHit);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOffline, setIsOffline] = useState(
    () => (typeof navigator !== "undefined" ? !navigator.onLine : false)
  );
  const [hasLiveConfirmation, setHasLiveConfirmation] = useState(false);
  const [activeTab, setActiveTab] = useState<"finance" | "operations" | "sales">("finance");

  const [pendingCash, setPendingCash] = useState<any[]>(initialHit?.data?.pendingCash ?? []);
  const [data, setData] = useState<any>(initialHit?.data?.data ?? EMPTY_ACTION_DATA);

  const fetchData = useCallback(async (force = false) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOffline(true);
      setHasLiveConfirmation(false);
      setLoading(false);
      return;
    }
    setIsSyncing(true);
    try {
      const qs = force ? "?force=1" : "";
      const [cashRes, actionRes] = await Promise.all([
        fetch(`/api/admin/pending-cash${qs}`, { cache: "no-store" }),
        fetch(`/api/admin/action-center${qs}`, { cache: "no-store" }),
      ]);
      const cashData = await cashRes.json().catch(() => ({}));
      const actionData = await actionRes.json().catch(() => ({}));

      const nextCash = cashData?.success && cashData.pendingCashQuotes ? cashData.pendingCashQuotes : [];
      const nextData = actionData?.success ? actionData : EMPTY_ACTION_DATA;

      setPendingCash(nextCash);
      setData(nextData);
      setIsOffline(false);
      setHasLiveConfirmation(Boolean(cashRes.ok && actionRes.ok));

      void writeSnapshot<ActionCenterCachedPayload>(
        ACTION_CENTER_CACHE_KEY,
        { pendingCash: nextCash, data: nextData },
        {
          scopeKey,
          schemaVersion: ACTION_CENTER_SCHEMA_VERSION,
          ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
        }
      );
    } catch (e) {
      console.error(e);
      setIsOffline(typeof navigator !== "undefined" && !navigator.onLine);
      setHasLiveConfirmation(false);
    } finally {
      setIsSyncing(false);
      setLoading(false);
    }
  }, [scopeKey]);

  useEffect(() => {
    let active = true;
    void readSnapshot<ActionCenterCachedPayload>(ACTION_CENTER_CACHE_KEY, {
      scopeKey,
      schemaVersion: ACTION_CENTER_SCHEMA_VERSION,
    }).then((hit) => {
      if (active && hit?.data && !hasLiveConfirmation) {
        setPendingCash(hit.data.pendingCash || []);
        setData(hit.data.data || EMPTY_ACTION_DATA);
        setLoading(false);
      }
    });
    void fetchData();

    const onOnline = () => {
      setIsOffline(false);
      void fetchData();
    };
    const onOffline = () => {
      setIsOffline(true);
      setHasLiveConfirmation(false);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const unsubscribe = subscribeSnapshotEvents((evt) => {
      if (evt.type === "CLEAR_ALL" && active) {
        setPendingCash([]);
        setData(EMPTY_ACTION_DATA);
        setHasLiveConfirmation(false);
      }
    });

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData, scopeKey]);

  const handleSyncRefresh = useCallback(() => {
    void fetchData(true);
  }, [fetchData]);

  useAdminSyncListener(["all", "finance", "dispatch", "inventory", "sales"], handleSyncRefresh);

  // Guard high-risk financial mutations when viewing cached snapshot offline or prior to live confirmation
  const financialActionsDisabled = isOffline || !hasLiveConfirmation;

  const handleSettleCash = async (quoteId: string, type: string) => {
    if (financialActionsDisabled) {
      toast.error("Sync with live server before settling cash holds.");
      return;
    }
    try {
      const res = await fetch("/api/admin/settle-cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteId, type }),
      });
      const d = await res.json();
      if (d.success) {
        toast.success("Cash settled!");
        setPendingCash((prev) => prev.filter((q) => !(q.quote_id === quoteId && q.type === type)));
        emitAdminSync(["finance"]);
      } else {
        toast.error(d.error || "Failed to settle cash.");
      }
    } catch {
      toast.error("Network error.");
    }
  };

  const handleApproveOffline = async (id: string, action: "approve" | "reject") => {
    if (financialActionsDisabled) {
      toast.error("Sync with live server before approving or rejecting payments.");
      return;
    }
    try {
      const res = await fetch("/api/admin/approve-offline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const d = await res.json();
      if (d.success) {
        toast.success(`Payment ${action}d!`);
        setData((prev: any) => ({
          ...prev,
          finance: { ...prev.finance, offline: prev.finance.offline.filter((p: any) => p.id !== id) },
        }));
        emitAdminSync(["finance"]);
      } else {
        toast.error(d.error || "Failed to process.");
      }
    } catch {
      toast.error("Network error.");
    }
  };

  const staffBalances = pendingCash.reduce((acc, hold) => {
    const staffName = hold.staff_name || "Staff Member";
    const key = `${staffName}_${hold.staff_phone || ""}`;
    if (!acc[key]) acc[key] = { name: staffName, total: 0, holds: [] };
    acc[key].total += hold.amount || 0;
    acc[key].holds.push(hold);
    return acc;
  }, {} as Record<string, { name: string; total: number; holds: any[] }>);

  const financeCount =
    pendingCash.length +
    (data.finance?.offline?.length || 0) +
    (data.finance?.commissions?.length || 0);
  const unackCount = data.operations?.unacknowledgedJobs?.length || 0;
  const opsCount =
    unackCount +
    (data.operations?.lowStock?.length || 0) +
    (data.operations?.stalledDispatches?.length || 0) +
    (data.operations?.pendingDeliveries?.length || 0);
  const salesCount =
    (data.sales?.priceMatches?.length || 0) +
    (data.sales?.staleLeads?.length || 0) +
    (data.sales?.escalatedLeads?.length || 0);
  const totalCount = financeCount + opsCount + salesCount;

  const activeCount =
    activeTab === "finance" ? financeCount : activeTab === "operations" ? opsCount : salesCount;

  return (
    <section className="rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-[15px] font-bold text-[var(--text)]">Action Center</h2>
          {isSyncing && !loading && (
            <RefreshCw className="w-3 h-3 text-[#0057D9] animate-spin shrink-0" aria-label="Syncing" />
          )}
          {isOffline && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
              <WifiOff className="w-2.5 h-2.5" /> Read-only
            </span>
          )}
        </div>
        <span className="text-xs font-mono font-semibold text-[var(--muted)]">
          {loading ? "..." : `${totalCount} Pending`}
        </span>
      </div>

      {/* Tab Bar */}
      <div className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--bg)]/60 text-xs font-semibold">
        {[
          { id: "finance" as const, label: `Finance (${financeCount})` },
          { id: "operations" as const, label: `Ops (${opsCount})` },
          { id: "sales" as const, label: `Sales (${salesCount})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-2.5 px-2 border-b-2 transition-colors cursor-pointer truncate ${
              activeTab === tab.id
                ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-[var(--surface)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={`p-3.5 space-y-2.5 ${compact ? "max-h-[380px] overflow-y-auto" : ""}`}>
        {loading ? (
          <div className="space-y-2">
            <div className="h-16 rounded-lg bg-[var(--surface2)] animate-pulse" />
            <div className="h-16 rounded-lg bg-[var(--surface2)] animate-pulse" />
          </div>
        ) : activeCount === 0 ? (
          <div className="py-7 px-3 text-center">
            <ShieldCheck className="w-7 h-7 text-emerald-600 mx-auto mb-2 opacity-80" />
            <p className="text-xs font-bold text-[var(--text)]">All Clear</p>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Zero pending {activeTab} approvals right now.
            </p>
          </div>
        ) : (
          <>
            {/* FINANCE TAB */}
            {activeTab === "finance" && (
              <>
                {Object.values(staffBalances).map((staff: any, idx) => (
                  <div key={idx} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 text-[10px] font-bold">
                          <Banknote className="w-3 h-3" /> Cash in Transit
                        </span>
                        <p className="text-xs font-bold text-[var(--text)] mt-1">{staff.name}</p>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-[var(--text)]">
                        ₹{staff.total.toLocaleString("en-IN")}
                      </span>
                    </div>
                    {staff.holds.map((h: any) => (
                      <div key={`${h.quote_id}_${h.type}`} className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                        <span className="text-[11px] font-mono text-[var(--muted)]">
                          #{String(h.quote_id).slice(0, 6)} · ₹{h.amount}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSettleCash(h.quote_id, h.type)}
                          disabled={financialActionsDisabled}
                          title={financialActionsDisabled ? "Waiting for live server verification before financial approval" : "Settle cash hold"}
                          className="min-h-[32px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                        >
                          Settle
                        </button>
                      </div>
                    ))}
                  </div>
                ))}

                {data.finance.offline.map((payment: any) => (
                  <div key={payment.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 text-[10px] font-bold">
                          <UploadCloud className="w-3 h-3" /> Offline UTR
                        </span>
                        <p className="text-xs font-bold text-[var(--text)] mt-1 truncate">
                          {payment.customer_name || "Customer"} · {payment.utr_number || "UTR"}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-[var(--text)] shrink-0">
                        ₹{(payment.amount || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleApproveOffline(payment.id, "reject")}
                        disabled={financialActionsDisabled}
                        title={financialActionsDisabled ? "Waiting for live server verification before rejecting payment" : "Reject offline payment"}
                        className="min-h-[36px] rounded-lg border border-[var(--border2)] bg-[var(--surface)] hover:bg-red-500/10 hover:text-red-600 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveOffline(payment.id, "approve")}
                        disabled={financialActionsDisabled}
                        title={financialActionsDisabled ? "Waiting for live server verification before approving payment" : "Approve offline payment"}
                        className="min-h-[36px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                    </div>
                  </div>
                ))}

                {data.finance.commissions.map((c: any) => (
                  <div key={c.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                        <span className="truncate">{c.salesperson_name || "Commission"}</span>
                      </p>
                      <p className="text-[11px] font-mono text-[var(--muted)] mt-0.5">₹{c.commission_amount}</p>
                    </div>
                    <Link
                      href="/admin/finance?tab=commissions"
                      className="min-h-[32px] px-3 rounded-lg border border-[var(--border2)] bg-[var(--surface)] hover:bg-[var(--surface2)] text-xs font-semibold inline-flex items-center"
                    >
                      Review
                    </Link>
                  </div>
                ))}
              </>
            )}

            {/* OPERATIONS TAB */}
            {activeTab === "operations" && (
              <>
                {(data.operations?.unacknowledgedJobs || []).length > 0 && (
                  <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/40 p-2.5 space-y-2">
                    <p className="text-[11px] font-bold text-red-800 dark:text-red-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                      <span>High Priority: {(data.operations.unacknowledgedJobs).length} Job(s) Declined / Timed Out — Reassign to Backup!</span>
                    </p>
                    {(data.operations.unacknowledgedJobs).map((job: any) => (
                      <div
                        key={job.id}
                        className="rounded-md bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/60 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--text)] truncate">
                            #{String(job.id).slice(0, 8).toUpperCase()} · {job.customer?.name || "Customer"}
                          </p>
                          <p className="text-[11px] text-red-700 dark:text-red-300 mt-0.5 truncate">
                            {job.acceptance_status === "declined"
                              ? `Declined${job.decline_reason ? `: ${job.decline_reason}` : ""}`
                              : "Acceptance SLA expired (no response)"}
                          </p>
                        </div>
                        <Link
                          href="/admin/dispatch?tab=jobs"
                          className="min-h-[32px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center shrink-0"
                        >
                          Reassign
                        </Link>
                      </div>
                    ))}
                  </div>
                )}

                {data.operations.stalledDispatches.map((q: any) => (
                  <div key={q.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5 truncate">
                        <Truck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate">{q.customer_name}</span>
                      </p>
                      <p className="text-[11px] font-mono text-[var(--muted)] mt-0.5">
                        Stalled &gt;24h · #{String(q.id).slice(0, 6)}
                      </p>
                    </div>
                    <Link
                      href="/admin/dispatch"
                      className="min-h-[32px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center shrink-0"
                    >
                      Dispatch
                    </Link>
                  </div>
                ))}

                {(data.operations.pendingDeliveries || []).map((q: any) => (
                  <div key={q.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] truncate">{q.customer_name}</p>
                      <p className="text-[11px] text-[var(--muted)] mt-0.5">
                        {q.payment_status === "delivery_paid" ? "90% Paid — Ready" : "Awaiting 90% Online"}
                      </p>
                    </div>
                    <Link
                      href={`/admin/leads/${q.lead_id || q.leadId}`}
                      className="min-h-[32px] px-3 rounded-lg border border-[var(--border2)] bg-[var(--surface)] text-xs font-semibold inline-flex items-center shrink-0"
                    >
                      Track
                    </Link>
                  </div>
                ))}

                {data.operations.lowStock.map((item: any) => (
                  <div key={item.id} className="rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5 truncate">
                        <PackageX className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </p>
                      <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300 mt-0.5">
                        Left: {item.availableQty} (Min: {item.minStockLevel})
                      </p>
                    </div>
                    <Link
                      href="/admin/inventory"
                      className="min-h-[32px] px-3 rounded-lg border border-amber-300 bg-white dark:bg-zinc-900 text-xs font-semibold inline-flex items-center shrink-0"
                    >
                      Refill
                    </Link>
                  </div>
                ))}
              </>
            )}

            {/* SALES TAB */}
            {activeTab === "sales" && (
              <>
                {data.sales.escalatedLeads.map((lead: any) => (
                  <Link
                    key={lead.id}
                    href={`/admin/leads/${lead.id}`}
                    className="block rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 p-3 hover:border-red-300 transition-colors"
                  >
                    <p className="text-xs font-bold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lead.customer_name}</span>
                    </p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5 truncate">
                      {lead.escalation_reason || "Needs admin review"}
                    </p>
                  </Link>
                ))}

                {data.sales.priceMatches.map((pm: any) => (
                  <div key={pm.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5 truncate">
                        <Tag className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{pm.customer_name || "Customer"}</span>
                      </p>
                      <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400 mt-0.5">
                        Competitor: ₹{pm.competitor_price}
                      </p>
                    </div>
                    <Link
                      href="/admin/leads?tab=price-match"
                      className="min-h-[32px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center shrink-0"
                    >
                      Review
                    </Link>
                  </div>
                ))}

                {data.sales.staleLeads.map((lead: any) => (
                  <div key={lead.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5 truncate">
                        <Clock className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                        <span className="truncate">{lead.customer_name || "Lead"}</span>
                      </p>
                      <p className="text-[11px] text-[var(--muted)] mt-0.5">Uncontacted &gt;48h</p>
                    </div>
                    <Link
                      href={`/admin/leads/${lead.id}`}
                      className="min-h-[32px] px-3 rounded-lg border border-[var(--border2)] bg-[var(--surface)] text-xs font-semibold inline-flex items-center shrink-0"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
