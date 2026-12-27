"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { PartnerDashboardClient } from "@/components/partner/PartnerDashboardClient";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_FIELD_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { PartnerDashboardSnapshotPayload } from "@/lib/partner/dashboard-loader";

interface PartnerDashboardSnapshotShellProps {
  scopeKey: string;
  partnerName: string;
}

export function PartnerDashboardSnapshotShell({
  scopeKey,
  partnerName,
}: PartnerDashboardSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/partner/login");
  }, [router]);

  const snapshot = useCachedSnapshot<PartnerDashboardSnapshotPayload>({
    key: "partner:dashboard:home",
    url: "/api/partner/dashboard",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_FIELD_SNAPSHOT_TTL_MS,
    onUnauthorized: handleUnauthorized,
  });

  const d = snapshot.data;
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end">
        <SyncStatusPill
          isSyncing={snapshot.isSyncing}
          isOffline={snapshot.isOffline}
          isStale={snapshot.isStale}
          lastSyncedAt={snapshot.lastSyncedAt}
          error={snapshot.error}
          onRefresh={() => void snapshot.refresh(true)}
        />
      </div>

      {showInitialSkeleton ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-36 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800"
              />
            ))}
          </div>
          <div className="h-60 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800" />
        </div>
      ) : (
        <PartnerDashboardClient
          partnerName={d?.partnerName || partnerName}
          referralCode={d?.referralCode || ""}
          stats={
            d?.stats ?? {
              totalEarned: 0,
              pendingPayout: 0,
              totalPaid: 0,
              totalLeads: 0,
            }
          }
          recentWins={d?.recentWins ?? []}
          pipeline={d?.pipeline}
          slaBreachesCount={d?.slaBreachesCount ?? 0}
          templates={d?.templates ?? []}
        />
      )}
    </div>
  );
}
