import { adminDb } from "@/lib/firebase-admin";
import { notFound } from "next/navigation";
import { QuoteReviewClient, QuoteData } from "./QuoteReviewClient";
import type { Metadata } from "next";
import { serializeDoc } from "@/lib/serialize";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { getServerLocale, getServerTranslations } from "@/lib/i18n/server-locale";
import { getQuoteValidityNote } from "@/lib/pdf/pdf-i18n";
import { buildQuotePageMetadata } from "@/lib/i18n/seo-metadata";
import { dedupeAddressParts } from "@/lib/utils";
import { resolveEmiConfig } from "@/lib/emi";
import { cleanEnvVar } from "@/lib/env-utils";
import { buildTechnicalAdvisories } from "@/lib/quotation/technical-advisories";
import { evaluateDiscountStackSafety } from "@/lib/quotation/margin-guard";
import { getIndianStateCode } from "@/lib/pdf/pdf-helpers";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params
}: {
  params: Promise<{ leadId: string; quoteId: string }>
}): Promise<Metadata> {
  const { leadId, quoteId } = await params;
  const locale = await getServerLocale();
  
  if (leadId === "mock-e2e-lead" || leadId === "mock-lead") {
    return buildQuotePageMetadata(locale, "review_fallback");
  }

  if (!adminDb) return buildQuotePageMetadata(locale, "review_fallback");

  let name: string | undefined;
  const docSnap = await adminDb.collection("leads").doc(leadId).get();
  if (docSnap.exists) {
    name = docSnap.data()?.customer_name;
  } else {
    const qSnap = await adminDb.collection("quotes").doc(quoteId).get();
    if (qSnap.exists) {
      name = qSnap.data()?.customer_name || qSnap.data()?.billing_details?.customer_name;
    }
  }

  return buildQuotePageMetadata(locale, "named", name);
}

