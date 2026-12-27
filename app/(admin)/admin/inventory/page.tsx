import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-server";
import { InventorySnapshotShell } from "@/components/admin/inventory/InventorySnapshotShell";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stock & Procurement Hub | Admin",
  description: "Unified warehouse stock, purchase orders, vendors, serial verification, ledger, and reconciliation.",
};

export default async function InventoryHubPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  const sp = searchParams ? await searchParams : {};
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-[var(--surface2)]/40 animate-pulse" />}>
      <InventorySnapshotShell scopeKey={scopeKey} defaultTab={sp.tab || "stock"} />
    </Suspense>
  );
}
