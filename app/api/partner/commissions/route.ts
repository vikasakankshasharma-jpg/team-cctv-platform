import { NextResponse } from "next/server";
import { requirePartnerSession } from "@/lib/auth-partner";
import { adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import type { CommissionRecord, Lead } from "@/types";

export async function GET() {
  try {
    const session = await requirePartnerSession();

    // Fetch commission records for partner (bounded for fast portal load)
    const commsSnap = await adminDb
      .collection(COLLECTIONS.COMMISSION_RECORDS)
      .where("promoter_id", "==", session.promoterId)
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    let totalEarned = 0;
    let totalPending = 0;
    let totalPaid = 0;

    // Batch-read referenced leads in 1 round trip instead of N+1 queries
    const leadIds = Array.from(
      new Set(commsSnap.docs.map((d) => (d.data() as CommissionRecord).lead_id).filter(Boolean))
    );
    const leadNameMap = new Map<string, string>();
    if (leadIds.length > 0) {
      const leadRefs = leadIds.map((id) => adminDb.collection(COLLECTIONS.LEADS).doc(id));
      const leadDocs = await adminDb.getAll(...leadRefs).catch(() => []);
      leadDocs.forEach((leadSnap) => {
        if (leadSnap && leadSnap.exists) {
          leadNameMap.set(leadSnap.id, (leadSnap.data() as Lead).customer_name || "Unknown Customer");
        }
      });
    }

    const recordsPromises = commsSnap.docs.map(async (doc) => {
      const data = doc.data() as CommissionRecord;
      
      // Calculate totals
      totalEarned += data.commission_amount;
      if (data.status === "pending") {
        totalPending += data.commission_amount;
      } else if (data.status === "paid") {
        totalPaid += data.commission_amount;
      }

      const customerName = leadNameMap.get(data.lead_id) || "Unknown Customer";

      return {
        id: doc.id,
        ...data,
        customer_name: customerName,
      };
    });

    const records = await Promise.all(recordsPromises);

    return NextResponse.json({
      records,
      summary: {
        totalEarned,
        totalPending,
        totalPaid,
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PARTNER_UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[Partner Commissions GET] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
