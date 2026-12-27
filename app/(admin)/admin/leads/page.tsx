import React, { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-server";
import { LeadsSnapshotShell } from "@/components/admin/leads/LeadsSnapshotShell";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams?: Promise<{ show_test?: string; filter?: string; tab?: string }>;
}) {
  const session = await requireAdmin();
  const params = searchParams ? await searchParams : {};
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-[var(--surface2)]/40 animate-pulse" />}>
      <LeadsSnapshotShell
        scopeKey={scopeKey}
        initialFilter={params.filter || ""}
        showTest={params.show_test === "true"}
        defaultTab={params.tab || "pipeline"}
      />
    </Suspense>
  );
}
