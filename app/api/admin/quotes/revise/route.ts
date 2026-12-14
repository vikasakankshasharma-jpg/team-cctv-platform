import { NextRequest } from "next/server";
import { adminDb, serverTimestamp, arrayUnion } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { calculatePricing } from "@/lib/pricing-engine";
import { applyRemoteTravelAndVisitCreditToPricing } from "@/lib/geo/site-visit-policy";
import { SETTINGS_DOC_ID } from "@/lib/firebase-client";
import { GenerateQuoteSchema } from "@/lib/validators";
import { Product, Addon, AppSettings, Lead } from "@/types";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { ApiResponse } from "@/lib/api-response";
import { requireRoleApi } from "@/lib/auth-server";
import { mergeAppSettings, getCachedAdminSettings } from "@/lib/cached-settings";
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
    let cablingMeters: number | undefined = undefined;
    if (!cablingDone) {
      const totalMeters = Number((selection as any).total_cable_length_meters ?? (leadData as any).total_cable_length_meters ?? 0);
      const cams = Math.max(1, Number((selection as any).camera_count || 4));
      if (totalMeters > 0) cablingMeters = totalMeters / cams;
    }

    const pricing = calculatePricing({
      selection: selection as any,
      products,
      addons,
      settings,
      cablingDone,
      cablingMeters,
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
    const quoteRef = adminDb.collection("leads").doc(lead_id).collection("quotes").doc();

    const quotePayload = {
      ...cleanPricing,
      plan_type: selection.plan_type,
      technology: selection.technology,
      configuration_snapshot: cleanPricing.items, 
      addons_snapshot: cleanPricing.addons,
      
      // Versioning fields
      version: newVersion,
      parent_quote_id: parent_quote_id,
      is_revision: true,
      revision_notes: revision_notes || `Revised after site visit by ${session.role || "staff"}`,
      revised_by: {
        uid: session.user?.uid || "unknown",
        role: session.role || "staff",
        email: session.user?.email || null
      },
      site_surcharge_flags: effectiveFlags,
      
      status: status || "draft",
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      recalculated_on_server: true,
    };

    const quotePromise = quoteRef.set(quotePayload);
    const rootQuotePromise = adminDb.collection("quotes").doc(quoteRef.id).set({
      ...quotePayload,
      id: quoteRef.id,
      lead_id
    });

    // 5. Update Lead Status & Survey Flags
    const leadUpdatePayload: Record<string, any> = { 
      status: "quoted",
      last_quote_id: quoteRef.id,
      latest_quote_id: quoteRef.id,
      quote_ids: arrayUnion(quoteRef.id),
      updated_at: serverTimestamp()
    };
    if (effectiveFlags && Object.keys(effectiveFlags).length > 0) {
      leadUpdatePayload.site_surcharge_flags = effectiveFlags;
      leadUpdatePayload["site_survey.ladder_required"] = !!effectiveFlags.requiresLadderFee;
      leadUpdatePayload["site_survey.surface_type"] = effectiveFlags.requiresMarbleSurcharge ? "marble" : (effectiveFlags.requiresMetalSurcharge ? "metal" : "standard");
    }
    const leadPromise = adminDb.collection("leads").doc(lead_id).update(leadUpdatePayload);

    await Promise.all([quotePromise, rootQuotePromise, leadPromise]);

    // 6. Enterprise Audit Logging
    const { ip, ua } = getRequestMetadata(request);
    await createAuditLog({
      action: "QUOTE_REVISE",
      actor_id: session.user?.uid || "unknown",
      resource_id: quoteRef.id,
      resource_type: "quote",
      ip_address: ip,
      user_agent: ua,
      metadata: {
        total_payable: pricing.total_payable,
        parent_quote_id: parent_quote_id,
        version: newVersion,
        lead_id
      }
    });

    return ApiResponse.success({ 
      id: quoteRef.id, 
      version: newVersion,
      message: "Revised Quote generated and saved successfully",
      total_payable: pricing.total_payable 
    }, 201);

  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return ApiResponse.unauthorized();
    }
    console.error("Critical error in quote revision:", error);
    return ApiResponse.error("Internal server error", "INTERNAL_ERROR", 500, error.message);
  }
}
