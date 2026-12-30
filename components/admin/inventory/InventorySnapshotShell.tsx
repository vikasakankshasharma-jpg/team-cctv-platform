"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { Database } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { InventoryHubClient } from "@/components/admin/inventory/InventoryHubClient";
import { CursorHistoryDrawer } from "@/components/admin/shared/CursorHistoryDrawer";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminInventoryHubSnapshotPayload } from "@/lib/admin/inventory-loader";

interface InventorySnapshotShellProps {
  scopeKey: string;
  defaultTab?: string;
}

export function InventorySnapshotShell({
  scopeKey,
  defaultTab = "stock",
}: InventorySnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminInventoryHubSnapshotPayload>({
    key: "admin:inventory:hubs",
    url: "/api/admin/inventory/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "inventory"],
    onUnauthorized: handleUnauthorized,
  });

  const hubs = snapshot.data?.hubs ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Database}
        title="Stock & Procurement"
        description="Unified warehouse stock across live hubs, purchase orders, vendors, serial tracking, and ledger reconciliation."
        badge={snapshot.hasSnapshot ? `${hubs.length} Live Hubs` : "Loading…"}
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

      <InventoryHubClient initialHubs={hubs} defaultTab={defaultTab} />
      <CursorHistoryDrawer
        title="Browse Full Product Catalog (Cursor Paged)"
        sources={[{ collection: "products", label: "All Products" }]}
        allowStateFilter={false}
      />
    </div>
  );
}
