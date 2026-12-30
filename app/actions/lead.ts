"use server";

import { adminDb, arrayUnion, serverTimestamp, increment } from "@/lib/firebase-admin";
import { isPincodeActiveByDefault, resolveStaticHierarchy } from "@/lib/geo/geoHierarchy";
import { resolvePincodeHierarchy } from "@/lib/geo/pincode-resolver";
import { validateQuoteUnlockIdentity } from "@/lib/lead-gate";
import { resolveSafeServiceAreaDoc } from "@/lib/geo/geo-guards";
import { CreateLeadSchema } from "@/lib/validators";
import { calculateSlaDeadline } from "@/lib/sla-engine";
import { CRMEngine } from "@/lib/crm-engine";
import { getActionLocale, getApiMessage } from "@/lib/i18n/api-messages";
import type { LeadPriority } from "@/types";

export async function createLeadAction(payload: {
  customer_name: string;
  mobile_number: string;
  firebase_uid: string;
  wizard_answers: Record<string, unknown>;
  property_type: string;
  technology_choice: string;
  cabling_done: boolean;
  camera_count?: number;
  email?: string;
  status?: string;
  source?: string;
  detected_city?: string;
  preferred_language?: string;
  partial_lead_id?: string;
  target_lead_id?: string;
  copied_from_lead_id?: string;
  copied_from_quote_id?: string;
  site_label?: string;
  idempotency_key?: string;
  // B2B / Corporate fields
  is_b2b?: boolean;
  company_name?: string | null;
  gst_number?: string | null;
}) {
  const locale = await getActionLocale(
    payload.preferred_language ||
      (payload.wizard_answers as any)?.preferred_language ||
      (payload.wizard_answers as any)?.locale
  );
  try {
    // Validate
    const validation = CreateLeadSchema.safeParse(payload);
    if (!validation.success) {
      return { error: getApiMessage(locale, "lead_validation_failed"), details: validation.error.format() };
    }

    const leadData = validation.data;

    // Territory routing
    const { rankEligiblePartners } = await import("@/lib/territory");
    const { sendCustomerWhatsApp, sendAdminNotification } = await import("@/lib/notification-service");

    const wizardAnswers = (leadData.wizard_answers || {}) as Record<string, unknown>;
    const pincode = String(wizardAnswers?.customer_pincode || wizardAnswers?.q_pincode || wizardAnswers?.pincode || wizardAnswers?.lead_pincode || "").replace(/\D/g, "").slice(0, 6);

    // Hard server gate: real quotation unlock requires valid Name + 10-digit Mobile + 6-digit PINCODE.
    // Partial OTP drop-off captures still go through upsertPartialOtpLeadAction() separately.
    if (leadData.status !== "partial") {
      const gate = validateQuoteUnlockIdentity({
        customer_name: leadData.customer_name,
        mobile_number: leadData.mobile_number,
        pincode,
      });
      if (!gate.ok) {
        return { error: gate.message, missing_fields: gate.missing };
      }
    }
    const city    = String(wizardAnswers?.q_city    || wizardAnswers?.city    || payload.detected_city || "");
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

    const quadrant = String(wizardAnswers?.quadrant || "");
    const locality = String(wizardAnswers?.locality || wizardAnswers?.anchor || "");
    const { deriveGeoPartition, buildSearchTokens } = await import("@/lib/scale/pan-india-schema");
    const { incrementKpiRollups } = await import("@/lib/scale/kpi-rollups");
    const geoPart = deriveGeoPartition({ pincode, state: effectiveState });
    const searchTokens = buildSearchTokens({
      name: leadData.customer_name,
      mobile: leadData.mobile_number,
      pincode,
      company: payload.company_name,
      gstin: payload.gst_number,
      city: effectiveCity,
    });

    const mockAddress = {
      pincode,
      city: effectiveCity,
      state: effectiveState,
      district: effectiveDistrict,
      quadrant: quadrant || undefined,
      full_address: [locality, quadrant, effectiveCity, effectiveState, pincode].filter(Boolean).filter(s => s.toLowerCase() !== "unknown").join(", "),
      coordinates: (Number(wizardAnswers?.lat) && Number(wizardAnswers?.lng)) ? { lat: Number(wizardAnswers.lat), lng: Number(wizardAnswers.lng) } : undefined,
      landmark1: locality || "",
      landmark2: quadrant || ""
    };

    const { getAllActiveSalespersons } = await import("@/lib/salesperson-utils");
    const allSalespersons = await getAllActiveSalespersons();
    const rankedSalespersons = await rankEligiblePartners(mockAddress, allSalespersons, { jobType: "survey" });
    const eligibleSalespersons = rankedSalespersons.map((r) => r.partnerId);

    const installersSnap = await adminDb.collection("installers").where("is_active", "==", true).get();
    const allInstallers = installersSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
    const rankedInstallers = await rankEligiblePartners(mockAddress, allInstallers, {
      jobType: "install",
      cameraCount: Number(payload.camera_count || wizardAnswers?.camera_count || wizardAnswers?.q_cam_count || 4),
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

    const phone = leadData.mobile_number || "";
    const name = (leadData.customer_name || "").toLowerCase();
    const isTestLead =
      phone === "9999999999" ||
      phone.startsWith("999999999") ||
      phone === "7777777777" ||
      phone === "0000000000" ||
      phone === "1234567890" ||
      name.includes("test") ||
      name.includes("e2e") ||
      name.includes("walk-in") ||
      name.includes("dummy");

    if (eligibleSalespersons.length === 1) {
      assigned_salesperson_id = eligibleSalespersons[0];
      const spDoc = allSalespersons.find((s: any) => s.id === assigned_salesperson_id);
      assigned_salesperson_name = spDoc?.name || null;
      if (spDoc?.mobile_number && !isTestLead) {
        try {
          const { msg91 } = await import("@/lib/whatsapp/msg91-provider");
          const isCallback = Boolean(leadData.wizard_answers?.callback_requested);
          const configStr = isCallback ? "Add-on Compatibility Callback (15m SLA)" : leadData.wizard_answers?.cameras ? `${leadData.wizard_answers.cameras} Cameras` : "CCTV System";
          await msg91.sendSalesLeadAlert({
            adminPhone: spDoc.mobile_number,
            adminName: spDoc.name || "Sales Partner",
            customerName: leadData.customer_name,
            customerPhone: leadData.mobile_number,
            requirement: configStr,
          });
        } catch (err) {
          console.error("Failed to send MSG91 Sales Lead Alert:", err);
        }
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

    let is_escalated = false;
    if (eligibleSalespersons.length === 0 && !isTestLead) {
      is_escalated = true;
      await sendAdminNotification(`⚠️ *Unmapped Territory*\nLead: ${leadData.customer_name}, Pincode: ${pincode}`);
    }

    const {
      toCanonicalPhone12,
      toMobile10,
      buildLeadIntentFingerprint,
      findExactDuplicateLead,
      countPriorCustomerLeads,
      isProtectedPaidLead,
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
      camera_count: payload.camera_count || wizardAnswers?.camera_count || wizardAnswers?.q_cam_count || 4,
      technology: leadData.technology_choice,
      recording_days: rawRecDays,
      cabling_done: leadData.cabling_done,
      cable_meters: (wizardAnswers as any)?.total_cable_length_meters ?? (wizardAnswers as any)?.total_power_cable_meters ?? 0,
      property_type: leadData.property_type,
      site_label: payload.site_label,
    });
    const samePhoneLeads = canonicalPhone ? await queryLeadsByPhone(adminDb, canonicalPhone) : [];

    // 1. Explicit customer update on an existing open lead -> attach v+1 quote on the SAME lead timeline
    if (payload.target_lead_id) {
      const tRef = adminDb.collection("leads").doc(payload.target_lead_id);
      const tSnap = await tRef.get();
      if (tSnap.exists) {
        const tData = tSnap.data() as Record<string, any>;
        const tPhone12 = toCanonicalPhone12(tData.canonical_phone || tData.mobile_number || tData.phone);
        const ownerMatches =
          (canonicalPhone && tPhone12 === canonicalPhone) ||
          (leadData.firebase_uid && leadData.firebase_uid !== "anonymous" && tData.firebase_uid === leadData.firebase_uid);
        if (!ownerMatches) {
          return { error: "This quote belongs to a different account." };
        }
        if (isProtectedPaidLead(tData)) {
          return {
            error: "This order is already paid/confirmed and cannot be edited directly. Please use Request Change or Copy for New Site.",
            locked: true,
          };
        }
        const rawTechUpdate = String(leadData.technology_choice || "HD");
        const normTechUpdate =
          ["Analog", "analog", "hd", "HD", "TVI", "CVI", "AHD"].includes(rawTechUpdate) ? "HD"
          : ["WiFi", "wifi", "Wireless", "wireless"].includes(rawTechUpdate) ? "Wireless"
          : rawTechUpdate.toUpperCase() === "IP" ? "IP"
          : rawTechUpdate.toUpperCase() === "HYBRID" ? "Hybrid"
          : "HD";
        const parentQId = String(
          tData.latest_quote_id || tData.last_quote_id || tData.won_quote_id || tData.quote_id || tRef.id
        );
        let parentQSnap = await adminDb.collection("quotes").doc(parentQId).get();
        if (!parentQSnap.exists) {
          parentQSnap = await tRef.collection("quotes").doc(parentQId).get();
        }
        const parentQData = parentQSnap.exists ? (parentQSnap.data() as Record<string, any>) : { id: parentQId, version: 1, total_payable: tData.total_payable || 0 };
        const { getBaselineCatalogData } = await import("@/lib/baseline-quote");
        const { calculatePricing } = await import("@/lib/pricing-engine");
        const { applyRemoteTravelAndVisitCreditToPricing } = await import("@/lib/geo/site-visit-policy");
        const { createQuoteVersion } = await import("@/lib/quotation/versioning");
        const { products, addons, settings, geoRules } = await getBaselineCatalogData();
        const camCountUpd = Math.max(1, Math.min(64, Number(payload.camera_count || wizardAnswers?.camera_count || tData.camera_count || 4)));
        const wifiUpd = Number(wizardAnswers?.wifi_camera_count || 0);
        const recUpdNum = Number(rawRecDays);
        const recUpd = Number.isFinite(recUpdNum) && recUpdNum >= 0 ? recUpdNum : 7;
        const selectionUpd: Record<string, any> = {
          plan_type: String((wizardAnswers as any)?.plan_type || "recommended"),
          technology: normTechUpdate === "Hybrid" ? "HD" : normTechUpdate,
          camera_count: camCountUpd,
          ...(wizardAnswers?.outdoor_camera_count !== undefined ? { outdoor_camera_count: Number(wizardAnswers.outdoor_camera_count) } : {}),
          ...(wizardAnswers?.indoor_camera_count !== undefined ? { indoor_camera_count: Number(wizardAnswers.indoor_camera_count) } : {}),
          ...(wifiUpd > 0 ? { wifi_camera_count: wifiUpd } : {}),
          cabling_done: normTechUpdate === "Wireless" ? true : Boolean(leadData.cabling_done),
          ...(wizardAnswers?.total_cable_length_meters !== undefined && wizardAnswers?.total_cable_length_meters !== ""
            ? { total_cable_length_meters: Number(wizardAnswers.total_cable_length_meters) }
            : {}),
          storage_days: recUpd,
          recording_days: recUpd,
          ...(recUpd === 0 ? { recording_mode: "live_only", selected_storage_id: "none" } : {}),
          brand_preference: String((wizardAnswers as any)?.brand_preference || "Mixed (Best Price)"),
          picture_quality: String((wizardAnswers as any)?.picture_quality || "good"),
          resolution_preference: String((wizardAnswers as any)?.resolution_preference || "2MP"),
          sensor_preference: String((wizardAnswers as any)?.sensor_preference || "standard_ir"),
          requested_features: Array.isArray((wizardAnswers as any)?.requested_features) ? (wizardAnswers as any).requested_features : [],
          selected_addons: Array.isArray((wizardAnswers as any)?.selected_addons) ? (wizardAnswers as any).selected_addons : [],
          retain_existing_storage: Boolean((wizardAnswers as any)?.retain_existing_storage ?? false),
        };
        const rawPricing = calculatePricing({
          selection: selectionUpd as any,
          products,
          addons,
          settings,
          cablingDone: selectionUpd.cabling_done,
          cablingMeters: undefined,
          site_surcharge_flags: tData.site_surcharge_flags || {},
          referralDiscountPercent: tData.referral_code_used ? Number(settings.customer_referral_discount_percent ?? 3) : 0,
          referralDiscountFlat: 0,
          activeOffer: tData.active_offer,
          geoRules,
          locationParams: { pincode: pincode || tData.detected_pincode },
        });
        const cleanPricing = applyRemoteTravelAndVisitCreditToPricing(
          JSON.parse(JSON.stringify(rawPricing)),
          tData as any,
          settings
        );
        const verRes = await createQuoteVersion({
          leadId: tRef.id,
          parentQuoteId: parentQId,
          parentQuoteData: parentQData,
          leadData: tData,
          newPricing: cleanPricing,
          selection: selectionUpd,
          revisionReason: "CUSTOMER_UPDATE",
          revisionNotes: `Customer updated requirements on existing lead (${camCountUpd}c ${normTechUpdate}, ${recUpd === 0 ? "Live View" : `${recUpd}d`}). Original timeline preserved.`,
          revisedBy: {
            uid: leadData.firebase_uid || "customer",
            role: "customer",
            name: leadData.customer_name || tData.customer_name || "Customer",
          },
        });
        await tRef.update({
          wizard_answers: leadData.wizard_answers,
          property_type: leadData.property_type,
          technology_choice: normTechUpdate,
          cabling_done: leadData.cabling_done,
          camera_count: camCountUpd,
          canonical_phone: canonicalPhone || null,
          customer_key: canonicalPhone || null,
          submission_fingerprint: intentFingerprint,
          ...(payload.idempotency_key ? { idempotency_key: payload.idempotency_key } : {}),
          ...(payload.site_label ? { site_label: payload.site_label } : {}),
          detected_pincode: pincode || tData.detected_pincode || null,
          detected_city: effectiveCity,
          detected_district: effectiveDistrict,
          detected_state: effectiveState,
          follow_up_notes: arrayUnion(`Customer updated quote to v${verRes.version} (₹${Math.round(verRes.totalPayable).toLocaleString("en-IN")})`),
          updated_at: serverTimestamp(),
        });
        return {
          success: true,
          id: tRef.id,
          quoteId: verRes.quoteId,
          version: verRes.version,
          updated: true,
        };
      }
    }

    // 2. Accidental double-click / exact same intent within 5 minutes -> return existing lead (never blocks changed specs!)
    if (!payload.copied_from_lead_id) {
      const exactDup = findExactDuplicateLead(samePhoneLeads, {
        idempotencyKey: payload.idempotency_key || null,
        fingerprint: intentFingerprint,
      });
      if (exactDup && String(exactDup.status || "").toLowerCase() !== "partial") {
        return { success: true, id: exactDup.id, deduped: true };
      }
    }

    let targetLeadRef = adminDb.collection("leads").doc();
    if (payload.partial_lead_id) {
      const candidateDoc = await adminDb.collection("leads").doc(payload.partial_lead_id).get();
      if (candidateDoc.exists && candidateDoc.data()?.status === "partial") {
        targetLeadRef = candidateDoc.ref;
      }
    } else if (!isTestLead && samePhoneLeads.length > 0) {
      const partialHit = samePhoneLeads.find((l) => String(l.status || "").toLowerCase() === "partial");
      if (partialHit) {
        targetLeadRef = adminDb.collection("leads").doc(partialHit.id);
      }
    }
    const priorLeadCount = countPriorCustomerLeads(samePhoneLeads, targetLeadRef.id);
    const newLeadRef = targetLeadRef;
    const timelineVal = (payload as any).timeline || (wizardAnswers?.installation_timeline as string) || (wizardAnswers?.q_timeline as string) || (wizardAnswers?.timeline as string) || "asap";
    const priority: LeadPriority = (payload as any).priority || CRMEngine.mapTimelineToPriority(timelineVal);
    const rawTechForHot = String(leadData.technology_choice || wizardAnswers?.technology_preference || "").toUpperCase();
    const isPureWirelessLead =
      rawTechForHot === "WIRELESS" ||
      rawTechForHot === "WIFI" ||
      Boolean(wizardAnswers?.is_4g) ||
      (Number(wizardAnswers?.wifi_camera_count || 0) > 0 && Number(wizardAnswers?.wifi_camera_count || 0) >= Number(payload.camera_count || wizardAnswers?.camera_count || 0));
    const isHotLead =
      priority === "HOT" ||
      Boolean(wizardAnswers?.callback_requested) ||
      (leadData.cabling_done === true && !isPureWirelessLead && isServed && timelineVal !== "research");
    const slaTimeoutMinutes = priority === "HOT" ? 15 : priority === "WARM" ? 60 : 24 * 60;
    const slaBreachAt = new Date(Date.now() + slaTimeoutMinutes * 60 * 1000);
    const ttlDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Normalize technology_choice: wizard may send "Analog" but pricing engine needs "HD"
    const rawTechChoice = leadData.technology_choice || "IP";
    const normalizedTechChoice =
      ["Analog", "analog", "hd", "HD", "TVI", "CVI", "AHD"].includes(rawTechChoice) ? "HD"
      : ["WiFi", "wifi", "Wireless", "wireless"].includes(rawTechChoice) ? "Wireless"
      : rawTechChoice.toUpperCase() === "IP" ? "IP"
      : "IP";

    // Resolve referral code to promoter document ID
    let resolvedPromoterId: string | null = null;
    const referralCodeUsed = (leadData.wizard_answers?.partner_id as string) || null;
    if (referralCodeUsed) {
      const promoterSnap = await adminDb
        .collection("promoters")
        .where("referral_code", "==", referralCodeUsed.toUpperCase())
        .where("is_active", "==", true)
        .limit(1)
        .get();
      if (!promoterSnap.empty) {
        resolvedPromoterId = promoterSnap.docs[0].id;
      }
    }

    const { normalizeLocaleCode } = await import("@/lib/whatsapp/customer-notifications-i18n");
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies().catch(() => null);
    const preferredLanguage =
      normalizeLocaleCode((payload as any).preferred_language) ||
      normalizeLocaleCode(wizardAnswers?.preferred_language) ||
      normalizeLocaleCode(wizardAnswers?.locale) ||
      normalizeLocaleCode(cookieStore?.get("team_locale")?.value) ||
      "en";

    await newLeadRef.set({
      customer_name:        leadData.customer_name,
      mobile_number:        mobile10,
      canonical_phone:      canonicalPhone || null,
      customer_key:         canonicalPhone || null,
      submission_fingerprint: intentFingerprint,
      ...(payload.idempotency_key ? { idempotency_key: payload.idempotency_key } : {}),
      ...(payload.copied_from_lead_id ? { copied_from_lead_id: payload.copied_from_lead_id } : {}),
      ...(payload.copied_from_quote_id ? { copied_from_quote_id: payload.copied_from_quote_id } : {}),
      ...(payload.site_label ? { site_label: payload.site_label } : {}),
      prior_lead_count:     priorLeadCount,
      is_returning_customer: priorLeadCount > 0,
      firebase_uid:         leadData.firebase_uid,
      preferred_language:   preferredLanguage,
      status:               leadData.status || "new",
      otp_verified:         true,
      otp_verified_at:      serverTimestamp(),
      promoter_id:          resolvedPromoterId,
      referral_code_used:   referralCodeUsed,
      wizard_answers:       leadData.wizard_answers,
      property_type:        leadData.property_type,
      technology_choice:    normalizedTechChoice,
      cabling_done:         leadData.cabling_done,
      camera_count:         payload.camera_count || 0,
      is_hot_lead:          isHotLead,
      timeline:             timelineVal,
      priority:             priority,
      // B2B / Corporate tagging
      is_b2b:               payload.is_b2b || (payload.camera_count || 0) > 16,
      company_name:         payload.company_name || null,
      gst_number:           payload.gst_number || null,
      hub_id:               null,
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
      overtime_status: "none",
      broadcasted_to_salesperson_ids,
      broadcasted_to_installer_ids,
      address: mockAddress,
      sla_breach_at:         slaBreachAt,
      is_escalated,
      detected_pincode:      pincode || null,
      quadrant:              quadrant || null,
      locality:              locality || null,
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
      source:                leadData.wizard_answers?.utm_source || payload.source || "wizard",
      utm_campaign:          leadData.wizard_answers?.utm_campaign || null,
      created_at:            serverTimestamp(),
      updated_at:            serverTimestamp(),
      follow_up_notes:       arrayUnion("Lead ingested via wizard"),
      is_deleted:            false,
      is_test:               isTestLead,
      ttl:                   isTestLead ? ttlDate : null,
    });

    // Self-healing geo ingestion: permanently sense & store unloaded PINCODE + City boundary
    if (!isTestLead) {
      incrementKpiRollups({
        geo_state: geoPart.geo_state,
        hub_id: geoPart.hub_id,
        deltas: { leads_total: 1 },
      }).catch(() => {});
    }
    if (pincode && pincode.length === 6 && !isTestLead) {
      import("@/lib/geo/auto-ingest")
        .then(({ senseAndPersistUnloadedPincode }) =>
          senseAndPersistUnloadedPincode(pincode, {
            cityHint: effectiveDistrict,
            stateHint: effectiveState,
            triggerSource: "lead_submit",
          })
        )
        .catch(() => {});
    }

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
      console.warn("Could not auto-queue followup_task:", taskErr);
    }

    // Auto-synthesize authoritative baseline quote so lead immediately has total_payable and BOM
    try {
      const { getOrCreateLeadQuote } = await import("@/lib/baseline-quote");
      await getOrCreateLeadQuote(newLeadRef.id);
    } catch (quoteErr) {
      console.warn("Could not auto-generate baseline quote for lead:", quoteErr);
    }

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
          .catch((err: any) => {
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

    // Send MSG91 Lead Welcome
    try {
      const { msg91 } = await import("@/lib/whatsapp/msg91-provider");
      const configStr = leadData.wizard_answers?.cameras ? `${leadData.wizard_answers.cameras} Cameras` : "CCTV System";
      await msg91.sendLeadWelcome({
        phone: payload.mobile_number,
        customerName: payload.customer_name,
        configDetails: configStr,
        preferredLanguage: locale,
      });
    } catch (e) {
      console.error("Failed to send Lead Welcome:", e);
    }

    return { success: true, id: newLeadRef.id };
  } catch (error: any) {
    console.error("createLeadAction error:", error);
    return { error: getApiMessage(locale, "internal_error") };
  }
}

/**
 * Zero-Loss OTP Draft Capture:
 * Saves a lightweight `status: "partial"` lead when a customer requests an OTP,
 * so drop-offs before entering the 4-digit OTP are still captured for follow-up
 * without triggering duplicate welcome messages. Upgraded in-place upon verification.
 */
export async function upsertPartialOtpLeadAction(payload: {
  customer_name?: string;
  mobile_number: string;
  pincode?: string;
  city?: string;
  property_type?: string;
  technology_choice?: string;
  camera_count?: number;
  wizard_answers?: Record<string, unknown>;
  source?: string;
  preferred_language?: string;
}): Promise<{ success: boolean; id?: string }> {
  try {
    const cleanPhone = String(payload.mobile_number || "").replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10 || !/^[6-9]/.test(cleanPhone)) {
      return { success: false };
    }

    const rawName = (payload.customer_name || "").trim();
    const customerName = rawName.length >= 2 ? rawName : "Prospective Client";
    const isTestLead =
      cleanPhone === "9999999999" ||
      cleanPhone.startsWith("999999999") ||
      cleanPhone === "7777777777" ||
      cleanPhone === "0000000000" ||
      cleanPhone === "1234567890" ||
      customerName.toLowerCase().includes("test");

    if (isTestLead) {
      return { success: false };
    }

    const pincode = String(payload.pincode || (payload.wizard_answers as any)?.customer_pincode || "").replace(/\D/g, "").slice(0, 6);
    const staticMeta = pincode.length === 6 ? resolveStaticHierarchy(pincode) : null;
    const isServed = pincode.length === 6 ? isPincodeActiveByDefault(pincode) : true;
    const resolvedGeo = pincode.length === 6 ? resolvePincodeHierarchy(pincode) : null;

    const effectiveCity = staticMeta?.district || payload.city || resolvedGeo?.city || "Jaipur";
    const effectiveState = staticMeta?.state || resolvedGeo?.state || "Rajasthan";

    const leadsRef = adminDb.collection("leads");
    const { toCanonicalPhone12, queryLeadsByPhone } = await import("@/lib/leads/lead-dedup");
    const canonicalPhone = toCanonicalPhone12(cleanPhone);
    const matchedByPhone = await queryLeadsByPhone(adminDb, cleanPhone);
    const existingPartial = matchedByPhone.find((l) => String(l.status || "").toLowerCase() === "partial");

    if (existingPartial) {
      const existingRef = leadsRef.doc(existingPartial.id);
      await existingRef.set(
        {
          customer_name: customerName,
          canonical_phone: canonicalPhone || null,
          customer_key: canonicalPhone || null,
          detected_pincode: pincode || null,
          detected_city: effectiveCity,
          detected_state: effectiveState,
          detected_tehsil: staticMeta?.tehsil || null,
          service_status: isServed ? "active" : "waitlist",
          property_type: payload.property_type || "home",
          technology_choice: payload.technology_choice || "HD",
          camera_count: payload.camera_count || 0,
          wizard_answers: payload.wizard_answers || {},
          otp_requested_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
      return { success: true, id: existingRef.id };
    }

    const docRef = leadsRef.doc();
    await docRef.set({
      customer_name: customerName,
      mobile_number: cleanPhone,
      canonical_phone: canonicalPhone || null,
      customer_key: canonicalPhone || null,
      firebase_uid: `otp_pending_${cleanPhone}`,
      preferred_language: payload.preferred_language || "en",
      status: "partial",
      otp_verified: false,
      otp_requested_at: serverTimestamp(),
      property_type: payload.property_type || "home",
      technology_choice: payload.technology_choice || "HD",
      cabling_done: false,
      camera_count: payload.camera_count || 0,
      wizard_answers: payload.wizard_answers || {},
      detected_pincode: pincode || null,
      detected_city: effectiveCity,
      detected_district: effectiveCity,
      detected_state: effectiveState,
      detected_tehsil: staticMeta?.tehsil || null,
      service_status: isServed ? "active" : "waitlist",
      source: payload.source || "wizard_otp_pending",
      follow_up_notes: arrayUnion("OTP requested — pending 4-digit verification"),
      is_deleted: false,
      is_test: false,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    if (pincode && pincode.length === 6) {
      import("@/lib/geo/auto-ingest")
        .then(({ senseAndPersistUnloadedPincode }) =>
          senseAndPersistUnloadedPincode(pincode, {
            cityHint: effectiveCity,
            stateHint: effectiveState,
            triggerSource: "lead_submit",
          })
        )
        .catch(() => {});
    }

    return { success: true, id: docRef.id };
  } catch (err) {
    console.warn("upsertPartialOtpLeadAction non-fatal error:", err);
    return { success: false };
  }
}


