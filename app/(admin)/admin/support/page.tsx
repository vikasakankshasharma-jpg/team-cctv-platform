import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-server";
import { SupportSnapshotShell } from "@/components/admin/support/SupportSnapshotShell";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  const sp = searchParams ? await searchParams : {};
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-[var(--surface2)]/40 animate-pulse" />}>
      <SupportSnapshotShell scopeKey={scopeKey} defaultTab={sp.tab || "tickets"} />
    </Suspense>
  );
}
