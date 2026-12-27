import { adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { CommissionRecord, Lead } from "@/types";

export interface PartnerDashboardSnapshotPayload {
  partnerName: string;
  referralCode: string;
  stats: {
    totalEarned: number;
    pendingPayout: number;
    totalPaid: number;
    totalLeads: number;
  };
  recentWins: {
    id: string;
    lead_id: string;
    customer_name: string;
    commission_amount: number;
    status: string;
    created_at: string;
  }[];
  pipeline: {
    new: number;
    contacted: number;
    site_visit: number;
    quoted: number;
    won: number;
    lost: number;
  };
  slaBreachesCount: number;
  templates: any[];
  serverTime: string;
}

export async function loadPartnerDashboardSnapshot(
  promoterId: string,
  partnerNameFallback: string
): Promise<{ payload: PartnerDashboardSnapshotPayload; etag: string }> {
  const [commsSnap, leadsSnap, promoterDoc, templatesSnap] = await Promise.all([
    adminDb
      .collection(COLLECTIONS.COMMISSION_RECORDS)
      .where("promoter_id", "==", promoterId)
      .get()
      .catch(() => ({ docs: [] as any[] })),
    adminDb
      .collection(COLLECTIONS.LEADS)
      .where("promoter_id", "==", promoterId)
      .get()
      .catch(() => ({ docs: [] as any[], size: 0 })),
    adminDb.collection(COLLECTIONS.PROMOTERS).doc(promoterId).get(),
    adminDb
      .collection("marketing_templates")
      .where("is_active", "==", true)
      .get()
      .catch(() => ({ docs: [] as any[] })),
  ]);

  let totalEarned = 0;
  let pendingPayout = 0;
  let totalPaid = 0;

  const toIso = (val: any): string =>
    val?.toDate?.()?.toISOString?.() || (typeof val === "string" ? val : "");

  commsSnap.docs.forEach((doc: any) => {
    const data = doc.data() as CommissionRecord;
    const amt = Number(data.commission_amount || 0);
    totalEarned += amt;
    if (data.status === "pending") pendingPayout += amt;
    if (data.status === "paid") totalPaid += amt;
  });

  const recentDocs = [...commsSnap.docs]
    .sort((a: any, b: any) => {
      const ta = new Date(toIso(a.data().created_at)).getTime() || 0;
      const tb = new Date(toIso(b.data().created_at)).getTime() || 0;
      return tb - ta;
    })
    .slice(0, 5);

  // Batch fetch lead customer names in one getAll() RPC (eliminates N+1 loop)
  const leadNameMap = new Map<string, string>();
  const uniqueLeadIds = Array.from(
    new Set(
      recentDocs
        .map((doc: any) => String(doc.data()?.lead_id || "").trim())
        .filter(Boolean)
    )
  );
  if (uniqueLeadIds.length > 0 && typeof adminDb.getAll === "function") {
    try {
      const refs = uniqueLeadIds.map((id) => adminDb.collection(COLLECTIONS.LEADS).doc(id));
      const snaps = await adminDb.getAll(...refs);
      snaps.forEach((s: any) => {
        if (s?.exists) {
          leadNameMap.set(s.id, String((s.data() as Lead)?.customer_name || ""));
        }
      });
    } catch {
      // Non-blocking
    }
  }

  const recentWins = recentDocs.map((doc: any) => {
    const data = doc.data() as CommissionRecord;
    return {
      id: doc.id,
      lead_id: data.lead_id,
      customer_name: leadNameMap.get(data.lead_id) || "",
      commission_amount: Number(data.commission_amount || 0),
      status: data.status,
      created_at: toIso(data.created_at),
    };
  });

  const pipeline = {
    new: 0,
    contacted: 0,
    site_visit: 0,
    quoted: 0,
    won: 0,
    lost: 0,
  };

  const now = new Date();
  let slaBreachesCount = 0;

  leadsSnap.docs.forEach((doc: any) => {
    const data = doc.data() as Lead;
    const status = data.status as keyof typeof pipeline;
    if (pipeline[status] !== undefined) {
      pipeline[status]++;
    }
    if (data.sla_breach_at) {
      const breachDate =
        (data.sla_breach_at as any)?.toDate?.() || new Date(data.sla_breach_at as any);
      if (
        !Number.isNaN(breachDate.getTime()) &&
        breachDate < now &&
        data.status !== "won" &&
        data.status !== "lost" &&
        data.status !== "quoted"
      ) {
        slaBreachesCount++;
      }
    }
  });

  const promoterData = promoterDoc.data() || {};
  const payload: PartnerDashboardSnapshotPayload = {
    partnerName: String(promoterData.name || partnerNameFallback || ""),
    referralCode: String(promoterData.referral_code || ""),
    stats: {
      totalEarned,
      pendingPayout,
      totalPaid,
      totalLeads: leadsSnap.docs.length,
    },
    recentWins,
    pipeline,
    slaBreachesCount,
    templates: templatesSnap.docs.map((doc: any) => toPlainJson({ id: doc.id, ...doc.data() })),
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    promoterId,
    stats: payload.stats,
    pipeline,
    slaBreachesCount,
    recentWins: recentWins.map((w) => [w.id, w.status, w.commission_amount]),
    referralCode: payload.referralCode,
  });

  return { payload, etag };
}
