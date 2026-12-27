import { requireAdmin } from "@/lib/auth-server";
import { PromotersSnapshotShell } from "@/components/admin/PromotersSnapshotShell";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Promoter Network | Admin Command Centre",
  description: "Manage your referral partner network, commissions, and performance.",
};

export default async function PromotersAdminPage() {
  const session = await requireAdmin();
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return <PromotersSnapshotShell scopeKey={scopeKey} />;
}
