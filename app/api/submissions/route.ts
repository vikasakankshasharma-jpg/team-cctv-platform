import { NextRequest } from "next/server";
import { CreateLeadSchema } from "@/lib/validators";
import { adminDb, arrayUnion, serverTimestamp, increment } from "@/lib/firebase-admin";
import { isPincodeActiveByDefault, resolveStaticHierarchy } from "@/lib/geo/geoHierarchy";
import { resolvePincodeHierarchy } from "@/lib/geo/pincode-resolver";
import { resolveSafeServiceAreaDoc } from "@/lib/geo/geo-guards";
import { validateQuoteUnlockIdentity } from "@/lib/lead-gate";
import { rateLimit } from "@/lib/rate-limit";
import { ApiResponse } from "@/lib/api-response";
import { calculateSlaDeadline, OperatingHours } from "@/lib/sla-engine";
import { isMaintenanceMode } from "@/lib/kill-switch";
import { CRMEngine } from "@/lib/crm-engine";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import type { LeadPriority } from "@/types";

/**
 * ENTERPRISE LEAD INGESTION
 * Handles lead creation, referral validation, and territory-based load balancing.
 */
export async function POST(request: NextRequest) {
  let locale = resolveRequestLocale(request);
  const { success } = await rateLimit(request);
  if (!success) {
    return ApiResponse.error(getApiMessage(locale, "too_many_requests"), "RATE_LIMIT_EXCEEDED", 429);
  }

  // Kill Switch: Maintenance Mode Guard
  if (await isMaintenanceMode()) {
    return ApiResponse.error(
      getApiMessage(locale, "system_maintenance"),
      "SYSTEM_MAINTENANCE",
      503
    );
  }

  try {
    const body = await request.json();
    locale = resolveRequestLocale(request, body);

    // 1. Validate request body
    const validation = CreateLeadSchema.safeParse(body);
    if (!validation.success) {
      return ApiResponse.badRequest(getApiMessage(locale, "lead_validation_failed"), validation.error.format());
    }

    const leadData = validation.data;
    let promoterId: string | null = null;

    // 2. Validate referral code if provided
    if (leadData.referral_code) {
      const promotersSnapshot = await adminDb
        .collection("promoters")
        .where("referral_code", "==", leadData.referral_code)
        .where("is_active", "==", true)
        .limit(1)
        .get();

      if (!promotersSnapshot.empty) {
        promoterId = promotersSnapshot.docs[0].id;
      }
    }

    // 3. ENTERPRISE LOAD BALANCING & ROUTING
    const wizardAnswers = (leadData.wizard_answers || {}) as Record<string, unknown>;
    const pincode = String(wizardAnswers?.customer_pincode || wizardAnswers?.q_pincode || wizardAnswers?.pincode || wizardAnswers?.lead_pincode || "").replace(/\D/g, "").slice(0, 6);

    // Hard server gate: real quotation unlock requires valid Name + 10-digit Mobile + 6-digit PINCODE.
    if (leadData.status !== "partial") {
      const gate = validateQuoteUnlockIdentity({
        customer_name: leadData.customer_name,
        mobile_number: leadData.mobile_number,
        pincode,
      });
      if (!gate.ok) {
        return ApiResponse.badRequest(gate.message, { missing_fields: gate.missing });
      }
    }
    const city    = String(wizardAnswers?.q_city    || wizardAnswers?.city    || "");
    const state   = String(wizardAnswers?.q_state   || wizardAnswers?.state   || "");

    const pincodePrefix = pincode.substring(0, 3);
    const PINCODE_CITY_MAP: Record<string, {city: string, slug: string, served: boolean}> = {
      "302": { city: "Jaipur",  slug: "jaipur",  served: true  },
      "303": { city: "Jaipur",  slug: "jaipur",  served: true  },
      "342": { city: "Jodhpur", slug: "jodhpur", served: false },
      "324": { city: "Kota",    slug: "kota",    served: false },
      "305": { city: "Ajmer",   slug: "ajmer",   served: false },
      "313": { city: "Udaipur", slug: "udaipur", served: false },
    };
    const locationData = PINCODE_CITY_MAP[pincodePrefix] ?? null;
    const staticMeta = pincode ? resolveStaticHierarchy(pincode) : null;
    const isServed = pincode ? isPincodeActiveByDefault(pincode) : Boolean(locationData?.served);

    const resolvedGeo = resolvePincodeHierarchy(pincode);
    const cleanCity = city && city.toLowerCase() !== "unknown" ? city : "";
    const cleanState = state && state.toLowerCase() !== "unknown" ? state : "";

    const effectiveCity = staticMeta?.district || locationData?.city || cleanCity || (resolvedGeo.isRecognized ? resolvedGeo.city : "Jaipur");
    const effectiveDistrict = staticMeta?.district || locationData?.city || cleanCity || (resolvedGeo.isRecognized ? resolvedGeo.district : "Jaipur");
    const effectiveState = staticMeta?.state || cleanState || (resolvedGeo.isRecognized ? resolvedGeo.state : "Rajasthan");

    // --- TERRITORY MAPPING & AUTO ASSIGNMENT ---
    const { rankEligiblePartners } = await import("@/lib/territory");
    const { sendCustomerWhatsApp, sendAdminNotification } = await import("@/lib/notification-service");
    const { getAllActiveSalespersons } = await import("@/lib/salesperson-utils");
    const { deriveGeoPartition, buildSearchTokens } = await import("@/lib/scale/pan-india-schema");
    const { incrementKpiRollups } = await import("@/lib/scale/kpi-rollups");
    const geoPart = deriveGeoPartition({ pincode, state: effectiveState });
    const searchTokens = buildSearchTokens({
      name: leadData.customer_name,
      mobile: leadData.mobile_number,
      pincode,
      city: effectiveCity,
    });
    const leadLat = Number(wizardAnswers?.lat ?? (leadData as any)?.lat);
    const leadLng = Number(wizardAnswers?.lng ?? (leadData as any)?.lng);
    const leadCoords =
      Number.isFinite(leadLat) && Number.isFinite(leadLng) && leadLat >= 6 && leadLat <= 38 && leadLng >= 68 && leadLng <= 98
        ? { lat: leadLat, lng: leadLng }
        : undefined;
    const leadAddress = { 
      pincode, 
      city: effectiveCity, 
      district: effectiveDistrict, 
      state: effectiveState, 
      full_address: [effectiveCity, effectiveState, pincode].filter(Boolean).filter(s => s.toLowerCase() !== "unknown").join(", "), 
      coordinates: leadCoords, 
      landmark1: "", 
      landmark2: "" 
    };
    
    // Fetch active Salespersons (in-house only; resilient lookup across salespeople / salespersons)
    const allSalespersons = await getAllActiveSalespersons();
    const rankedSalespersons = await rankEligiblePartners(leadAddress, allSalespersons, { jobType: "survey" });
    const eligibleSalespersons = rankedSalespersons.map((r) => r.partnerId);
    
    // Fetch active Installers (3-tier: owned > alliance > freelancer + daytime working hours)
    const installersSnap = await adminDb.collection("installers").where("is_active", "==", true).get();
    const allInstallers = installersSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
    const cameraCountForShift = Number(wizardAnswers?.camera_count || wizardAnswers?.q_cam_count || leadData.camera_count || 4);
    const rankedInstallers = await rankEligiblePartners(leadAddress, allInstallers, {
      jobType: "install",
      cameraCount: cameraCountForShift,
    });
    const eligibleInstallers = rankedInstallers.map((r) => r.partnerId);
    const topInstaller = rankedInstallers[0] || null;
    const schedulingRecommendation = !topInstaller
      ? "unmapped"
      : topInstaller.shiftStatus === "fits_today"
      ? "same_day"
      : "next_day";
    const suggestedServiceDate = topInstaller?.suggestedDate || null;
    const overtimeConsentNeeded = Boolean(
      topInstaller && topInstaller.shiftStatus === "needs_overtime_consent"
    );

    let assigned_salesperson_id: string | null = null;
    let assigned_salesperson_name: string | null = null;
    let broadcasted_to_salesperson_ids: string[] = [];
    
    if (eligibleSalespersons.length === 1) {
      assigned_salesperson_id = eligibleSalespersons[0];
      
      // Notify the Auto-Assigned Salesperson
      const spDoc = allSalespersons.find(s => s.id === assigned_salesperson_id);
      assigned_salesperson_name = spDoc?.name || null;
      if (spDoc && spDoc.mobile_number) {
        await sendCustomerWhatsApp(
          spDoc.mobile_number,
          `🎯 *New Lead Auto-Assigned!*\nLead: ${leadData.customer_name}\nPincode: ${pincode}\nPlease check your Salesperson dashboard to assist the customer.`
        );
      }
    } else if (eligibleSalespersons.length > 1) {
      broadcasted_to_salesperson_ids = eligibleSalespersons;
    }

    let assigned_installer_id: string | null = null;
    let broadcasted_to_installer_ids: string[] = [];
    
    if (eligibleInstallers.length === 1) {
      assigned_installer_id = eligibleInstallers[0];
    } else if (eligibleInstallers.length > 1) {
      broadcasted_to_installer_ids = eligibleInstallers;
    }
    
    // --- ESCALATION CHECK ---
    let is_escalated = false;
    if (eligibleSalespersons.length === 0) {
      is_escalated = true;
      await sendAdminNotification(`⚠️ *Unmapped Territory Alert*\nNew lead (${leadData.customer_name}) generated in Pincode: ${pincode}, but no Internal Salesperson covers this area. Please dispatch manually.`);
    }

    // 4. Deduplicate accidental double-clicks & stamp canonical phone (never blocks intentional spec changes!)
    const {
      toCanonicalPhone12,
      toMobile10,
      buildLeadIntentFingerprint,
      findExactDuplicateLead,
      countPriorCustomerLeads,
      queryLeadsByPhone,
    } = await import("@/lib/leads/lead-dedup");
    const canonicalPhone = toCanonicalPhone12(leadData.mobile_number);
    const mobile10 = toMobile10(leadData.mobile_number) || leadData.mobile_number;
    const rawRecDays =
      (wizardAnswers as any)?.recording_days ??
      (wizardAnswers as any)?.storage_days ??
      (wizardAnswers as any)?.q_storage_days ??
      7;
    const intentFingerprint = buildLeadIntentFingerprint({
      mobile: canonicalPhone || leadData.mobile_number,
      pincode,
      camera_count: Number(wizardAnswers?.camera_count || wizardAnswers?.q_cam_count || leadData.camera_count || 4),
      technology: leadData.technology_choice,
      recording_days: rawRecDays,
      cabling_done: leadData.cabling_done,
      cable_meters: (wizardAnswers as any)?.total_cable_length_meters ?? (wizardAnswers as any)?.total_power_cable_meters ?? 0,
      property_type: leadData.property_type,
      site_label: (body as any)?.site_label,
    });
    const samePhoneLeads = canonicalPhone ? await queryLeadsByPhone(adminDb, canonicalPhone) : [];
    const idempotencyKey = typeof (body as any)?.idempotency_key === "string" ? (body as any).idempotency_key.trim().slice(0, 80) : null;
    const copiedFromLeadId = typeof (body as any)?.copied_from_lead_id === "string" ? (body as any).copied_from_lead_id.trim() : "";

    if (!copiedFromLeadId) {
      const exactDup = findExactDuplicateLead(samePhoneLeads, {
        idempotencyKey,
        fingerprint: intentFingerprint,
      });
      if (exactDup) {
        return ApiResponse.success({
          id: exactDup.id,
          deduped: true,
          message: getApiMessage(locale, "lead_created_success"),
        }, 200);
      }
    }
    const priorLeadCount = countPriorCustomerLeads(samePhoneLeads);

    // 5. Create Lead Document
    const newLeadRef = adminDb.collection("leads").doc();
    const timelineVal = (leadData as any).timeline || (wizardAnswers?.installation_timeline as string) || (wizardAnswers?.q_timeline as string) || (wizardAnswers?.timeline as string) || "asap";
    const priority: LeadPriority = (leadData as any).priority || CRMEngine.mapTimelineToPriority(timelineVal);
    const techUpperForHot = String(leadData.technology_choice || wizardAnswers?.technology_preference || "").toUpperCase();
    const isPureWirelessLead =
      techUpperForHot === "WIRELESS" ||
      techUpperForHot === "WIFI" ||
      Boolean(wizardAnswers?.is_4g) ||
      (Number(wizardAnswers?.wifi_camera_count || 0) > 0 && Number(wizardAnswers?.wifi_camera_count || 0) >= Number(wizardAnswers?.camera_count || leadData.camera_count || 0));
    const isWaitlistLead = eligibleInstallers.length === 0 && eligibleSalespersons.length === 0;
    const isHotLead =
      priority === "HOT" ||
      (leadData.cabling_done === true && !isPureWirelessLead && !isWaitlistLead && timelineVal !== "research");
    
    // Dynamic SLA Timeout Logic:
    // If it's a hot lead (ready for install/cabling done or ASAP), SLA is tighter (e.g. 15 mins)
    // Otherwise, SLA is more relaxed (e.g. 60 mins / 24h)
    const slaTimeoutMinutes = priority === "HOT" ? 15 : priority === "WARM" ? 60 : 24 * 60;
    const slaBreachAt = new Date(Date.now() + slaTimeoutMinutes * 60 * 1000);

    const cameraCount = Number(wizardAnswers?.camera_count || wizardAnswers?.q_cam_count || leadData.camera_count || 4);
    const outdoorCount = Number(wizardAnswers?.outdoor_camera_count || wizardAnswers?.q_outdoor_cameras || 0);
    const indoorCount = wizardAnswers?.indoor_camera_count !== undefined 
      ? Number(wizardAnswers.indoor_camera_count)
      : Math.max(0, cameraCount - outdoorCount);

    const siteSurvey = {
      mounting_height: String(wizardAnswers?.mounting_height || wizardAnswers?.q_height || "standard"),
      surface_type: String(wizardAnswers?.surface_type || wizardAnswers?.q_surface || "brick"),
      ladder_required: String(wizardAnswers?.mounting_height || wizardAnswers?.q_height || "").includes("high"),
      ladder_arrangement: (wizardAnswers?.ladder_arrangement as any) || "customer",
      outdoor_camera_count: outdoorCount,
      indoor_camera_count: indoorCount,
      wiring_type: (wizardAnswers?.wiring_type as any) || (wizardAnswers?.q_wiring_type as any) || (isPureWirelessLead ? "wireless" : "open"),
      is_wireless_only: isPureWirelessLead,
      power_socket_near_dvr: isPureWirelessLead
        ? false
        : (wizardAnswers?.power_socket_near_dvr !== undefined ? Boolean(wizardAnswers.power_socket_near_dvr) : true),
      router_near_dvr: isPureWirelessLead
        ? false
        : (wizardAnswers?.router_near_dvr !== undefined ? Boolean(wizardAnswers.router_near_dvr) : true),
      junction_box_count: isPureWirelessLead ? 0 : cameraCount,
    };

    const { normalizeLocaleCode } = await import("@/lib/whatsapp/customer-notifications-i18n");
    const preferredLanguage =
      normalizeLocaleCode(body?.preferred_language) ||
      normalizeLocaleCode(wizardAnswers?.preferred_language) ||
      normalizeLocaleCode(wizardAnswers?.locale) ||
      normalizeLocaleCode(request.cookies.get("team_locale")?.value) ||
      "en";

    await newLeadRef.set({
      customer_name:        leadData.customer_name,
      mobile_number:        mobile10,
      canonical_phone:      canonicalPhone || null,
      customer_key:         canonicalPhone || null,
      submission_fingerprint: intentFingerprint,
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      ...(copiedFromLeadId ? { copied_from_lead_id: copiedFromLeadId } : {}),
      ...(typeof (body as any)?.copied_from_quote_id === "string" && (body as any).copied_from_quote_id.trim()
        ? { copied_from_quote_id: (body as any).copied_from_quote_id.trim() }
        : {}),
      ...(typeof (body as any)?.site_label === "string" && (body as any).site_label.trim()
        ? { site_label: (body as any).site_label.trim().slice(0, 80) }
        : {}),
      prior_lead_count:     priorLeadCount,
      is_returning_customer: priorLeadCount > 0,
      firebase_uid:         leadData.firebase_uid,
      preferred_language:   preferredLanguage,
      status:               leadData.status || "new",
      promoter_id:          promoterId,
      referral_code_used:   leadData.referral_code || null,
      wizard_answers:       leadData.wizard_answers,
      property_type:        leadData.property_type,
      technology_choice:    leadData.technology_choice,
      cabling_done:         leadData.cabling_done,
      is_hot_lead:          isHotLead,
      timeline:             timelineVal,
      priority:             priority,
      site_survey:          siteSurvey,

      // Hub & Spoke Routing
      hub_id: null,
      
      // Auto-Assignment & Broadcast Fields
      assigned_salesperson_id,
      assigned_to_salesperson_id: assigned_salesperson_id,
      assigned_salesperson_name,
      assigned_to_salesperson_name: assigned_salesperson_name,
      assigned_installer_id,
      assigned_to_installer_id: assigned_installer_id,
      recommended_installer_id: topInstaller?.partnerId || null,
      scheduling_recommendation: schedulingRecommendation,
      suggested_service_date: suggestedServiceDate,
      suggested_service_slot: schedulingRecommendation === "next_day" ? "morning" : null,
      overtime_consent_needed: overtimeConsentNeeded,
      overtime_status: overtimeConsentNeeded ? "none" : "none",
      broadcasted_to_salesperson_ids,
      broadcasted_to_installer_ids,
      
      // SLA Tracking
      sla_breach_at:         slaBreachAt,
      is_escalated:          is_escalated,

      address:               leadAddress,

      // Expansion Tracking Fields
      detected_pincode:      pincode || null,
      detected_tehsil:       staticMeta?.tehsil || null,
      detected_city:         effectiveCity,
      detected_district:     effectiveDistrict,
      detected_city_slug:    locationData?.slug ?? (effectiveCity ? effectiveCity.toLowerCase().replace(/\s+/g, '-') : "jaipur"),
      detected_state:        effectiveState,
      geo_state:             geoPart.geo_state,
      geo_prefix3:           geoPart.geo_prefix3,
      search_tokens:         searchTokens,
      service_status:        isServed ? "active" : "waitlist",
      is_reference_quote:    !isServed,
      waitlist_confirmed:    false,

      created_at:        serverTimestamp(),
      updated_at:        serverTimestamp(),
      follow_up_notes:   arrayUnion("Lead ingested via enterprise router (Pending Dispatch)"),
      is_deleted:        false,
    });

    incrementKpiRollups({
      geo_state: geoPart.geo_state,
      hub_id: geoPart.hub_id,
      deltas: { leads_total: 1 },
    }).catch(() => {});
    
    // Auto-queue CRM follow-up task
    try {
      const taskId = CRMEngine.getInitialFollowUpId(newLeadRef.id);
      const followUpDueAt = CRMEngine.calculateFollowUpSLA(priority);
      await adminDb.collection("followup_tasks").doc(taskId).set({
        id: taskId,
        lead_id: newLeadRef.id,
        priority,
        campaign_type: "initial_quote_followup",
        channel: "whatsapp",
        due_at: followUpDueAt,
        attempt_count: 0,
        max_attempts: 3,
        status: "pending",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    } catch (taskErr) {
      console.warn("Could not auto-queue followup_task in submissions:", taskErr);
    }

    // 5. Update Service Areas Waitlist Count (Async, never writes "unknown")
    if (locationData && !locationData.served) {
      const safeSa = resolveSafeServiceAreaDoc({
        slug: locationData.slug,
        city: effectiveCity,
        district: effectiveDistrict,
        state: effectiveState,
        pincode: pincode,
      });
      if (safeSa) {
        adminDb.collection("service_areas").doc(safeSa.slug)
          .update({
            waitlist_count: increment(1),
            city: safeSa.city,
            ...(safeSa.state ? { state: safeSa.state } : {}),
            updated_at: serverTimestamp(),
          })
          .catch(err => {
            // If doc doesn't exist, create it with authentic city/state
            if (err.code === 5) {
              adminDb.collection("service_areas").doc(safeSa.slug).set({
                city: safeSa.city,
                state: safeSa.state,
                waitlist_count: 1,
                confirmed_count: 0,
                priority_score: 0.5,
                updated_at: serverTimestamp(),
              });
            }
          });
      }
    }

    // Auto-synthesize authoritative baseline quote so lead immediately has total_payable and BOM
    try {
      const { getOrCreateLeadQuote } = await import("@/lib/baseline-quote");
      await getOrCreateLeadQuote(newLeadRef.id);
    } catch (quoteErr) {
      console.warn("Could not auto-generate baseline quote in submissions:", quoteErr);
    }

    return ApiResponse.success({ 
      id: newLeadRef.id, 
      message: getApiMessage(locale, "lead_created_success") 
    }, 201);

  } catch (error: any) {
    console.error("Critical error in lead ingestion:", error);
    return ApiResponse.error(getApiMessage(locale, "internal_error"), "INTERNAL_ERROR", 500, error.message);
  }
}





