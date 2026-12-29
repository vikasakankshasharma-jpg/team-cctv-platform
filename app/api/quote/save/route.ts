import { getCachedProducts, getCachedAddons } from "@/lib/cached-catalog";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { adminDb, serverTimestamp, arrayUnion } from "@/lib/firebase-admin";
import { QuoteSnapshot, Product, Addon, AppSettings } from "@/types";
import { generateConfiguration } from "@/lib/configuration-engine";
import { resolveProducts } from "@/lib/product-resolver";
import { generatePricingSnapshot } from "@/lib/pricing-engine";
import { MarginEngine, DEFAULT_MARGIN_POLICY } from "@/lib/margin-engine";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import { extractPackSize, resolvePackLoosePricing } from "@/lib/vendor/pack-pricing";
import { normalizeGstPercent } from "@/lib/gst-utils";

export async function POST(request: Request) {
  let locale = resolveRequestLocale(request);
  try {
    const data = await request.json();
    locale = resolveRequestLocale(request, data);
    const { 
      customer_mobile: rawMobile, 
      customer_name, 
      requirementSnapshot, 
      configurationSnapshot, 
      selectedPlan = "recommended",
      parentQuoteId,
      source = "wizard"
    } = data;

    let customer_mobile = String(rawMobile || "").replace(/\D/g, "").slice(-10);
    
    let leadId: string | null = data.leadId || null;
    let finalCustomerName = customer_name && customer_name !== "Pro Builder Client" ? customer_name : "";

    // Prevent unauthenticated IDOR PII echo: only backfill phone/name from leads/{leadId} for verified staff
    if (leadId && (!customer_mobile || !finalCustomerName)) {
      let isStaffCaller = false;
      try {
        const { requireAdminApi } = await import("@/lib/auth-server");
        await requireAdminApi();
        isStaffCaller = true;
      } catch {
        isStaffCaller = false;
      }
      if (isStaffCaller) {
        const doc = await adminDb.collection("leads").doc(leadId).get();
        if (doc.exists) {
          const leadData = doc.data();
          if (!customer_mobile && leadData?.mobile_number) customer_mobile = leadData.mobile_number;
          if (!finalCustomerName && leadData?.customer_name) finalCustomerName = leadData.customer_name;
        }
      }
    }
    if (!finalCustomerName) finalCustomerName = customer_name || "";

    if (!customer_mobile || customer_mobile.length !== 10 || !/^[6-9]/.test(customer_mobile)) {
      return NextResponse.json(
        { success: false, message: getApiMessage(locale, "phone_invalid") },
        { status: 400 }
      );
    }

    if (!requirementSnapshot) {
      return NextResponse.json(
        { success: false, message: getApiMessage(locale, "quote_missing_snapshot") },
        { status: 400 }
      );
    }

    // 2. Fetch Fresh Catalog & Settings (Server Authority with High-Performance Cache)
    const [settings, catalog, addons] = await Promise.all([
      getCachedAdminSettings(),
      getCachedProducts(),
      getCachedAddons(),
    ]);

    // 3. Authoritatively Calculate Pricing Server-Side (Zero Client Trust)
    let authoritativePricing: any = null;
    let finalConfig = configurationSnapshot;

    const marginPolicy: any = {
      ...DEFAULT_MARGIN_POLICY,
      ...((settings as any)?.margin_policy || {}),
      margin_hdd: settings?.margin_hdd ?? (settings as any)?.margin_policy?.margin_hdd ?? DEFAULT_MARGIN_POLICY.margin_hdd,
      margin_hdd_budget: settings?.margin_hdd_budget ?? (settings as any)?.margin_policy?.margin_hdd_budget ?? DEFAULT_MARGIN_POLICY.margin_hdd_budget,
      margin_cctv_camera: settings?.margin_cctv_camera ?? (settings as any)?.margin_policy?.margin_cctv_camera ?? DEFAULT_MARGIN_POLICY.margin_cctv_camera,
      margin_cctv_camera_budget: settings?.margin_cctv_camera_budget ?? (settings as any)?.margin_policy?.margin_cctv_camera_budget ?? DEFAULT_MARGIN_POLICY.margin_cctv_camera_budget,
      margin_recorder: settings?.margin_recorder ?? (settings as any)?.margin_policy?.margin_recorder ?? DEFAULT_MARGIN_POLICY.margin_recorder,
      margin_junction_box: settings?.margin_junction_box ?? (settings as any)?.margin_policy?.margin_junction_box ?? DEFAULT_MARGIN_POLICY.margin_junction_box,
      margin_connectors: settings?.margin_connectors ?? (settings as any)?.margin_policy?.margin_connectors ?? DEFAULT_MARGIN_POLICY.margin_connectors,
      margin_hdmi_cable: settings?.margin_hdmi_cable ?? (settings as any)?.margin_policy?.margin_hdmi_cable ?? DEFAULT_MARGIN_POLICY.margin_hdmi_cable,
      margin_rack: settings?.margin_rack ?? (settings as any)?.margin_policy?.margin_rack ?? DEFAULT_MARGIN_POLICY.margin_rack,
      margin_power_supply: settings?.margin_power_supply ?? (settings as any)?.margin_policy?.margin_power_supply ?? DEFAULT_MARGIN_POLICY.margin_power_supply,
    };
    if (source === "pro_builder" && configurationSnapshot?.items) {
      // Pro Builder Item-by-Item Verification — Zero Client Trust
      
      let totalWiredCameras = 0;
      let totalCableMeters = 0;
      let isIPSystem = false;
      
      for (const item of configurationSnapshot.items as any[]) {
          const dbProduct: any = catalog.find(p => p.id === item.product_id) || addons.find(a => a.id === item.product_id) || { category: item.category };
          const cat = (dbProduct.category || "").toLowerCase();
          const qty = Math.max(1, Math.min(100, Math.floor(Number(item.qty || 1))));
          
          if (cat === "cctv_camera" || cat.includes("camera")) {
              const pid = (item.product_id || "").toLowerCase();
              const dname = (dbProduct.display_name || item.display_name || item.name || "").toLowerCase();
              const pTechs = Array.isArray(dbProduct.technologies) ? dbProduct.technologies.map((t: string) => t.toLowerCase()) : [];
              const isWirelessCam =
                pid.includes("wifi") ||
                pid.includes("wi-fi") ||
                pid.includes("wireless") ||
                pid.includes("4g") ||
                Boolean(dbProduct.has_wifi) ||
                Boolean(dbProduct.has_4g_sim) ||
                pTechs.includes("wireless") ||
                pTechs.includes("wifi") ||
                pTechs.includes("wi-fi") ||
                pTechs.includes("4g") ||
                dname.includes("wi-fi") ||
                dname.includes("wifi") ||
                dname.includes("wireless") ||
                dname.includes("4g");
              
              if (pid.includes("ip") || pTechs.includes("ip")) isIPSystem = true;
              if (!isWirelessCam) {
                  totalWiredCameras += qty;
              }
          }
      }
      
      const cablingDone = requirementSnapshot.cabling_done ?? false;
      const smallJobThreshold = (settings as any).labor_no_cabling_small_job_threshold ?? 2;
      const smallJobFlatRate = (settings as any).labor_no_cabling_small_job_rate ?? 500;
      const visitCharge = (settings as any).labor_no_cabling_visit_charge ?? 500;
      const hdFittingRate = (settings as any).labor_hd_fitting_only ?? 200;
      const ipFittingRate = (settings as any).labor_ip_fitting_only ?? 300;

      let strictLaborRate = 400;
      if (cablingDone) {
        if (totalWiredCameras <= smallJobThreshold) {
          strictLaborRate = smallJobFlatRate;
        } else {
          strictLaborRate = isIPSystem ? ipFittingRate : hdFittingRate;
        }
      } else {
        strictLaborRate = isIPSystem
          ? (settings.labor_ip_per_camera || settings.labor_full_installation_rate || 500)
          : (settings.labor_hd_per_camera || settings.labor_full_installation_rate || 400);
      }

      let subtotal = 0;
      const verifiedItems: any[] = [];
      for (const item of configurationSnapshot.items as any[]) {
        let dbProduct: any = catalog.find(p => p.id === item.product_id) || addons.find(a => a.id === item.product_id);

        if (!dbProduct) {
          // Check known system-generated line items (cables, connectors, labor, surcharges)
          if (item.product_id === "cable_cat6" || item.product_id === "cabling_material") {
            dbProduct = { id: item.product_id, display_name: item.display_name || "CAT6 IP Camera Cable", category: "cable", unit_price: settings.cable_copper_coated_ip || 15 };
          } else if (item.product_id === "cable_3plus1") {
            dbProduct = { id: "cable_3plus1", display_name: "3+1 HD Camera Cable", category: "cable", unit_price: settings.cable_copper_coated_hd || 12 };
          } else if (item.product_id === "CAB-ELEC-2CORE-90M" || item.product_id === "CAB-ELEC-2CORE-PU") {
            dbProduct = { id: item.product_id, display_name: item.display_name || "2-Core Copper Electrical Power Wire", category: "cable", unit_price: settings.wire_cost_per_meter || 10 };
          } else if (item.product_id === "conn_rj45" || item.product_id === "connector_rj45") {
            dbProduct = { id: item.product_id, display_name: item.display_name || "RJ45 Connectors", category: "accessory", unit_price: settings.connector_rj45_cost || 5 };
          } else if (item.product_id === "conn_bnc_dc" || item.product_id === "connector_bnc_dc") {
            dbProduct = { id: item.product_id, display_name: item.display_name || "BNC & DC Connectors", category: "accessory", unit_price: settings.connector_bnc_dc_cost || 20 };
          } else if (item.product_id === "acc_junction_box") {
            dbProduct = { id: "acc_junction_box", display_name: "PVC Weatherproof Camera Junction Box", category: "accessory", unit_price: (settings as any).junction_box_cost || 20 };
          } else if (item.product_id === "labor_install" || item.product_id === "labor_fitting_only" || item.product_id === "labor_small_job_minimum" || item.product_id === "labor_visit_charge" || item.product_id === "labor_cabling_excess") {
            dbProduct = { id: item.product_id, display_name: item.display_name || "Installation & Labor", category: "labor", unit_price: settings.labor_ip_per_camera || 500 };
          } else if (item.product_id === "travel_fee" || item.product_id === "small_order_surcharge") {
            dbProduct = {
              id: item.product_id,
              display_name: item.product_id === "small_order_surcharge"
                ? `Small-Order Visit & Dispatch Surcharge (Orders below ₹${Number((settings as any).min_amount_for_free_survey ?? 15000).toLocaleString("en-IN")})`
                : "Site Visit & Travel Fee",
              category: "labor",
              unit_price: settings.visit_charge || 500
            };
          } else if (item.product_id === "PRO_INSTALL_HD") {
            dbProduct = { id: "PRO_INSTALL_HD", display_name: "Standard Installation (HD)", category: "installation", unit_price: settings.labor_hd_per_camera || settings.labor_full_installation_rate || 400 };
          } else if (item.product_id === "PRO_INSTALL_IP") {
            dbProduct = { id: "PRO_INSTALL_IP", display_name: "Standard Installation (IP)", category: "installation", unit_price: settings.labor_ip_per_camera || settings.labor_full_installation_rate || 500 };
          } else if (item.product_id === "PRO_INSTALL_WIRELESS" || item.product_id === "labor_wireless_pro_fitting") {
            dbProduct = { id: item.product_id, display_name: "Professional Wireless Camera Fitting & App Setup", category: "installation", unit_price: (settings as any).labor_wireless_pro_per_camera || 349 };
          } else if (item.product_id === "PRO_INSTALL_DIY") {
            dbProduct = { id: item.product_id, display_name: "Free DIY Delivery & Easy Self-Setup (₹0)", category: "installation", unit_price: (settings as any).labor_wireless_diy || 0 };
          } else if (item.product_id?.startsWith("PRO_INSTALL_")) {
            const isHd = item.product_id.includes("HD");
            const fallbackRate = isHd ? (settings.labor_hd_per_camera || 400) : (settings.labor_ip_per_camera || 500);
            dbProduct = { id: item.product_id, display_name: item.display_name || item.name || "Standard Installation", category: "installation", unit_price: fallbackRate };
          } else if (item.product_id?.startsWith("surcharge_")) {
            const sitePrep = (settings as any)?.site_preparation || {};
            const sid = String(item.product_id).toLowerCase();
            const surchargeRateMap: Record<string, number> = {
              surcharge_ladder: Number(sitePrep.ladderArrangementFee ?? settings.high_reach_fee ?? 500),
              surcharge_marble: Number(sitePrep.marbleLaborSurcharge ?? 400),
              surcharge_metal: Number(sitePrep.metalInstallationSurcharge ?? 200),
              surcharge_furnished: Number(sitePrep.furnishedSiteSurcharge ?? 300),
              surcharge_heavy_drilling: Number(sitePrep.heavyWallDrillingSurcharge ?? 600),
            };
            const matchedRate = surchargeRateMap[sid] ?? 500;
            dbProduct = { id: item.product_id, display_name: item.name || item.display_name || "Site Surcharge", category: "labor", unit_price: matchedRate, base_cost: matchedRate };
          } else if (item.product_id === "SYS_GIGABIT_SWITCH") {
            dbProduct = { id: "SYS_GIGABIT_SWITCH", display_name: "8-Port Gigabit Desktop Switch (Core Hub)", category: "accessory", unit_price: settings.network_switch_cost || 800 };
          }
        }

        if (!dbProduct) {
          // Unknown product — reject entirely rather than trusting client price
          return NextResponse.json(
            { success: false, message: `Product ${item.product_id} not found in catalog` },
            { status: 400 }
          );
        }

                // Determine the final retail price for the Custom Build following Guided Setup rules exactly (Ex-GST)
        let verifiedUnitPrice = 0;
        const cat = (dbProduct.category || "").toLowerCase();
        const itemGstRate = normalizeGstPercent(dbProduct.gst_rate ?? settings?.gst_rate, 18);
        const gstFactor = 1 + itemGstRate / 100;
        const isExGst = dbProduct.price_storage_basis === "ex_gst";
        const toExGst = (val: number) => (isExGst ? val : Math.round(val / gstFactor));

        const packSize = extractPackSize(dbProduct);
        const hasPackMeta = Boolean((packSize && packSize > 1) || Number(dbProduct.per_piece_cost ?? 0) > 0);
        const packResolved = hasPackMeta
          ? resolvePackLoosePricing(dbProduct, Number(dbProduct.margin_percentage ?? (settings as any).margin_connectors ?? 50))
          : null;
        const baseCost = packResolved ? packResolved.looseBaseCost : (dbProduct.base_cost || dbProduct.unit_price || 0);

        if (cat === "cable") {
            const rawAuthUnit = packResolved
              ? packResolved.looseUnitPrice
              : Number(dbProduct.unit_price ?? dbProduct.price ?? 0) || undefined;
            const authExGst = rawAuthUnit ? toExGst(rawAuthUnit) : undefined;
            if (authExGst && authExGst > 0) {
              verifiedUnitPrice = authExGst;
            } else {
              const cableMarginPct = (settings as any).margin_cable ?? 50;
              verifiedUnitPrice = Math.round(toExGst(baseCost) * (1 + cableMarginPct / 100));
            }
        } else if (cat === "labor" || cat === "installation") {
            // Strict rule: Overwrite any catalog price with the strict market rate
            if (item.product_id === "labor_visit_charge" || item.product_id === "travel_fee" || item.product_id === "small_order_surcharge") {
              verifiedUnitPrice = Math.round(toExGst(visitCharge));
            } else if (item.product_id === "PRO_INSTALL_WIRELESS" || item.product_id === "labor_wireless_pro_fitting") {
              verifiedUnitPrice = Math.round(toExGst((settings as any).labor_wireless_pro_per_camera ?? 349));
            } else if (item.product_id === "PRO_INSTALL_DIY") {
              verifiedUnitPrice = Math.round((settings as any).labor_wireless_diy ?? 0);
            } else if (item.product_id === "PRO_INSTALL_HD") {
              verifiedUnitPrice = Math.round(toExGst(settings.labor_hd_per_camera || 400));
            } else if (item.product_id === "PRO_INSTALL_IP") {
              verifiedUnitPrice = Math.round(toExGst(settings.labor_ip_per_camera || 500));
            } else {
              verifiedUnitPrice = Math.round(toExGst(strictLaborRate));
            }
        } else if (cat.includes("surcharge")) {
            // Surcharges have no margin
            verifiedUnitPrice = Math.round(toExGst(baseCost));
        } else {
            // Hardware and accessories use MarginEngine (resolving price/margin conflicts)
            const isStorage = cat.includes("storage") || cat.includes("hdd") || cat.includes("hard disk") || (dbProduct.storage_type && dbProduct.storage_type.toLowerCase().includes("hard disk"));
            const effectiveCat = isStorage ? "storage" : (cat || "cctv_camera");
            const rawAuthUnit = packResolved
              ? packResolved.looseUnitPrice
              : (Number(dbProduct.unit_price ?? dbProduct.price ?? 0) || undefined);
            const authoritativeUnitPrice = rawAuthUnit ? toExGst(rawAuthUnit) : undefined;
            if (authoritativeUnitPrice && authoritativeUnitPrice > 0) {
              verifiedUnitPrice = authoritativeUnitPrice;
            } else {
              const calc = MarginEngine.calculateUnitPricing(toExGst(baseCost), effectiveCat, "recommended", marginPolicy, dbProduct.brand, authoritativeUnitPrice);
              verifiedUnitPrice = calc.sellingPriceExTax;
            }
        }

        // Clamp quantity: must be non-negative integer, max 5000 (supports long cable runs)
        const rawQty = Number(item.qty ?? 1);
        const qty = Math.max(0, Math.min(5000, Math.floor(rawQty)));

        const lineTotal = verifiedUnitPrice * qty;
        subtotal += lineTotal;

        verifiedItems.push({
          product_id: item.product_id,
          name: dbProduct.display_name || item.name || item.display_name,
          category: dbProduct.category || item.category,
          unit_price: verifiedUnitPrice,
          qty,
          line_total: lineTotal,
          // Deliberately omit any client-sent discount, coupon, or override fields
        });
      }

      // Existing Cabling: Only add Site Visit & Mobilization Charge for wired > 2 cameras BELOW the free-survey threshold
      const settingsGstRate = normalizeGstPercent(settings?.gst_rate, 18);
      const preVisitGross = Math.round(subtotal * (1 + settingsGstRate / 100));
      const minFreeForVisit = Math.round(Number((settings as any).min_amount_for_free_survey ?? 15000));
      if (cablingDone && totalWiredCameras > smallJobThreshold && visitCharge > 0 && (minFreeForVisit <= 0 || preVisitGross < minFreeForVisit)) {
        const hasVisitCharge = verifiedItems.some(i => i.product_id === "labor_visit_charge");
        if (!hasVisitCharge) {
          const visitChargeExGst = Math.round(visitCharge / (1 + settingsGstRate / 100));
          subtotal += visitChargeExGst;
          verifiedItems.push({
            product_id: "labor_visit_charge",
            name: "Technician Site Visit & Mobilization Fee",
            category: "labor",
            unit_price: visitChargeExGst,
            qty: 1,
            line_total: visitChargeExGst
          });
        }
      }

      // Reconcile small_order_surcharge against verified pre-surcharge gross subtotal (respects shortfall cap & admin toggle)
      const surchargeIdx = verifiedItems.findIndex((i) => i.product_id === "small_order_surcharge");
      if (surchargeIdx !== -1) {
        const sGstRate = normalizeGstPercent(settings?.gst_rate, 18);
        const gstMult = 1 + sGstRate / 100;
        const surchargeEntry = verifiedItems[surchargeIdx];
        const preSurchargeExGst = Math.max(0, subtotal - surchargeEntry.line_total);
        const preSurchargeGross = Math.round(preSurchargeExGst * gstMult);
        const minFree = Math.round(Number((settings as any).min_amount_for_free_survey ?? 15000));
        const configuredFee = Math.round(Number(settings.visit_charge ?? 500));
        const surchargeEnabled = (settings as any).small_order_surcharge_enabled !== false;
        const capAtShortfall = (settings as any).cap_surcharge_at_shortfall !== false;

        let verifiedGrossFee = 0;
        if (surchargeEnabled && minFree > 0 && configuredFee > 0 && preSurchargeGross > 0 && preSurchargeGross < minFree) {
          const shortfall = Math.max(0, minFree - preSurchargeGross);
          verifiedGrossFee = capAtShortfall ? Math.min(configuredFee, shortfall) : configuredFee;
        }
        const verifiedFeeExGst = verifiedGrossFee > 0 ? Math.round(verifiedGrossFee / gstMult) : 0;
        subtotal = preSurchargeExGst + verifiedFeeExGst;
        if (verifiedFeeExGst > 0) {
          verifiedItems[surchargeIdx] = {
            ...surchargeEntry,
            unit_price: verifiedFeeExGst,
            qty: 1,
            line_total: verifiedFeeExGst,
            name: capAtShortfall && verifiedGrossFee < configuredFee
              ? `Small-Order Visit & Dispatch Surcharge (Capped to ₹${minFree.toLocaleString("en-IN")} threshold)`
              : `Small-Order Visit & Dispatch Surcharge (Orders below ₹${minFree.toLocaleString("en-IN")})`,
          };
        } else {
          verifiedItems.splice(surchargeIdx, 1);
        }
      }
      
      const gstRate = settings.gst_rate || 18;
      const gstAmount = Math.round(subtotal * (gstRate / 100));
      const totalPayable = subtotal + gstAmount;

      authoritativePricing = {
        base_hardware_cost: subtotal,
        gross_subtotal: subtotal,
        gst_rate: gstRate,
        gst_amount: gstAmount,
        total_payable: totalPayable,
        items: verifiedItems,
        addons: [],
      };
      finalConfig = { ...configurationSnapshot, items: verifiedItems };
    } else {
      // Wizard Configuration Flow
      const config = generateConfiguration(requirementSnapshot);
      finalConfig = config;

      // Extract optional brand prefix from selectedPlan (e.g., "CP Plus_HD_2MP" or "Trueview_IP_3MP" -> brand)
      let brandFilter: string | undefined = undefined;
      if (selectedPlan && selectedPlan.includes("_")) {
        const parts = selectedPlan.split("_");
        if (parts[0] && parts[0] !== "Pro" && parts[0] !== "custom") {
          brandFilter = parts[0];
        }
      }

      const res = resolveProducts(config, requirementSnapshot, catalog, brandFilter);
      let targetSystem = res.plans[selectedPlan] || Object.values(res.plans)[0];

      if (!targetSystem) {
        // Fallback to budget resolution if specific plan key not resolved
        const fallbackRes = resolveProducts(config, requirementSnapshot, catalog);
        targetSystem = Object.values(fallbackRes.plans)[0];
      }

      if (!targetSystem) {
        return NextResponse.json(
          { success: false, message: "Could not resolve compatible products for requirements" },
          { status: 400 }
        );
      }

      const selectedAddonIds = requirementSnapshot.selected_addons || [];
      authoritativePricing = generatePricingSnapshot(
        targetSystem,
        requirementSnapshot,
        addons,
        selectedAddonIds,
        settings,
        undefined,
        0,
        0,
        catalog
      );
    }

    // 4. Collision-Safe & Immutable Quote Identification
    const year = new Date().getFullYear();
    let quoteId: string;
    let version = 1;

    if (parentQuoteId) {
      // Transaction to safely read parent version and claim next version atomically
      const revisionResult = await adminDb.runTransaction(async (txn) => {
        const parentRef = adminDb.collection("quotes").doc(parentQuoteId);
        const parentDoc = await txn.get(parentRef);
        if (!parentDoc.exists) {
          return { error: `Parent quote ${parentQuoteId} not found` };
        }
        const parentData = parentDoc.data() as any;
        const nextVersion = (parentData.version || 1) + 1;
        const revisionId = `${parentQuoteId}_v${nextVersion}`;

        // Check the revision doc doesn't already exist (concurrent safety)
        const revisionRef = adminDb.collection("quotes").doc(revisionId);
        const revisionDoc = await txn.get(revisionRef);
        if (revisionDoc.exists) {
          return { error: `Revision ${revisionId} already exists` };
        }

        // Reserve the revision doc with a placeholder so no other txn can claim it
        txn.set(revisionRef, { _reserved: true, _reservedAt: new Date().toISOString() });

        return { quoteId: revisionId, version: nextVersion };
      });

      if (revisionResult.error) {
        return NextResponse.json(
          { success: false, message: revisionResult.error },
          { status: revisionResult.error.includes("not found") ? 404 : 409 }
        );
      }
      quoteId = revisionResult.quoteId!;
      version = revisionResult.version!;
    } else {
      // Collision-safe generation: 16.7M combinations with retry check
      let attempts = 0;
      let uniqueFound = false;
      let candidateId = "";

      while (attempts < 5 && !uniqueFound) {
        candidateId = `QT-${year}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        const existing = await adminDb.collection("quotes").doc(candidateId).get();
        if (!existing.exists) {
          uniqueFound = true;
        }
        attempts++;
      }
      quoteId = candidateId;
    }

    // 5. Build and Save Immutable Snapshot
    const validityDays = settings.quote_validity_days || 7;
    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + validityDays);

    const snapshot: QuoteSnapshot = {
      id: quoteId,
      customer_mobile,
      customer_name: finalCustomerName || "",
      requirementSnapshot,
      configurationSnapshot: finalConfig,
      pricingSnapshot: authoritativePricing,
      total_payable: authoritativePricing.total_payable,
      selectedPlan,
      source: source || "wizard",
      status: "GENERATED",
      version,
      parentQuoteId: parentQuoteId || null,
      pricing_engine_version: "2026.1",
      catalog_version: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      generatedAt: serverTimestamp() as any,
      validUntil: validUntilDate.toISOString(),
      is_test: customer_mobile === "9999999999" || customer_name?.toLowerCase().includes("e2e test"),
      ttl: (customer_mobile === "9999999999" || customer_name?.toLowerCase().includes("e2e test")) ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null,
    };

    // Save as a brand new immutable document
    const cleanSnapshot = JSON.parse(JSON.stringify(snapshot));
    await adminDb.collection("quotes").doc(quoteId).set({
      ...cleanSnapshot,
      _serverCreatedAt: serverTimestamp(),
    });

    // 6. Lead Association (Find or Create Lead)
    
    try {
      const leadsRef = adminDb.collection("leads");
      let existingLeadSnap = null;
      
      if (leadId) {
        const doc = await leadsRef.doc(leadId).get();
        if (doc.exists) {
          existingLeadSnap = { empty: false, docs: [doc] };
        }
      }
      
      if (!existingLeadSnap || existingLeadSnap.empty) {
        existingLeadSnap = await leadsRef.where("mobile_number", "==", customer_mobile).limit(1).get();
      }

      if (!existingLeadSnap.empty) {
        leadId = existingLeadSnap.docs[0].id;
        
        await leadsRef.doc(leadId).update({
          updated_at: serverTimestamp(),
          latest_quote_id: quoteId,
          quote_ids: arrayUnion(quoteId),
          // Do not overwrite top-level camera_count, property_type, etc. 
          // to preserve the original conversation intent.
          // Just update the latest wizard_answers for reference.
          "wizard_answers.latest": JSON.parse(JSON.stringify(requirementSnapshot)),
        });
      } else {
        const newLeadRef = leadsRef.doc();
        leadId = newLeadRef.id;
        await newLeadRef.set({
          id: leadId,
          customer_name: finalCustomerName || "Prospective Client",
          mobile_number: customer_mobile,
          property_type: requirementSnapshot.property_type || "home",
          technology_choice: requirementSnapshot.technology_preference || "HD",
          cabling_done: requirementSnapshot.cabling_done ?? false,
          camera_count: requirementSnapshot.camera_count || 0,
          wizard_answers: { latest: JSON.parse(JSON.stringify(requirementSnapshot)) },
          latest_quote_id: quoteId,
          quote_ids: [quoteId],
          status: "new",
          source: source || "wizard",
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      }

      // Also record leadId onto the quote
      await adminDb.collection("quotes").doc(quoteId).update({
        leadId,
        lead_id: leadId,
      });
    } catch (err) {
      console.error("[Quote Save Lead Association Error]:", err);
    }

    return NextResponse.json({
      success: true,
      quoteId,
      version,
      leadId,
      snapshot: { ...snapshot, leadId },
    });
  } catch (error: any) {
    console.error("[Quote Save Server Error]:", error);
    return NextResponse.json({ success: false, message: getApiMessage(locale, "quote_save_failed") }, { status: 500 });
  }
}






