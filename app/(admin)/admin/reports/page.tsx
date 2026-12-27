import { requireAdmin } from "@/lib/auth-server";
import { ReportsSnapshotShell } from "@/components/admin/ReportsSnapshotShell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Analytics & Transactions | Intelligence Hub",
  description: "Deep dive into sales trends, conversion metrics, and transaction ledgers.",
};

export const dynamic = "force-dynamic";

export default async function ReportsAdminPage() {
  const session = await requireAdmin();
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return <ReportsSnapshotShell scopeKey={scopeKey} />;
}
