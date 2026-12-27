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

  const leads = useMemo(() => snapshot.data?.leads ?? [], [snapshot.data?.leads]);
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
                defaultText="Firestore Free Spark Quota Active — Showing Cached Telemetry"
              />
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
              <TranslatedText
                tKey="adm_dash_quota_d"
                defaultText="Google Cloud Firestore daily read quota has reached the 50k reads limit on the Spark Plan. Displaying cached operational metrics so you can navigate the system smoothly."
              />
            </p>
          </div>
        </div>
      )}

      {/* 1-Click Interactive Pipeline Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <Link href="/admin/leads?filter=genuine" className="shrink-0">
          <Button
            variant={currentFilter === "genuine" ? "default" : "outline"}
            size="sm"
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_genuine" defaultText="Genuine Clients" /> ({genuineLeads.length})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=all" className="shrink-0">
          <Button
            variant={currentFilter === "all" ? "default" : "outline"}
            size="sm"
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_all" defaultText="All Pipeline" /> ({totalAllLeads})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=won" className="shrink-0">
          <Button
            variant={currentFilter === "won" ? "default" : "outline"}
            size="sm"
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_won" defaultText="Won / Paid" /> ({wonLeads.length})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=survey" className="shrink-0">
          <Button
            variant={currentFilter === "survey" ? "default" : "outline"}
            size="sm"
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_survey" defaultText="Site Surveys" /> ({surveyLeads.length})
          </Button>
        </Link>
        {testLeads.length > 0 && (
          <Link href="/admin/leads?filter=test" className="shrink-0">
            <Button
              variant={currentFilter === "test" ? "default" : "outline"}
              size="sm"
              className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug border-dashed"
            >
              <TranslatedText tKey="adm_leads_tab_test" defaultText="Test Records" /> ({testLeads.length})
            </Button>
          </Link>
        )}
      </div>

      <LeadPipelineTableClient
        leads={displayLeads}
        currentFilter={currentFilter}
        testLeadsCount={testLeads.length}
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
    />
  );

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Users}
        title={<TranslatedText tKey="adm_leads_title" defaultText="Customer Journeys" />}
        description={
          <TranslatedText
            tKey="adm_leads_desc"
            defaultText="Unified Website + WhatsApp quotation journeys synced by canonical mobile number (91XXXXXXXXXX)"
          />
        }
        badge={snapshot.hasSnapshot ? `${leads.length} Journeys` : "Loading…"}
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
              <span className="inline-flex items-center gap-1.5 text-xs text-[#0F7B4D] dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
                {crossChannelCount} Web ↔ WA Synced
              </span>
            )}
            <Link href="/admin/wizard" className="shrink-0">
              <Button
                size="sm"
                className="h-9 px-3.5 text-xs font-semibold rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white"
              >
                <TranslatedText tKey="adm_leads_new_manual" defaultText="+ Quotation Studio" />
              </Button>
            </Link>
          </div>
        }
      />

      {/* Compact Identity Sync Banner */}
      <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#475569] dark:text-zinc-300">
          <span className="w-2 h-2 rounded-full bg-[#0057D9] shrink-0" />
          <span>
            Unified by canonical phone{" "}
            <span className="font-mono font-semibold text-[#0F172A] dark:text-white">91XXXXXXXXXX</span> · Website + WhatsApp sessions merged automatically ·{" "}
            <strong className="text-[#0F172A] dark:text-white">{crossChannelCount}</strong> cross-channel journeys
          </span>
        </div>
        <Link
          href="/admin/leads?tab=handoffs"
          className="font-semibold text-[#0057D9] dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Fuzzy Flags ({handoffData.fuzzyFlags.length}) →
        </Link>
      </div>

      <LeadsHubClient
        pipelineContent={pipelineNode}
        handoffsContent={handoffsNode}
        leadsCount={leads.length}
        handoffsCount={handoffData.summary.totalSwitches + handoffData.fuzzyFlags.length}
        defaultTab={activeTab}
      />
    </div>
  );
}
