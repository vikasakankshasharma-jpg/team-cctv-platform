import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import type { Promoter } from "@/types";
import { CommissionLedgerClient } from "@/components/admin/CommissionLedgerClient";
import { COLLECTIONS } from "@/lib/firebase-client";

export const dynamic = "force-dynamic";

export default async function CommissionAdminPage() {
  await requireAdmin();

  let commissions: any[] = [];
  const nameMap: Record<string, { name: string, role: string }> = {};

  try {
    const snapshot = await adminDb.collection(COLLECTIONS.COMMISSION_RECORDS)
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    commissions = snapshot.docs.map((doc) => serializeDoc(doc));

    const promotersSnapshot = await adminDb.collection(COLLECTIONS.PROMOTERS).limit(50).get();
    promotersSnapshot.docs.forEach(doc => {
      const data = doc.data() as Promoter;
      nameMap[doc.id] = { name: data.name, role: "Promoter" };
    });

    const salespersonsSnapshot = await adminDb.collection("salespeople").limit(50).get();
    salespersonsSnapshot.docs.forEach(doc => {
      const data = doc.data();
      nameMap[doc.id] = { name: data.name || data.full_name, role: "Sales" };
    });
  } catch (err) {
    console.warn("⚠️ Failed to load commissions from Firestore:", err);
  }

  const stats = {
    totalPending: commissions
      .filter(c => c.status === "pending")
      .reduce((acc, c) => acc + (c.commission_amount || 0), 0),
    totalPaid: commissions
      .filter(c => c.status === "paid")
      .reduce((acc, c) => acc + (c.commission_amount || 0), 0),
  };

  return (
    <CommissionLedgerClient
      initialRecords={commissions}
      nameMap={nameMap}
      stats={stats}
    />
  );
}
