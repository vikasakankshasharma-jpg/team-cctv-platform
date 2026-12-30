"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DispatchHubClient } from "@/components/admin/dispatch/DispatchHubClient";
import { CursorHistoryDrawer } from "@/components/admin/shared/CursorHistoryDrawer";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminDispatchSnapshotPayload } from "@/lib/admin/dispatch-loader";

interface DispatchSnapshotShellProps {
  scopeKey: string;
  defaultTab?: string;
}

export function DispatchSnapshotShell({ scopeKey, defaultTab = "jobs" }: DispatchSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminDispatchSnapshotPayload>({
    key: "admin:dispatch:hub",
    url: "/api/admin/dispatch/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "dispatch"],
    onUnauthorized: handleUnauthorized,
  });

  const d = snapshot.data;
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-4 pb-8">
      <PageHeader
        icon={Truck}
        title="Site Visits & Dispatch"
        description="Live installation jobs, field territory map, customer bookings, and survey assignments."
        badge={d ? `${d.jobs.length} Jobs · ${d.bookings.length} Bookings` : "Loading…"}
        action={
          <SyncStatusPill
            isSyncing={snapshot.isSyncing}
            isOffline={snapshot.isOffline}
            isStale={snapshot.isStale}
            lastSyncedAt={snapshot.lastSyncedAt}
            error={snapshot.error}
            onRefresh={() => void snapshot.refresh(true)}
          />
        }
      />

      {showInitialSkeleton ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-10 w-80 max-w-full rounded-lg bg-[var(--surface2)]" />
          <div className="h-[420px] rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
        </div>
      ) : (
        <DispatchHubClient
          jobs={d?.jobs ?? []}
          hubs={d?.hubs ?? []}
          installers={d?.installers ?? []}
          bookings={d?.bookings ?? []}
          surveys={d?.surveys ?? []}
          surveyInstallers={d?.surveyInstallers ?? []}
          defaultTab={defaultTab}
        />
      )}
      <CursorHistoryDrawer
        title="Full Pan-India Dispatch & Site Visit History"
        sources={[
          { collection: "jobs", label: "All Jobs" },
          { collection: "site_visit_bookings", label: "All Site Visits" },
        ]}
      />
    </div>
  );
}
