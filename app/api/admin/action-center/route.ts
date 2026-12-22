import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";

export async function GET() {
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    const [
      pendingOfflineSnap,
      pendingCommissionsSnap,
      inventorySnap,
      stalledDispatchesSnap,
      priceMatchesSnap,
      staleLeadsSnap,
      escalatedLeadsSnap,
      pendingDeliveriesSnap,
      pendingCashSnap,
      expiredAcceptJobsSnap,
      declinedAcceptJobsSnap
    ] = await Promise.all([
      // 1. Finance: Offline Verifications
      adminDb.collection("offline_verifications").where("status", "==", "pending").limit(20).get().catch(() => ({ docs: [] })),
      
      // 2. Finance: Pending Commissions
      adminDb.collection("commission_records").where("status", "==", "pending").limit(20).get().catch(() => ({ docs: [] })),
      
      // 3. Operations: Inventory
      adminDb.collection("inventory").limit(50).get().catch(() => ({ docs: [] })),
      
      // 4. Operations: Stalled Dispatches (Paid but not dispatched)
      adminDb.collection("quotes")
        .where("status", "in", ["PAID", "BOOKED"])
        .where("delivery_status", "==", "PENDING")
        .limit(20)
        .get()
        .catch(() => ({ docs: [] })),
        
      // 5. Sales: Price Matches
      adminDb.collection("price_match_requests").where("status", "==", "pending").limit(20).get().catch(() => ({ docs: [] })),
      
      // 6. Sales: Stale Leads (fetch 'new', limit 30)
      adminDb.collection("leads")
        .where("status", "==", "new")
        .limit(30)
        .get()
        .catch(() => ({ docs: [] })),
        
      // 7. Sales: Escalated Leads
      adminDb.collection("leads").where("is_escalated", "==", true).limit(20).get().catch(() => ({ docs: [] })),

      // 8. Operations: Pending Deliveries (dispatched but not yet delivered)
      adminDb.collection("quotes")
        .where("delivery_status", "==", "DISPATCHED")
        .limit(20)
        .get()
        .catch(() => ({ docs: [] })),

      // 9. Finance: Pending Cash Settlements (staff collected cash, not yet deposited)
      adminDb.collection("pending_cash_settlements").where("status", "==", "pending").limit(20).get().catch(() => ({ docs: [] })),

      // 10. Operations HIGH PRIORITY: Jobs where assigned service person timed out or declined
      adminDb.collection("jobs").where("acceptance_status", "==", "expired").limit(20).get().catch(() => ({ docs: [] })),
      adminDb.collection("jobs").where("acceptance_status", "==", "declined").limit(20).get().catch(() => ({ docs: [] }))
    ]);

    // Helper to safely serialize Firestore data
    const serializeDoc = (doc: any) => {
      const data = doc.data();
      // Basic shallow serialization for known timestamp fields
      if (data.created_at?.toDate) data.created_at = data.created_at.toDate().toISOString();
      if (data.updated_at?.toDate) data.updated_at = data.updated_at.toDate().toISOString();
      if (data.paid_at?.toDate) data.paid_at = data.paid_at.toDate().toISOString();
      return { id: doc.id, ...data };
    };

    // Format Finance
    const pendingOffline = pendingOfflineSnap.docs.map(serializeDoc);
    const pendingCommissions = pendingCommissionsSnap.docs.map(serializeDoc);

    // Format Operations
    const inventory = inventorySnap.docs.map(serializeDoc);
    const lowStock = inventory.filter(i => (i.availableQty || 0) <= (i.minStockLevel || 0));
    
    // For stalled dispatches, we also need to ensure they were paid > 24 hours ago.
    let stalledDispatches = stalledDispatchesSnap.docs.map(serializeDoc);
    stalledDispatches = stalledDispatches.filter(q => {
      if (!q.paid_at) return true;
      const paidAt = new Date(q.paid_at);
      return paidAt < twentyFourHoursAgo;
    });

    // Format Sales
    const priceMatches = priceMatchesSnap.docs.map(serializeDoc);
    const escalatedLeads = escalatedLeadsSnap.docs.map(serializeDoc);
    
    let staleLeads = staleLeadsSnap.docs.map(serializeDoc);
    staleLeads = staleLeads.filter(l => {
      if (!l.created_at) return false;
      const createdAt = new Date(l.created_at);
      return createdAt <= fortyEightHoursAgo;
    });

    // Format Deliveries & Cash
    const pendingDeliveries = pendingDeliveriesSnap.docs.map(serializeDoc);
    const pendingCash = pendingCashSnap.docs.map(serializeDoc);

    // High-priority unassigned / unresponsive acceptance jobs
    const seenUnack = new Set<string>();
    const unacknowledgedJobs = [...expiredAcceptJobsSnap.docs, ...declinedAcceptJobsSnap.docs]
      .filter((d: any) => {
        if (seenUnack.has(d.id)) return false;
        seenUnack.add(d.id);
        return true;
      })
      .map(serializeDoc)
      .filter((j: any) => !["completed", "audited", "cancelled"].includes(String(j.status || "")));

    return NextResponse.json({
      success: true,
      finance: {
        offline: pendingOffline,
        commissions: pendingCommissions,
        pendingCash,
      },
      operations: {
        lowStock,
        stalledDispatches,
        pendingDeliveries,
        unacknowledgedJobs,
      },
      sales: {
        priceMatches,
        staleLeads,
        escalatedLeads
      }
    });

  } catch (error: any) {
    console.error("Action Center API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
