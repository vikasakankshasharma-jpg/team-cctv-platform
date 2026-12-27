import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";
import { OverviewSnapshotShell } from "@/components/admin/OverviewSnapshotShell";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Executive Overview | Admin Console",
  description:
    "Real-time operational command center, priority lead triage, and 18% GST-paid revenue metrics for TEAM CCTV.",
};

export default async function AdminDashboard() {
  const session = await requireAdmin();
  const normalizedRole = String(session.role || "").toLowerCase();
  if (
    ["sales_staff", "dispatch_coordinator", "inventory_admin", "internal_accountant", "external_ca"].includes(
      normalizedRole
    )
  ) {
    redirect(getDashboardPathForRole(normalizedRole));
  }

  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;
  return <OverviewSnapshotShell scopeKey={scopeKey} />;
}
