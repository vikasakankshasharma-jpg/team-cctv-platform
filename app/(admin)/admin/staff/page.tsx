import { Suspense } from "react";
import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { PageHeader } from "@/components/admin/PageHeader";
import { StaffAuditHubClient } from "@/components/admin/staff/StaffAuditHubClient";

export const metadata: Metadata = {
  title: "Staff, RBAC & Audit Trail | Command Centre",
  description: "Manage internal staff roles, RBAC permissions, system audit logs, price change history, and AI Gateway usage ledger.",
};

export const dynamic = "force-dynamic";

function safeIso(v: any): string {
  if (v?.toDate && typeof v.toDate === "function") return v.toDate().toISOString();
  if (v) {
    const d = new Date(v);
    if (!isNaN(d.getTime())) return d.toISOString();
  }
  return new Date(0).toISOString();
}

export default async function StaffManagementPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  if (session.role !== "super_admin" && session.role !== "admin" && !session.permissions?.system?.manage_staff) {
    redirect("/admin");
  }
  const sp = searchParams ? await searchParams : {};

  let auditLogs: any[] = [];
  let priceLogs: any[] = [];
  let aiLedger: any[] = [];

  try {
    const [auditByTsSnap, auditByCreatedSnap, priceSnap, aiSnap] = await Promise.all([
      adminDb.collection("audit_logs").orderBy("timestamp", "desc").limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("audit_logs").orderBy("created_at", "desc").limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("price_change_log").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
      adminDb.collection("ai_usage_ledger").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
    ]);

    const mergedAudit = new Map<string, any>();
    for (const doc of [...auditByTsSnap.docs, ...auditByCreatedSnap.docs]) {
      if (mergedAudit.has(doc.id)) continue;
      const data = doc.data() || {};
      mergedAudit.set(doc.id, {
        ...serializeDoc<any>(doc),
        timestamp: safeIso(data.timestamp || data.created_at),
      });
    }
    auditLogs = Array.from(mergedAudit.values())
      .sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 50);
    priceLogs = priceSnap.docs.map((doc: any) => serializeDoc<any>(doc));
    aiLedger = aiSnap.docs.map((doc: any) => ({
      ...serializeDoc<any>(doc),
      created_at: safeIso(doc.data().created_at),
    }));
  } catch (err) {
    console.warn("Failed to load audit/AI ledger data:", err);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={UserCog}
        title="Staff, RBAC & Audit"
        description="Control staff role permissions, inspect immutable audit logs, price change history, and AI Gateway usage."
      />

      <Suspense fallback={null}>
        <StaffAuditHubClient
          auditLogs={auditLogs}
          priceLogs={priceLogs}
          aiLedger={aiLedger}
          defaultTab={sp.tab || "staff"}
        />
      </Suspense>
    </div>
  );
}
