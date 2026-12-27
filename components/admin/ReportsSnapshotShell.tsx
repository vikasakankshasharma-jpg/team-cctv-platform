"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { ReportsClient } from "@/components/admin/ReportsClient";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminReportsSnapshotPayload } from "@/lib/admin/reports-loader";

interface ReportsSnapshotShellProps {
  scopeKey: string;
}

export function ReportsSnapshotShell({ scopeKey }: ReportsSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminReportsSnapshotPayload>({
    key: "admin:reports:hub",
    url: "/api/admin/reports/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "sales", "finance"],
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
          isQuotaFallback={snapshot.isQuotaFallback}
          lastSyncedAt={snapshot.lastSyncedAt}
          error={snapshot.error}
          onRefresh={() => void snapshot.refresh(true)}
        />
      </div>

      {showInitialSkeleton ? (
        <div className="h-[460px] rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
      ) : (
        <ReportsClient
          data={d?.reportEntries ?? []}
          products={d?.products ?? []}
          promoters={d?.promoters ?? []}
        />
      )}
    </div>
  );
}
