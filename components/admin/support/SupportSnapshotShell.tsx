"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { SupportHubClient } from "@/components/admin/support/SupportHubClient";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminSupportSnapshotPayload } from "@/lib/admin/support-loader";

interface SupportSnapshotShellProps {
  scopeKey: string;
  defaultTab?: string;
}

export function SupportSnapshotShell({
  scopeKey,
  defaultTab = "tickets",
}: SupportSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminSupportSnapshotPayload>({
    key: "admin:support:hub",
    url: "/api/admin/support/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "support"],
    onUnauthorized: handleUnauthorized,
  });

  const d = snapshot.data;
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShieldCheck}
        title="Support, Warranty & AMC"
        description="Unified post-install desk for repair tickets, warranty policies, and AMC renewals."
        badge={d ? `${d.tickets.length} Tickets` : "Loading…"}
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
          <div className="h-[360px] rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
        </div>
      ) : (
        <SupportHubClient
          initialTickets={d?.tickets ?? []}
          availableInstallers={d?.installers ?? []}
          defaultTab={defaultTab}
        />
      )}
    </div>
  );
}
