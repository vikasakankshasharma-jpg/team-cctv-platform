import { getCachedProducts, getCachedAddons } from "@/lib/cached-catalog";
import { mergeAppSettings } from "@/lib/cached-settings";
import { adminDb } from "@/lib/firebase-admin";
import { SETTINGS_DOC_ID } from "@/lib/firebase-client";
import { ConfiguratorView } from "@/components/quotation/ConfiguratorView";
import { Lead, Product, Addon, AddonRule, AppSettings, Promoter } from "@/types";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { WaitlistBanner } from "@/components/quotation/WaitlistBanner";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { getPincodeCoordinates, findNearestHub, HubWithCoordinates } from "@/lib/geo-utils";
import { getServerLocale, getServerTranslations } from "@/lib/i18n/server-locale";
import { buildQuotePageMetadata } from "@/lib/i18n/seo-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ 
  params 
}: { 
  params: Promise<{ leadId: string }>
}): Promise<Metadata> {
  const { leadId } = await params;
  const locale = await getServerLocale();
  
  if (leadId === "mock-e2e-lead" || leadId === "mock-lead") {
    return buildQuotePageMetadata(locale, "preview");
  }

  if (!adminDb) return buildQuotePageMetadata(locale, "preview");

  let customerName: string | undefined;
  const doc = await adminDb.collection("leads").doc(leadId).get();
  if (doc.exists) {
    customerName = (doc.data() as Lead)?.customer_name;
  } else {
    const qDoc = await adminDb.collection("quotes").doc(leadId).get();
    if (qDoc.exists) {
      const qData = qDoc.data();
      customerName = qData?.customer_name || qData?.billing_details?.customer_name;
    }
  }

  return buildQuotePageMetadata(locale, "named", customerName);
}

