"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff, CheckCircle2, AlertTriangle, ArrowDownCircle } from "lucide-react";
import { formatRelativeAge } from "@/lib/client/snapshot-cache";

interface SyncStatusPillProps {
  isSyncing: boolean;
  isOffline: boolean;
  isStale: boolean;
  isQuotaFallback?: boolean;
  lastSyncedAt: number | null;
  pendingUpdateCount?: number;
  error?: string | null;
  onRefresh?: () => void;
  onApplyPending?: () => void;
  className?: string;
}

/**
 * Compact, calm status indicator shown alongside cached dashboard/list views.
 * Communicates whether the user is viewing a saved snapshot while fresh data syncs,
 * is offline, or has buffered updates ready to apply without shifting rows under cursor.
 */
export function SyncStatusPill({
  isSyncing,
  isOffline,
  isStale,
  isQuotaFallback = false,
  lastSyncedAt,
  pendingUpdateCount = 0,
  error = null,
  onRefresh,
  onApplyPending,
  className = "",
}: SyncStatusPillProps) {
  const [tick, setTick] = useState(0);

  // Refresh relative timestamp label every 30 seconds calmly
  useEffect(() => {
    if (!lastSyncedAt) return;
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, [lastSyncedAt]);

  void tick;
  const ageLabel = formatRelativeAge(lastSyncedAt);

  if (pendingUpdateCount > 0 && onApplyPending) {
    return (
      <button
        type="button"
        onClick={onApplyPending}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-[11px] font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap ${className}`}
        title="New changes arrived while you were viewing this list. Click to apply."
      >
        <ArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
        <span>
          {pendingUpdateCount} {pendingUpdateCount === 1 ? "update" : "updates"} ready · Apply
        </span>
      </button>
    );
  }

  if (isOffline) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium whitespace-nowrap ${className}`}
        role="status"
      >
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>{ageLabel ? `Offline · Saved ${ageLabel}` : "Offline mode"}</span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="ml-0.5 font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (isSyncing) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 border border-[#0057D9]/20 text-[#0057D9] dark:text-blue-300 text-[11px] font-medium whitespace-nowrap ${className}`}
        role="status"
      >
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
        <span>
          {ageLabel ? `Showing ${ageLabel} · Syncing…` : "Syncing fresh data…"}
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium whitespace-nowrap ${className}`}
        role="status"
        title={error}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{ageLabel ? `Saved ${ageLabel} · Sync paused` : "Sync paused"}</span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="ml-0.5 font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (isQuotaFallback) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium whitespace-nowrap ${className}`}
        role="status"
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>Cached fallback{ageLabel ? ` · ${ageLabel}` : ""}</span>
      </div>
    );
  }

  if (!lastSyncedAt) return null;

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={!onRefresh}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors ${
        isStale
          ? "bg-[var(--surface2)] border-[var(--border)] text-[var(--muted)]"
          : "bg-emerald-500/10 border-emerald-500/20 text-[#0F7B4D] dark:text-emerald-400"
      } ${onRefresh ? "cursor-pointer hover:opacity-85" : ""} ${className}`}
      title="Click to sync latest data from server"
    >
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      <span>{ageLabel ? `Synced ${ageLabel}` : "Live"}</span>
      {onRefresh && <RefreshCw className="w-2.5 h-2.5 opacity-60 ml-0.5" />}
    </button>
  );
}