export default async function QuoteReviewPage({
  params
}: {
  params: Promise<{ leadId: string; quoteId: string }>
}) {
  const { leadId, quoteId } = await params;
  const settings = await getCachedAdminSettings();
  const locale = await getServerLocale();
  const { t } = await getServerTranslations();
  const rawRzpKey = cleanEnvVar(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID);
  const publicRazorpayKeyId =
    rawRzpKey && (rawRzpKey.startsWith("rzp_test_") || rawRzpKey.startsWith("rzp_live_"))
      ? rawRzpKey
      : undefined;

  const isProdLive = process.env.VERCEL_ENV === "production" && process.env.ALLOW_E2E_MOCKS !== "true";
  const isMockRoute = leadId === "mock-lead" || leadId === "mock-e2e-lead";
  if (isProdLive && isMockRoute) {
    notFound();
  }

  let quoteData: QuoteData | null = null;

  try {
    if (isMockRoute || !adminDb) {
      quoteData = {
        id: quoteId,
        leadId: leadId,
        quoteNumber: "MOCK-1234",
        status: "pending",
        issuedAt: new Date().toISOString(),
        validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        customer: {
          name: "Test User",
          phone: "9999999999",
          email: "test@example.com",
        },
        installationAddress: "Mock Address, India - 110001",
        propertyType: "Residential",
        propertyDetail: "",
        siteVisitDate: "",
        lineItems: [
          { id: "cam", name: "2MP Smart Camera", description: "Standard IP Camera", quantity: 4, unitPrice: 2800 },
          { id: "nvr", name: "4-Ch NVR", description: "Smart IP Recorder", quantity: 1, unitPrice: 4500 },
        ],
        gstPercent: 18,
        advancePercent: 30,
        companyGstin: settings.company_gstin || "",
        version: 1,
        isRevision: false,
        notes: "Mock quotation for testing.",
        emiConfig: resolveEmiConfig(settings),
        razorpayKeyId: publicRazorpayKeyId,
        amount_paid: 0,
        amount_due: 0,
      };
    } else {
      // 1. Fetch Quote Document (Check Root Collection FIRST, then Subcollection)
      let quoteSnap = await adminDb.collection("quotes").doc(quoteId).get();
      let isSubcollection = false;

      if (!quoteSnap.exists) {
        // Try uppercase
        quoteSnap = await adminDb.collection("quotes").doc(quoteId.toUpperCase()).get();
      }

      if (!quoteSnap.exists && leadId) {
        // Fallback to subcollection
        quoteSnap = await adminDb.collection("leads").doc(leadId).collection("quotes").doc(quoteId).get();
        if (quoteSnap.exists) {
          isSubcollection = true;
        }
      }

      // If still not found, check collectionGroup
      if (!quoteSnap.exists) {
        try {
          const cgSnap = await adminDb.collectionGroup("quotes").where("id", "==", quoteId).limit(1).get();
          if (!cgSnap.empty) {
            quoteSnap = cgSnap.docs[0] as any;
          }
        } catch {
          // Ignored
        }
      }

      if (!quoteSnap.exists) {
        return notFound();
      }

      const quote = quoteSnap.data() as any;

      // 2. Fetch Associated Lead Document
      let trueLeadId = leadId;
      if (quote.lead_id || quote.leadId) {
        trueLeadId = quote.lead_id || quote.leadId;
      }

      let lead: any = {};
      if (trueLeadId) {
        const leadSnap = await adminDb.collection("leads").doc(trueLeadId).get();
        if (leadSnap.exists) {
          lead = leadSnap.data();
        }
      }

      // 3. Extract Line Items from all possible schemas (Root Snapshots vs Legacy)
      let rawItems: any[] = [];

      if (Array.isArray(quote?.items) && quote.items.length > 0) {
        rawItems = quote.items;
      } else if (Array.isArray(quote?.configurationSnapshot?.items)) {
        rawItems = quote.configurationSnapshot.items;
      } else if (Array.isArray(quote?.pricingSnapshot?.breakdown?.items)) {
        rawItems = quote.pricingSnapshot.breakdown.items;
      } else if (Array.isArray(quote?.pricingSnapshot?.items)) {
        rawItems = quote.pricingSnapshot.items;
      } else if (Array.isArray(quote?.hardware_cart)) {
        rawItems = quote.hardware_cart;
      }

      const addons = Array.isArray(quote?.addons) ? quote.addons : [];
      const rawItemIds = new Set(
        rawItems
          .map((item: any) => String(item.product_id || item.id || item.sku || "").trim())
          .filter(Boolean)
      );
      const uniqueAddons = addons.filter((addon: any) => {
        const aid = String(addon.addon_id || addon.id || "").trim();
        return !aid || !rawItemIds.has(aid);
      });

      const lineItems = [
        ...rawItems.map((item: any) => ({
          id: item.product_id || item.id || item.sku || Math.random().toString(36).substr(2, 9),
          name: item.display_name || item.name || item.title || "CCTV Component",
          brand: item.brand || "",
            description: item.technology ? `Camera type: ${item.technology} (${item.resolution_tier || 'standard'})` : (item.description || ""),
          badge: item.technology ? { label: item.technology, color: item.technology === "IP" ? "#2C5F8A" : "#0F1F3D" } : undefined,
          quantity: item.qty || item.quantity || 1,
          unitPrice: item.unit_price || item.unitPrice || item.price || 0,
        })),
        ...uniqueAddons.map((addon: any) => ({
          id: addon.addon_id || addon.id || Math.random().toString(36).substr(2, 9),
          name: addon.display_name || addon.name || "Add-on component",
          description: "Add-on component",
          quantity: addon.qty || addon.quantity || 1,
          unitPrice: addon.price || addon.unit_price || 0,
        }))
      ];

      if (quote?.negotiated_discount) {
        lineItems.push({
          id: "negotiated_discount",
          name: "Special Discount",
          description: "Applied discount",
          badge: { label: "Discount", color: "#EF4444" },
          quantity: 1,
          unitPrice: -quote.negotiated_discount
        });
      }

      // Address resolution (deduplicated so repeated tokens like "Niwaru Road, Niwaru Road, Jaipur, ..., Jaipur" never render)
      const rawInstall = quote?.billing_details?.address_line1
        ? `${quote.billing_details.address_line1}, ${quote.billing_details.city || ''} ${quote.billing_details.pincode || ''}`
        : (lead?.address?.street ? `${lead.address.building_no || ''} ${lead.address.street || ''}, ${lead.address.area || ''}, ${lead.address.city || ''} - ${lead.address.pincode || ''}` : (quote?.installationAddress || ""));
      const dedupedInstall = dedupeAddressParts(rawInstall);
      const cleanInstallAddress = (dedupedInstall.toLowerCase().includes("address pending") || dedupedInstall.toLowerCase() === "pending") ? "" : dedupedInstall;

      const rawLine1 = quote?.billing_details?.address_line1 || lead?.address?.street || lead?.address?.full_address || "";
      const cleanLine1 = (rawLine1.toLowerCase().includes("address pending") || rawLine1.toLowerCase() === "pending") ? "" : rawLine1;

      const totalPayable = Math.round(Number(
        quote?.negotiated_final_price ??
        quote?.pricingSnapshot?.total_payable ??
        quote?.total_payable ??
        quote?.total ??
        lead?.total_payable ??
        0
      ));
      const storedNetTaxable = Number(
        quote?.pricingSnapshot?.net_taxable_amount ??
        quote?.net_taxable_amount ??
        0
      );
      const storedGstAmount = Number(
        quote?.pricingSnapshot?.gst_amount ??
        quote?.gst_amount ??
        0
      );
      const isProBuilderQuote = quote?.source === "pro_builder" || quote?.price_storage_basis === "ex_gst";
      const priceBasis: "ex_gst" | "gst_paid" = isProBuilderQuote ? "ex_gst" : "gst_paid";
      const quoteAmountPaid = Math.max(0, Math.round(Number(quote?.amount_paid ?? quote?.paid_amount ?? 0)));
      const rawAmountDue =
        typeof quote?.amount_due === "number" && Number.isFinite(quote.amount_due)
          ? Math.max(0, Math.round(quote.amount_due))
          : (quoteAmountPaid > 0 && totalPayable > 0 ? Math.max(0, totalPayable - quoteAmountPaid) : 0);

      const rawReq = (lead?.wizard_answers || quote?.requirementSnapshot || {}) as Record<string, any>;
      const technicalAdvisories = buildTechnicalAdvisories({
        items: rawItems,
        technologyPreference: rawReq.technology_preference || lead?.technology_choice || quote?.selection?.technology || null,
        requestedTechnologyPreference: rawReq.requested_technology_preference || rawReq.technology_preference || lead?.technology_choice || null,
        broadbandStatus: rawReq.broadband_status || rawReq.q_broadband || null,
        requestedRecordingDays: Number(rawReq.recording_days || rawReq.q_storage_days || quote?.selection?.storage_days || 0) || null,
        powerWiringOption: rawReq.power_wiring_option || null,
        cablingDone: Boolean(lead?.cabling_done ?? rawReq.cabling_done ?? false),
        existingCabling: rawReq.existing_cabling || rawReq.cabling_type || quote?.requirementSnapshot?.existing_cabling || null,
        serviceStatus: lead?.service_status || quote?.service_status || null,
        cityLabel: lead?.address?.city || lead?.detected_city || rawReq.customer_city || null,
        pincode: lead?.address?.pincode || lead?.detected_pincode || rawReq.pincode || null,
        totalPayable,
      });

      const quoteTotalCost = Number(quote?.pricingSnapshot?.total_purchase_cost ?? quote?.total_purchase_cost ?? 0);
      const quoteExistingDisc = Number(quote?.pricingSnapshot?.referral_discount ?? quote?.negotiated_discount ?? quote?.discount_amount ?? 0);
      const storedCommCost = Number(quote?.pricingSnapshot?.margin_breakup?.services?.referral_commission_cost ?? 0);
      const hasReferralForMargin = Boolean(lead?.referral_code || quote?.referral_code || quote?.promoter_id || lead?.promoter_id);
      const inferredCommCost =
        storedCommCost > 0
          ? storedCommCost
          : hasReferralForMargin
          ? Math.round(totalPayable * ((settings.promoter_commission_percent ?? 2) / 100))
          : 0;
      const smartPaySafety = evaluateDiscountStackSafety({
        totalPayable,
        totalCost: quoteTotalCost,
        existingDiscountAmount: quoteExistingDisc,
        referralCommissionAmount: inferredCommCost,
        settings,
      });

      const resolvedBuyerState =
        quote?.billing_details?.state ||
        lead?.address?.state ||
        lead?.detected_state ||
        lead?.wizard_answers?.state ||
        lead?.wizard_answers?.q_state ||
        "Rajasthan";
      const resolvedBuyerGstin = quote?.billing_details?.gstin || quote?.gst_number || lead?.gst_number || "";
      const sellerStateCode = getIndianStateCode(settings.company_state_code || settings.company_state || "Rajasthan", settings.company_gstin, "08");
      const explicitBuyerStateCode = quote?.billing_details?.state_code;
      const mappedBuyerStateCode = getIndianStateCode(resolvedBuyerState, "", "");
      const resolvedBuyerStateCode = getIndianStateCode(
        mappedBuyerStateCode && explicitBuyerStateCode === "08" && mappedBuyerStateCode !== "08"
          ? mappedBuyerStateCode
          : (explicitBuyerStateCode || resolvedBuyerState),
        resolvedBuyerGstin,
        sellerStateCode
      );

      quoteData = {
        id: quoteSnap.id,
        leadId: trueLeadId || quoteSnap.id,
        quoteNumber: quote?.quote_number || quote?.quote_id || quoteSnap.id.slice(0, 10).toUpperCase(),
        status: quote?.status || "pending",
        serviceStatus: lead?.service_status || quote?.service_status || undefined,
        technicalAdvisories,
        smartPayEligibility: {
          allowed: smartPaySafety.allowSmartPayDiscount,
          reason: smartPaySafety.reason,
        },
        acknowledgedAdvisories: Array.isArray(quote?.acknowledged_advisories)
          ? quote.acknowledged_advisories
          : Array.isArray(lead?.acknowledged_advisories)
          ? lead.acknowledged_advisories
          : undefined,
        payment_status: quote?.payment_status || undefined,
        payment_type: quote?.payment_type || undefined,
        amount_paid: quoteAmountPaid,
        amount_due: rawAmountDue,
        emi_tenure_months: typeof quote?.emi_tenure_months === "number" ? quote.emi_tenure_months : undefined,
        emiConfig: resolveEmiConfig(settings),
        razorpayKeyId: publicRazorpayKeyId,
        issuedAt: quote?.createdAt || quote?.created_at?.toDate?.().toISOString() || new Date().toISOString(),
        validUntil: quote?.validUntil || quote?.valid_until || new Date(Date.now() + (settings.quote_validity_days || 7) * 24 * 60 * 60 * 1000).toISOString(),
        customer: {
          name: quote?.billing_details?.customer_name || (quote?.customer_name && quote.customer_name !== "Pro Builder Client" ? quote.customer_name : null) || lead?.customer_name || t("qrc_valued_customer", "Valued Customer"),
          phone: quote?.billing_details?.phone || quote?.customer_mobile || lead?.mobile_number || "N/A",
          email: quote?.billing_details?.email || quote?.customer_email || lead?.email || "",
        },
        installationAddress: cleanInstallAddress,
        propertyType: lead?.property_type || quote?.requirementSnapshot?.property_type || t("qrc_prop_residential", "Residential"),
        propertyDetail: lead?.wizard_answers ? JSON.stringify(lead.wizard_answers) : "",
        siteVisitDate: lead?.site_visit_date || "",
        lineItems,
        gstPercent: quote?.pricingSnapshot?.gst_rate || quote?.gst_rate || 18,
        priceBasis,
        storedNetTaxable: storedNetTaxable > 0 ? storedNetTaxable : undefined,
        storedGstAmount: storedGstAmount > 0 ? storedGstAmount : undefined,
        storedTotalPayable: totalPayable > 0 ? totalPayable : undefined,
        advancePercent: quote?.advance_percent || 30, 
        companyGstin: settings.company_gstin || "",
        billing_details: {
          is_business: !!(quote?.billing_details?.is_business ?? (lead?.is_b2b || quote?.company_name || quote?.gstin || quote?.gst_number || lead?.gst_number)),
          company_name: quote?.billing_details?.company_name || quote?.company_name || lead?.company_name || "",
          gstin: quote?.billing_details?.gstin || quote?.gst_number || lead?.gst_number || "",
          customer_name: quote?.billing_details?.customer_name || lead?.customer_name || quote?.customer_name || "",
          phone: quote?.billing_details?.phone || lead?.mobile_number || quote?.customer_mobile || "",
          email: quote?.billing_details?.email || lead?.email || "",
          address_line1: cleanLine1,
          address_line2: quote?.billing_details?.address_line2 || lead?.address?.landmark1 || "",
          city: quote?.billing_details?.city || lead?.address?.city || lead?.detected_city || lead?.wizard_answers?.city || lead?.wizard_answers?.q_city || "Jaipur",
          state: resolvedBuyerState,
          state_code: resolvedBuyerStateCode,
          pincode: quote?.billing_details?.pincode || lead?.address?.pincode || lead?.detected_pincode || lead?.wizard_answers?.pincode || lead?.wizard_answers?.q_pincode || "",
          coordinates: quote?.billing_details?.coordinates || lead?.address?.coordinates || null,
          google_maps_link: quote?.billing_details?.google_maps_link || lead?.address?.map_url || "",
        },
        version: quote?.version || 1,
        isRevision: !!quote?.is_revision,
        revisionNotes: quote?.revision_notes,
        visit_amount_paid: Number(quote?.visit_amount_paid ?? lead?.visit_amount_paid ?? 0),
        visit_fee_credit_applied: Number(quote?.visit_fee_credit_applied ?? lead?.visit_fee_credit_applied ?? 0),
        visit_fee_refundable_amount: Number(quote?.visit_fee_refundable_amount ?? 0),
        visit_fee_adjustment_mode: (quote?.visit_fee_adjustment_mode || lead?.visit_adjustment_mode || "discount_adjustment") as any,
        min_amount_for_free_survey: Number(quote?.min_amount_for_free_survey ?? lead?.min_amount_for_free_survey ?? 15000),
        remote_install_travel_surcharge: Number(quote?.remote_install_travel_surcharge ?? lead?.remote_install_travel_surcharge ?? 0),
        notes: getQuoteValidityNote(locale, settings.quote_validity_days || 7),
      };
    }

    if (!quoteData) return notFound();

    // Essential for passing Server component data to Client Component
    quoteData = serializeDoc(quoteData);

    return <QuoteReviewClient quote={quoteData} />;
  } catch (error: any) {
    console.error("[QuoteReviewPage] Error:", error);
    return notFound();
  }
}
