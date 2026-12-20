import { Suspense } from "react";
import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { COLLECTIONS } from "@/lib/firebase-client";
import type { Promoter } from "@/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { FinanceHubClient } from "@/components/admin/finance/FinanceHubClient";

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
  const canExportTax =
    session.role === "super_admin" ||
    session.role === "admin" ||
    session.role === "external_ca" ||
    session.permissions?.financial?.export_tax_reports === true;

  let commissions: any[] = [];
  let verifications: any[] = [];
  const commissionNameMap: Record<string, { name: string; role: string }> = {};

  try {
    const [commSnap, verSnap, promSnap, salesSnap] = await Promise.all([
      adminDb.collection(COLLECTIONS.COMMISSION_RECORDS).orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
      adminDb.collection("offline_verifications").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
      adminDb.collection(COLLECTIONS.PROMOTERS).limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("salespeople").limit(50).get().catch(() => ({ docs: [] })),
    ]);

    commissions = commSnap.docs.map((doc: any) => serializeDoc(doc));
    verifications = verSnap.docs.map((doc: any) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        created_at: data.created_at?.toDate ? data.created_at.toDate().toISOString() : data.created_at,
        resolved_at: data.resolved_at?.toDate ? data.resolved_at.toDate().toISOString() : data.resolved_at,
      };
    });

    promSnap.docs.forEach((doc: any) => {
      const data = doc.data() as Promoter;
      commissionNameMap[doc.id] = { name: data.name, role: "Promoter" };
    });
    salesSnap.docs.forEach((doc: any) => {
      const data = doc.data();
      commissionNameMap[doc.id] = { name: data.name || data.full_name, role: "Sales" };
    });
  } catch (err) {
    console.warn("Failed to load finance hub data:", err);
  }

  const commissionStats = {
    totalPending: commissions
      .filter((c) => c.status === "pending")
      .reduce((acc, c) => acc + (c.commission_amount || 0), 0),
    totalPaid: commissions
      .filter((c) => c.status === "paid")
      .reduce((acc, c) => acc + (c.commission_amount || 0), 0),
  };

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Wallet}
        title="Finance & Payouts"
        description="Unified accounts payable, field cash approvals, commissions, GST invoices, cloud budgets, and tax exports."
      />

      <Suspense fallback={null}>
        <FinanceHubClient
          commissions={commissions}
          commissionNameMap={commissionNameMap}
          commissionStats={commissionStats}
          verifications={verifications}
          canExportTax={canExportTax}
          defaultTab={sp.tab || "payables"}
        />
      </Suspense>
    </div>
  );
}
