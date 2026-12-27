import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { computeSnapshotEtag, etagMatches } from "@/lib/snapshot-etag";
import { getCachedActionCenter, setCachedActionCenter } from "@/lib/admin/alert-cache";

export async function GET(req: Request) {
  const tStart = performance.now();
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const tAuth = performance.now();

  const url = new URL(req.url);
  const bypassCache = url.searchParams.get("force") === "1";
  const ifNoneMatch = req.headers.get("if-none-match");

  if (!bypassCache) {
    const cached = getCachedActionCenter();
    if (cached) {
      const tEnd = performance.now();
      const headers: Record<string, string> = {
        ETag: cached.etag,
        "Cache-Control": "private, no-store",
        Vary: "Cookie, Authorization",
        "X-Cache-Status": "HIT",
        "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=0.0, total;dur=${(tEnd - tStart).toFixed(1)}`,
      };
      if (etagMatches(ifNoneMatch, cached.etag)) {
        return new NextResponse(null, { status: 304, headers });
      }
      return NextResponse.json(cached.payload, { status: 200, headers });
    }
  }

  try {
    const tDbStart = performance.now();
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
        
      // 5. Sales: Price Matches (matches /admin/price-match subcollection convention without requiring composite index)
      adminDb.collectionGroup("price_match_requests").limit(100).get().catch(() => ({ docs: [] })),
      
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
    const priceMatches = priceMatchesSnap.docs
      .map((doc: any) => {
        const serialized = serializeDoc(doc);
        return {
          ...serialized,
          lead_id: serialized.lead_id || doc.ref?.parent?.parent?.id || null,
        };
      })
      .filter((pm: any) => String(pm.status || "").toLowerCase() === "pending")
      .sort((a: any, b: any) => {
        const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return tB - tA;
      })
      .slice(0, 20);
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

    const tDbEnd = performance.now();
    const payload = {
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
        escalatedLeads,
      },
    };
    const etag = computeSnapshotEtag(payload);
    setCachedActionCenter(payload, etag);

    const tEnd = performance.now();
    const headers: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "X-Cache-Status": "MISS",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(ifNoneMatch, etag)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return NextResponse.json(payload, { status: 200, headers });

  } catch (error: any) {
    console.error("Action Center API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
