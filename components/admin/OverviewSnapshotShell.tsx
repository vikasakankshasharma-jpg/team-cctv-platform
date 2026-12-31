"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Users,
  CheckCircle2,
  BadgeIndianRupee,
  Percent,
  ArrowUpRight,
} from "lucide-react";
import { DashboardClient } from "@/components/admin/DashboardClient";
import ActionCenterWidget from "@/components/admin/ActionCenterWidget";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { PwaNotificationPrompt } from "@/components/shared/PwaNotificationPrompt";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { DashboardCostPulseCard } from "@/components/admin/finance/DashboardCostPulseCard";
import { DualChannelFunnelCard } from "@/components/admin/DualChannelFunnelCard";
import { SmartTimeFilter } from "@/components/shared/SmartTimeFilter";
import { matchesTimeRange, resolveTimeRangeIST, type TimeRangeValue } from "@/lib/time-range-filter";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminOverviewSnapshotPayload } from "@/lib/admin/overview-loader";

interface OverviewSnapshotShellProps {
  scopeKey: string;
}

function formatLakhs(amount: number): string {
  if (!amount || amount <= 0) return "₹0";
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  if (amount >= 1000) return `₹${Math.round(amount / 1000)}k`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function OverviewSnapshotShell({ scopeKey }: OverviewSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminOverviewSnapshotPayload>({
    key: "admin:overview:executive",
    url: "/api/admin/overview",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "sales", "dispatch", "finance"],
    onUnauthorized: handleUnauthorized,
  });

  const [timeRange, setTimeRange] = useState<TimeRangeValue>({ preset: "all" });
  const d = snapshot.data;
  const leadsCount = d?.leadsCount ?? 0;
  const excludedLeadMeta = d?.excludedLeadMeta;
  const excludedParts: string[] = [];
  if (excludedLeadMeta?.mergedCount) excludedParts.push(`${excludedLeadMeta.mergedCount} merged`);
  if (excludedLeadMeta?.lostCount) excludedParts.push(`${excludedLeadMeta.lostCount} lost`);
  if (excludedLeadMeta?.archivedCount) excludedParts.push(`${excludedLeadMeta.archivedCount} archived`);
  const bookedCount = d?.bookedCount ?? 0;
  const pendingReviewsCount = d?.pendingReviewsCount ?? 0;
  const grossRevenueGstPaid = d?.grossRevenueGstPaid ?? 0;
  const trend = d?.trend ?? [];
  const filteredTrendLeads = useMemo(() => {
    if (timeRange.preset === "all") return leadsCount;
    return trend.reduce((sum, pt: any) => {
      const dateKey = pt?.date || pt?.day || pt?.label;
      return matchesTimeRange(dateKey, timeRange) ? sum + Number(pt?.total || 0) : sum;
    }, 0);
  }, [trend, timeRange, leadsCount]);
  const activePeriodLabel = resolveTimeRangeIST(timeRange).label;
  const todayTotal = trend.length > 0 ? trend[trend.length - 1]?.total ?? 0 : 0;
  const conversionRate = leadsCount > 0 ? ((bookedCount / leadsCount) * 100).toFixed(1) : "0.0";
  const taxableBase = Math.round(grossRevenueGstPaid / 1.18);
  const gstPortion = Math.round(grossRevenueGstPaid - taxableBase);
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-4 pb-8 animate-in fade-in duration-300">
      <PwaNotificationPrompt role="admin" userName="Super Admin" />

      {/* Calm Sync Status Strip + IST Period Filter */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-[var(--muted)]">
            Executive Operations Snapshot · 18% GST-Paid Figures ·{" "}
            <strong className="text-[var(--text)]">{activePeriodLabel}</strong>
          </p>
          <SyncStatusPill
            isSyncing={snapshot.isSyncing}
            isOffline={snapshot.isOffline}
            isStale={snapshot.isStale}
            isQuotaFallback={snapshot.isQuotaFallback}
            lastSyncedAt={snapshot.lastSyncedAt}
            error={snapshot.error}
            onRefresh={() => void snapshot.refresh(true)}
          />
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
          <SmartTimeFilter value={timeRange} onChange={setTimeRange} mode="analytics" />
        </div>
      </div>

      {snapshot.isQuotaFallback && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/60 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <p className="font-medium">
            <TranslatedText
              tKey="adm_dash_quota_t"
              defaultText="Firestore read quota reached — showing cached operational telemetry."
            />
          </p>
        </div>
      )}

      {/* Row 1: 4 High-Signal KPI Cards */}
      {showInitialSkeleton ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[104px] rounded-xl bg-[var(--surface)] border border-[var(--border)] p-4 flex flex-col justify-between"
            >
              <div className="h-3 w-24 rounded bg-[var(--surface2)]" />
              <div className="h-7 w-20 rounded bg-[var(--surface2)]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Link
            href="/admin/leads"
            className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>Active Pipeline Leads</span>
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>
            <div className="flex items-end justify-between gap-2 mt-3">
              <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
                {filteredTrendLeads.toLocaleString("en-IN")}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40 whitespace-nowrap">
                {timeRange.preset === "all" ? `+${todayTotal} today` : activePeriodLabel}
              </span>
            </div>
            {(excludedParts.length > 0 || (excludedLeadMeta?.demoCount || 0) > 0) && timeRange.preset === "all" && (
              <p className="text-[10px] text-[var(--muted)] mt-1.5 leading-snug">
                {(excludedLeadMeta?.demoCount || 0) > 0
                  ? `Real: ${excludedLeadMeta?.realCount ?? 0} · Demo: ${excludedLeadMeta?.demoCount ?? 0}`
                  : ""}
                {(excludedLeadMeta?.demoCount || 0) > 0 && excludedParts.length > 0 ? " · " : ""}
                {excludedParts.length > 0 ? `Excl. ${excludedParts.join(" · ")}` : ""}
              </p>
            )}
          </Link>

          <Link
            href="/admin/dispatch"
            className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>Booked &amp; Confirmed</span>
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-1.5 mt-3">
              <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
                {bookedCount.toLocaleString("en-IN")}
              </span>
              <span className="text-[11px] font-medium text-[var(--muted)] whitespace-nowrap">
                ₹500 Token
              </span>
            </div>
          </Link>

          <Link
            href="/admin/analytics?tab=profitability"
            className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>GST-Paid Revenue</span>
              <BadgeIndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
                {formatLakhs(grossRevenueGstPaid)}
              </div>
              <p className="text-[11px] font-mono text-[var(--muted)] mt-1.5 leading-snug">
                {formatLakhs(taxableBase)} Base + {formatLakhs(gstPortion)} GST
              </p>
            </div>
          </Link>

          <Link
            href="/admin/leads?tab=price-match"
            className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>Conversion &amp; Reviews</span>
              <Percent className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <div className="flex items-end justify-between gap-2 mt-3">
              <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
                {conversionRate}%
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap inline-flex items-center gap-0.5 ${
                  pendingReviewsCount > 0
                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50"
                    : "bg-[var(--surface2)] text-[var(--muted)] border-[var(--border)]"
                }`}
              >
                {pendingReviewsCount} pending
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </div>
          </Link>
        </div>
      )}

      {/* Row 1.5: Dual-Channel Funnel */}
      {showInitialSkeleton ? (
        <div className="h-32 rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
      ) : d?.funnelData ? (
        <DualChannelFunnelCard {...d.funnelData} />
      ) : null}

      {/* Row 2: 65/35 Executive Workspace Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 min-w-0">
          {showInitialSkeleton ? (
            <div className="h-[360px] rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
          ) : (
            <DashboardClient
              trend={trend}
              sources={d?.sources ?? []}
              initialRecentLeads={d?.recentLeads ?? []}
              initialInternalLeads={d?.triageLeads ?? []}
              internalLeadsCount={pendingReviewsCount}
              conversionRate={Number(conversionRate)}
            />
          )}
        </div>

        <div className="xl:col-span-4 space-y-4 min-w-0" id="action-center">
          <ActionCenterWidget compact scopeKey={scopeKey} />
          <DashboardCostPulseCard compact />
        </div>
      </div>
    </div>
  );
}