export default async function QuoteResultPage({ 
  params,
  searchParams 
}: { 
  params: Promise<{ leadId: string }>,
  searchParams: Promise<{ name?: string, mobile?: string }>
}) {
  const { leadId } = await params;
  const isProdLive = process.env.VERCEL_ENV === "production" && process.env.ALLOW_E2E_MOCKS !== "true";
  if (isProdLive && (leadId === "mock-lead" || leadId === "mock-e2e-lead")) {
    notFound();
  }
  const { name, mobile } = await searchParams;
  const { t } = await getServerTranslations();

  // 1. DATA ENRICHMENT & FETCHING ─────────────────────────────────────────────
  
  let lead: Lead | null = null;
  let products: Product[] = [];
  let addons: Addon[] = [];
  let addon_rules: AddonRule[] = [];
  let settings: AppSettings | null = null;
  let promoter: Promoter | null = null;
  let recommendation_rules: any[] = [];
  let card_layouts: any[] = [];
  let hubs: HubWithCoordinates[] = [];
  let geo_pricing_rules: any[] = [];

  // Identity-based resolution: Only redirect to quote review if leadId is NOT a Lead in the leads collection
  // (e.g. legacy direct links where a quoteId was passed as the first segment: /quote/[quoteId])
  if (leadId !== "mock-lead" && leadId !== "mock-e2e-lead" && adminDb) {
    const leadSnap = await adminDb.collection("leads").doc(leadId).get();
    if (!leadSnap.exists) {
      let quoteSnap = await adminDb.collection("quotes").doc(leadId).get();
      if (!quoteSnap.exists) {
        quoteSnap = await adminDb.collection("quotes").doc(leadId.toUpperCase()).get();
      }
      if (quoteSnap.exists) {
        const qData = quoteSnap.data();
        const resolvedLeadId = qData?.lead_id || qData?.leadId || leadId;
        redirect(`/quote/${resolvedLeadId}/review/${leadId}`);
      }
    } else {
      // Re-use fetched lead snapshot to avoid re-fetching
      lead = { id: leadSnap.id, ...leadSnap.data() } as Lead;
    }
  }

  if (leadId === "mock-lead" || leadId === "mock-e2e-lead") {
    lead = {
      id: leadId,
      customer_name: name || "Demo Customer",
      mobile_number: mobile || "9876543210",
      email: "mock@cctvquotation.com",
      property_type: "home",
      technology_choice: "IP",
      camera_count: 4,
      status: "qualified",
      created_at: new Date().toISOString(),
      address: {
        city: "Jaipur",
        area: "Vaishali Nagar",
        pincode: "302001"
      },
      wizard_answers: {
        lead_pincode: "302001",
        q_property_type: "home",
        q_camera_count: 4,
        q_technology: "IP",
        q_storage_days: 7,
        q_features: ["color", "mic"],
        q_internet: "yes"
      }
    } as unknown as Lead;
  }

  try {
    const [cachedProducts, cachedAddons] = await Promise.all([
      getCachedProducts(),
      getCachedAddons()
    ]);

    const results = await Promise.allSettled([
      lead ? Promise.resolve({ exists: true, id: lead.id, data: () => lead } as any) : adminDb.collection("leads").doc(leadId).get(),
      adminDb.collection("addon_rules").get(),
      adminDb.collection("settings").doc(SETTINGS_DOC_ID).get(),
      adminDb.collection("recommendation_rules").orderBy("priority", "asc").get(),
      adminDb.collection("comparison_card_layouts").where("is_active", "==", true).get(),
      adminDb.collection("hubs").where("is_active", "==", true).get(),
      adminDb.collection("geo_pricing_rules").where("is_active", "==", true).get()
    ]);

    const leadResult = results[0];
    if (leadResult.status === "fulfilled" && !lead && leadResult.value && leadResult.value.exists) {
      lead = { id: leadResult.value.id, ...leadResult.value.data() } as Lead;
    }

    products = cachedProducts.map(data => {
      if ((data as any).is_deleted === true) return null;
      if (!Array.isArray(data.technologies)) {
        data.technologies = data.technology ? [data.technology] : ["Common"];
      }
      // Strip heavy fields that the client doesn't need for generating the quote
      const { 
        base_cost, 
        margin_percentage, 
        custom_attributes,
        focus_reason,
        focus_active_until,
        ...publicData 
      } = data as any;
      return { id: data.id, ...publicData } as Product;
    }).filter(Boolean) as Product[];

    addons = cachedAddons.map(data => {
      if ((data as any).is_deleted === true) return null;
      const { base_cost, ...publicData } = data as any;
      return { id: data.id, ...publicData } as Addon;
    }).filter(Boolean) as Addon[];
    
    if (results[1].status === "fulfilled" && results[1].value) {
      addon_rules = results[1].value.docs.map(doc => ({ id: doc.id, ...doc.data() } as AddonRule));
    }
    
    if (results[2].status === "fulfilled" && results[2].value && results[2].value.exists) {
      settings = mergeAppSettings(results[2].value.data() as Partial<AppSettings>);
    }

    if (results[3].status === "fulfilled" && results[3].value) {
      recommendation_rules = results[3].value.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter((rule: any) => rule.is_active === true);
    }

    if (results[4].status === "fulfilled" && results[4].value) {
      card_layouts = results[4].value.docs
        .map((doc: any) => ({ id: doc.id, ...doc.data() }))
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));
    }

    if (results[5].status === "fulfilled" && results[5].value) {
      hubs = results[5].value.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    }

    if (results[6].status === "fulfilled" && results[6].value) {
      geo_pricing_rules = results[6].value.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    }

    if (lead?.promoter_id) {
      const promoterSnap = await adminDb.collection("promoters").doc(lead.promoter_id).get().catch(() => null);
      if (promoterSnap && promoterSnap.exists) {
        promoter = { id: promoterSnap.id, ...promoterSnap.data() } as Promoter;
      }
    }

    const { serializeDoc } = await import("@/lib/serialize");
    lead = serializeDoc(lead);
    products = serializeDoc(products);
    addons = serializeDoc(addons);
    addon_rules = serializeDoc(addon_rules);
    settings = serializeDoc(settings);
    promoter = serializeDoc(promoter);
    recommendation_rules = serializeDoc(recommendation_rules);
    card_layouts = serializeDoc(card_layouts);
    geo_pricing_rules = serializeDoc(geo_pricing_rules);

    // If lead not found directly, check if leadId is actually a quoteId
    if (!lead) {
      const quoteSnap = await adminDb.collection("quotes").doc(leadId).get().catch(() => null);
      if (quoteSnap && quoteSnap.exists) {
        const qData = quoteSnap.data() as any;
        lead = serializeDoc({
          id: qData.leadId || qData.lead_id || leadId,
          customer_name: qData.customer_name || t("qrc_valued_customer", "Valued Customer"),
          mobile_number: qData.customer_mobile || "",
          property_type: qData.requirementSnapshot?.property_type || "home",
          technology_choice: qData.requirementSnapshot?.technology_preference || "HD",
          cabling_done: qData.requirementSnapshot?.cabling_done ?? false,
          wizard_answers: qData.requirementSnapshot || {},
          latest_quote_id: leadId,
          status: "new"
        } as unknown as Lead);
      }
    }

  } catch (err) {
    console.error("Error fetching quote data:", err);
  }

  if (!lead) return notFound();

  const finalSettings: AppSettings = settings || {
    company_name: "TEAM CCTV",
    gst_rate: 18,
    labor_fitting_only_rate: 650,
    labor_full_installation_rate: 1800,
    wire_cost_per_meter: 45,
    whatsapp_template: "Hi {{customer_name}}, your quote for ₹{{total_amount}} is ready.",
    tier_budget_label: "VALUE:",
    tier_budget_multiplier: 0.85,
    tier_recommended_label: "PROFESSIONAL:",
    tier_recommended_multiplier: 1.0,
    tier_premium_label: "ELITE:",
    tier_premium_multiplier: 1.25,
    max_supported_cameras: 16,
    labor_ip_per_camera: 1000,
    labor_hd_per_camera: 800,
    labor_hd_fitting_only: 200,
    labor_ip_fitting_only: 300,
    labor_no_cabling_visit_charge: 500,
    labor_no_cabling_small_job_threshold: 2,
    labor_no_cabling_small_job_rate: 500,
    cable_copper_coated_ip: 45,
    cable_copper_coated_hd: 35,
    cable_pure_copper: 65,
    connector_rj45_cost: 5,
    connector_bnc_dc_cost: 20,
    visit_charge: 500
  } as AppSettings;

  const pricingCache = {
    products,
    addons,
    addon_rules,
    settings: finalSettings,
    recommendation_rules,
    card_layouts,
    geoRules: geo_pricing_rules
  };

  const leadPincode = String(
    lead.address?.pincode ||
    (lead as any).detected_pincode ||
    lead.wizard_answers?.customer_pincode ||
    lead.wizard_answers?.pincode ||
    lead.wizard_answers?.lead_pincode ||
    ""
  );
  let unservedCityName: string | null = null;
  let nearestHubName: string | undefined = undefined;
  let distanceKm: number | undefined = undefined;
  
  if (leadPincode && leadPincode.length === 6) {
    // 1. Check if the exact pincode is already covered by an active hub
    let isServed = hubs.some(hub => hub.pincode_coverage?.includes(leadPincode));

    // 2. Check distance to nearest active hub dynamically
    const customerCoords = getPincodeCoordinates(leadPincode);
    if (customerCoords) {
      const nearest = findNearestHub(customerCoords, hubs);
      if (nearest) {
        if (nearest.distanceKm <= 40) {
          isServed = true; // Served if within 40km of any active hub
        } else {
          nearestHubName = nearest.hub.city_name || nearest.hub.name;
          distanceKm = nearest.distanceKm;
        }
      }
    }

    // 3. Fallback: If it's a Jaipur pincode (302xxx) but not explicitly covered, still consider it served
    if (!isServed && leadPincode.startsWith("302")) {
      isServed = true;
    }

    if (!isServed) {
      // It's unserved. Set the unserved city name for the banner.
      if (leadPincode.startsWith("342")) unservedCityName = "Jodhpur";
      else if (leadPincode.startsWith("324")) unservedCityName = "Kota";
      else if (leadPincode.startsWith("305")) unservedCityName = "Ajmer";
      else unservedCityName = (lead.wizard_answers?.lead_city as string) || t("qrc_your_area", "Your Area");

      if (!nearestHubName) {
        const activeHub = hubs.find(h => h.is_active);
        nearestHubName = activeHub?.city_name || activeHub?.name || hubs[0]?.city_name || hubs[0]?.name || "Jaipur";
      }
    }
  }

  // Check expiration (7 days)
  const leadDate = new Date((lead.created_at as any)?.toDate?.() || lead.created_at || Date.now());
  const now = new Date();
  const diffDays = Math.ceil(Math.abs(now.getTime() - leadDate.getTime()) / (1000 * 60 * 60 * 24));
  const isExpired = diffDays > 7 && lead.id !== "mock-e2e-lead" && lead.id !== "mock-lead";

  return (
    <main className="min-h-screen bg-[#f5f5f7] dark:bg-black font-sans selection:bg-blue-200 dark:selection:bg-blue-900 transition-colors duration-500 pb-32">
            {/* COMPACT HERO SECTION (Above the Fold Pricing) */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-10 pt-3 sm:pt-6 pb-2 sm:pb-4 text-center">
            
            {/* DYNAMIC WAITLIST BANNER WITH DISTANCE */}
            {unservedCityName && (
              <WaitlistBanner 
                leadId={lead.id!} 
                unservedCityName={unservedCityName} 
                nearestHubName={nearestHubName}
                distanceKm={distanceKm}
                initialConfirmed={!!(lead as any).waitlist_confirmed}
                initialRequestType={(lead as any).waitlist_request_type}
              />
            )}
             
             {unservedCityName ? (
               <div className="inline-flex items-center gap-1.5 mb-1.5 sm:mb-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 text-[10px] sm:text-[11px] font-bold shadow-xs">
                 <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                 <span>
                   <TranslatedText 
                     tKey="waitlist_reference_badge" 
                     defaultText="Reference Benchmark • Based on {hub} Hub Standard Rates"
                     params={{ hub: nearestHubName || "Jaipur" }}
                   />
                 </span>
               </div>
             ) : (
               <div className="inline-flex items-center gap-1.5 mb-1.5 sm:mb-2 px-2.5 py-0.5 rounded-md bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-300 border border-[#0057D9]/20 dark:border-blue-800 text-[10px] sm:text-[11px] font-semibold">
                 <span className="w-1.5 h-1.5 rounded-full bg-[#0F7B4D]" />
                 <span><TranslatedText tKey="qrev_lock_badge" defaultText="Official Quotation • 7 Days Price Lock Guarantee" /></span>
               </div>
             )}

             <h1 className="text-xl sm:text-3xl md:text-4xl font-extrabold text-[#1d1d1f] dark:text-[#f5f5f7] tracking-tight">
                <TranslatedText tKey="quote_h1" defaultText="Your Security, " />
                <span className="text-blue-600 dark:text-blue-400">
                  <TranslatedText tKey="quote_h1_span" defaultText="Made Simple." />
                </span>
             </h1>
             
             <p className="text-xs sm:text-sm text-[#86868b] dark:text-[#a1a1a6] font-medium mt-1 max-w-xl mx-auto">
                <TranslatedText tKey="quote_prep" defaultText="Custom prepared for you, " />
                <span className="text-[#1d1d1f] dark:text-white font-bold">{lead.customer_name}</span>
             </p>
           </div>
           
           {lead.status === "pending_customer_approval" && (
             <div className="max-w-3xl mx-auto px-4 mb-6">
               <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
                 <h3 className="text-lg font-bold text-yellow-900 mb-2"><TranslatedText tKey="qrev_revised_title" defaultText="Revised Quotation Ready for Review" /></h3>
                 <p className="text-yellow-800 text-sm mb-4"><TranslatedText tKey="qrev_revised_desc" defaultText="Your salesperson has suggested a revised quotation. Please review the changes and approve." /></p>
                 <a href={`/quote/${lead.id}/review/${(lead as any).last_quote_id || lead.latest_quote_id || 'unknown'}`} className="inline-block bg-yellow-600 text-white font-bold px-6 py-2 rounded-lg hover:bg-yellow-700">
                   <TranslatedText tKey="qrev_review_approve" defaultText="Review & Approve" />
                 </a>
               </div>
             </div>
           )}
      
      {/* MAIN CONFIGURATOR VIEW */}
      <div className="w-full">
         {isExpired ? (
           <div className="max-w-2xl mx-auto bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-6 sm:p-10 text-center">
             <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white tracking-tight mb-3"><TranslatedText tKey="quote_exp" defaultText="Quotation Expired" /></h2>
             <p className="text-[#6B7280] dark:text-slate-400 text-sm mb-6">
               <TranslatedText tKey="quote_exp_desc" defaultText="This quote is over 7 days old. Prices for camera parts change, so we need to make a new one for you." />
             </p>
             <a
               href={`/wizard?requote=${lead.id}`}
               className="inline-flex items-center justify-center min-h-[44px] bg-[#0057D9] hover:bg-[#0044AD] text-white px-6 py-2.5 rounded-lg font-semibold text-sm transition-colors"
             >
               <TranslatedText tKey="quote_req_new" defaultText="Request Re-quote" />
             </a>
           </div>
         ) : (
           <ConfiguratorView 
             lead={lead} 
             pricingCache={pricingCache} 
             promoterDiscount={{
               percent: promoter?.discount_type === "percent" ? (promoter.discount_value || 0) : 0,
               flat: promoter?.discount_type === "flat" ? (promoter.discount_value || 0) : 0
             }}
             customLayoutId={promoter?.custom_layout_id}
           />
         )}
      </div>
    </main>
  );
}

