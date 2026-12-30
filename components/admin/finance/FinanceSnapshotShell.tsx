"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { FinanceHubClient } from "@/components/admin/finance/FinanceHubClient";
import { CursorHistoryDrawer } from "@/components/admin/shared/CursorHistoryDrawer";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type { AdminFinanceSnapshotPayload } from "@/lib/admin/finance-loader";

interface FinanceSnapshotShellProps {
  scopeKey: string;
  canExportTax: boolean;
  defaultTab?: string;
}

export function FinanceSnapshotShell({
  scopeKey,
  canExportTax,
  defaultTab = "payables",
}: FinanceSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<AdminFinanceSnapshotPayload>({
    key: "admin:finance:hub",
    url: "/api/admin/finance/snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "finance"],
    onUnauthorized: handleUnauthorized,
  });

  const d = snapshot.data;
  const showInitialSkeleton = !snapshot.hasSnapshot && (snapshot.isHydrating || snapshot.isSyncing);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Wallet}
        title="Finance & Payouts"
        description="Unified accounts payable, field cash approvals, commissions, GST invoices, cloud budgets, and tax exports."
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
          <div className="h-10 w-96 max-w-full rounded-lg bg-[var(--surface2)]" />
          <div className="h-[380px] rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
        </div>
      ) : (
        <FinanceHubClient
          commissions={d?.commissions ?? []}
          commissionNameMap={d?.commissionNameMap ?? {}}
          commissionStats={d?.commissionStats ?? { totalPending: 0, totalPaid: 0 }}
          verifications={d?.verifications ?? []}
          canExportTax={canExportTax}
          defaultTab={defaultTab}
        />
      )}
      <CursorHistoryDrawer
        title="Full Pan-India Commissions & Verifications Ledger"
        sources={[
          { collection: "commission_records", label: "Commission Records" },
          { collection: "offline_verifications", label: "Offline Verifications" },
        ]}
        allowStateFilter={false}
      />
    </div>
  );
}
