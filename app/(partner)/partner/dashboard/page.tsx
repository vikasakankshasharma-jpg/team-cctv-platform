import { redirect } from "next/navigation";
import { verifyPartnerSession } from "@/lib/auth-partner";
import { PartnerDashboardSnapshotShell } from "@/components/partner/PartnerDashboardSnapshotShell";

export const dynamic = "force-dynamic";

export default async function PartnerDashboardPage() {
  const session = await verifyPartnerSession();
  if (!session.isAuthenticated || !session.promoterId) redirect("/partner/login");

  const scopeKey = `partner:${session.promoterId}`;
  return (
    <PartnerDashboardSnapshotShell
      scopeKey={scopeKey}
      partnerName={session.promoterName || ""}
    />
  );
}
