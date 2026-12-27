import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import { SalespersonDashboardSnapshotShell } from "@/components/salesperson/SalespersonDashboardSnapshotShell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sales Dashboard | TEAM CCTV",
};

export const dynamic = "force-dynamic";

const ALLOWED_SALES_ROLES = ["sales_staff", "sales_manager", "admin", "super_admin"];

export default async function SalespersonDashboard() {
  const session = await verifySession();
  const role = String(session.role || "").toLowerCase();
  if (!session.isAuthenticated || !ALLOWED_SALES_ROLES.includes(role)) {
    redirect("/admin/login");
  }

  const scopeKey = `${role}:${session.uid || session.user?.uid || "sales"}`;
  return <SalespersonDashboardSnapshotShell scopeKey={scopeKey} />;
}
