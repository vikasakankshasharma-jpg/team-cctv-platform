"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { InstallerDashboardClient } from "@/components/installer/InstallerDashboardClient";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_FIELD_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { InstallerDashboardSnapshotPayload } from "@/lib/installer/dashboard-loader";

interface InstallerDashboardSnapshotShellProps {
  scopeKey: string;
  installerId: string;
  installerName: string;
}

export function InstallerDashboardSnapshotShell({
  scopeKey,
  installerId,
  installerName,
}: InstallerDashboardSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/installer/login");
  }, [router]);

  const snapshot = useCachedSnapshot<InstallerDashboardSnapshotPayload>({
    key: "installer:dashboard:home",
    url: "/api/installer/dashboard",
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
          <div className="h-28 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800"
              />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800" />
        </div>
      ) : (
        <InstallerDashboardClient
          installerId={d?.installerId || installerId}
          installerName={d?.installerName || installerName}
          walletBalance={d?.walletBalance ?? 0}
          slaScore={d?.slaScore ?? 100}
          jobsCompleted={d?.jobsCompleted ?? 0}
          activeLeads={d?.activeLeads ?? []}
        />
      )}
    </div>
  );
}
