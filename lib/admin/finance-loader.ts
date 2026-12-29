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
    const [pendingCommSnap, recentCommSnap, pendingVerSnap, recentVerSnap, promSnap, salesSnap] = await Promise.all([
      adminDb
        .collection(COLLECTIONS.COMMISSION_RECORDS)
        .where("status", "==", "pending")
        .get()
        .catch(() => ({ docs: [] })),
      adminDb
        .collection(COLLECTIONS.COMMISSION_RECORDS)
        .orderBy("created_at", "desc")
        .limit(150)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb
        .collection("offline_verifications")
        .where("status", "==", "pending")
        .get()
        .catch(() => ({ docs: [] })),
      adminDb
        .collection("offline_verifications")
        .orderBy("created_at", "desc")
        .limit(150)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection(COLLECTIONS.PROMOTERS).limit(500).get().catch(() => ({ docs: [] })),
      adminDb.collection("salespeople").limit(500).get().catch(() => ({ docs: [] })),
    ]);

    const commById = new Map<string, any>();
    [...pendingCommSnap.docs, ...recentCommSnap.docs].forEach((doc: any) => {
      if (!commById.has(doc.id)) commById.set(doc.id, toPlainJson(serializeDoc(doc)));
    });
    commissions = Array.from(commById.values());

    const verById = new Map<string, any>();
    [...pendingVerSnap.docs, ...recentVerSnap.docs].forEach((doc: any) => {
      if (verById.has(doc.id)) return;
      const data = doc.data();
      verById.set(
        doc.id,
        toPlainJson({
          id: doc.id,
          ...data,
          created_at: data.created_at?.toDate ? data.created_at.toDate().toISOString() : data.created_at,
          resolved_at: data.resolved_at?.toDate ? data.resolved_at.toDate().toISOString() : data.resolved_at,
        })
      );
    });
    verifications = Array.from(verById.values());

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
