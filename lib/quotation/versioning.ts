import { adminDb, arrayUnion, serverTimestamp } from "@/lib/firebase-admin";

export interface CreateQuoteVersionParams {
  leadId: string;
  parentQuoteId: string;
  parentQuoteData: Record<string, any>;
  leadData?: Record<string, any> | null;
  newPricing: Record<string, any>;
  selection: Record<string, any>;
  revisionReason: string;
  revisionNotes: string;
  revisedBy: {
    uid: string;
    role: string;
    name?: string | null;
    email?: string | null;
  };
  status?: string;
  siteSurchargeFlags?: Record<string, any>;
  recalculatedOnServer?: boolean;
}

const PRESERVED_LEAD_STATUSES = new Set([
  "booked",
  "site_visit",
  "converted",
  "won",
  "paid",
  "installed",
  "completed",
]);

/**
 * Canonical immutable quote versioning chokepoint.
 * Never overwrites v1 (the snapshot the customer first saw); always writes v+1
 * to both `leads/{leadId}/quotes/{newId}` and `quotes/{newId}` and updates lead
 * pointers without clobbering booked/site_visit/converted/won lead statuses.
 */
export async function createQuoteVersion(params: CreateQuoteVersionParams) {
  const {
    leadId,
    parentQuoteId,
    parentQuoteData,
    leadData,
    newPricing,
    selection,
    revisionReason,
    revisionNotes,
    revisedBy,
    status,
    siteSurchargeFlags,
    recalculatedOnServer = true,
  } = params;

  const currentVersion = Number(parentQuoteData?.version || 1);
  const newVersion = currentVersion + 1;
  const oldTotal = Number(
    parentQuoteData?.total_payable ||
      parentQuoteData?.pricingSnapshot?.total_payable ||
      parentQuoteData?.pricingSnapshot?.finalPrice ||
      0
  );
  const newTotal = Number(newPricing?.total_payable || newPricing?.finalPrice || 0);
  const priceDelta = Math.round((newTotal - oldTotal) * 100) / 100;

  // Ensure v1 baseline exists in subcollection (read-only snapshot, never mutates root v1)
  const v1SubRef = adminDb.collection("leads").doc(leadId).collection("quotes").doc(parentQuoteId);
  const v1SubSnap = await v1SubRef.get();
  if (!v1SubSnap.exists) {
    await v1SubRef.set({
      ...parentQuoteData,
      id: parentQuoteId,
      version: currentVersion,
      is_original_snapshot: currentVersion === 1,
    });
  }

  const vNextRef = adminDb.collection("leads").doc(leadId).collection("quotes").doc();
  const vNextId = vNextRef.id;
  const nowIso = new Date().toISOString();
  const newItems = newPricing.items || newPricing.breakdown?.items || [];

  const payload: Record<string, any> = {
    ...newPricing,
    id: vNextId,
    quoteId: vNextId,
    lead_id: leadId,
    leadId,
    customer_name: parentQuoteData?.customer_name || leadData?.customer_name || "Customer",
    customer_mobile: parentQuoteData?.customer_mobile || leadData?.mobile_number || "",
    plan_type: selection?.plan_type || parentQuoteData?.plan_type || "recommended",
    technology: selection?.technology || parentQuoteData?.technology || "HD",
    selection,
    requirementSnapshot: {
      ...(parentQuoteData?.requirementSnapshot || {}),
      ...selection,
    },
    configuration_snapshot: newItems,
    configurationSnapshot: { items: newItems },
    items: newItems,
    addons_snapshot: newPricing.addons || [],
    pricingSnapshot: newPricing,
    total_payable: newTotal,
    version: newVersion,
    parent_quote_id: parentQuoteId,
    is_revision: true,
    price_delta: priceDelta,
    revision_reason: revisionReason,
    revision_notes: revisionNotes,
    revised_by: revisedBy,
    ...(siteSurchargeFlags ? { site_surcharge_flags: siteSurchargeFlags } : {}),
    status: status || parentQuoteData?.status || "draft",
    created_at: nowIso,
    createdAt: nowIso,
    updated_at: nowIso,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    recalculated_on_server: recalculatedOnServer,
  };

  await Promise.all([
    vNextRef.set(payload),
    adminDb.collection("quotes").doc(vNextId).set(payload),
  ]);

  if (leadData) {
    const currentLeadStatus = String(leadData.status || "").toLowerCase();
    const leadUpdate: Record<string, any> = {
      last_quote_id: vNextId,
      latest_quote_id: vNextId,
      quote_id: vNextId,
      quote_ids: arrayUnion(vNextId),
      total_payable: newTotal,
      updated_at: serverTimestamp(),
    };
    if (!PRESERVED_LEAD_STATUSES.has(currentLeadStatus)) {
      leadUpdate.status = "quoted";
    }
    if (siteSurchargeFlags && Object.keys(siteSurchargeFlags).length > 0) {
      leadUpdate.site_surcharge_flags = siteSurchargeFlags;
      leadUpdate["site_survey.ladder_required"] = !!siteSurchargeFlags.requiresLadderFee;
      leadUpdate["site_survey.surface_type"] = siteSurchargeFlags.requiresMarbleSurcharge
        ? "marble"
        : siteSurchargeFlags.requiresMetalSurcharge
        ? "metal"
        : "standard";
    }
    await adminDb.collection("leads").doc(leadId).update(leadUpdate);
  }

  return {
    quoteId: vNextId,
    version: newVersion,
    priceDelta,
    totalPayable: newTotal,
    payload,
  };
}
