import { NextRequest } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { calculatePricing } from "@/lib/pricing-engine";
import { applyRemoteTravelAndVisitCreditToPricing } from "@/lib/geo/site-visit-policy";
import { createQuoteVersion } from "@/lib/quotation/versioning";
import { GenerateQuoteSchema } from "@/lib/validators";
import { Lead } from "@/types";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { ApiResponse } from "@/lib/api-response";
import { requireRoleApi } from "@/lib/auth-server";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { getCachedProducts, getCachedAddons, getCachedGeoRules } from "@/lib/cached-catalog";

/**
 * ADMIN QUOTE REVISION API
 * Allows staff to generate a v2/v3 of a quotation post site-visit.
 */
export async function POST(request: NextRequest) {
  const { success } = await rateLimit(request);
  if (!success) {
    return ApiResponse.error("Too many requests", "RATE_LIMIT_EXCEEDED", 429);
  }

  try {
    const session = await requireRoleApi(["super_admin", "admin", "sales_staff", "salesperson", "installer", "operations_manager"]);

    const body = await request.json();
    const { lead_id, parent_quote_id, revision_notes, status, site_surcharge_flags } = body;

    // 1. Validate Input Structure
    const validation = GenerateQuoteSchema.safeParse(body.selection);
    if (!validation.success) {
      return ApiResponse.badRequest("Invalid selection payload", validation.error.format());
    }

    const selection = validation.data;

    if (!lead_id || !parent_quote_id) {
      return ApiResponse.badRequest("Missing lead_id or parent_quote_id");
    }

    if (!adminDb) {
       return ApiResponse.error("Database not initialized", "INTERNAL_ERROR", 500);
    }

    // 2. Fetch Authoritative Data
    let parentQuoteDoc = await adminDb.collection("leads").doc(lead_id).collection("quotes").doc(parent_quote_id).get();
    if (!parentQuoteDoc.exists) {
      parentQuoteDoc = await adminDb.collection("quotes").doc(parent_quote_id).get();
    }

    const [leadDoc, products, addons, settings, geoRules] = await Promise.all([
      adminDb.collection("leads").doc(lead_id).get(),
      getCachedProducts(),
      getCachedAddons(),
      getCachedAdminSettings(),
      getCachedGeoRules()
    ]);

    if (!leadDoc.exists || !parentQuoteDoc.exists) {
      return ApiResponse.error("Lead or Parent Quote not found", "NOT_FOUND", 404);
    }

    const leadData = leadDoc.data() as Lead;
    const parentQuoteData = parentQuoteDoc.data() as any;

    // Guard: paid/converted/completed orders require a clear Credit Note / Addendum reason
    const normalizedLeadStatus = String((leadData as any)?.status || "").toLowerCase();
    const existingPaid = Number((leadData as any)?.amount_paid ?? (leadData as any)?.paid_amount ?? 0);
    const parentTotal = Number(parentQuoteData?.total_payable ?? parentQuoteData?.pricingSnapshot?.total_payable ?? 0);
    const isProtectedOrder =
      ["converted", "paid", "completed", "installed", "won"].includes(normalizedLeadStatus) ||
      (parentTotal > 0 && existingPaid >= parentTotal);
    const trimmedNotes = String(revision_notes || "").trim();
    if (isProtectedOrder && trimmedNotes.length < 10) {
      return ApiResponse.badRequest(
        "Paid or converted order revision requires a clear Credit Note / Addendum reason (at least 10 characters)."
      );
    }

    const currentVersion = parentQuoteData.version || 1;
    const newVersion = currentVersion + 1;

    if (!selection.resolution_preference && selection.picture_quality) {
      if (selection.picture_quality === "good") selection.resolution_preference = "2MP";
      else if (selection.picture_quality === "very_clear") selection.resolution_preference = "5MP";
      else if (selection.picture_quality === "crystal_clear") selection.resolution_preference = "8MP";
    }

    // 3. SERVER-SIDE PRICE RECALCULATION
    let appliedReferralDiscountPercent = 0;
    if (leadData.referral_code) {
      appliedReferralDiscountPercent = settings.customer_referral_discount_percent ?? 3;
    }

    const effectiveFlags = site_surcharge_flags || (selection as any).site_surcharge_flags || (selection as any).site_surcharges || {};
    const cablingDone = Boolean((selection as any).cabling_done ?? leadData.cabling_done ?? false);
    const totalMeters = Number((selection as any).total_cable_length_meters ?? (leadData as any).total_cable_length_meters ?? 0);
    const selectionWithCable = {
      ...selection,
      ...(totalMeters > 0 ? { total_cable_length_meters: totalMeters } : {}),
    };

    const pricing = calculatePricing({
      selection: selectionWithCable as any,
      products,
      addons,
      settings,
      cablingDone,
      cablingMeters: undefined,
      site_surcharge_flags: effectiveFlags,
      referralDiscountPercent: appliedReferralDiscountPercent,
      referralDiscountFlat: 0,
      activeOffer: leadData.active_offer,
      geoRules,
      locationParams: {
        pincode: leadData.address?.pincode
      }
    });

    const cleanPricing = applyRemoteTravelAndVisitCreditToPricing(
      JSON.parse(JSON.stringify(pricing)),
      leadData,
      settings
    );
    
    // 4. PERSIST NEW QUOTE TO DATABASE (IMMUTABLE VERSIONING)
    const { quoteId: newQuoteId, version: createdVersion } = await createQuoteVersion({
      leadId: lead_id,
      parentQuoteId: parent_quote_id,
      parentQuoteData,
      leadData: leadData as any,
      newPricing: cleanPricing,
      selection: selectionWithCable as any,
      revisionReason: "ADMIN_OR_SURVEY_REVISION",
      revisionNotes: revision_notes || `Revised after site visit by ${session.role || "staff"}`,
      revisedBy: {
        uid: session.user?.uid || "unknown",
        role: session.role || "staff",
        email: session.user?.email || null,
      },
      status: status || "draft",
      siteSurchargeFlags: effectiveFlags,
    });

    // 6. Enterprise Audit Logging
    const { ip, ua } = getRequestMetadata(request);
    await createAuditLog({
      action: "QUOTE_REVISE",
      actor_id: session.user?.uid || "unknown",
      resource_id: newQuoteId,
      resource_type: "quote",
      ip_address: ip,
      user_agent: ua,
      metadata: {
        total_payable: cleanPricing.total_payable,
        parent_quote_id: parent_quote_id,
        version: createdVersion,
        lead_id
      }
    });

    return ApiResponse.success({ 
      id: newQuoteId, 
      version: createdVersion,
      message: "Revised Quote generated and saved successfully",
      total_payable: cleanPricing.total_payable 
    }, 201);

  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return ApiResponse.unauthorized();
    }
    console.error("Critical error in quote revision:", error);
    return ApiResponse.error("Internal server error", "INTERNAL_ERROR", 500, error.message);
  }
}
