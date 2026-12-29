import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { toIsoStringSafe } from "@/lib/date-utils";
import { getOrCreateLeadQuote } from "@/lib/baseline-quote";
import { calculateQuotationProfitBreakup } from "@/lib/quotation-profit";
import { computeQuotePriceDrift } from "@/lib/quotation-price-drift";
import { fetchSingleQuoteProfitContext } from "@/lib/profit-context";
import { getCachedProducts, getCachedAddons } from "@/lib/cached-catalog";
import { resolvePincodeHierarchy } from "@/lib/geo/pincode-resolver";
import { requireAdminApi } from "@/lib/auth-server";
import { normalizeStorageUrl } from "@/lib/storage-url";
import { normalizePhoneNumber } from "@/lib/whatsapp/deduplication";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> }
) {
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  try {
    const { quoteId } = await params;
    
    const baseline = await getOrCreateLeadQuote(quoteId);
    let quoteData: any = baseline.quoteData;
    let leadData: any = baseline.leadData;
    let leadId = quoteData?.leadId || quoteData?.lead_id || leadData?.id || quoteId;

    if (!quoteData && !leadData) {
      return NextResponse.json({ success: false, message: "Lead/Quote not found" }, { status: 404 });
    }

    // Merge comprehensive lead & quote data
    const isPaid = quoteData?.status === "PAID" || quoteData?.status === "BOOKED" || leadData?.status === "PAID" || leadData?.status === "BOOKED" || leadData?.leadStatus === "WON" || quoteData?.leadStatus === "WON" || !!quoteData?.payment_id || !!quoteData?.advance_paid;
    const isSiteVisit = quoteData?.status === "site_visit" || leadData?.status === "site_visit" || !!quoteData?.site_visit_date || !!leadData?.site_visit_date;

    // --- FETCH ALL VERSIONS FOR THIS LEAD / QUOTE ---
    const versionsMap = new Map<string, any>();

    // 1. Subcollection quotes: leads/{leadId}/quotes
    try {
      const subQuotesSnap = await adminDb.collection("leads").doc(leadId).collection("quotes").get();
      subQuotesSnap.docs.forEach(doc => {
        versionsMap.set(doc.id, { id: doc.id, ...doc.data() });
      });
    } catch (e) {
      console.warn("Error fetching subcollection quotes:", e);
    }

    // 2. Root collection quotes linked by lead_id or leadId
    try {
      const [qByLeadId, qByLead_id] = await Promise.all([
        adminDb.collection("quotes").where("leadId", "==", leadId).get(),
        adminDb.collection("quotes").where("lead_id", "==", leadId).get(),
      ]);
      qByLeadId.docs.forEach(doc => {
        versionsMap.set(doc.id, { id: doc.id, ...doc.data(), ...versionsMap.get(doc.id) });
      });
      qByLead_id.docs.forEach(doc => {
        versionsMap.set(doc.id, { id: doc.id, ...doc.data(), ...versionsMap.get(doc.id) });
      });
    } catch (e) {
      console.warn("Error fetching root quotes by lead:", e);
    }

    // 3. Check quote_ids array on leadData
    if (Array.isArray(leadData?.quote_ids)) {
      for (const qId of leadData.quote_ids) {
        if (!versionsMap.has(qId)) {
          try {
            const extraDoc = await adminDb.collection("quotes").doc(qId).get();
            if (extraDoc.exists) {
              versionsMap.set(qId, { id: qId, ...extraDoc.data() });
            }
          } catch (e) {}
        }
      }
    }

    // 4. Ensure current quoteData is included
    const currentActualId = quoteData?.id || quoteId;
    if (!versionsMap.has(currentActualId) && quoteData) {
      versionsMap.set(currentActualId, { id: currentActualId, ...quoteData });
    }

    // Sort versions chronologically / by version number
    const rawVersions = Array.from(versionsMap.values());
    rawVersions.sort((a, b) => {
      const vA = a.version || 1;
      const vB = b.version || 1;
      if (vA !== vB) return vA - vB;
      const isoA = toIsoStringSafe(a.created_at || a.createdAt);
      const isoB = toIsoStringSafe(b.created_at || b.createdAt);
      const dateA = isoA ? new Date(isoA).getTime() : 0;
      const dateB = isoB ? new Date(isoB).getTime() : 0;
      return dateA - dateB;
    });

    // Fetch promoter/referral, Paid AMC contracts, commission records, global settings, live catalog & WhatsApp session
    const canonicalWaPhone = normalizePhoneNumber(
      quoteData?.customer_mobile || leadData?.mobile_number || leadData?.linked_whatsapp_phone || ""
    );
    const [
      { settings: profitSettings, context: profitContext },
      liveCatalogProducts,
      liveCatalogAddons,
      waSessionDoc,
      waSessionByLeadSnap,
    ] = await Promise.all([
      fetchSingleQuoteProfitContext({
        leadId,
        quoteId,
        quoteData,
        leadData,
      }),
      getCachedProducts().catch(() => []),
      getCachedAddons().catch(() => []),
      canonicalWaPhone.length === 12
        ? adminDb.collection("whatsapp_sessions").doc(canonicalWaPhone).get().catch(() => null)
        : Promise.resolve(null),
      adminDb
        .collection("whatsapp_sessions")
        .where("lead_id", "==", leadId)
        .limit(1)
        .get()
        .catch(() => null),
    ]);
    const waSession: any =
      (waSessionDoc && waSessionDoc.exists ? waSessionDoc.data() : null) ||
      (waSessionByLeadSnap && !waSessionByLeadSnap.empty ? waSessionByLeadSnap.docs[0].data() : null) ||
      null;

    const latestQuoteId = leadData?.latest_quote_id || leadData?.last_quote_id || quoteId;

    const formattedVersions = rawVersions.map((v, index) => {
      const versionNum = v.version || (index + 1);
      const prevVersion = index > 0 ? rawVersions[index - 1] : null;
      
      const payable = v.total_payable || v.pricingSnapshot?.total_payable || v.pricingSnapshot?.finalPrice || v.finalPrice || 0;
      const prevPayable = prevVersion ? (prevVersion.total_payable || prevVersion.pricingSnapshot?.total_payable || prevVersion.pricingSnapshot?.finalPrice || prevVersion.finalPrice || 0) : 0;
      const delta = prevVersion ? (payable - prevPayable) : 0;

      const items = v.configuration_snapshot || v.pricingSnapshot?.items || v.items || [];
      const camCount = v.requirementSnapshot?.camera_count || v.selection?.camera_count || v.camera_count || (items.length > 0 ? items.find((i: any) => i.category?.includes("camera"))?.qty : null);
      
      return {
        id: v.id,
        version: versionNum,
        total_payable: payable,
        price_delta: delta,
        status: v.status || "GENERATED",
        created_at: toIsoStringSafe(v.created_at || v.createdAt || v.generatedAt) || new Date().toISOString(),
        is_active: v.id === latestQuoteId || index === rawVersions.length - 1,
        revised_by: v.revised_by || (versionNum === 1 ? { role: "system", name: "Initial Generation" } : { role: "admin", name: "Admin Team" }),
        revision_notes: v.revision_notes || (versionNum === 1 ? "Initial quotation baseline" : "Revision updated by team"),
        camera_count: camCount,
        technology: v.technology || v.requirementSnapshot?.technology_preference || "HD",
        recording_days: v.requirementSnapshot?.recording_days || v.selection?.storage_days || 15,
        items_count: items.length,
        surcharges: v.site_surcharge_flags || {},
        items_snapshot: items.slice(0, 6).map((it: any) => ({
          name: it.name || it.display_name || "Hardware Item",
          qty: it.qty || it.quantity || 1,
          price: it.price || it.sellingPriceExTax || it.unit_price || 0
        })),
        margin_breakup: calculateQuotationProfitBreakup(v.pricingSnapshot || {
          items,
          addons: v.addons || [],
          labor_cost: v.labor_cost,
          total_payable: payable,
          gross_subtotal: v.gross_subtotal,
          referral_discount: v.referral_discount,
          discount_amount: v.discount_amount,
          net_taxable_amount: v.net_taxable_amount,
          promoter_id: v.promoter_id || quoteData?.promoter_id || leadData?.promoter_id,
          referral_code: v.referral_code_used || v.referral_code || leadData?.referral_code,
          total_purchase_cost: v.total_purchase_cost
        }, profitSettings, profitContext)
      };
    });

    const activeQuotePayable = quoteData?.pricingSnapshot?.finalPrice || quoteData?.pricingSnapshot?.total_payable || quoteData?.total_payable || leadData?.pricingSnapshot?.finalPrice || leadData?.total_payable || 0;
    const currentVersionNum = quoteData?.version || (formattedVersions.length > 0 ? formattedVersions[formattedVersions.length - 1].version : 1);

    const activePricingSource = (() => {
      const pSnap = quoteData?.pricingSnapshot || leadData?.pricingSnapshot;
      if (pSnap && (pSnap.total_payable > 0 || pSnap.finalPrice > 0 || (Array.isArray(pSnap.items) && pSnap.items.length > 0))) {
        return {
          ...pSnap,
          promoter_id: pSnap.promoter_id || quoteData?.promoter_id || leadData?.promoter_id,
          referral_code: pSnap.referral_code || quoteData?.referral_code_used || leadData?.referral_code,
        };
      }
      return {
        items: quoteData?.items || quoteData?.configuration_snapshot || leadData?.items || [],
        addons: quoteData?.addons || quoteData?.addons_snapshot || leadData?.addons || [],
        labor_cost: quoteData?.labor_cost ?? leadData?.labor_cost,
        gross_subtotal: quoteData?.gross_subtotal ?? leadData?.gross_subtotal,
        referral_discount: quoteData?.referral_discount ?? leadData?.referral_discount,
        discount_amount: quoteData?.discount_amount ?? leadData?.discount_amount,
        net_taxable_amount: quoteData?.net_taxable_amount ?? leadData?.net_taxable_amount,
        gst_rate: quoteData?.gst_rate ?? leadData?.gst_rate,
        gst_amount: quoteData?.gst_amount ?? leadData?.gst_amount,
        total_payable: activeQuotePayable,
        finalPrice: activeQuotePayable,
        promoter_id: quoteData?.promoter_id || leadData?.promoter_id,
        referral_code: quoteData?.referral_code_used || leadData?.referral_code,
      };
    })();

    // Comprehensive location resolution across all possible lead and quote fields
    const resolvedPincode =
      leadData?.address?.pincode ||
      quoteData?.address?.pincode ||
      leadData?.pincode ||
      quoteData?.pincode ||
      quoteData?.requirementSnapshot?.customer_pincode ||
      quoteData?.requirementSnapshot?.lead_pincode ||
      quoteData?.requirementSnapshot?.pincode ||
      leadData?.wizard_answers?.customer_pincode ||
      leadData?.wizard_answers?.lead_pincode ||
      leadData?.wizard_answers?.pincode ||
      leadData?.detected_pincode ||
      quoteData?.detected_pincode ||
      "";

    // Universal Indian Pincode Self-Healing & Garbage Sanitizer
    const fallbackGeo = resolvePincodeHierarchy(resolvedPincode);
    const isGarbage = (s?: string | null) => {
      if (!s) return true;
      const lower = String(s).trim().toLowerCase();
      return lower === "unknown" || lower === "undefined" || lower === "null" || lower === "";
    };

    const rawCityCandidates = [
      leadData?.address?.city,
      quoteData?.address?.city,
      leadData?.city,
      quoteData?.city,
      quoteData?.requirementSnapshot?.city,
      leadData?.wizard_answers?.city,
      leadData?.detected_city,
    ];
    const foundValidCity = rawCityCandidates.find(c => !isGarbage(c));
    const resolvedCity = foundValidCity || fallbackGeo.city;

    const rawDistrictCandidates = [
      leadData?.address?.district,
      quoteData?.address?.district,
      leadData?.district,
      quoteData?.district,
      leadData?.detected_district,
    ];
    const foundValidDistrict = rawDistrictCandidates.find(d => !isGarbage(d));
    const resolvedDistrict = foundValidDistrict || fallbackGeo.district;

    const rawStateCandidates = [
      leadData?.address?.state,
      quoteData?.address?.state,
      leadData?.state,
      quoteData?.state,
      quoteData?.requirementSnapshot?.state,
      leadData?.wizard_answers?.state,
      leadData?.detected_state,
    ];
    const foundValidState = rawStateCandidates.find(st => !isGarbage(st));
    const resolvedState = foundValidState || fallbackGeo.state;

    const rawAreaCandidates = [
      leadData?.address?.area,
      quoteData?.address?.area,
      leadData?.address?.landmark1,
      quoteData?.requirementSnapshot?.locality,
      quoteData?.requirementSnapshot?.quadrant,
      quoteData?.requirementSnapshot?.anchor,
      quoteData?.requirementSnapshot?.area,
      leadData?.wizard_answers?.locality,
      leadData?.wizard_answers?.quadrant,
      leadData?.wizard_answers?.anchor,
      leadData?.locality,
      leadData?.area,
    ];
    const resolvedArea = rawAreaCandidates.find(a => !isGarbage(a)) || "";

    const rawLine1Candidates = [
      leadData?.address?.address_line1,
      quoteData?.address?.address_line1,
      leadData?.address?.full_address,
      quoteData?.address?.full_address,
      leadData?.full_address,
      quoteData?.full_address,
      quoteData?.requirementSnapshot?.full_address,
      leadData?.wizard_answers?.address_line1,
      leadData?.wizard_answers?.full_address,
    ];
    const rawLine1 = rawLine1Candidates.find(l => !isGarbage(l)) || "";
    const resolvedLine1 = isGarbage(rawLine1) ? "" : rawLine1;

    const resolvedCoords =
      leadData?.address?.coordinates ||
      quoteData?.address?.coordinates ||
      (leadData?.lat && leadData?.lng ? { lat: leadData.lat, lng: leadData.lng } : null) ||
      (quoteData?.lat && quoteData?.lng ? { lat: quoteData.lat, lng: quoteData.lng } : null) ||
      (quoteData?.requirementSnapshot?.lat && quoteData?.requirementSnapshot?.lng ? { lat: quoteData.requirementSnapshot.lat, lng: quoteData.requirementSnapshot.lng } : null) ||
      (leadData?.wizard_answers?.lat && leadData?.wizard_answers?.lng ? { lat: leadData.wizard_answers.lat, lng: leadData.wizard_answers.lng } : null) ||
      null;

    const dedupeAddressSegments = (raw: string): string => {
      if (!raw) return "";
      const seen = new Set<string>();
      const out: string[] = [];
      for (const seg of raw.split(",")) {
        const trimmed = seg.trim();
        if (!trimmed || isGarbage(trimmed)) continue;
        const core = trimmed.toLowerCase().replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
        const isDuplicate = seen.has(core) || out.some((prev) => {
          const prevCore = prev.toLowerCase().replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
          return prevCore === core || (core.length >= 6 && prevCore.includes(core));
        });
        if (!isDuplicate) {
          seen.add(core);
          out.push(trimmed);
        }
      }
      return out.join(", ");
    };

    const cleanFullAddress = dedupeAddressSegments(
      resolvedLine1
        ? resolvedLine1
        : [resolvedArea, resolvedDistrict !== resolvedCity ? resolvedDistrict : null, resolvedCity, resolvedState, resolvedPincode]
            .filter(Boolean)
            .filter(s => !isGarbage(s))
            .join(", ")
    );

    const mergedAddress = {
      pincode: resolvedPincode,
      city: resolvedCity,
      district: resolvedDistrict,
      state: resolvedState,
      area: resolvedArea,
      landmark1: resolvedArea,
      address_line1: resolvedLine1,
      full_address: cleanFullAddress,
      coordinates: resolvedCoords,
      map_url: leadData?.address?.map_url || (resolvedCoords ? `https://www.google.com/maps?q=${resolvedCoords.lat},${resolvedCoords.lng}` : (resolvedPincode ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resolvedPincode + " " + resolvedCity)}` : "")),
    };

    const totalCableMeters =
      quoteData?.requirementSnapshot?.total_cable_length_meters ??
      quoteData?.selection?.total_cable_length_meters ??
      leadData?.wizard_answers?.total_cable_length_meters ??
      leadData?.total_cable_length_meters ??
      null;

    const liveMarginBreakup = calculateQuotationProfitBreakup(activePricingSource, profitSettings, profitContext);
    const livePriceDrift = computeQuotePriceDrift({
      quoteData: quoteData || leadData || {},
      profitBreakup: liveMarginBreakup,
      currentProducts: liveCatalogProducts as any[],
      currentAddons: liveCatalogAddons as any[],
      currentSettings: profitSettings as any,
    });

    const mergedData = {
      id: quoteId,
      quoteId: quoteData?.id || quoteId,
      leadId: leadId,
      customer_name: quoteData?.customer_name || leadData?.customer_name || quoteData?.billing_details?.contact_name || "Unknown Customer",
      customer_mobile: quoteData?.customer_mobile || leadData?.mobile_number || "",
      source: quoteData?.source || leadData?.source || "wizard",
      status: quoteData?.status || leadData?.status || "GENERATED",
      leadStatus: quoteData?.leadStatus || (isPaid ? "WON" : isSiteVisit ? "SITE_VISIT" : "NEW"),
      isPaid,
      isCompleted: isPaid || quoteData?.leadStatus === "WON" || leadData?.leadStatus === "WON",
      currentVersion: currentVersionNum,
      versions: formattedVersions,
      total_payable: activeQuotePayable,
      
      // Commercial & Pricing Snapshot (Always synced with live commission, Paid AMC & overhead intelligence)
      pricingSnapshot: {
        ...activePricingSource,
        margin_breakup: liveMarginBreakup,
        price_drift: livePriceDrift,
      },
      margin_breakup: liveMarginBreakup,
      price_drift: livePriceDrift,
      profit_settings: profitSettings,
      profit_context: profitContext,
      promoter_id: quoteData?.promoter_id || leadData?.promoter_id || null,
      referral_code: quoteData?.referral_code_used || leadData?.referral_code || null,
      requirementSnapshot: {
        ...(typeof leadData?.wizard_answers === "object" ? (leadData.wizard_answers.latest || leadData.wizard_answers) : {}),
        ...(typeof leadData?.requirementSnapshot === "object" ? leadData.requirementSnapshot : {}),
        ...(typeof quoteData?.requirementSnapshot === "object" ? quoteData.requirementSnapshot : {}),
        total_cable_length_meters: totalCableMeters,
        customer_pincode: resolvedPincode,
        lead_pincode: resolvedPincode,
        city: resolvedCity,
        state: resolvedState,
        locality: resolvedArea,
        quadrant: resolvedArea,
        full_address: mergedAddress.full_address,
        coordinates: resolvedCoords,
        ...(quoteData?.selection ? {
          brand_preference: quoteData.selection.brand_preference,
          resolution_preference: quoteData.selection.resolution_preference,
          technology_preference: quoteData.selection.technology || quoteData.selection.technology_preference,
          recording_days: quoteData.selection.storage_days || quoteData.selection.recording_days,
          camera_count: quoteData.selection.camera_count,
        } : {}),
      },
      wizard_answers: (typeof leadData?.wizard_answers === "object" ? (leadData.wizard_answers.latest || leadData.wizard_answers) : {}) || {},
      selection: quoteData?.selection || null,
      configuration_snapshot: activePricingSource.items || quoteData?.configuration_snapshot || quoteData?.configurationSnapshot?.items || quoteData?.items || [],
      selected_package_title: quoteData?.selectedPlan || quoteData?.package_title || quoteData?.pricingSnapshot?.title || activePricingSource?.title || null,
      property_type: leadData?.property_type || quoteData?.requirementSnapshot?.property_type || leadData?.wizard_answers?.property_type || "home",
      technology_choice: leadData?.technology_choice || quoteData?.requirementSnapshot?.technology_preference || "HD",
      cabling_done: leadData?.cabling_done ?? quoteData?.requirementSnapshot?.cabling_done ?? false,
      timeline: leadData?.timeline || quoteData?.requirementSnapshot?.installation_timeline || leadData?.wizard_answers?.timeline || "",
      total_cable_meters: totalCableMeters,
      
      // Billing Details (merged)
      billing_details: quoteData?.billing_details || leadData?.billing_details || null,
      
      // Site Visit Details
      site_visit_date: toIsoStringSafe(quoteData?.site_visit_date || leadData?.site_visit_date),
      site_visit_slot: quoteData?.site_visit_slot || leadData?.site_visit_slot || null,
      special_notes: quoteData?.special_notes || leadData?.special_notes || "",
      address: mergedAddress,
      
      // Intelligence & CRM
      intentScore: quoteData?.intentScore || (isPaid ? "Hot" : isSiteVisit ? "Warm" : "Cold"),
      probabilityPercent: quoteData?.probabilityPercent || (isPaid ? 100 : isSiteVisit ? 75 : 25),
      expectedValue: quoteData?.expectedValue || leadData?.expectedValue || activeQuotePayable || 0,
      nextActionDate: toIsoStringSafe(quoteData?.nextActionDate || quoteData?.followUpDate || quoteData?.site_visit_date),
      nextActionType: quoteData?.nextActionType || (isSiteVisit ? "Site Visit" : "Follow-up"),
      follow_ups: (quoteData?.follow_ups || leadData?.follow_ups || []).map((f: any) => ({
        ...f,
        timestamp: toIsoStringSafe(f.timestamp) || new Date().toISOString(),
        nextFollowUpDate: toIsoStringSafe(f.nextFollowUpDate)
      })),
      
      createdAt: toIsoStringSafe(quoteData?.createdAt || quoteData?.created_at || leadData?.created_at || leadData?.createdAt) || new Date().toISOString(),
      created_at: toIsoStringSafe(leadData?.created_at || leadData?.createdAt || quoteData?.created_at || quoteData?.createdAt),
      updated_at: toIsoStringSafe(quoteData?.updated_at || quoteData?.updatedAt || leadData?.updated_at || leadData?.updatedAt),
      last_whatsapp_at: toIsoStringSafe(
        leadData?.last_whatsapp_at ||
          quoteData?.last_whatsapp_at ||
          waSession?.last_inbound_at ||
          waSession?.last_message_at ||
          waSession?.updated_at
      ),
      last_called_at: toIsoStringSafe(leadData?.last_called_at || quoteData?.last_called_at),
      last_visited_at: toIsoStringSafe(leadData?.last_visited_at || quoteData?.last_visited_at),
      last_contacted_at: toIsoStringSafe(
        leadData?.last_contacted_at ||
          leadData?.last_visited_at ||
          leadData?.last_called_at ||
          leadData?.last_whatsapp_at ||
          waSession?.last_inbound_at ||
          waSession?.updated_at
      ),
      last_bot_state: leadData?.last_bot_state || waSession?.state || waSession?.step || null,
      linked_whatsapp_phone: leadData?.linked_whatsapp_phone || waSession?.phone_number || null,
      channels_used: Array.isArray(leadData?.channels_used)
        ? leadData.channels_used
        : Array.isArray(quoteData?.channels_used)
          ? quoteData.channels_used
          : [],
      preferred_language: leadData?.preferred_language || waSession?.language || "en",
      state_version: Number(leadData?.state_version || quoteData?.state_version || 1),
      last_sync_code: leadData?.last_sync_code || waSession?.last_sync_code || null,
      camera_count: Number(
        quoteData?.selection?.camera_count ||
          quoteData?.requirementSnapshot?.camera_count ||
          leadData?.camera_count ||
          leadData?.wizard_answers?.camera_count ||
          0
      ),
      mobile_number: leadData?.mobile_number || quoteData?.customer_mobile || "",
      install_status: leadData?.install_status || quoteData?.install_status || null,

      // Price Match / Competitor Quote Info
      price_match_status: quoteData?.price_match_status || leadData?.price_match_status || null,
      competitor_quote_url: normalizeStorageUrl(quoteData?.competitor_quote_url || leadData?.competitor_quote_url) || null,
      price_match_request_id: quoteData?.price_match_request_id || leadData?.price_match_request_id || null,
      channel: quoteData?.channel || leadData?.channel || "web",

      // Cash Authority
      cash_collection_approved: Boolean(quoteData?.cash_collection_approved || leadData?.cash_collection_approved),
      cash_approval_requested: Boolean(quoteData?.cash_approval_requested || leadData?.cash_approval_requested),
      cash_requested_amount: quoteData?.cash_requested_amount || leadData?.cash_requested_amount || 0,
      cash_requested_reason: quoteData?.cash_requested_reason || leadData?.cash_requested_reason || "",
      cash_requested_by_installer_name: quoteData?.cash_requested_by_installer_name || leadData?.cash_requested_by_installer_name || "",
      cash_approved_by: quoteData?.cash_approved_by || leadData?.cash_approved_by || "",
      amount_due: quoteData?.amount_due ?? leadData?.amount_due ?? null,

      // Site Visit Policy, Custom Remote Quote, Adjustment & Installer Travel Allowance
      visit_charge: leadData?.visit_charge ?? quoteData?.visit_charge ?? null,
      installer_visit_payout: leadData?.installer_visit_payout ?? quoteData?.installer_visit_payout ?? 0,
      remote_install_travel_surcharge: quoteData?.remote_install_travel_surcharge ?? leadData?.remote_install_travel_surcharge ?? 0,
      remote_install_installer_payout: quoteData?.remote_install_installer_payout ?? leadData?.remote_install_installer_payout ?? 0,
      min_amount_for_free_survey: quoteData?.min_amount_for_free_survey ?? leadData?.min_amount_for_free_survey ?? 15000,
      adjust_visit_fee_on_order: leadData?.adjust_visit_fee_on_order ?? true,
      visit_adjustment_mode: quoteData?.visit_fee_adjustment_mode ?? leadData?.visit_adjustment_mode ?? "discount_adjustment",
      visit_amount_paid: quoteData?.visit_amount_paid ?? leadData?.visit_amount_paid ?? 0,
      visit_payment_status: leadData?.visit_payment_status ?? null,
      visit_payment_id: leadData?.visit_payment_id ?? null,
      visit_payment_link: leadData?.visit_payment_link ?? null,
      visit_fee_credit_applied: quoteData?.visit_fee_credit_applied ?? leadData?.visit_fee_credit_applied ?? 0,
      visit_fee_refundable_amount: quoteData?.visit_fee_refundable_amount ?? 0,
      visit_fee_refunded_amount: leadData?.visit_fee_refunded_amount ?? 0,
      nearest_hub_or_tech_summary: leadData?.nearest_hub_or_tech_summary ?? null,
      visit_quote_notes: leadData?.visit_quote_notes ?? null,
      coverage_status: leadData?.coverage_status ?? null,
      visit_paid_at: leadData?.visit_paid_at ?? null,
      visit_credit_validity_days: leadData?.visit_credit_validity_days ?? 15,
      visit_credit_expires_at: leadData?.visit_credit_expires_at ?? null,
      same_day_install_bonus: Boolean(leadData?.same_day_install_bonus),
      site_survey_report: leadData?.site_survey_report ?? null,
    };
    
    return NextResponse.json({ success: true, data: mergedData });
  } catch (error: any) {
    console.error("Error fetching lead:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> }
) {
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  try {
    const { quoteId } = await params;
    const body = await request.json();
    
    const allowedUpdates = [
      "leadStatus", 
      "assignedTo", 
      "intentScore", 
      "installationType", 
      "expectedClosingDate", 
      "probabilityPercent", 
      "expectedValue", 
      "nextActionDate", 
      "nextActionType",
      "billing_details",
      "site_visit_date",
      "site_visit_slot",
      "special_notes",
      "address"
    ];
    const updates: any = {};
    for (const key of allowedUpdates) {
      if (body[key] !== undefined) {
        updates[key] = body[key];
      }
    }
    
    if (Object.keys(updates).length > 0) {
      const quoteRef = adminDb.collection("quotes").doc(quoteId);
      const quoteDoc = await quoteRef.get();
      if (quoteDoc.exists) {
        await quoteRef.update(updates);
        const qData = quoteDoc.data();
        if (qData?.leadId || qData?.lead_id) {
          const leadRef = adminDb.collection("leads").doc(qData.leadId || qData.lead_id);
          const leadDoc = await leadRef.get();
          if (leadDoc.exists) {
            await leadRef.update(updates);
          }
        }
      } else {
        const leadRef = adminDb.collection("leads").doc(quoteId);
        const leadDoc = await leadRef.get();
        if (leadDoc.exists) {
          await leadRef.update(updates);
        }
      }
    }
    
    return NextResponse.json({ success: true, message: "Updated successfully" });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> }
) {
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  try {
    const { quoteId } = await params;
    const url = new URL(request.url);
    const permanent = url.searchParams.get("permanent") === "true";

    let quoteDoc = await adminDb.collection("quotes").doc(quoteId).get();
    let quoteData: any = quoteDoc.exists ? quoteDoc.data() : null;

    let leadId = quoteData?.leadId || quoteData?.lead_id || quoteId;
    let leadDoc = await adminDb.collection("leads").doc(leadId).get();
    let leadData: any = leadDoc.exists ? leadDoc.data() : null;

    if (!quoteDoc.exists && !leadDoc.exists) {
      return NextResponse.json({ success: false, message: "Quote or lead not found" }, { status: 404 });
    }

    // STRICT INVARIANT: Completed / paid quotations cannot be deleted!
    const isPaid = quoteData?.status === "PAID" || quoteData?.status === "BOOKED" || quoteData?.leadStatus === "WON" || leadData?.status === "WON" || leadData?.status === "PAID" || leadData?.status === "BOOKED" || !!quoteData?.isPaid || !!leadData?.isPaid;

    if (isPaid) {
      return NextResponse.json({
        success: false,
        message: "Completed and paid quotations are legally locked and cannot be deleted. Completed quotes must be preserved for tax, invoice, and warranty audit trails. You can create a revision instead."
      }, { status: 400 });
    }

    if (permanent) {
      // Hard delete
      const batch = adminDb.batch();
      if (quoteDoc.exists) batch.delete(quoteDoc.ref);
      if (leadDoc.exists) batch.delete(leadDoc.ref);
      await batch.commit();
      return NextResponse.json({ success: true, message: "Uncompleted quotation permanently deleted." });
    } else {
      // Soft delete / Archive
      const updateData = {
        is_deleted: true,
        status: "ARCHIVED",
        leadStatus: "ARCHIVED",
        archived_at: new Date().toISOString(),
      };
      const batch = adminDb.batch();
      if (quoteDoc.exists) batch.update(quoteDoc.ref, updateData);
      if (leadDoc.exists) batch.update(leadDoc.ref, updateData);
      await batch.commit();
      return NextResponse.json({ success: true, message: "Uncompleted quotation moved to archive." });
    }
  } catch (error: any) {
    console.error("Delete quote error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
