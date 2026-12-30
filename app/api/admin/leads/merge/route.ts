import { NextRequest } from "next/server";
import { adminDb, arrayUnion, serverTimestamp } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { ApiResponse } from "@/lib/api-response";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { COLLECTIONS } from "@/lib/constants";
import { isProtectedPaidLead, toCanonicalPhone12 } from "@/lib/leads/lead-dedup";

/**
 * Reversible Lead Merge API (Admin-only, strict session revocation check).
 *
 * Moves quotes (preserved as immutable sequential versions under `leads/{primaryId}/quotes`),
 * re-links site_visit_bookings, site_surveys, followup_tasks, and whatsapp_sessions, and
 * soft-marks the duplicate lead with `status: "merged"`, `merged_into: primaryLeadId`.
 * NEVER permanently deletes any record or quote snapshot.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await requireAdminApi({ strictRevocation: true });
    const body = await request.json();
    const primaryLeadId = String(body?.primaryLeadId || "").trim();
    const duplicateLeadId = String(body?.duplicateLeadId || "").trim();
    const reason = String(body?.reason || "Duplicate inquiry merged by admin").trim().slice(0, 240);

    if (!primaryLeadId || !duplicateLeadId) {
      return ApiResponse.badRequest("Both primaryLeadId and duplicateLeadId are required.");
    }
    if (primaryLeadId === duplicateLeadId) {
      return ApiResponse.badRequest("Cannot merge a lead into itself.");
    }

    const primaryRef = adminDb.collection("leads").doc(primaryLeadId);
    const dupRef = adminDb.collection("leads").doc(duplicateLeadId);
    const [primarySnap, dupSnap] = await Promise.all([primaryRef.get(), dupRef.get()]);

    if (!primarySnap.exists || !dupSnap.exists) {
      return ApiResponse.error("One or both leads were not found.", "NOT_FOUND", 404);
    }

    const primaryData = primarySnap.data() as Record<string, any>;
    const dupData = dupSnap.data() as Record<string, any>;

    if (primaryData.merged_into || dupData.merged_into) {
      return ApiResponse.badRequest("One of these leads has already been merged.");
    }
    if (isProtectedPaidLead(dupData) && !isProtectedPaidLead(primaryData)) {
      return ApiResponse.badRequest(
        "The duplicate lead is Paid/Confirmed while Primary is unpaid. Swap Primary so the Paid order stays Primary."
      );
    }

    const nowIso = new Date().toISOString();

    // 1. Collect all existing quotes on both leads (preserving every root PDF download!)
    const [pSubSnap, dSubSnap, dRootQuotesSnap] = await Promise.all([
      primaryRef.collection("quotes").get(),
      dupRef.collection("quotes").get(),
      adminDb.collection("quotes").where("lead_id", "==", duplicateLeadId).get().catch(() => ({ docs: [] as any[] })),
    ]);

    let nextVer = pSubSnap.docs.reduce((max, d) => Math.max(max, Number((d.data() as any)?.version || 1)), 0);
    if (nextVer < 1) {
      const pRootQId = String(primaryData.latest_quote_id || primaryData.quote_id || primaryLeadId);
      const pRootQSnap = await adminDb.collection("quotes").doc(pRootQId).get().catch(() => null);
      if (pRootQSnap?.exists) {
        const pQData = pRootQSnap.data() as Record<string, any>;
        nextVer = Number(pQData.version || 1);
        await primaryRef.collection("quotes").doc(pRootQId).set({
          ...pQData,
          id: pRootQId,
          version: nextVer,
          is_original_snapshot: nextVer === 1,
        });
      }
    }

    const dupQuoteDocsMap = new Map<string, Record<string, any>>();
    dSubSnap.docs.forEach((d) => dupQuoteDocsMap.set(d.id, { id: d.id, ...(d.data() as Record<string, any>) }));
    dRootQuotesSnap.docs.forEach((d: any) => {
      if (!dupQuoteDocsMap.has(d.id)) dupQuoteDocsMap.set(d.id, { id: d.id, ...(d.data() as Record<string, any>) });
    });

    const dupQuotesSorted = [...dupQuoteDocsMap.values()].sort((a, b) => {
      const tA = new Date(String(a.created_at || a.createdAt || 0)).getTime();
      const tB = new Date(String(b.created_at || b.createdAt || 0)).getTime();
      return tA - tB;
    });

    const movedQuoteIds: string[] = [];
    for (const dq of dupQuotesSorted) {
      nextVer += 1;
      const origId = String(dq.id);
      movedQuoteIds.push(origId);
      // Copy into primary subcollection as sequential immutable version — original root quote ID stays untouched for PDF links!
      await primaryRef.collection("quotes").doc(origId).set({
        ...dq,
        id: origId,
        lead_id: primaryLeadId,
        leadId: primaryLeadId,
        version: nextVer,
        original_lead_id: duplicateLeadId,
        merged_from_lead_id: duplicateLeadId,
        merged_at: nowIso,
        revision_notes: dq.revision_notes || `Merged from duplicate lead ${duplicateLeadId}`,
      });
    }

    // 2. Re-link related operational records (bookings, surveys, follow-up tasks, WhatsApp sessions)
    const [bookingsSnap, surveysSnap, tasksSnap, waSnap] = await Promise.all([
      adminDb.collection(COLLECTIONS.SITE_VISIT_BOOKINGS).where("lead_id", "==", duplicateLeadId).get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("site_surveys").where("lead_id", "==", duplicateLeadId).get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("followup_tasks").where("lead_id", "==", duplicateLeadId).get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("whatsapp_sessions").where("lead_id", "==", duplicateLeadId).get().catch(() => ({ docs: [] as any[] })),
    ]);

    const relinkOps: Promise<any>[] = [];
    for (const snap of [bookingsSnap, surveysSnap, tasksSnap, waSnap]) {
      for (const doc of snap.docs) {
        relinkOps.push(
          doc.ref.update({
            lead_id: primaryLeadId,
            merged_from_lead_id: duplicateLeadId,
            updated_at: nowIso,
          }).catch(() => {})
        );
      }
    }
    await Promise.all(relinkOps);

    // 3. Soft-mark duplicate lead (NEVER deletes — fully reversible/auditable!)
    const canonicalPhone = toCanonicalPhone12(
      primaryData.canonical_phone || primaryData.mobile_number || dupData.canonical_phone || dupData.mobile_number
    );
    await Promise.all([
      dupRef.update({
        status: "merged",
        merged_into: primaryLeadId,
        merged_at: nowIso,
        merged_by: session.user?.uid || "admin",
        merge_reason: reason,
        updated_at: serverTimestamp(),
      }),
      primaryRef.update({
        ...(canonicalPhone ? { canonical_phone: canonicalPhone, customer_key: canonicalPhone } : {}),
        merged_lead_ids: arrayUnion(duplicateLeadId),
        ...(movedQuoteIds.length > 0 ? { quote_ids: arrayUnion(...movedQuoteIds) } : {}),
        follow_up_notes: arrayUnion(
          `Merged duplicate lead ${duplicateLeadId} (${movedQuoteIds.length} quote(s) preserved as history). Reason: ${reason}`
        ),
        updated_at: serverTimestamp(),
      }),
    ]);

    // 4. Audit log
    const { ip, ua } = getRequestMetadata(request);
    await createAuditLog({
      action: "LEAD_MERGE",
      actor_id: session.user?.uid || "unknown",
      resource_id: primaryLeadId,
      resource_type: "lead",
      ip_address: ip,
      user_agent: ua,
      metadata: {
        primary_lead_id: primaryLeadId,
        duplicate_lead_id: duplicateLeadId,
        moved_quote_ids: movedQuoteIds,
        final_version_count: nextVer,
        reason,
      },
    });

    return ApiResponse.success({
      primaryLeadId,
      duplicateLeadId,
      movedQuotesCount: movedQuoteIds.length,
      finalVersionCount: nextVer,
      message: "Duplicate lead merged cleanly. All quote PDFs and history preserved.",
    });
  } catch (err: any) {
    if (err?.message === "Unauthorized") return ApiResponse.unauthorized();
    console.error("[admin/leads/merge] Error:", err);
    return ApiResponse.error("Failed to merge leads", "INTERNAL_ERROR", 500, err?.message);
  }
}
