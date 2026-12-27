import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { COLLECTIONS } from "@/lib/constants";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Promoter } from "@/types";

export interface AdminFinanceSnapshotPayload {
  commissions: any[];
  verifications: any[];
  commissionNameMap: Record<string, { name: string; role: string }>;
  commissionStats: {
    totalPending: number;
    totalPaid: number;
  };
  serverTime: string;
}

export async function loadAdminFinanceSnapshot(): Promise<{
  payload: AdminFinanceSnapshotPayload;
  etag: string;
}> {
  let commissions: any[] = [];
  let verifications: any[] = [];
  const commissionNameMap: Record<string, { name: string; role: string }> = {};

  try {
    const [commSnap, verSnap, promSnap, salesSnap] = await Promise.all([
      adminDb
        .collection(COLLECTIONS.COMMISSION_RECORDS)
        .orderBy("created_at", "desc")
        .limit(100)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb
        .collection("offline_verifications")
        .orderBy("created_at", "desc")
        .limit(100)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection(COLLECTIONS.PROMOTERS).limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("salespeople").limit(50).get().catch(() => ({ docs: [] })),
    ]);

    commissions = commSnap.docs.map((doc: any) => toPlainJson(serializeDoc(doc)));
    verifications = verSnap.docs.map((doc: any) => {
      const data = doc.data();
      return toPlainJson({
        id: doc.id,
        ...data,
        created_at: data.created_at?.toDate ? data.created_at.toDate().toISOString() : data.created_at,
        resolved_at: data.resolved_at?.toDate ? data.resolved_at.toDate().toISOString() : data.resolved_at,
      });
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
    console.warn("Failed to load finance snapshot:", err);
  }

  const commissionStats = {
    totalPending: commissions
      .filter((c) => c.status === "pending")
      .reduce((acc, c) => acc + Number(c.commission_amount || 0), 0),
    totalPaid: commissions
      .filter((c) => c.status === "paid")
      .reduce((acc, c) => acc + Number(c.commission_amount || 0), 0),
  };

  const payload: AdminFinanceSnapshotPayload = {
    commissions,
    verifications,
    commissionNameMap,
    commissionStats,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    commissionStats,
    commissions: commissions.map((c: any) => [c.id, c.status, c.commission_amount || 0]),
    verifications: verifications.map((v: any) => [v.id, v.status, v.amount || 0]),
  });

  return { payload, etag };
}
