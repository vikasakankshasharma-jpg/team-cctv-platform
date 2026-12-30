import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { SiteSurveySchema } from "@/lib/validators";
import { Msg91WhatsAppProvider } from "@/lib/whatsapp/msg91-provider";
import { addLeadActivity } from "@/app/actions/leads";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import { isPastDateIST } from "@/lib/date-utils";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { resolveSiteVisitPolicy } from "@/lib/geo/site-visit-policy";
import type { GeoPricingRule } from "@/types";

export async function POST(req: Request) {
  let locale = resolveRequestLocale(req);
  try {
    const payload = await req.json();
    locale = resolveRequestLocale(req, payload);
    
    // 1. Validate Input
    const parsed = SiteSurveySchema.omit({ 
      id: true, status: true, created_at: true, updated_at: true 
    }).parse(payload);

    if (isPastDateIST(parsed.date)) {
      return NextResponse.json({
        success: false,
        message: "Site survey date cannot be in the past. Please select an upcoming date."
      }, { status: 400 });
    }

    const cleanPhone = parsed.customer_phone.replace(/[^0-9]/g, "").slice(-10);

    // Evaluate Site Visit Policy (Coverage Area + ₹15,000 Minimum + ₹500 Charge)
    const [settings, geoSnap] = await Promise.all([
      getCachedAdminSettings(),
      adminDb.collection("geo_pricing_rules").where("is_active", "==", true).get(),
    ]);
    const geoRules: GeoPricingRule[] = geoSnap.docs.map((doc: any) => ({
      id: doc.id,
      ...(doc.data() as GeoPricingRule),
    }));
    const policy = resolveSiteVisitPolicy({
      pincode: parsed.pincode,
      quoteAmount: (payload as any)?.quote_amount ?? null,
      isPaidServiceCall: Boolean((payload as any)?.is_paid_service_call),
      geoRules,
      settings,
    });
    const surveyStatus = policy.requires_backend_review ? "coverage_review_pending" : "pending";
    const surveyType = policy.requires_backend_review
      ? "coverage_review_pending"
      : policy.visit_charge > 0
        ? "paid_visit_500"
        : "free_survey";
    
    // 2. See if a lead already exists for this phone number (checks canonical_phone, mobile_number & legacy phone)
    const { queryLeadsByPhone, toCanonicalPhone12 } = await import("@/lib/leads/lead-dedup");
    const canonicalPhone = toCanonicalPhone12(cleanPhone);
    let leadId = parsed.lead_id;
    if (!leadId) {
      const existingLeads = await queryLeadsByPhone(adminDb, cleanPhone);
      if (existingLeads.length > 0) {
        leadId = existingLeads[0].id;
      } else {
        // Create a brand new lead since they booked a survey!
        const newLeadRef = adminDb.collection("leads").doc();
        await newLeadRef.set({
          id: newLeadRef.id,
          name: parsed.customer_name,
          customer_name: parsed.customer_name,
          phone: cleanPhone,
          mobile_number: cleanPhone,
          canonical_phone: canonicalPhone || null,
          customer_key: canonicalPhone || null,
          address: parsed.address,
          pincode: parsed.pincode,
          detected_pincode: parsed.pincode || null,
          quadrant: parsed.quadrant || null,
          lat: parsed.lat || null,
          lng: parsed.lng || null,
          status: "new",
          source: "calendar_booking",
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
        leadId = newLeadRef.id;
        
        await addLeadActivity(leadId, "system", "Customer organically booked a Site Survey via the calendar.");
      }
    }

    // 3. Save the Survey
    const surveyRef = adminDb.collection("site_surveys").doc();
    await surveyRef.set({
      ...parsed,
      id: surveyRef.id,
      lead_id: leadId,
      customer_phone: cleanPhone,
      status: surveyStatus,
      coverage_status: policy.in_coverage_area ? "in_coverage" : "out_of_coverage",
      survey_type: surveyType,
      visit_charge: policy.visit_charge,
      min_amount_for_free_survey: policy.min_amount_for_free_survey,
      resolved_city: policy.resolved_city || null,
      resolved_state: policy.resolved_state || null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    await addLeadActivity(
      leadId,
      "system",
      `Customer scheduled a Site Survey (${surveyType}, Visit Charge: ₹${policy.visit_charge}) for ${parsed.date} (${parsed.time_slot}).`
    );

    // 4. Send the MSG91 Confirmation WhatsApp!
    try {
      const { resolveCustomerLocale } = await import("@/lib/whatsapp/customer-notifications-i18n");
      const custLocale = await resolveCustomerLocale({
        preferredLanguage: (payload as any)?.preferred_language || locale,
        leadId,
        phone: cleanPhone,
      });
      const msg91 = new Msg91WhatsAppProvider();
      
      const timeSlotMap: Record<string, string> = {
        "morning_10_1": "10:00 AM - 1:00 PM",
        "afternoon_2_5": "2:00 PM - 5:00 PM",
        "evening_5_7": "5:00 PM - 7:00 PM"
      };

      await msg91.sendSurveyConfirm({
        phone: cleanPhone,
        customerName: parsed.customer_name,
        date: parsed.date, // e.g. "2024-11-25"
        timeSlot: timeSlotMap[parsed.time_slot] || "TBD",
        preferredLanguage: custLocale,
      });
    } catch (msgErr) {
      console.error("Failed to send MSG91 confirmation:", msgErr);
      // We don't fail the whole booking if WhatsApp fails
    }

    return NextResponse.json({ 
      success: true, 
      surveyId: surveyRef.id,
      leadId: leadId,
      message: getApiMessage(locale, "booking_success"),
    });

  } catch (error: any) {
    console.error("Book Survey Error:", error);
    return NextResponse.json({ error: getApiMessage(locale, "survey_failed") }, { status: 500 });
  }
}
