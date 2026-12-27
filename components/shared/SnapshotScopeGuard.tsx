"use client";

import { useEffect } from "react";
import { setSnapshotScope } from "@/lib/client/snapshot-cache";

interface SnapshotScopeGuardProps {
  scopeKey: string;
}

/**
 * Binds the current authenticated user's `${role}:${uid}` scope for the IndexedDB
 * snapshot cache. Switching accounts on a shared device automatically wipes the
 * previous user's cached snapshots.
 */
export function SnapshotScopeGuard({ scopeKey }: SnapshotScopeGuardProps) {
  if (typeof window !== "undefined" && scopeKey) {
    setSnapshotScope(scopeKey);
  }

  useEffect(() => {
    if (scopeKey) {
      setSnapshotScope(scopeKey);
    }
  }, [scopeKey]);

  return null;
}
