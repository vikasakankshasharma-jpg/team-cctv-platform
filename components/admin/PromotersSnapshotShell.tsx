"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { PromotersClient } from "@/components/admin/PromotersClient";
import { CursorHistoryDrawer } from "@/components/admin/shared/CursorHistoryDrawer";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminPromotersSnapshotPayload } from "@/lib/admin/promoters-loader";

interface PromotersSnapshotShellProps {
  scopeKey: string;
}

export function PromotersSnapshotShell({ scopeKey }: PromotersSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminPromotersSnapshotPayload>({
    key: "admin:promoters:hub",
    url: "/api/admin/promoters/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "team", "finance"],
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
        <div className="h-[420px] rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
      ) : (
        <PromotersClient
          initialPromoters={d?.promoters ?? []}
          availableLayouts={d?.cardLayouts ?? []}
        />
      )}
      <CursorHistoryDrawer
        title="Browse All Promoters & Partners (Cursor Paged)"
        sources={[{ collection: "promoters", label: "All Promoters" }]}
      />
    </div>
  );
}
