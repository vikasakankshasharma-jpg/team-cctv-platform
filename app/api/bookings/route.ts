import { NextRequest } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { ApiResponse } from "@/lib/api-response";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { COLLECTIONS } from "@/lib/constants";
import { Msg91WhatsAppProvider } from "@/lib/whatsapp/msg91-provider";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import { getTomorrowIST, isPastDateIST, isPastSlotIST } from "@/lib/date-utils";

/**
 * ENTERPRISE BOOKING SYSTEM
 * Handles site visit scheduling with ownership verification and audit logging.
 */
export async function POST(request: NextRequest) {
  let locale = resolveRequestLocale(request);
  const { success } = await rateLimit(request);
  if (!success) {
    return ApiResponse.error(getApiMessage(locale, "too_many_requests"), "RATE_LIMIT_EXCEEDED", 429);
  }

  try {
    const body = await request.json();
    locale = resolveRequestLocale(request, body);
    const { lead_id, address, quote_id, firebase_uid } = body;

    if (!lead_id || !address) {
      return ApiResponse.badRequest(getApiMessage(locale, "booking_missing_fields"));
    }


    if (!adminDb) {
       return ApiResponse.error(getApiMessage(locale, "internal_error"), "INTERNAL_ERROR", 500);
    }

    // 1. Ownership & Existence Verification
    let leadData: any = null;
    let actualLeadId = lead_id;
    let leadRef: any;

    if (lead_id.startsWith("HOMEPAGE_") || lead_id.startsWith("DIRECT_")) {
      const { queryLeadsByPhone, toCanonicalPhone12, toMobile10 } = await import("@/lib/leads/lead-dedup");
      const rawPhone = body.customer_mobile || "";
      const existingMatches = rawPhone ? await queryLeadsByPhone(adminDb, rawPhone) : [];
      if (existingMatches.length > 0) {
        const hit = existingMatches[0];
        actualLeadId = hit.id;
        leadRef = adminDb.collection("leads").doc(actualLeadId);
        leadData = hit;
      } else {
        leadRef = adminDb.collection("leads").doc();
        actualLeadId = leadRef.id;
        leadData = {
          id: actualLeadId,
          customer_name: body.customer_name || "Customer",
          mobile_number: toMobile10(rawPhone) || rawPhone,
          canonical_phone: toCanonicalPhone12(rawPhone) || null,
          customer_key: toCanonicalPhone12(rawPhone) || null,
          source: "homepage_free_survey",
          status: "site_visit",
          created_at: serverTimestamp(),
          updated_at: serverTimestamp()
        };
        await leadRef.set(leadData);
      }
    } else {
      leadRef = adminDb.collection("leads").doc(lead_id);
      const leadDoc = await leadRef.get();
      
      if (!leadDoc.exists) {
        return ApiResponse.error(getApiMessage(locale, "lead_not_found"), "NOT_FOUND", 404);
      }
      
      leadData = leadDoc.data();
      if (firebase_uid && leadData?.firebase_uid !== firebase_uid) {
        return ApiResponse.forbidden(getApiMessage(locale, "booking_forbidden"));
      }
    }

    // 2. Extract detailed visit data
    const { 
      preferred_date = getTomorrowIST(), 
      time_slot = "10:00 AM - 01:00 PM", 
      special_notes = "",
      customer_name = leadData?.customer_name || "Customer",
      customer_mobile = leadData?.mobile_number || ""
    } = body;

    // Invariant: Site visit date cannot be in the past (IST)
    if (!preferred_date || isPastDateIST(preferred_date)) {
      return ApiResponse.badRequest("Site visit date cannot be in the past. Please select today or an upcoming date.");
    }
    if (isPastSlotIST(preferred_date, time_slot)) {
      return ApiResponse.badRequest("The selected time slot for today has already passed. Please choose an upcoming time slot or tomorrow.");
    }

    // 3. Persist Booking in site_visit_bookings
    const isTestBooking = customer_mobile === "9999999999" || customer_name.toLowerCase().includes("e2e test");
    const bookingRef = adminDb.collection(COLLECTIONS.SITE_VISIT_BOOKINGS).doc();
    const bookingData = {
      id: bookingRef.id,
      lead_id: actualLeadId,
      quote_id: quote_id || null,
      address,
      customer_name,
      customer_mobile,
      preferred_date,
      time_slot,
      special_notes,
      status: "pending",
      created_at: serverTimestamp(),
      is_test: isTestBooking,
      ttl: isTestBooking ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null
    };
    const bookingPromise = bookingRef.set(bookingData);

    // 4. Update Lead to site_visit stage
    const leadPromise = leadRef.update({
      address: typeof address === "string" ? { full_address: address, pincode: leadData?.address?.pincode || "302001" } : address,
      status: "site_visit",
      site_visit_date: preferred_date,
      site_visit_slot: time_slot,
      last_booking_id: bookingRef.id,
      updated_at: serverTimestamp()
    });

    // 5. Create Survey Job for dispatch
    const jobId = `SURVEY-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const jobRef = adminDb.collection("jobs").doc(jobId);
    const jobPromise = jobRef.set({
      id: jobId,
      lead_id: actualLeadId,
      quote_id: quote_id || null,
      booking_id: bookingRef.id,
      type: "survey",
      status: "PENDING_DISPATCH",
      customer: {
        name: customer_name,
        mobile: customer_mobile,
      },
      address: typeof address === "string" ? { full_address: address, pincode: leadData?.address?.pincode || "302001" } : address,
      scheduled_at: preferred_date,
      time_slot: time_slot,
      special_notes: special_notes,
      created_at: new Date().toISOString(),
      server_created_at: serverTimestamp(),
    });

    await Promise.all([bookingPromise, leadPromise, jobPromise]);

    // 4. Audit Log
    const { ip, ua } = getRequestMetadata(request);
    await createAuditLog({
      action: "LEAD_UPDATE", // Booking is a lead-stage update
      actor_id: firebase_uid || "guest",
      resource_id: actualLeadId,
      resource_type: "lead",
      ip_address: ip,
      user_agent: ua,
      metadata: { action: "SITE_VISIT_BOOKED", booking_id: bookingRef.id }
    });

    // 5. Send WhatsApp Notification
    if (customer_mobile && !isTestBooking) {
      try {
        const { resolveCustomerLocale } = await import("@/lib/whatsapp/customer-notifications-i18n");
        const custLocale = await resolveCustomerLocale({
          preferredLanguage: body?.preferred_language,
          leadData,
          leadId: actualLeadId,
          phone: customer_mobile,
          cookieLocale: request.cookies.get("team_locale")?.value,
        });
        const msg91 = new Msg91WhatsAppProvider();
        await msg91.sendSurveyConfirm({
          phone: customer_mobile,
          customerName: customer_name,
          date: preferred_date,
          timeSlot: time_slot,
          preferredLanguage: custLocale,
        });
      } catch (waError) {
        console.error("Failed to send WhatsApp survey confirmation:", waError);
        // Do not fail the booking if WhatsApp fails
      }
    }

    return ApiResponse.success({ 
      id: bookingRef.id, 
      message: getApiMessage(locale, "booking_success") 
    }, 201);

  } catch (error: any) {
    console.error("Critical error in bookings API:", error);
    return ApiResponse.error(getApiMessage(locale, "internal_error"), "INTERNAL_ERROR", 500, error.message);
  }
}
