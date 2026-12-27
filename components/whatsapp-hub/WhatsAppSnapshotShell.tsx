"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { WhatsAppAdminHub } from "@/components/whatsapp-hub/WhatsAppAdminHub";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { DEFAULT_ADMIN_SNAPSHOT_TTL_MS } from "@/lib/client/snapshot-cache";
import type {
  AdminWhatsAppAnalytics,
  InboxConversationItem,
} from "@/lib/whatsapp/inbox-service";

interface WhatsAppInboxSnapshotPayload {
  conversations: InboxConversationItem[];
  analytics?: AdminWhatsAppAnalytics;
  liveDeliveryConfigured: boolean;
  serverTime: string;
}

interface WhatsAppSnapshotShellProps {
  scopeKey: string;
}

export function WhatsAppSnapshotShell({ scopeKey }: WhatsAppSnapshotShellProps) {
  const router = useRouter();
  const handleUnauthorized = useCallback(() => {
    router.replace("/admin/login");
  }, [router]);

  const snapshot = useCachedSnapshot<WhatsAppInboxSnapshotPayload>({
    key: "admin:whatsapp:inbox",
    url: "/api/admin/whatsapp/inbox-snapshot",
    scopeKey,
    schemaVersion: 1,
    ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    syncScopes: ["all", "sales"],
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
        <div className="h-[520px] rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
      ) : (
        <WhatsAppAdminHub
          initialConversations={d?.conversations ?? []}
          initialAnalytics={d?.analytics}
          initialLiveConfigured={d?.liveDeliveryConfigured ?? false}
        />
      )}
    </div>
  );
}
