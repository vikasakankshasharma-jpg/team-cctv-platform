import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { AuditLogClient } from "@/components/admin/AuditLogClient";
import { PricingStudioTabs } from "@/components/admin/pricing/PricingStudioTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Price Audit Log | Compliance Hub",
  description: "Review historical price adjustments and administrative overhead changes.",
};

export const dynamic = "force-dynamic";

export default async function PriceLogsPage() {
  await requireAdmin();

  let logs: any[] = [];
  try {
    const snapshot = await adminDb.collection("price_change_log")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    logs = snapshot.docs.map((doc) => serializeDoc(doc));
  } catch (err) {
    console.warn("⚠️ Failed to load price change logs from Firestore:", err);
  }

  return (
    <div className="space-y-4 pb-10">
      <PricingStudioTabs />
      <AuditLogClient initialLogs={logs as any[]} />
    </div>
  );
}
