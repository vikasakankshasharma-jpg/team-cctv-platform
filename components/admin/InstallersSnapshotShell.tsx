"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { InstallersClient } from "@/components/admin/InstallersClient";
import { CursorHistoryDrawer } from "@/components/admin/shared/CursorHistoryDrawer";
import { TeamHubTabs } from "@/components/admin/team/TeamHubTabs";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminInstallersSnapshotPayload } from "@/lib/admin/installers-loader";

interface InstallersSnapshotShellProps {
  scopeKey: string;
}

export function InstallersSnapshotShell({ scopeKey }: InstallersSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminInstallersSnapshotPayload>({
    key: "admin:installers:hub",
    url: "/api/admin/installers/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "team"],
    onUnauthorized: handleUnauthorized,
  });

  const d = snapshot.data;
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TeamHubTabs />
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
        <div className="h-[420px] rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
      ) : (
        <InstallersClient
          initialInstallers={d?.installers ?? []}
          initialApplications={d?.applications ?? []}
        />
      )}
      <CursorHistoryDrawer
        title="Browse All Installers & Technicians (Cursor Paged)"
        sources={[{ collection: "installers", label: "All Installers" }]}
      />
    </div>
  );
}
