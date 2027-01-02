"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/PageHeader";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { LeadPipelineTableClient, type LeadListRow } from "@/components/admin/leads/LeadPipelineTableClient";
import { LeadsHubClient } from "@/components/admin/leads/LeadsHubClient";
import { ChannelHandoffsTab } from "@/components/admin/leads/ChannelHandoffsTab";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminLeadsSnapshotPayload } from "@/lib/admin/leads-loader";

interface LeadsSnapshotShellProps {
  scopeKey: string;
  initialFilter?: string;
  showTest?: boolean;
  defaultTab?: string;
}

function isTestLead(l: LeadListRow): boolean {
  const qId = (l.quoteId || l.id || "").toUpperCase();
  const name = (l.customer_name || "").toLowerCase();
  const phone = (l.customer_mobile || "").trim();
  return (
    qId.startsWith("QT-E2E-") ||
    qId.startsWith("QT-ADMIN-") ||
    qId.startsWith("QT-CRM-") ||
    qId.startsWith("TEST-") ||
    qId.startsWith("LEAD-CRM-") ||
    qId.startsWith("LEAD-TEST-") ||
    qId.includes("CAPSTONE") ||
    name.includes("test user") ||
    name.includes("e2e test") ||
    name.includes("e2e lifecycle") ||
    name.includes("crm test") ||
    name.includes("test wizard") ||
    name.includes("test payment") ||
    name.includes("prospective client") ||
    name.includes("manual walk-in") ||
    name.includes("dummy") ||
    phone === "9999999999" ||
    phone.startsWith("999999999") ||
    phone === "7777777777" ||
    phone === "0000000000" ||
    phone === "1234567890"
  );
}

function countLeadChanges(
  prev: AdminLeadsSnapshotPayload,
  next: AdminLeadsSnapshotPayload
): number {
  const prevMap = new Map<string, LeadListRow>();
  prev.leads.forEach((l) => prevMap.set(l.id, l));
  let changed = 0;
  for (const row of next.leads) {
    const old = prevMap.get(row.id);
    if (
      !old ||
      old.leadStatus !== row.leadStatus ||
      old.status !== row.status ||
      old.total_payable !== row.total_payable ||
      old.isPaid !== row.isPaid ||
      (old.wa_unread_count || 0) !== (row.wa_unread_count || 0) ||
      old.site_visit_date !== row.site_visit_date
    ) {
      changed++;
    }
  }
  const removed = prev.leads.filter((p) => !next.leads.some((n) => n.id === p.id)).length;
  return changed + removed;
}

function LeadsInlineSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-9 w-32 rounded-lg bg-[var(--surface2)] shrink-0" />
        ))}
      </div>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="h-11 bg-[var(--surface2)]/70 border-b border-[var(--border)]" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 px-5 py-4 border-b border-[var(--border)] last:border-0"
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--surface2)] shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-2/5 rounded bg-[var(--surface2)]" />
              <div className="h-2.5 w-1/4 rounded bg-[var(--surface2)]/70" />
            </div>
            <div className="h-6 w-20 rounded-full bg-[var(--surface2)] hidden sm:block" />
            <div className="h-4 w-20 rounded bg-[var(--surface2)] hidden md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LeadsSnapshotShell({
  scopeKey,
  initialFilter = "",
  showTest = false,
  defaultTab = "pipeline",
}: LeadsSnapshotShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeFilterParam = searchParams?.get("filter") ?? initialFilter;
  const activeShowTest = searchParams?.get("show_test") === "true" || showTest;
  const activeTab = searchParams?.get("tab") || defaultTab;

  // Smart-Update interaction guard: prevent rows from jumping while admin is scrolling or typing
  const [isInteracting, setIsInteracting] = useState(false);

  useEffect(() => {
    const mainEl = document.querySelector("main");
    const onScroll = () => {
      if (!mainEl) return;
      setIsInteracting(mainEl.scrollTop > 140);
    };
    mainEl?.addEventListener("scroll", onScroll, { passive: true });
    return () => mainEl?.removeEventListener("scroll", onScroll);
  }, []);

  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminLeadsSnapshotPayload>({
    key: "admin:leads:pipeline",
    url: "/api/admin/leads",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "sales", "dispatch"],
    protectAgainstJump: true,
    isUserInteracting: isInteracting,
    countChanges: countLeadChanges,
    onUnauthorized: handleUnauthorized,
  });

  const [extraLeads, setExtraLeads] = useState<LeadListRow[]>([]);
  const [pagedCursorId, setPagedCursorId] = useState<string | null | undefined>(undefined);
  const [pagedHasMore, setPagedHasMore] = useState<boolean | undefined>(undefined);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Reset paginated extras whenever the base snapshot reloads
  useEffect(() => {
    setExtraLeads([]);
    setPagedCursorId(undefined);
    setPagedHasMore(undefined);
  }, [snapshot.data?.serverTime]);

  const leads = useMemo(() => {
    const base = snapshot.data?.leads ?? [];
    if (extraLeads.length === 0) return base;
    const seen = new Set(base.map((l) => l.id));
    return [...base, ...extraLeads.filter((l) => !seen.has(l.id))];
  }, [snapshot.data?.leads, extraLeads]);

  const effectiveCursorId = pagedCursorId !== undefined ? pagedCursorId : snapshot.data?.nextLeadsCursorId ?? null;
  const effectiveHasMore = pagedHasMore !== undefined ? pagedHasMore : Boolean(snapshot.data?.hasMoreLeads && effectiveCursorId);
  const activeTotalLeads = snapshot.data?.activeTotalLeads;
  const loadedActiveCount = useMemo(
    () => leads.filter((l) => String(l.leadStatus || "").toUpperCase() !== "LOST" && String(l.status || "").toLowerCase() !== "lost").length,
    [leads]
  );

  const handleLoadOlder = useCallback(async () => {
    if (!effectiveCursorId || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(`/api/admin/leads?limit=50&cursorId=${encodeURIComponent(effectiveCursorId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data: AdminLeadsSnapshotPayload = await res.json();
      const incoming = Array.isArray(data.leads) ? data.leads : [];
      setExtraLeads((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
      setPagedCursorId(data.nextLeadsCursorId ?? null);
      setPagedHasMore(Boolean(data.hasMoreLeads && data.nextLeadsCursorId));
    } finally {
      setLoadingOlder(false);
    }
  }, [effectiveCursorId, loadingOlder]);
  const handoffData = snapshot.data?.handoffData ?? {
    summary: {
      totalSwitches: 0,
      webToWaCount: 0,
      waToWebCount: 0,
      resumedCount: 0,
      resumeRatePct: 0,
      medianLatencyMs: null,
      fuzzyFlagCount: 0,
      convertedCount: 0,
    },
    transitions: [],
    fuzzyFlags: [],
  };
  const crossChannelCount = snapshot.data?.crossChannelCount ?? 0;

  const { totalAllLeads, testLeads, genuineLeads, wonLeads, surveyLeads } = useMemo(() => {
    const test = leads.filter(isTestLead);
    const genuine = leads.filter((l) => !isTestLead(l));
    const won = leads.filter((l) => l.isPaid || l.leadStatus === "WON");
    const survey = leads.filter((l) => !!l.site_visit_date || l.leadStatus === "SITE_VISIT");
    return {
      totalAllLeads: leads.length,
      testLeads: test,
      genuineLeads: genuine,
      wonLeads: won,
      surveyLeads: survey,
    };
  }, [leads]);

  let currentFilter = activeFilterParam;
  if (!currentFilter) {
    if (activeShowTest) currentFilter = "all";
    else if (genuineLeads.length > 0) currentFilter = "genuine";
    else currentFilter = "all";
  }

  const displayLeads = useMemo(() => {
    let list = leads;
    if (currentFilter === "genuine") list = genuineLeads;
    else if (currentFilter === "won") list = wonLeads;
    else if (currentFilter === "survey") list = surveyLeads;
    else if (currentFilter === "test") list = testLeads;
    return list.filter((l) => l.leadStatus !== "ARCHIVED" && l.status !== "ARCHIVED");
  }, [leads, currentFilter, genuineLeads, wonLeads, surveyLeads, testLeads]);

  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  const pipelineNode = showInitialSkeleton ? (
    <LeadsInlineSkeleton />
  ) : (
    <div
      className="space-y-4"
      onFocusCapture={() => setIsInteracting(true)}
      onBlurCapture={() => setIsInteracting(false)}
    >
      {snapshot.isQuotaFallback && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm leading-snug">
              <TranslatedText
                tKey="adm_dash_quota_t"
                defaultText="Free Daily Read Limit Reached — Showing Saved Data"
              />
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
              <TranslatedText
                tKey="adm_dash_quota_d"
                defaultText="Today's 50,000 free database reads limit is reached. Showing saved backup data so your work keeps running smoothly."
              />
            </p>
          </div>
        </div>
      )}

      <LeadPipelineTableClient
        leads={displayLeads}
        currentFilter={currentFilter}
        testLeadsCount={testLeads.length}
        segmentCounts={{
          genuine: genuineLeads.length,
          all: totalAllLeads,
          won: wonLeads.length,
          survey: surveyLeads.length,
          test: testLeads.length,
        }}
        hasMoreLeads={effectiveHasMore}
        remainingLeadsCount={
          activeTotalLeads && activeTotalLeads > loadedActiveCount
            ? activeTotalLeads - loadedActiveCount
            : undefined
        }
        loadingOlderLeads={loadingOlder}
        onLoadOlderLeads={handleLoadOlder}
      />
    </div>
  );

  const handoffsNode = showInitialSkeleton ? (
    <LeadsInlineSkeleton />
  ) : (
    <ChannelHandoffsTab
      initialSummary={handoffData.summary}
      initialTransitions={handoffData.transitions}
      initialFuzzyFlags={handoffData.fuzzyFlags}
      totalSyncedLeads={crossChannelCount}
    />
  );

  return (
    <div className="space-y-3">
      <PageHeader
        icon={Users}
        title={<TranslatedText tKey="adm_leads_title" defaultText="Customer Journeys" />}
        description={
          <TranslatedText
            tKey="adm_leads_desc"
            defaultText="Unified Website + WhatsApp customer journeys matched by phone number (91XXXXXXXXXX)"
          />
        }
        badge={
          snapshot.hasSnapshot
            ? activeTotalLeads && activeTotalLeads > loadedActiveCount
              ? `${loadedActiveCount} / ${activeTotalLeads} loaded`
              : `${loadedActiveCount} Journeys`
            : "Loading…"
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill
              isSyncing={snapshot.isSyncing}
              isOffline={snapshot.isOffline}
              isStale={snapshot.isStale}
              isQuotaFallback={snapshot.isQuotaFallback}
              lastSyncedAt={snapshot.lastSyncedAt}
              pendingUpdateCount={snapshot.pendingUpdate?.changeCount || 0}
              error={snapshot.error}
              onRefresh={() => void snapshot.refresh(true)}
              onApplyPending={snapshot.applyPendingUpdate}
            />
            {snapshot.hasSnapshot && !snapshot.isQuotaFallback && (
              <span
                title="Website + WhatsApp sessions matched automatically by phone number (91XXXXXXXXXX)"
                className="inline-flex items-center gap-1.5 text-xs text-[#0F7B4D] dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
                {crossChannelCount} Web ↔ WA Synced
              </span>
            )}
            <Link
              href="/admin/leads?tab=handoffs"
              className="inline-flex items-center text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 hover:bg-amber-100/80 transition-colors whitespace-nowrap"
            >
              Fuzzy Flags ({handoffData.fuzzyFlags.length}) →
            </Link>
            <Link href="/admin/wizard" className="shrink-0">
              <Button
                size="sm"
                className="h-9 px-3.5 text-xs font-semibold rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white whitespace-nowrap"
              >
                <TranslatedText tKey="adm_leads_new_manual" defaultText="+ Quotation Studio" />
              </Button>
            </Link>
          </div>
        }
      />

      <LeadsHubClient
        pipelineContent={pipelineNode}
        handoffsContent={handoffsNode}
        leadsCount={loadedActiveCount}
        industrialLeadsCount={snapshot.data?.industrialLeadsCount ?? 0}
        handoffsCount={handoffData.summary.totalSwitches + handoffData.fuzzyFlags.length}
        priceMatchCount={
          (snapshot.data?.leads || []).filter((l: any) => l.price_match_status === "pending").length
        }
        defaultTab={activeTab}
      />
    </div>
  );
}
