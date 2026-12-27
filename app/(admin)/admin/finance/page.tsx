import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-server";
import { FinanceSnapshotShell } from "@/components/admin/finance/FinanceSnapshotShell";

export const metadata: Metadata = {
  title: "Finance & Payouts Hub | Admin",
  description: "Unified payables, field cash approvals, commissions, GST invoices, cloud budgets, and tax exports.",
};

export const dynamic = "force-dynamic";

export default async function FinanceDashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  const sp = searchParams ? await searchParams : {};
  // Always compute export authorization strictly server-side from verified session claims.
  const canExportTax =
    session.role === "super_admin" ||
    session.role === "admin" ||
    session.role === "external_ca" ||
    session.permissions?.financial?.export_tax_reports === true;
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-[var(--surface2)]/40 animate-pulse" />}>
      <FinanceSnapshotShell
        scopeKey={scopeKey}
        canExportTax={canExportTax}
        defaultTab={sp.tab || "payables"}
      />
    </Suspense>
  );
}
