/**
 * @file lib/pricing-engine.ts
 * @description Enterprise-grade pricing engine for TEAM CCTV Platform.
 * Decomposed into modular, testable units with zero-trust server validation.
 */

import { isBrandMatch, parseResolutionMP, getRecorderMaxSupportedMP, getProductChannelCapacity, isTechMatch, isCameraWeatherproof, isCameraIndoorSafe } from "./product-resolver";
import type {
  Product,
  Addon,
  AppSettings,
  ConfiguratorSelection,
  PricingResult,
  QuoteLineItem,
  QuoteAddon,
  AddonRuleResult,
  GeoPricingRule,
  CCTVRequirement,
  QuoteDelivery,
  ResolvedSystem,
  PlanType
} from "../types";
import { getCatalogCapacity } from "./catalog-capacity";
import { MarginEngine, DEFAULT_MARGIN_POLICY } from "./margin-engine";
import { calculateQuotationProfitBreakup } from "./quotation-profit";
import { normalizeGstPercent, reverseInclusiveGst, roundCurrency } from "./gst-utils";
import {
  calculateRequiredRj45Count,
  extractPackSize,
  resolvePackLoosePricing,
  solvePackOrLooseKnapsack,
} from "./vendor/pack-pricing";

export interface PricingEngineParams {
  selection: ConfiguratorSelection;
  products: Product[];
  addons: Addon[];
  settings: AppSettings;
  cablingDone: boolean;
  cablingMeters?: number;       // Estimated cable run length in meters
  propertyType?: string;
  requirements?: string[];
  referralDiscountPercent?: number;
  referralDiscountFlat?: number;
  evaluatedAddonRules?: Record<string, AddonRuleResult>;
  activeOffer?: {
    type: "discount_percent" | "free_amc";
    value?: number;
    campaign_id: string;
  };
  geoRules?: GeoPricingRule[];
  locationParams?: {
    pincode?: string;
    city?: string;
    state?: string;
  };
  site_surcharge_flags?: {
    requiresLadderFee?: boolean;
    requiresMarbleSurcharge?: boolean;
    requiresMetalSurcharge?: boolean;
    requiresFurnishedSurcharge?: boolean;
    requiresHeavyDrillingSurcharge?: boolean;
  };
}

/**
 * Boundary normalizer for Milestone 66 Admin Ex-GST products:
 * Converts items explicitly stored with `price_storage_basis === "ex_gst"` into
 * GST-inclusive amounts before running the certified reverse-GST pricing engine.
 * Idempotent: returns `price_storage_basis: "gst_paid"` on scaled copies, and passes
 * legacy / certification fixture items through untouched.
 */
function normalizeExGstItemToGstPaid<T extends Record<string, any>>(item: T, defaultGstRate = 18): T {
  if (!item || item.price_storage_basis !== "ex_gst") return item;
  const gstRate = normalizeGstPercent(item.gst_rate, defaultGstRate);
  if (gstRate <= 0) return item;
  const factor = 1 + gstRate / 100;
  const scale = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * factor) : v;

  return {
    ...item,
    unit_price: scale(item.unit_price),
    base_cost: scale(item.base_cost),
    price: scale(item.price),
    bulk_unit_price: scale(item.bulk_unit_price),
    unit_price_budget: scale(item.unit_price_budget),
    unit_price_premium: scale(item.unit_price_premium),
    per_meter_price: scale(item.per_meter_price),
    per_meter_cost: scale(item.per_meter_cost),
    cost_per_meter: scale(item.cost_per_meter),
    per_piece_cost: scale(item.per_piece_cost),
    per_piece_price: scale(item.per_piece_price),
    price_storage_basis: "gst_paid",
  };
}

/**
 * Main entry point for pricing calculation.
 */
export function calculatePricing(params: PricingEngineParams): PricingResult {
  const {
    selection: rawSelection,
    products: rawProducts = [],
    addons: rawAddons = [],
    settings = {} as any,
    cablingDone,
    cablingMeters,
    referralDiscountPercent = 0,
    referralDiscountFlat = 0,
    activeOffer,
    geoRules = [],
    locationParams,
    site_surcharge_flags
  } = params;

  const settingsGstRate = normalizeGstPercent(settings?.gst_rate, 18);
  const products = (rawProducts || []).map((p) => normalizeExGstItemToGstPaid(p, settingsGstRate));
  const addons = (rawAddons || []).map((a) => normalizeExGstItemToGstPaid(a, settingsGstRate));

  // Clone selection to guarantee input immutability
  const selection: ConfiguratorSelection = { ...rawSelection };
  if (cablingDone !== undefined && selection.cabling_done === undefined) {
    selection.cabling_done = cablingDone;
  }

  // Evaluate Geo-Pricing Matrix (Surge > Pincode > City > State)
  let effectiveLaborMultiplier = 1.0;
  let effectiveTravelFee = 0;
  
  if (geoRules.length > 0 && locationParams) {
    const validRules = geoRules.filter(r => {
      if (!r.is_active) return false;
      if (r.valid_until && new Date(r.valid_until as string) < new Date()) return false;
      
      if (r.level === "surge") return true;
      if (r.level === "pincode" && r.target_value === locationParams.pincode) return true;
      if (r.level === "city" && r.target_value.toLowerCase() === locationParams.city?.toLowerCase()) return true;
      if (r.level === "state" && r.target_value.toLowerCase() === locationParams.state?.toLowerCase()) return true;
      return false;
    });

    if (validRules.length > 0) {
      validRules.sort((a, b) => a.priority - b.priority);
      const winner = validRules[0];
      if (winner.labor_multiplier !== undefined) effectiveLaborMultiplier = winner.labor_multiplier;
      if (winner.flat_travel_fee !== undefined) effectiveTravelFee = winner.flat_travel_fee;
    }
  }
  
  // Explicit geoRules flat_travel_fee governs pincode/city/state travel charges.
  // Legacy hardcoded 8-PIN fallback removed because it silently billed ₹500 on
  // large orders in pilot pincodes like 302012 (Niwaru Road, Jaipur). Small-order
  // dispatch & visit surcharges are handled transparently in Step 4c below.

  // Normalize technology to match product database (Wizard might pass "Analog", "WiFi", or "4G")
  const rawTech = (selection.technology || "HD").toLowerCase();
  const explicitWifiCams = Number(selection.wifi_camera_count || 0);
  const explicitWiredCams = Number((selection as any).wired_camera_count || 0);
  const totalCamHint = Number(selection.camera_count || 0);
  const isPureWifiByCounts =
    explicitWifiCams > 0 &&
    totalCamHint > 0 &&
    explicitWifiCams >= totalCamHint &&
    explicitWiredCams === 0;
  if (rawTech === "wifi" || rawTech === "4g" || rawTech === "wireless" || isPureWifiByCounts) {
    selection.technology = "Wireless";
  } else if (rawTech === "analog" || rawTech === "hd") {
    selection.technology = "HD";
  } else if (rawTech === "hybrid") {
    const wiredTech = String((selection as any).hybrid_wired_technology || "").toUpperCase();
    selection.technology = wiredTech === "IP" ? "IP" : "HD";
  } else {
    selection.technology = "IP";
  }

  // Derive and synchronize totalCameraCount from mixed_camera_requirements or indoor/outdoor counts
  if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
    const mixedSum = selection.mixed_camera_requirements.reduce((sum, r) => sum + (Number(r.count) || 0), 0);
    selection.camera_count = mixedSum;
  } else if (!selection.selected_camera_id && (selection.indoor_camera_count !== undefined || selection.outdoor_camera_count !== undefined)) {
    const sum = (Number(selection.indoor_camera_count) || 0) + (Number(selection.outdoor_camera_count) || 0);
    if (sum > 0) {
      const wifiExtra = selection.technology !== "Wireless" ? (Number(selection.wifi_camera_count) || 0) : 0;
      selection.camera_count = sum + wifiExtra;
    }
  }

  // Boundary guard: camera_count <= 0 (or non-finite / negative) is invalid — reject before BOM generation
  const validatedCameraCount = Number(selection.camera_count);
  if (!Number.isFinite(validatedCameraCount) || validatedCameraCount <= 0) {
    const gstRate = normalizeGstPercent(settings?.gst_rate, 18);
    const invalidResult: PricingResult = {
      plan_type: selection.plan_type,
      technology: selection.technology,
      items: [],
      addons: [],
      base_hardware_cost: 0,
      cabling_cost: 0,
      labor_cost: 0,
      addons_total: 0,
      gross_subtotal: 0,
      referral_discount: 0,
      net_taxable_amount: 0,
      gst_rate: gstRate,
      gst_amount: 0,
      total_payable: 0,
      requiresIndustrialQuote: false,
      total_purchase_cost: 0,
      gross_profit_value: 0,
      gross_profit_percent: 0,
      margin_warnings: [],
      error: true,
      error_message: "At least 1 camera is required for a quotation."
    };
    invalidResult.margin_breakup = calculateQuotationProfitBreakup(invalidResult, settings);
    return invalidResult;
  }

  // 0. Industrial Threshold Check — dynamic based on recorder catalog capacity
  const catalogCapacity = getCatalogCapacity(products);
  const techKey = selection.technology as "HD" | "IP" | "Wireless";
  const maxQuotableForTech = catalogCapacity[techKey] ?? (settings.max_supported_cameras || 16);
  const hybridWifiDemand =
    techKey !== "Wireless"
      ? Array.isArray(selection.mixed_camera_requirements) && selection.mixed_camera_requirements.length > 0
        ? selection.mixed_camera_requirements
            .filter((req) => {
              const t = `${req.type || ""} ${req.technology || ""}`.toLowerCase();
              return t.includes("wifi") || t.includes("wi-fi") || t.includes("wireless") || t.includes("4g") || t.includes("solar");
            })
            .reduce((s, req) => s + (Number(req.count) || 0), 0)
        : (Number(selection.wifi_camera_count) || 0)
      : 0;
  const effectiveCapacityDemand =
    techKey === "Wireless" ? selection.camera_count : Math.max(0, selection.camera_count - hybridWifiDemand);
  const isIndustrial = effectiveCapacityDemand > maxQuotableForTech;

  // Initialize accumulators
  let baseHardwareCost = 0;
    let actualLaborCost = 0;
    let actualCablingCost = 0;
  let totalPurchaseCost = 0;
  let addonsTotal = 0;
  let storageOverflowFlag = false;
  let storageOverflowData: any = undefined;
  const lineItems: QuoteLineItem[] = [];
  const quoteAddons: QuoteAddon[] = [];
  const marginWarnings: string[] = [];

  // 1. Resolve Effective Technology
  let effectiveTech = String(selection.technology || "HD").toUpperCase();
  if (selection.selected_camera_id) {
    const cam = products.find(p => p.id === selection.selected_camera_id);
    if (cam && ((cam.technologies || []).some((t: any) => String(t).toUpperCase() === "HD" || String(t).toUpperCase() === "IP"))) {
      effectiveTech = String((cam.technologies || [])[0] || "HD").toUpperCase();
    }
  }

  // Brownfield 3+1 Cabling Guardrail (Rule 14)
  // Pre-existing 3+1 coaxial cable physically cannot carry IP digital network signals.
  // If customer has existing 3+1 cabling, fallback IP requests to HD Analog.
  const isExisting3Plus1 = Boolean(selection.cabling_done || (selection as any).cabling_mode === "mixed") && 
    (selection.existing_cabling === "3+1" || (selection as any).existing_cabling === "coaxial");
  if (isExisting3Plus1 && effectiveTech === "IP") {
    effectiveTech = "HD";
  }

  if (!isIndustrial) {
    // 2. Core Hardware Calculation
    const hardware = calculateHardware(selection, products, addons, settings, effectiveTech);
    lineItems.push(...hardware.items);
    baseHardwareCost += hardware.totalRetail;
    totalPurchaseCost += hardware.totalCost;
    storageOverflowFlag = hardware.storageOverflow || false;
    storageOverflowData = hardware.storageOverflowInfo;

    // ── Hardware Topology Guardrail (Rule 14) ──
    const resolvedWiredCams = hardware.items
      .filter(i => i.category === "camera" && !i.display_name.toLowerCase().includes("wi-fi") && !i.display_name.toLowerCase().includes("wifi") && !i.display_name.toLowerCase().includes("4g"))
      .map(i => products.find(prod => prod.id === i.product_id))
      .filter(Boolean) as Product[];

    let alignedTech = effectiveTech;
    if (resolvedWiredCams.length > 0) {
      const allHd = resolvedWiredCams.every(p => {
        const pTech = (p.technology || "").toUpperCase();
        const pTechs = (p.technologies || []).map((t: string) => t.toUpperCase());
        return pTech === "HD" || pTechs.includes("HD");
      });
      const allIp = resolvedWiredCams.every(p => {
        const pTech = (p.technology || "").toUpperCase();
        const pTechs = (p.technologies || []).map((t: string) => t.toUpperCase());
        return pTech === "IP" || pTechs.includes("IP");
      });
      if (allHd && !allIp) alignedTech = "HD";
      else if (allIp && !allHd) alignedTech = "IP";
    }

    // 3. Labor & Equipment Calculation
    const labor = calculateLabor(selection, settings, alignedTech, effectiveLaborMultiplier);
    lineItems.push(...labor.items);
    baseHardwareCost += labor.totalRetail;
    actualLaborCost = labor.totalRetail;
    totalPurchaseCost += labor.totalCost;

    // 3b. Cabling Cost (only if customer hasn't already done video cabling, OR if wireless camera needs electrical power wire)
    const hasHybridWifi = Number(selection.wifi_camera_count || 0) > 0 || (selection.mixed_camera_requirements && selection.mixed_camera_requirements.some(r => {
      const t = (r.type || "").toLowerCase();
      const techStr = String(r.technology || "").toUpperCase();
      return t.includes("wifi") || t.includes("wireless") || techStr === "WIRELESS" || techStr === "WIFI";
    }));
    const isWirelessTech = alignedTech === "WIRELESS" || alignedTech === "WIFI" || String(selection.technology || "").toUpperCase() === "WIRELESS" || String((selection as any).technology_preference || "").toUpperCase() === "WIRELESS";
    const needsElectricalWire = (isWirelessTech || hasHybridWifi) && (
      (selection as any).power_wiring_option === "wire_needed" || 
      (typeof (selection as any).total_power_cable_meters === "number" && (selection as any).total_power_cable_meters > 0)
    );

    if (!cablingDone || needsElectricalWire) {
      const camBrand = hardware.items.find(i => i.display_name?.includes("Dome") || i.display_name?.includes("Bullet"))?.brand || "budget";
      const cabling = calculateCabling(selection, settings, alignedTech, cablingMeters, effectiveLaborMultiplier, products, camBrand);
      
      let itemsToAdd = cabling.items;
      let retailToAdd = cabling.totalRetail;
      let costToAdd = cabling.totalCost;

      // If customer has already done video cabling (cablingDone === true), do not charge for video cables, ONLY electrical wire!
      if (cablingDone && needsElectricalWire) {
        itemsToAdd = cabling.items.filter(i => 
          i.product_id === "CAB-ELEC-2CORE-90M" || i.product_id === "CAB-ELEC-2CORE-PU" || 
          i.display_name?.toLowerCase().includes("2-core") || 
          i.display_name?.toLowerCase().includes("electrical")
        );
        retailToAdd = itemsToAdd.reduce((sum, i) => sum + i.line_total, 0);
        costToAdd = itemsToAdd.reduce((sum, i) => sum + ((i.base_cost_at_quote || 0) * i.qty), 0);
      }

      lineItems.push(...itemsToAdd);
      baseHardwareCost += retailToAdd;
      actualCablingCost = retailToAdd;
      totalPurchaseCost += costToAdd;
    }

    // 3c. Connectors Cost
    const connectors = calculateConnectors(selection, settings, alignedTech, products, addons);
    lineItems.push(...connectors.items);
    baseHardwareCost += connectors.totalRetail;
    totalPurchaseCost += connectors.totalCost;

    // 4. Add-ons & Promotional Calculation
    const addonCalc = calculateAddons({
      selection,
      addons,
      products,
      settings,
      baseHardwareCost,
      activeOffer,
      selectedAddonIds: selection.selected_addons || []
    });
    quoteAddons.push(...addonCalc.items);
    addonsTotal += addonCalc.totalRetail;
    totalPurchaseCost += addonCalc.totalCost;
  }

  const alreadyHasVisitCharge = lineItems.some(item => item.product_id === "labor_visit_charge" || item.product_id === "labor_small_job_minimum");
  if (effectiveTravelFee > 0 && !alreadyHasVisitCharge) {
    const travelPayoutPct = settings.travel_fee_payout_percent ?? 85;
    const travelCost = Math.round(effectiveTravelFee * (travelPayoutPct / 100));
    lineItems.push({
      product_id: "travel_fee",
      display_name: "Site Visit & Travel Fee",
      brand: "",
      category: "service",
      qty: 1,
      unit_price: effectiveTravelFee,
      line_total: effectiveTravelFee,
      base_cost_at_quote: travelCost,
    });
    baseHardwareCost += effectiveTravelFee;
    totalPurchaseCost += travelCost;
  }

  // 4b. Site Preparation Difficulty Surcharges (0% Margin Pass-Through as mandated by BUSINESS_RULES.md)
  const effectiveSurchargeFlags = site_surcharge_flags || selection.site_surcharge_flags || (selection as any).site_surcharges || {};
  const prepCfg = settings.site_preparation || {
    ladderArrangementFee: 500,
    marbleLaborSurcharge: 400,
    metalInstallationSurcharge: 200,
    furnishedSiteSurcharge: 300,
    heavyWallDrillingSurcharge: 600
  };

  const addSurcharge = (id: string, name: string, cost: number) => {
    const price = Math.round(cost);
    lineItems.push({
      product_id: id,
      display_name: name,
      qty: 1,
      unit_price: price,
      line_total: price,
      base_cost_at_quote: cost
    });
    baseHardwareCost += price;
    totalPurchaseCost += cost; // Exactly ₹0 margin markup (base_cost === price)
  };

  if (effectiveSurchargeFlags.requiresLadderFee) addSurcharge("surcharge_ladder", "Ladder / Scaffolding Arrangement Fee", prepCfg.ladderArrangementFee ?? 500);
  if (effectiveSurchargeFlags.requiresMarbleSurcharge) addSurcharge("surcharge_marble", "Specialized Drilling (Marble/Stone)", prepCfg.marbleLaborSurcharge ?? 400);
  if (effectiveSurchargeFlags.requiresMetalSurcharge) addSurcharge("surcharge_metal", "Metal/Pole Installation Surcharge", prepCfg.metalInstallationSurcharge ?? 200);
  if (effectiveSurchargeFlags.requiresFurnishedSurcharge) addSurcharge("surcharge_furnished", "Furnished Site Care & Cleanup Premium", prepCfg.furnishedSiteSurcharge ?? 300);
  if (effectiveSurchargeFlags.requiresHeavyDrillingSurcharge) addSurcharge("surcharge_wall_drilling", "Heavy Wall/Floor Penetration Surcharge", prepCfg.heavyWallDrillingSurcharge ?? 600);

  // 4c. Visit-Fee Waiver on ₹minFree+ Live Quotes + Small-Order Surcharge
  // Gated on min_amount_for_free_survey > 0 so frozen TEAM-CCTV-CERT-V1 snapshots remain unaffected
  // (zero differential drift), while 100% of live quotes apply admin-controlled waiver & cap rules.
  const surchargeEnabled = (settings as any).small_order_surcharge_enabled !== false;
  const capAtShortfall = (settings as any).cap_surcharge_at_shortfall !== false;
  const waiveForWirelessDiy = (settings as any).waive_surcharge_for_wireless_diy !== false;
  const minFreeThreshold = Math.round(Number((settings as any).min_amount_for_free_survey ?? 0));
  const baseSmallOrderFee = Math.round(Number(settings.visit_charge ?? 0));

  // Waive pre-cabled mobilization visit fee when live quote already meets free-visit threshold OR is pure Wireless
  const visitChargeIdx = lineItems.findIndex((item) => item.product_id === "labor_visit_charge");
  if (visitChargeIdx !== -1) {
    const visitItem = lineItems[visitChargeIdx];
    const preVisitGross = roundCurrency(baseHardwareCost + addonsTotal - visitItem.line_total);
    const isPureWirelessEffective =
      effectiveTech.toUpperCase() === "WIRELESS" || effectiveTech.toUpperCase() === "WIFI";
    if (isPureWirelessEffective || (minFreeThreshold > 0 && preVisitGross >= minFreeThreshold)) {
      baseHardwareCost = Math.max(0, roundCurrency(baseHardwareCost - visitItem.line_total));
      actualLaborCost = Math.max(0, roundCurrency(actualLaborCost - visitItem.line_total));
      totalPurchaseCost = Math.max(0, roundCurrency(totalPurchaseCost - Number(visitItem.base_cost_at_quote ?? 0)));
      lineItems.splice(visitChargeIdx, 1);
    }
  }
  const stillHasVisitCharge = lineItems.some(
    (item) => item.product_id === "labor_visit_charge" || item.product_id === "labor_small_job_minimum"
  );
  const preSurchargeTotal = roundCurrency(baseHardwareCost + addonsTotal);
  const isPureWirelessDiy =
    waiveForWirelessDiy &&
    (effectiveTech.toUpperCase() === "WIRELESS" || effectiveTech.toUpperCase() === "WIFI") &&
    ((selection as any).installation_preference === "diy" ||
      lineItems.some((i) => i.product_id === "PRO_INSTALL_DIY"));
  const shouldApplySmallOrderSurcharge =
    !isIndustrial &&
    surchargeEnabled &&
    !isPureWirelessDiy &&
    minFreeThreshold > 0 &&
    baseSmallOrderFee > 0 &&
    preSurchargeTotal > 0 &&
    preSurchargeTotal < minFreeThreshold &&
    !stillHasVisitCharge &&
    effectiveTravelFee === 0;

  if (shouldApplySmallOrderSurcharge) {
    const shortfall = Math.max(0, minFreeThreshold - preSurchargeTotal);
    const smallOrderFee = capAtShortfall ? Math.min(baseSmallOrderFee, shortfall) : baseSmallOrderFee;
    if (smallOrderFee > 0) {
      const travelPayoutPct = settings.travel_fee_payout_percent ?? 85;
      const surchargeCost = Math.round(smallOrderFee * (travelPayoutPct / 100));
      const isCapped = capAtShortfall && smallOrderFee < baseSmallOrderFee;
      lineItems.push({
        product_id: "small_order_surcharge",
        display_name: isCapped
          ? `Small-Order Visit & Dispatch Surcharge (Capped to ₹${minFreeThreshold.toLocaleString("en-IN")} threshold)`
          : `Small-Order Visit & Dispatch Surcharge (Orders below ₹${minFreeThreshold.toLocaleString("en-IN")})`,
        brand: "",
        category: "service",
        qty: 1,
        unit_price: smallOrderFee,
        line_total: smallOrderFee,
        base_cost_at_quote: surchargeCost,
      });
      baseHardwareCost += smallOrderFee;
      totalPurchaseCost += surchargeCost;
    }
  }

  // 5. Final Financial Aggregation & Reverse-GST Decomposition (18% GST-inclusive)
  const grossSubtotal = roundCurrency(baseHardwareCost + addonsTotal);
  
  // Apply Referral Discounts BEFORE reverse-GST decomposition (clamp negative / >100% inputs)
  const safeRefPct = Math.max(0, Math.min(100, Number.isFinite(Number(referralDiscountPercent)) ? Number(referralDiscountPercent) : 0));
  const safeRefFlat = Math.max(0, Number.isFinite(Number(referralDiscountFlat)) ? Number(referralDiscountFlat) : 0);
  const referralDiscount = Math.round(grossSubtotal * (safeRefPct / 100)) + safeRefFlat;
  const payableAfterDiscount = Math.max(0, roundCurrency(grossSubtotal - referralDiscount));
  
  const {
    gstRate,
    taxableAmount: netTaxableAmount,
    gstAmount,
    grossAmount: totalPayable
  } = reverseInclusiveGst(payableAfterDiscount, settings.gst_rate);

  // 6. Margin Analysis (Audit — both customer totalPayable & distributor purchase cost are GST-paid)
  const grossProfitValue = roundCurrency(totalPayable - totalPurchaseCost);
  const grossProfitPercent = totalPayable > 0 ? (grossProfitValue / totalPayable) * 100 : 0;

  if (grossProfitValue < 0) {
    marginWarnings.push(`CRITICAL LOSS ALERT: Quote is ₹${Math.abs(Math.round(grossProfitValue)).toLocaleString("en-IN")} BELOW purchase cost (${grossProfitPercent.toFixed(1)}%). Approval required.`);
  } else if (settings.minimum_margin_threshold && grossProfitPercent < settings.minimum_margin_threshold) {
    marginWarnings.push(`Low Margin Alert: ${grossProfitPercent.toFixed(1)}% (Threshold: ${settings.minimum_margin_threshold}%)`);
  }

  const normalizeTechToken = (raw?: string | null): string => {
    const t = String(raw || "").trim().toUpperCase();
    if (!t) return "";
    if (t === "WIFI" || t === "WI-FI" || t === "WIRELESS" || t === "4G" || t === "SOLAR") return "WIRELESS";
    if (t === "IP" || t === "NETWORK" || t === "POE") return "IP";
    if (t === "HD" || t === "ANALOG" || t === "COAX") return "HD";
    return t;
  };
  const distinctMixedTechs = new Set<string>();
  const normalizedEffective = normalizeTechToken(effectiveTech);
  for (const req of selection.mixed_camera_requirements || []) {
    if (Number(req?.count ?? 0) <= 0) continue;
    let t = normalizeTechToken(req.technology);
    if (!t) {
      const typeStr = String(req.type || "").toLowerCase();
      t = (typeStr.includes("wifi") || typeStr.includes("wi-fi") || typeStr.includes("wireless") || typeStr.includes("4g") || typeStr.includes("solar"))
        ? "WIRELESS"
        : normalizedEffective;
    }
    if (t) distinctMixedTechs.add(t);
  }
  const hasMultipleTechs = distinctMixedTechs.size > 1;
  if (hasMultipleTechs) {
    marginWarnings.push(`Warning: Mixed technology configurations (e.g. IP and HD) may require multiple recorders, which is not currently supported in auto-quoting.`);
  }

  // 7. Validation for Missing Hardware & Inactive Products
  // Per BUSINESS_RULES.md: If is_active = true, it is quotation eligible on-demand via vendors.
  let error = false;
  let errorMessage = undefined;

  const unavailableItems = [
    ...lineItems.filter(item => {
      const p = products.find(prod => prod.id === item.product_id) || addons.find(a => a.id === item.product_id);
      return p && p.is_active === false;
    }),
    ...quoteAddons.filter(item => {
      const a = addons.find(addon => addon.id === item.addon_id);
      return a && (a as any).is_active === false;
    }).map(i => ({ display_name: i.display_name }))
  ];

  if (unavailableItems.length > 0) {
    error = true;
    errorMessage = `One or more selected items are currently inactive in catalog: ${unavailableItems.map(i => i.display_name).join(', ')}`;
  } else if (!isIndustrial && selection.camera_count > 0) {
    const hasCamera = lineItems.some(item => products.some(p => p.id === item.product_id && (p.category === "cctv_camera" || (p.category as any) === "camera")));
    if (!hasCamera) {
      error = true;
      errorMessage = "Missing required camera hardware in catalog.";
    } else {
      // In hybrid setups, recorder and central SMPS only serve wired cameras!
      const requiredWiredCount = (() => {
        if (effectiveTech.toUpperCase() === "WIRELESS" || effectiveTech.toUpperCase() === "WIFI") return 0;
        if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
          return selection.mixed_camera_requirements
            .filter(req => {
              const t = String(req.technology || effectiveTech).toLowerCase();
              const type = String(req.type || "").toLowerCase();
              return t !== "wireless" && t !== "wifi" && !type.includes("wi-fi") && !type.includes("wifi") && !type.includes("4g");
            })
            .reduce((sum, req) => sum + (Number(req.count) || 0), 0);
        }
        if (Number(selection.wifi_camera_count || 0) > 0) {
          return Math.max(0, selection.camera_count - Number(selection.wifi_camera_count || 0));
        }
        return selection.camera_count;
      })();

      // Validate recorder capacity
      const existingCh = Number(selection.existing_recorder_channels || (selection as any).existing_channels) || 0;
      const existingWork = Number(selection.existing_working_cameras || (selection as any).working_cameras) || 0;
      const isExistingRecorderSufficient = existingCh > 0 && (requiredWiredCount + existingWork) <= existingCh && selection.force_new_recorder !== true;

      const recorderItem = lineItems.find(item => products.some(p => p.id === item.product_id && p.category === "recorder"));
      if (!recorderItem && effectiveTech.toUpperCase() !== "WIRELESS" && requiredWiredCount > 0 && !isExistingRecorderSufficient) {
        error = true;
        const reqResUpper = String(selection.resolution_preference || "").toUpperCase();
        errorMessage =
          effectiveTech.toUpperCase() === "HD" && (reqResUpper.includes("8MP") || reqResUpper.includes("4K"))
            ? "8MP / 4K resolution is not supported by active HD Analog DVRs in stock (max 5MP). Please switch to Digital IP (PoE NVR) for 8MP/4K cameras or select 2MP / 5MP for HD Analog."
            : "Missing required recorder hardware in catalog.";
      } else if (recorderItem) {
        const rec = products.find(p => p.id === recorderItem.product_id);
        if (rec && (rec.channels || rec.max_cameras || 0) < requiredWiredCount) {
          error = true;
          errorMessage = `Selected recorder supports up to ${rec.channels || rec.max_cameras} cameras, but ${requiredWiredCount} wired cameras are required.`;
        }
      }
      
      // Validate power supply capacity
      const powerItem = lineItems.find(item => [...products, ...addons].some(p => p.id === item.product_id && (p.category === "power_device" || p.category === "power")));
      if (powerItem) {
        const pwr = [...products, ...addons].find(p => p.id === powerItem.product_id);
        // Only validate if max_cameras is explicitly defined on the product
        if (pwr && pwr.max_cameras != null && (pwr.max_cameras * (powerItem.qty || 1)) < requiredWiredCount) {
          error = true;
          errorMessage = `Selected power supply supports up to ${pwr.max_cameras * (powerItem.qty || 1)} cameras, but ${requiredWiredCount} wired cameras are required.`;
        }
      }
    }
  }

  const pricingResult: PricingResult = {
    plan_type: selection.plan_type,
    technology: effectiveTech,
    items: lineItems,
    addons: quoteAddons,
    base_hardware_cost: Math.round(baseHardwareCost - actualLaborCost - actualCablingCost),
    cabling_cost: actualCablingCost,
    labor_cost: actualLaborCost,
    addons_total: roundCurrency(addonsTotal),
    gross_subtotal: grossSubtotal,
    referral_discount: referralDiscount,
    net_taxable_amount: netTaxableAmount,
    gst_rate: gstRate,
    gst_amount: gstAmount,
    total_payable: totalPayable,
    requiresIndustrialQuote: isIndustrial,
    total_purchase_cost: Math.round(totalPurchaseCost),
    gross_profit_value: grossProfitValue,
    gross_profit_percent: Number(grossProfitPercent.toFixed(2)),
    margin_warnings: marginWarnings,
    storage_overflow: storageOverflowFlag,
    storage_overflow_info: storageOverflowData,
    error,
    error_message: errorMessage
  };

  // Attach multi-tier profit and margin breakup (with/without services & category intelligence)
  pricingResult.margin_breakup = calculateQuotationProfitBreakup(pricingResult, settings);

  return pricingResult;
}

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * MODULAR SUB-CALCULATORS
 * ──────────────────────────────────────────────────────────────────────────────
 */

function calculateHardware(
  selection: ConfiguratorSelection, 
  products: Product[] = [], 
  addons: Addon[] = [],
  settings: AppSettings,
  tech: string
) {
  const items: QuoteLineItem[] = [];
  let totalRetail = 0;
  let totalCost = 0;

  // 1. Camera Selection
  // Synthesize mixed_camera_requirements from indoor/outdoor counts if present and no explicit camera chosen
  let mixedReqs = selection.mixed_camera_requirements;
  if (!mixedReqs && !selection.selected_camera_id && (selection.indoor_camera_count !== undefined || selection.outdoor_camera_count !== undefined || selection.wifi_camera_count !== undefined || selection.wifi_indoor_ptz_count !== undefined)) {
    const indoor = Number(selection.indoor_camera_count) || 0;
    const outdoor = Number(selection.outdoor_camera_count) || 0;
    const inPtz = Number(selection.wifi_indoor_ptz_count) || 0;
    const inFixed = Number(selection.wifi_indoor_fixed_count) || 0;
    const outBullet = Number(selection.wifi_outdoor_bullet_count) || 0;
    const outPtz = Number(selection.wifi_outdoor_ptz_count) || 0;
    const sim4g = Number(selection.wifi_4g_count) || 0;
    const hasDistinctVariants = (inPtz + inFixed + outBullet + outPtz + sim4g) > 0;
    const wifi = hasDistinctVariants ? (inPtz + inFixed + outBullet + outPtz + sim4g) : (Number(selection.wifi_camera_count) || 0);
    const isWirelessMode = String(tech || "").toUpperCase() === "WIRELESS" || String(tech || "").toUpperCase() === "WIFI";

    if (hasDistinctVariants) {
      mixedReqs = [];
      if (!isWirelessMode) {
        if (outdoor > 0) mixedReqs.push({ type: "Outdoor Bullet Camera", count: outdoor, features: ["bullet"] });
        if (indoor > 0) mixedReqs.push({ type: "Indoor Dome Camera", count: indoor, features: ["dome"] });
      }
      if (inPtz > 0) mixedReqs.push({ type: "Indoor 360° Pan-Tilt Camera (Wi-Fi)", count: inPtz, features: ["indoor", "dome", "ptz", "wifi", "2-way"], technology: "Wireless" as any });
      if (inFixed > 0) mixedReqs.push({ type: "Indoor Fixed Dome Camera (Wi-Fi)", count: inFixed, features: ["indoor", "dome", "wifi", "2-way"], technology: "Wireless" as any });
      if (outBullet > 0) mixedReqs.push({ type: "Outdoor Weatherproof Bullet Camera (Wi-Fi)", count: outBullet, features: ["outdoor", "bullet", "wifi"], technology: "Wireless" as any });
      if (outPtz > 0) mixedReqs.push({ type: "Outdoor 360° Pan-Tilt PTZ Camera (Wi-Fi)", count: outPtz, features: ["outdoor", "ptz", "wifi"], technology: "Wireless" as any });
      if (sim4g > 0) mixedReqs.push({ type: "4G SIM / Solar Standalone Camera", count: sim4g, features: ["outdoor", "4g", "sim", "ptz"], technology: "Wireless" as any });
      if (mixedReqs.length === 0) mixedReqs = undefined;
    } else

    if (isWirelessMode) {
      const isIndependent4G = selection.broadband_status === "independent_4g";
      if (isIndependent4G) {
        if (outdoor > 0 && indoor > 0) {
          mixedReqs = [
            { type: "Outdoor 4G SIM Camera", count: outdoor, features: ["outdoor", "4g", "sim"], technology: "Wireless" as any },
            { type: "Indoor 4G SIM Camera", count: indoor, features: ["indoor", "4g", "sim"], technology: "Wireless" as any }
          ];
        } else if (outdoor > 0) {
          mixedReqs = [
            { type: "Outdoor 4G SIM Camera", count: outdoor, features: ["outdoor", "4g", "sim"], technology: "Wireless" as any }
          ];
        } else if (indoor > 0) {
          mixedReqs = [
            { type: "Indoor 4G SIM Camera", count: indoor, features: ["indoor", "4g", "sim"], technology: "Wireless" as any }
          ];
        }
      } else {
        if (outdoor > 0 && indoor > 0) {
          mixedReqs = [
            { type: "Outdoor Wi-Fi Camera", count: outdoor, features: ["bullet", "wireless", "wifi"] },
            { type: "Indoor Wi-Fi Camera", count: indoor, features: ["dome", "wireless", "wifi", "ptz"] }
          ];
        } else if (outdoor > 0) {
          mixedReqs = [
            { type: "Outdoor Wi-Fi Camera", count: outdoor, features: ["bullet", "wireless", "wifi"] }
          ];
        } else if (indoor > 0) {
          mixedReqs = [
            { type: "Indoor Wi-Fi Camera", count: indoor, features: ["dome", "wireless", "wifi", "ptz"] }
          ];
        }
      }
    } else {
      mixedReqs = [];
      if (outdoor > 0) {
        mixedReqs.push({ type: "Outdoor Bullet Camera", count: outdoor, features: ["bullet"] });
      }
      if (indoor > 0) {
        mixedReqs.push({ type: "Indoor Dome Camera", count: indoor, features: ["dome"] });
      }
      if (wifi > 0) {
        mixedReqs.push({ type: "Smart Wi-Fi Camera", count: wifi, features: ["wifi", "ptz"], technology: "Wireless" as any });
      }
      if (mixedReqs.length === 0) {
        mixedReqs = undefined;
      }
    }
  }

  if (mixedReqs && mixedReqs.length > 0) {
    for (const req of mixedReqs) {
      const proxySelection = { ...selection };
      (proxySelection as any).type = req.type;
      proxySelection.camera_count = req.count;
      if (req.resolution) proxySelection.resolution_preference = req.resolution;
      
      // Inject specific camera override for this bucket, and clear the global one
      // so it doesn't accidentally override mixed buckets.
      if (selection.selected_mixed_camera_ids && selection.selected_mixed_camera_ids[req.type]) {
        proxySelection.selected_camera_id = selection.selected_mixed_camera_ids[req.type];
      } else {
        proxySelection.selected_camera_id = undefined;
      }
      
      // If req explicitly defines features, honor the per-bucket features; otherwise fallback to global requested_features
      const extraFeatures = (req.features && req.features.length > 0)
        ? [...req.features]
        : (proxySelection.requested_features 
            ? proxySelection.requested_features.filter(f => {
                const fl = f.toLowerCase();
                return fl !== "bullet" && fl !== "dome" && fl !== "outdoor" && fl !== "indoor";
              })
            : []);
      
      const typeLower = req.type.toLowerCase();
      if (typeLower.includes("ptz")) extraFeatures.push("ptz");
      else if (typeLower.includes("pt") || typeLower.includes("pan tilt") || typeLower.includes("pan-tilt")) extraFeatures.push("pt");
      if (typeLower.includes("multi-lens") || typeLower.includes("multi lens") || typeLower.includes("dual-lens") || typeLower.includes("dual lens") || typeLower.includes("triple") || typeLower.includes("quad")) extraFeatures.push("multi_lens");
      if (typeLower.includes("solar")) extraFeatures.push("solar");
      if (typeLower.includes("4g")) extraFeatures.push("4g");
      if (typeLower.includes("speaker") || typeLower.includes("2-way") || typeLower.includes("two-way")) extraFeatures.push("2-way");
        else if (typeLower.includes("audio") || typeLower.includes("mic")) extraFeatures.push("audio");
      if (typeLower.includes("color")) extraFeatures.push("color");
      if (typeLower.includes("indoor") || typeLower.includes("dome")) extraFeatures.push("dome", "indoor");
      if (typeLower.includes("outdoor") || typeLower.includes("bullet")) extraFeatures.push("bullet", "outdoor");
      if (typeLower.includes("wi-fi") || typeLower.includes("wifi")) extraFeatures.push("wifi");
      
      proxySelection.requested_features = extraFeatures;
      
      const proxyTech = req.technology || tech;

      const camera = resolveCamera(proxySelection, products, addons, settings, proxyTech);
      if (camera) {
        const qty = req.count;
        const unitPrice = resolveUnitPrice(camera, qty);
        const lineTotal = unitPrice * qty;
        let featureLabel = "";
        if (req.features && req.features.length > 0) {
          const names = req.features
            .map(f => String(f || "").trim())
            .filter(f => {
              const norm = f.toLowerCase().replace(/^-+/, "").trim();
              return norm && norm !== "bullet" && norm !== "dome" && norm !== "outdoor" && norm !== "indoor";
            })
            .map(f => {
              const norm = f.toLowerCase();
              if (norm === "color") return "Color Night Vision";
              if (norm === "audio" || norm === "mic") return "Audio/Mic";
              if (norm === "2-way" || norm === "two-way") return "2-Way Audio";
              if (norm === "ptz") return "PTZ";
              if (norm === "solar") return "Solar";
              if (norm === "4g") return "4G";
              if (norm === "wifi" || norm === "wi-fi") return "Wi-Fi";
              return f;
            });
          if (names.length > 0) featureLabel = ` (${names.join(", ")})`;
        }

        items.push({
          product_id: camera.id!,
          display_name: `${req.type}: ${camera.display_name}${featureLabel}`,
          brand: camera.brand,
          category: "camera",
          qty,
          unit_price: unitPrice,
          line_total: lineTotal,
          ...(camera.base_cost !== undefined && camera.base_cost !== null ? { base_cost_at_quote: Number(camera.base_cost) } : {})
        });
        totalRetail += lineTotal;
        totalCost += (camera.base_cost || 0) * qty;
      }
    }
  } else {
    // Standard single camera logic
    const camera = resolveCamera(selection, products, addons, settings, tech);
    if (camera) {
      const qty = selection.camera_count;
      const unitPrice = resolveUnitPrice(camera, qty);
      const lineTotal = unitPrice * qty;
      items.push({
        product_id: camera.id!,
        display_name: camera.display_name,
        brand: camera.brand,
        category: "camera",
        qty,
        unit_price: unitPrice,
        line_total: lineTotal,
        ...(camera.base_cost !== undefined && camera.base_cost !== null ? { base_cost_at_quote: Number(camera.base_cost) } : {})
      });
      totalRetail += lineTotal;
      totalCost += (camera.base_cost || 0) * qty;
    }
  }

  // 2. Recorder Selection
  let requiredMaxMP = 2;
  if (mixedReqs && mixedReqs.length > 0) {
    const mpList = mixedReqs.map(r => parseResolutionMP(r.resolution || selection.resolution_preference));
    requiredMaxMP = Math.max(...mpList, 2);
  } else {
    const cameraItems = items.filter(i => {
      const p = products.find(prod => prod.id === i.product_id);
      return p?.category === "cctv_camera" || (p?.category as any) === "camera" || i.display_name?.toLowerCase().includes("camera");
    });
    if (cameraItems.length > 0) {
      const mpList = cameraItems.map(c => parseResolutionMP(c.display_name));
      requiredMaxMP = Math.max(...mpList, 2);
    } else if (selection.resolution_preference) {
      requiredMaxMP = parseResolutionMP(selection.resolution_preference);
    }
  }

  const totalHardwareCameraCount = mixedReqs && mixedReqs.length > 0
    ? mixedReqs.reduce((sum, r) => sum + (Number(r.count) || 0), 0)
    : (Number(selection.camera_count) || 1);

  const isWirelessTech = String(tech || "").toUpperCase() === "WIRELESS" || String(tech || "").toUpperCase() === "WIFI";
  let wiredCameraCount = totalHardwareCameraCount;
  let wifiCameraCount = 0;

  if (isWirelessTech) {
    wiredCameraCount = 0;
    wifiCameraCount = totalHardwareCameraCount;
  } else if (selection.wifi_camera_count && Number(selection.wifi_camera_count) > 0) {
    wifiCameraCount = Number(selection.wifi_camera_count);
    wiredCameraCount = Math.max(0, totalHardwareCameraCount - wifiCameraCount);
  } else if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
    wiredCameraCount = selection.mixed_camera_requirements
      .filter(req => {
        const t = req.type.toLowerCase();
        return !t.includes("solar") && !t.includes("4g") && !t.includes("wifi") && !t.includes("wireless");
      })
      .reduce((sum, req) => sum + Number(req.count), 0);
    wifiCameraCount = Math.max(0, totalHardwareCameraCount - wiredCameraCount);
  }

  // ── Hardware Topology Guardrail (Rule 14) ──────────────────────
  // Derive effective wired technology strictly from resolved wired camera hardware
  const resolvedWiredCamProds = items
    .filter(i => i.category === "camera" && !i.display_name.toLowerCase().includes("wi-fi") && !i.display_name.toLowerCase().includes("wifi") && !i.display_name.toLowerCase().includes("4g"))
    .map(i => products.find(prod => prod.id === i.product_id))
    .filter(Boolean) as Product[];

  let effectiveWiredTech = tech;
  if (resolvedWiredCamProds.length > 0) {
    const allAreHd = resolvedWiredCamProds.every(p => {
      const pTech = (p.technology || "").toUpperCase();
      const pTechs = (p.technologies || []).map((t: string) => t.toUpperCase());
      return pTech === "HD" || pTechs.includes("HD");
    });
    const allAreIp = resolvedWiredCamProds.every(p => {
      const pTech = (p.technology || "").toUpperCase();
      const pTechs = (p.technologies || []).map((t: string) => t.toUpperCase());
      return pTech === "IP" || pTechs.includes("IP");
    });

    if (allAreHd && !allAreIp) {
      effectiveWiredTech = "HD";
    } else if (allAreIp && !allAreHd) {
      effectiveWiredTech = "IP";
    }
  }

  // 2. Recorder Selection (sized for wired cameras - DVR for HD, NVR for IP)
  let recorder: Product | undefined = undefined;
  const existingCh = Number(selection.existing_recorder_channels || (selection as any).existing_channels) || 0;
  const existingWork = Number(selection.existing_working_cameras || (selection as any).working_cameras) || 0;
  const totalCombinedWired = wiredCameraCount + existingWork;
  const isExistingRecorderSufficient = existingCh > 0 && totalCombinedWired <= existingCh && selection.force_new_recorder !== true;

  if (wiredCameraCount > 0 && !isExistingRecorderSufficient) {
    let requiredRecorderChannels = wiredCameraCount;
    if (existingCh > 0) {
      if ((selection as any).recorder_mode !== "single") {
        // Default to dual recorder combo for lowest customer price
        const sparePorts = Math.max(0, existingCh - existingWork);
        requiredRecorderChannels = Math.max(1, wiredCameraCount - sparePorts);
      } else {
        requiredRecorderChannels = totalCombinedWired;
      }
      if ((selection as any).custom_recorder_channels) {
        const customCh = Number((selection as any).custom_recorder_channels);
        if (customCh >= requiredRecorderChannels) {
          requiredRecorderChannels = customCh;
        }
      }
    }

    const recorderSelection = {
      ...selection,
      camera_count: requiredRecorderChannels,
      resolution_preference: `${requiredMaxMP}MP`
    };
    recorder = resolveRecorder(recorderSelection, products, effectiveWiredTech, requiredMaxMP);
    if (recorder) {
      items.push({
        product_id: recorder.id!,
        display_name: recorder.display_name,
        brand: recorder.brand,
        category: "recorder",
        qty: 1,
        unit_price: recorder.unit_price,
        line_total: recorder.unit_price,
        ...(recorder.base_cost !== undefined && recorder.base_cost !== null ? { base_cost_at_quote: Number(recorder.base_cost) } : {})
      });
      totalRetail += recorder.unit_price;
      totalCost += (recorder.base_cost || 0);
    }
  }

  // 3. Storage (HDD / SD Card)
  const retainStorage = Boolean(selection.retain_existing_storage ?? (selection as any).retain_storage ?? false);
  const isExplicitZeroStorage =
    (selection as any).storage_days === 0 ||
    (selection as any).recording_days === 0 ||
    String(selection.recording_mode || "").toLowerCase() === "live_only";
  const hybridStorageMode = String((selection as any).hybrid_storage_mode || "both").toLowerCase();
  const skipWiredHdd = retainStorage || isExplicitZeroStorage || hybridStorageMode === "wireless_only" || hybridStorageMode === "none";
  const skipWirelessSd = isExplicitZeroStorage || hybridStorageMode === "wired_only" || hybridStorageMode === "none";

  const hddSelection = {
    ...selection,
    camera_count: isWirelessTech ? totalHardwareCameraCount : (existingCh > 0 ? totalCombinedWired : wiredCameraCount)
  };
  const primaryCamera = products.find(prod => items.some(i => i.product_id === prod.id && (prod.category === "cctv_camera" || (prod.category as any) === "camera")));
  const hdd = !skipWiredHdd ? resolveHDD(hddSelection, [...products, ...addons] as any[], tech, recorder, primaryCamera, settings) : undefined;
  if (hdd) {
    const unitPrice = hdd.unit_price || hdd.price || 0;
    
    // WiFi / Wireless cameras use 1 SD Card per camera. HDDs are shared (qty 1).
    const nameStr = (hdd.display_name || "").toLowerCase();
    const isSdCard = (hdd as any).storage_type === "Micro SD" || nameStr.includes("sd card") || nameStr.includes("micro sd") || nameStr.includes("microsd") || nameStr.includes("memory card");
    const qty = isSdCard ? (isWirelessTech ? totalHardwareCameraCount : wiredCameraCount) : 1;

    items.push({
      product_id: hdd.id!,
      display_name: isSdCard ? `${hdd.display_name} (1 per camera)` : hdd.display_name,
      brand: hdd.brand,
      category: "storage",
      qty: qty,
      unit_price: unitPrice,
      line_total: unitPrice * qty,
      ...(hdd.base_cost !== undefined && hdd.base_cost !== null ? { base_cost_at_quote: Number(hdd.base_cost) } : {}),
      approx_days: (hdd as any).approx_days,
      is_refurbished: (hdd as any).is_refurbished,
      warranty_months: (hdd as any).warranty_months
    } as any);
    totalRetail += unitPrice * qty;
    totalCost += (hdd.base_cost || 0) * qty;
  }

  // Hybrid setup: If wired system has additional Wi-Fi cameras, add MicroSD card for each Wi-Fi camera (unless wired_only / none)
  if (!isWirelessTech && wifiCameraCount > 0 && !skipWirelessSd) {
    const sdSelection = {
      ...selection,
      camera_count: wifiCameraCount,
      technology_preference: "Wireless",
      ...(hybridStorageMode === "wireless_only" && !selection.recording_days ? { recording_days: 7 } : {}),
    };
    const wifiCamera = products.find(p => p.category === "cctv_camera" && (p.technologies?.includes("Wireless") || p.has_wifi || p.has_4g));
    const sdCard = resolveHDD(sdSelection, [...products, ...addons] as any[], "Wireless", undefined, wifiCamera || primaryCamera, settings);
    if (sdCard) {
      const unitPrice = sdCard.unit_price || (sdCard as any).price || 0;
      items.push({
        product_id: sdCard.id!,
        display_name: `${sdCard.display_name} (For Wi-Fi Cameras, 1 per camera)`,
        brand: sdCard.brand,
        category: "storage",
        qty: wifiCameraCount,
        unit_price: unitPrice,
        line_total: unitPrice * wifiCameraCount,
        ...(sdCard.base_cost !== undefined && sdCard.base_cost !== null ? { base_cost_at_quote: Number(sdCard.base_cost) } : {})
      });
      totalRetail += unitPrice * wifiCameraCount;
      totalCost += (sdCard.base_cost || 0) * wifiCameraCount;
    }
  }

  // 4. Transmission (PoE/PSU)
  const transmissionSelection = {
    ...selection,
    camera_count: wiredCameraCount
  };
  const transmission = resolveTransmission(transmissionSelection, [...products, ...addons] as any[], effectiveWiredTech);
  if (transmission) {

    if (wiredCameraCount > 0) {
      const qty = Math.ceil(wiredCameraCount / (transmission.max_cameras || 4));
      const unitPrice = transmission.unit_price || transmission.price || 0;
      items.push({
        product_id: transmission.id!,
        display_name: transmission.display_name,
        category: "power",
        qty,
        unit_price: unitPrice,
        line_total: unitPrice * qty,
        ...(transmission.base_cost !== undefined && transmission.base_cost !== null ? { base_cost_at_quote: Number(transmission.base_cost) } : {})
      });
      totalRetail += unitPrice * qty;
      totalCost += (transmission.base_cost || 0) * qty;
        if (tech === "IP" && qty >= 3) {
           // Look for a real Gigabit Switch in the catalog rather than using a fake system ID
           const coreSwitch = [...products, ...addons].find(p => {
               const name = (p.display_name || p.technical_name || "").toLowerCase();
               return (name.includes("gigabit") || name.includes("desktop switch") || name.includes("core hub")) && !name.includes("poe");
           });
           
           if (coreSwitch) {
               const coreUnitPrice = coreSwitch.unit_price || coreSwitch.price || 800;
               items.push({
                 product_id: coreSwitch.id!,
                 display_name: coreSwitch.display_name,
                 category: "accessory",
                 qty: 1,
                 unit_price: coreUnitPrice,
                 line_total: coreUnitPrice,
                 ...(coreSwitch.base_cost !== undefined && coreSwitch.base_cost !== null ? { base_cost_at_quote: Number(coreSwitch.base_cost) } : {})
               });
               totalRetail += coreUnitPrice;
               totalCost += (coreSwitch.base_cost || 0);
           }
        }
      }
  }
  // Surface storage overflow info for auto-lead capture
  const storageOverflow = hdd && (hdd as any).storage_overflow ? true : false;
  const storageOverflowInfo = hdd && (hdd as any).storage_overflow_info || undefined;

  return { items, totalRetail, totalCost, storageOverflow, storageOverflowInfo };
}

function calculateLabor(
  selection: ConfiguratorSelection,
  settings: AppSettings,
  tech: string,
  locationMultiplier = 1.0
) {
  const items: QuoteLineItem[] = [];
  let totalRetail = 0;
  let totalCost = 0;

  const laborPct = Number(settings.labor_cost_margin_percent ?? 0);
  const pctOr = (retail: number, fallback: number) =>
    laborPct > 0 ? Math.round(retail * (laborPct / 100)) : fallback;

  const upperTech = String(tech || "").toUpperCase();
  if (upperTech === "WIFI" || upperTech === "WIRELESS") {
    let wifiQty = 0;
    if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
      wifiQty = selection.mixed_camera_requirements.reduce((sum, req) => sum + (Number(req.count) || 0), 0);
    } else if (selection.indoor_camera_count !== undefined || selection.outdoor_camera_count !== undefined) {
      wifiQty = (Number(selection.indoor_camera_count) || 0) + (Number(selection.outdoor_camera_count) || 0);
    }
    if (wifiQty <= 0) {
      wifiQty = Number(selection.camera_count) || 0;
    }
    const installPref = (selection as any).installation_preference || "pro";
    if (installPref === "diy" || wifiQty <= 0) {
      return { items, totalRetail: 0, totalCost: 0 };
    }
    const wirelessRate = settings.labor_wireless_pro_per_camera ?? 349;
    const unitRate = Math.round(wirelessRate * locationMultiplier);
    const unitCost = settings.cost_labor_wireless_per_camera ?? pctOr(unitRate, 200);
    const lineTotal = unitRate * wifiQty;
    items.push({
      product_id: "labor_wireless_pro_fitting",
      display_name: "Wireless Camera Wall Mounting, Power Concealment & App Setup",
      category: "service",
      qty: wifiQty,
      unit_price: unitRate,
      line_total: lineTotal,
      base_cost_at_quote: unitCost,
    });
    return { items, totalRetail: lineTotal, totalCost: unitCost * wifiQty };
  }

  // Only charge labor for wired cameras - wireless cameras handled above
  let qty = Number(selection.camera_count) || 0;
  let hybridWifiQty = 0;
  if (selection.wifi_camera_count && Number(selection.wifi_camera_count) > 0) {
    hybridWifiQty = Number(selection.wifi_camera_count);
    qty = Math.max(0, qty - hybridWifiQty);
  }
  if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
    qty = selection.mixed_camera_requirements
      .filter(req => {
        const t = req.type.toLowerCase();
        return !t.includes("solar") && !t.includes("4g") && !t.includes("wifi") && !t.includes("wireless");
      })
      .reduce((sum, req) => sum + Number(req.count), 0);
    const mixedWifi = selection.mixed_camera_requirements
      .filter(req => {
        const t = req.type.toLowerCase();
        return t.includes("solar") || t.includes("4g") || t.includes("wifi") || t.includes("wireless");
      })
      .reduce((sum, req) => sum + Number(req.count), 0);
    if (mixedWifi > 0) hybridWifiQty = mixedWifi;
  } else if (selection.indoor_camera_count !== undefined || selection.outdoor_camera_count !== undefined) {
    qty = (Number(selection.indoor_camera_count) || 0) + (Number(selection.outdoor_camera_count) || 0);
  }
  if (qty <= 0 && hybridWifiQty <= 0) return { items, totalRetail: 0, totalCost: 0 };

  const isCablingDone = Boolean(selection.cabling_done);

  if (isCablingDone) {
    // ── Scenario: Site does NOT require cabling (Customer existing cabling / fitting only) ──
    const smallJobThreshold = settings.labor_no_cabling_small_job_threshold ?? 2;
    const smallJobFlatRate = settings.labor_no_cabling_small_job_rate ?? 500;
    const visitCharge = settings.labor_no_cabling_visit_charge ?? 500;
    const hdFittingRate = settings.labor_hd_fitting_only ?? 200;
    const ipFittingRate = settings.labor_ip_fitting_only ?? 300;

    if (qty <= smallJobThreshold) {
      // Small job rule: flat rate per camera (e.g. 1 cam = ₹500, 2 cams = ₹1,000)
      const unitRate = Math.round(smallJobFlatRate * locationMultiplier);
      const unitCost = settings.cost_labor_small_job_rate ?? pctOr(unitRate, 350);
      const lineTotal = unitRate * qty;
      items.push({
        product_id: "labor_small_job_minimum",
        display_name: `Camera Installation & Setup (Small Job Flat Rate: ₹${unitRate}/cam)${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
        category: "service",
        qty,
        unit_price: unitRate,
        line_total: lineTotal,
        base_cost_at_quote: unitCost,
      });
      totalRetail += lineTotal;
      totalCost += unitCost * qty;
    } else {
      // Standard installation (> 2 cameras):
      // HD: ₹200/cam, IP: ₹300/cam, plus ₹500 site visit charge
      const basePerCamRate = (tech === "IP" ? ipFittingRate : hdFittingRate);
      const unitRate = Math.round(basePerCamRate * locationMultiplier);
      const unitCost = tech === "IP"
        ? (settings.cost_labor_ip_fitting_only ?? pctOr(unitRate, 180))
        : (settings.cost_labor_hd_fitting_only ?? pctOr(unitRate, 120));
      const lineTotal = unitRate * qty;
      items.push({
        product_id: "labor_fitting_only",
        display_name: `${tech} Camera Mounting & Termination (Existing Cabling)${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
        category: "service",
        qty,
        unit_price: unitRate,
        line_total: lineTotal,
        base_cost_at_quote: unitCost,
      });
      totalRetail += lineTotal;
      totalCost += unitCost * qty;

      const effectiveVisit = Math.round(visitCharge * locationMultiplier);
      if (effectiveVisit > 0) {
        const visitCost = settings.cost_labor_visit_charge ?? pctOr(effectiveVisit, 300);
        items.push({
          product_id: "labor_visit_charge",
          display_name: `Technician Site Visit & Mobilization Fee${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
          category: "service",
          qty: 1,
          unit_price: effectiveVisit,
          line_total: effectiveVisit,
          base_cost_at_quote: visitCost,
        });
        totalRetail += effectiveVisit;
        totalCost += visitCost;
      }
    }

    return { items, totalRetail, totalCost };
  }

  // ── Scenario: Site REQUIRES cabling (Full Installation & Cabling or Mixed) ──
  const rawCablingNeeded = (selection as any).cabling_needed_cameras;
  const isMixed = typeof rawCablingNeeded === "number" && rawCablingNeeded > 0 && rawCablingNeeded < qty;
  const cablingQty = isMixed ? rawCablingNeeded : qty;
  const fittingOnlyQty = isMixed ? (qty - cablingQty) : 0;

  const defaultRate = tech === "IP" ? 500 : 400;
  const baseRate = tech === "IP" 
    ? (settings.labor_ip_per_camera ?? defaultRate) 
    : (settings.labor_hd_per_camera ?? settings.labor_full_installation_rate ?? defaultRate);
  const rate = Math.round(baseRate * locationMultiplier);
  const installUnitCost = tech === "IP"
    ? (settings.cost_labor_ip_per_camera ?? pctOr(rate, 300))
    : (settings.cost_labor_hd_per_camera ?? pctOr(rate, 250));
  const lineTotal = rate * cablingQty;

  items.push({
    product_id: "labor_install",
    display_name: isMixed
      ? `Standard ${tech} Cabling & Installation (${cablingQty} camera spot${cablingQty > 1 ? "s" : ""})${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`
      : `Standard ${tech} Installation & Termination${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
    category: "service",
    qty: cablingQty,
    unit_price: rate,
    line_total: lineTotal,
    base_cost_at_quote: installUnitCost,
  });
  totalRetail += lineTotal;
  totalCost += installUnitCost * cablingQty;

  if (isMixed && fittingOnlyQty > 0) {
    const hdFittingRate = settings.labor_hd_fitting_only ?? 200;
    const ipFittingRate = settings.labor_ip_fitting_only ?? 300;
    const fittingRate = Math.round((tech === "IP" ? ipFittingRate : hdFittingRate) * locationMultiplier);
    const fittingUnitCost = tech === "IP"
      ? (settings.cost_labor_ip_fitting_only ?? pctOr(fittingRate, 180))
      : (settings.cost_labor_hd_fitting_only ?? pctOr(fittingRate, 120));
    const fittingLineTotal = fittingRate * fittingOnlyQty;

    items.push({
      product_id: "labor_fitting_only",
      display_name: `${tech} Camera Mounting & Setup (${fittingOnlyQty} replacement${fittingOnlyQty > 1 ? "s" : ""} on existing cables)${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
      category: "service",
      qty: fittingOnlyQty,
      unit_price: fittingRate,
      line_total: fittingLineTotal,
      base_cost_at_quote: fittingUnitCost,
    });
    totalRetail += fittingLineTotal;
    totalCost += fittingUnitCost * fittingOnlyQty;
  }

  // Cabling Labor Surcharge (free up to 15m per wired camera; admin-configurable rate per extra meter, scaled by locationMultiplier)
  const defaultMetersPerCamera = 15;
  const rawTotalMeters =
    selection.total_cable_length_meters !== undefined && selection.total_cable_length_meters !== null
      ? Number(selection.total_cable_length_meters)
      : NaN;
  const rawPerCamMeters =
    selection.cable_length_meters !== undefined && selection.cable_length_meters !== null
      ? Number(selection.cable_length_meters)
      : NaN;
  const totalMeters =
    Number.isFinite(rawTotalMeters) && rawTotalMeters >= 0
      ? rawTotalMeters
      : Number.isFinite(rawPerCamMeters) && rawPerCamMeters >= 0
      ? rawPerCamMeters * cablingQty
      : defaultMetersPerCamera * cablingQty;

  const freeLimit = cablingQty * defaultMetersPerCamera;
  const excessMeters = Math.max(0, Math.round(totalMeters) - freeLimit);
  const baseExcessLaborRate = Number(settings.labor_excess_cabling_per_meter ?? 15);
  const excessLaborRate = Math.round(baseExcessLaborRate * locationMultiplier);

  if (excessMeters > 0 && Number.isFinite(excessLaborRate) && excessLaborRate > 0) {
    const excessLaborCost =
      settings.cost_labor_excess_cabling_per_meter !== undefined &&
      settings.cost_labor_excess_cabling_per_meter !== null &&
      Number.isFinite(Number(settings.cost_labor_excess_cabling_per_meter))
        ? Math.round(Number(settings.cost_labor_excess_cabling_per_meter) * locationMultiplier)
        : Math.round(excessLaborRate * (laborPct > 0 ? laborPct / 100 : 0.65));
    const excessLineTotal = excessLaborRate * excessMeters;

    items.push({
      product_id: "labor_cabling_excess",
      display_name: `Excess Cabling Installation Labor (${excessMeters}m beyond ${freeLimit}m free limit)${locationMultiplier !== 1.0 ? ` (×${locationMultiplier} local rate)` : ""}`,
      category: "service",
      qty: excessMeters,
      unit_price: excessLaborRate,
      line_total: excessLineTotal,
      base_cost_at_quote: excessLaborCost,
    });
    totalRetail += excessLineTotal;
    totalCost += excessLaborCost * excessMeters;
  }

  if (hybridWifiQty > 0) {
    const wirelessRate = settings.labor_wireless_pro_per_camera ?? 349;
    const unitRate = Math.round(wirelessRate * locationMultiplier);
    const unitCost = settings.cost_labor_wireless_per_camera ?? pctOr(unitRate, 200);
    const lineTotal = unitRate * hybridWifiQty;
    items.push({
      product_id: "labor_wireless_pro_fitting",
      display_name: "Smart Wi-Fi Camera Wall Mounting & App Pairing",
      category: "service",
      qty: hybridWifiQty,
      unit_price: unitRate,
      line_total: lineTotal,
      base_cost_at_quote: unitCost,
    });
    totalRetail += lineTotal;
    totalCost += unitCost * hybridWifiQty;
  }

  return { items, totalRetail, totalCost };
}

function calculateCabling(
  selection: ConfiguratorSelection,
  settings: AppSettings,
  tech: string,
  meters?: number,
  locationMultiplier = 1.0,
  products: Product[] = [],
  cameraBrand: string = "budget"
) {
  const items: QuoteLineItem[] = [];
  
  const upperTech = String(tech || "").toUpperCase();
  const isPureWireless = upperTech === "WIFI" || upperTech === "WIRELESS" || selection.technology === "Wireless";

  // Helper to calculate 2-Core Electrical Power Wire when needed for wireless cameras
  const calculateElectricalPowerWire = (wirelessCount: number) => {
    const powerWiringOption = (selection as any).power_wiring_option || "socket_available";
    const totalPowerMetersRequested = typeof (selection as any).total_power_cable_meters === "number" && (selection as any).total_power_cable_meters > 0
      ? (selection as any).total_power_cable_meters
      : (typeof (selection as any).power_cable_meters === "number" && (selection as any).power_cable_meters > 0
          ? (selection as any).power_cable_meters * wirelessCount
          : undefined);

    const isPowerWireNeeded = powerWiringOption === "wire_needed" || (typeof totalPowerMetersRequested === "number" && totalPowerMetersRequested > 0);

    if (!isPowerWireNeeded || wirelessCount <= 0) {
      return { elecItems: [], elecRetail: 0, elecCost: 0 };
    }

    const defaultPowerMetersPerCam = 10;
    const totalPowerMeters = totalPowerMetersRequested || (wirelessCount * defaultPowerMetersPerCam);

    // Look for electrical power wire product (single canonical physical roll with per_meter_cost provision)
    const elecProduct = products.find(p => p.id === "CAB-ELEC-2CORE-90M" || p.id === "CAB-ELEC-2CORE-PU" || p.sku === "CAB-ELEC-2CORE-90M" || p.sku === "CAB-ELEC-2CORE-PU") ||
      products.find(p => 
        p.category === "cable" && 
        (p.subcategory === "electrical_wire" || (p.display_name || "").toLowerCase().includes("2-core") || (p.display_name || "").toLowerCase().includes("electrical"))
      );

    let baseRatePerMeter = 10;
    let baseCostPerMeter = 6;

    if (elecProduct) {
      if (elecProduct.per_meter_cost && elecProduct.per_meter_cost > 0 && elecProduct.per_meter_cost <= 50) {
        // Explicitly configured loose per-meter cost (from Product Pricing Tab option)
        baseCostPerMeter = elecProduct.per_meter_cost;
        baseRatePerMeter = Math.round(baseCostPerMeter * (1 + (elecProduct.margin_percentage || 25) / 100));
      } else if (elecProduct.cable_length_m && elecProduct.cable_length_m > 1) {
        // Auto-derived per-meter rate from roll
        baseCostPerMeter = Math.round((elecProduct.base_cost || 600) / elecProduct.cable_length_m);
        baseRatePerMeter = Math.round((elecProduct.unit_price || 750) / elecProduct.cable_length_m);
      } else if (elecProduct.unit_price && elecProduct.unit_price <= 50) {
        baseRatePerMeter = elecProduct.unit_price;
        baseCostPerMeter = elecProduct.base_cost || Math.round(baseRatePerMeter / 1.25);
      } else {
        baseRatePerMeter = settings.wire_cost_per_meter || 10;
        baseCostPerMeter = settings.wire_cost_per_meter ? Math.round(settings.wire_cost_per_meter * 0.7) : 6;
      }
    }

    const isConduit = selection.wiring_type === "conduit";
    const conduitRate = isConduit ? (settings.conduit_cost_per_meter || 12) : 0;
    const conduitCost = isConduit ? (conduitRate * 0.7) : 0;

    const finalRate = Math.round((baseRatePerMeter + conduitRate) * locationMultiplier);
    const finalCost = baseCostPerMeter + conduitCost;
    const lineTotal = finalRate * totalPowerMeters;
    const lineCost = finalCost * totalPowerMeters;

    const elecItem: QuoteLineItem = {
      product_id: elecProduct?.id || "CAB-ELEC-2CORE-90M",
      display_name: isConduit
        ? `2-Core Copper Electrical Power Wire (with PVC Conduit) (~${totalPowerMeters}m) @ ₹${finalRate}/m`
        : `2-Core Copper Electrical Power Wire (Open) (~${totalPowerMeters}m) @ ₹${finalRate}/m`,
      brand: elecProduct?.brand || "Standard Electrical",
      category: "cable",
      qty: totalPowerMeters,
      unit_price: finalRate,
      line_total: lineTotal,
      base_cost_at_quote: finalCost
    };

    return { elecItems: [elecItem], elecRetail: lineTotal, elecCost: lineCost };
  };

  // Pure Wireless setups (Zero video cabling, only optional electrical power wire)
  if (isPureWireless) {
    const wirelessCamCount = Number(selection.camera_count) || 
      (Number(selection.indoor_camera_count) || 0) + (Number(selection.outdoor_camera_count) || 0) || 1;
    const { elecItems, elecRetail, elecCost } = calculateElectricalPowerWire(wirelessCamCount);
    return { items: elecItems, totalRetail: elecRetail, totalCost: elecCost };
  }

  // Exclude Wireless/Solar/4G cameras from wired cabling meter counts
  let wiredCameraCount = Number(selection.camera_count) || 0;
  let wirelessCameraCount = 0;
  if (selection.wifi_camera_count && Number(selection.wifi_camera_count) > 0) {
    wirelessCameraCount = Number(selection.wifi_camera_count);
    wiredCameraCount = Math.max(0, wiredCameraCount - wirelessCameraCount);
  } else if (selection.mixed_camera_requirements && selection.mixed_camera_requirements.length > 0) {
    wiredCameraCount = selection.mixed_camera_requirements
      .filter(req => {
        const t = (req.type || "").toLowerCase();
        const techStr = String(req.technology || "").toUpperCase();
        return (
          !t.includes("solar") &&
          !t.includes("4g") &&
          !t.includes("wifi") &&
          !t.includes("wi-fi") &&
          !t.includes("wireless") &&
          techStr !== "WIRELESS" &&
          techStr !== "WIFI"
        );
      })
      .reduce((sum, req) => sum + Number(req.count), 0);

    wirelessCameraCount = selection.mixed_camera_requirements
      .filter(req => {
        const t = (req.type || "").toLowerCase();
        const techStr = String(req.technology || "").toUpperCase();
        return (
          t.includes("solar") ||
          t.includes("4g") ||
          t.includes("wifi") ||
          t.includes("wi-fi") ||
          t.includes("wireless") ||
          techStr === "WIRELESS" ||
          techStr === "WIFI"
        );
      })
      .reduce((sum, req) => sum + Number(req.count), 0);
  }

  if (wiredCameraCount <= 0) {
    const { elecItems, elecRetail, elecCost } = calculateElectricalPowerWire(wirelessCameraCount || Number(selection.camera_count) || 1);
    return { items: elecItems, totalRetail: elecRetail, totalCost: elecCost };
  }

  // Use explicitly requested total meters, or calculate from legacy per-camera meters, or default to 15m per wired camera.
  // Guard against negative/NaN inputs so malformed cable lengths can never subtract from the quotation total.
  const defaultMeters = 15;
  const rawTotalMeters = selection.total_cable_length_meters !== undefined && selection.total_cable_length_meters !== null
    ? Number(selection.total_cable_length_meters)
    : NaN;
  const rawPerCamMeters = selection.cable_length_meters !== undefined && selection.cable_length_meters !== null
    ? Number(selection.cable_length_meters)
    : NaN;
  const rawMetersArg = meters !== undefined && meters !== null ? Number(meters) : NaN;
  let totalMeters = 0;
  if (Number.isFinite(rawTotalMeters) && rawTotalMeters >= 0) {
     totalMeters = rawTotalMeters;
  } else if (Number.isFinite(rawPerCamMeters) && rawPerCamMeters >= 0) {
     totalMeters = rawPerCamMeters * wiredCameraCount;
  } else if (Number.isFinite(rawMetersArg) && rawMetersArg >= 0) {
     totalMeters = rawMetersArg * wiredCameraCount;
  } else {
     const activeCams = (typeof (selection as any).cabling_needed_cameras === 'number' && (selection as any).cabling_needed_cameras >= 0) ? Math.min(wiredCameraCount, (selection as any).cabling_needed_cameras) : wiredCameraCount;
     totalMeters = defaultMeters * activeCams;
  }

  const solveCableKnapsack = (targetCableTech: "HD" | "IP") => {
    // 1. Gather all cables for this technology (exclude power-only electrical wire)
    const allCables = products.filter(p => 
      p.category === "cable" && 
      p.subcategory !== "electrical_wire" &&
      !p.display_name?.toLowerCase().includes("electrical") &&
      !p.display_name?.toLowerCase().includes("2-core") &&
      (p.technologies || []).includes(targetCableTech as any) &&
      p.is_active !== false && p.stock_status !== "out_of_stock"
    );

    // 2. Filter by requested brand, fallback if empty
    let brandCables = allCables.filter(c => (c.brand || "").toLowerCase() === cameraBrand.toLowerCase());
    if (brandCables.length === 0) {
      brandCables = allCables; // Fallback to all brands if specific brand is missing
    }

    // 3. Separate into Bundles and Per-Meter
    const bundles: Product[] = [];
    let perMeterCable: Product | null = null;

    for (const c of brandCables) {
      const nameLower = (c.display_name || "").toLowerCase();
      
      // Determine length (certified: reads cable_length_m, falls back to explicit meter unit in display_name;
      // intentionally skips generic length_meters to prevent mislabeled yard coils like "90y" = 82.3m overriding true 90m bundles)
      let len = c.cable_length_m;
      if (!len) {
        const match = nameLower.match(/(\d+)\s*(?:m|mtr|mtrs|meter|meters|roll|rolls)\b/);
        if (match) len = parseInt(match[1]);
      }
      
      const isExplicitPerMeter = nameLower.includes("per mtr") || nameLower.includes("per meter") || nameLower.includes("per unit") || c.sku?.toLowerCase().includes("-pu");
      const isCheap = (c.unit_price !== undefined && c.unit_price < 200) || (c.base_cost !== undefined && c.base_cost < 100);

      if (isExplicitPerMeter || len === 1 || (!len && isCheap)) {
        if (!perMeterCable || (c.unit_price || 0) < (perMeterCable.unit_price || Infinity)) {
          if ((c.base_cost || 0) < 150) { perMeterCable = c; }
        }
      } else if (len && len > 1) {
        bundles.push({ ...c, parsed_length: len });
      }
    }

    // 4. Determine Per-Meter Cost & Retail
    let baseCostPerMeter = 12;
    let cableTypeLabel = targetCableTech === "IP" ? "CAT6 Cable" : "3+1 Coaxial Cable";
    let perMeterProductId = "cabling_material";
    let bundleLooseMarginPct: number | undefined;

    if (perMeterCable) {
      baseCostPerMeter = perMeterCable.base_cost || 12;
      cableTypeLabel = perMeterCable.display_name?.replace(/\(Per Mtr\)/i, "").trim() || cableTypeLabel;
      perMeterProductId = perMeterCable.id!;
    } else if (bundles.length > 0) {
      // Auto-derive per meter cost from the cheapest bundle (supports per_meter_cost & cost_per_meter)
      const b = bundles.sort((x, y) => (x.base_cost || 0) - (y.base_cost || 0))[0];
      const bLen = (b as any).parsed_length || 1;
      const explicitCostPerM =
        b.per_meter_cost !== undefined && Number(b.per_meter_cost) > 0
          ? Number(b.per_meter_cost)
          : (b as any).cost_per_meter !== undefined && Number((b as any).cost_per_meter) > 0
          ? Number((b as any).cost_per_meter)
          : undefined;
      baseCostPerMeter = explicitCostPerM !== undefined ? explicitCostPerM : ((b.base_cost || 0) / bLen);
      const rawLooseMargin = (b as any).loose_margin_percentage;
      if (rawLooseMargin !== undefined && rawLooseMargin !== null && rawLooseMargin !== "" && Number.isFinite(Number(rawLooseMargin))) {
        bundleLooseMarginPct = Number(rawLooseMargin);
      }
      // Extract base name without length suffix for the per-meter label
      cableTypeLabel = (b.display_name?.replace(/\s*[\(\[]?\s*\d+\s*(?:m|mtr|mtrs|meter|meters|roll|rolls|coil|coils|y|yd|yds|yard|yards)[\s\S]*$/i, "") || "").replace(/[\(\[]\s*$/, "").trim() || cableTypeLabel;
      perMeterProductId = b.id!;
    } else {
      baseCostPerMeter = targetCableTech === "IP" ? (settings.cable_copper_coated_ip || 12) : (settings.cable_copper_coated_hd || 8);
    }
    
    // Calculate Dynamic Margin Slabs for the Per-Meter rate
    let cableMarginPct = bundleLooseMarginPct !== undefined ? bundleLooseMarginPct : ((settings as any).margin_cable ?? 50);
    if (perMeterCable?.enable_margin_slabs && Array.isArray(perMeterCable.margin_slabs)) {
      const avgMeters = totalMeters / (wiredCameraCount || 1);
      const slabs = [...perMeterCable.margin_slabs].sort((a, b) => a.max_meters - b.max_meters);
      for (const slab of slabs) {
        if (avgMeters <= slab.max_meters) {
          cableMarginPct += (slab.margin_modifier || 0);
          break;
        }
      }
    }

    const cableRetailPerMeter = Math.round(baseCostPerMeter * (1 + cableMarginPct / 100));

    // Conduit addition
    const isConduit = selection.wiring_type === "conduit";
    const conduitRate = isConduit ? (settings.conduit_cost_per_meter || 20) : 0;
    const conduitCost = isConduit ? (conduitRate * 0.7) : 0;
    
    const finalRatePerMeter = Math.round((cableRetailPerMeter + conduitRate) * locationMultiplier);
    const costPerMeterFinal = baseCostPerMeter + conduitCost;

    // 5. Optimization Engine (Knapsack for Bundles vs Per-Meter)
    let bestCombination: any = {
      bundle: null,
      bundleCount: 0,
      remainderMeters: totalMeters,
      totalRetail: finalRatePerMeter * totalMeters,
      totalCost: costPerMeterFinal * totalMeters
    };

    if (bundles.length > 0) {
      for (const b of bundles) {
        const bLen = (b as any).parsed_length;
        if (bLen && bLen > 0) {
          const floorCount = Math.floor(totalMeters / bLen);
          const remainderMeters = totalMeters % bLen;
          const ceilCount = remainderMeters > 0 ? floorCount + 1 : floorCount;
          
          // Base bundle math (ignoring location/conduit for a moment to get pure cable retail)
          const pureBundleRetail = b.unit_price || Math.round((b.base_cost || 0) * (1 + cableMarginPct/100));
          const pureBundleCost = b.base_cost || Math.round(pureBundleRetail / 1.5);
          
          // Add conduit/location back into the final bundle price
          const bundleConduitRetail = bLen * conduitRate;
          const finalBundleRetail = Math.round((pureBundleRetail + bundleConduitRetail) * locationMultiplier);
          const finalBundleCost = pureBundleCost + (bLen * conduitCost);

          const candidates = [
            { bundleCount: floorCount, remainderMeters },
            ...(ceilCount !== floorCount ? [{ bundleCount: ceilCount, remainderMeters: 0 }] : []),
          ];

          for (const cand of candidates) {
            const comboRetail = (cand.bundleCount * finalBundleRetail) + (cand.remainderMeters * finalRatePerMeter);
            const comboCost = (cand.bundleCount * finalBundleCost) + (cand.remainderMeters * costPerMeterFinal);

            // Prefer strictly cheaper retail; on an exact tie, prefer full bundle (0 loose) for extra spare cable
            const isBetter =
              comboRetail < bestCombination.totalRetail ||
              (comboRetail === bestCombination.totalRetail && cand.remainderMeters === 0 && bestCombination.remainderMeters > 0);
            if (isBetter) {
              bestCombination = {
                bundle: b,
                bundleCount: cand.bundleCount,
                remainderMeters: cand.remainderMeters,
                totalRetail: comboRetail,
                totalCost: comboCost,
                finalBundleRetail,
                finalBundleCost
              };
            }
          }
        }
      }
    }

    return {
      effectiveCableTech: targetCableTech,
      bestCombination,
      cableTypeLabel,
      perMeterProductId,
      finalRatePerMeter,
      costPerMeterFinal,
      isConduit
    };
  };

  let selectedCablePlan: ReturnType<typeof solveCableKnapsack>;
  if (tech === "IP") {
    selectedCablePlan = solveCableKnapsack("IP");
  } else if (tech === "HD") {
    const pinnedCable = String(selection.cable_type || "").toLowerCase();
    if (pinnedCable === "cat6") {
      selectedCablePlan = solveCableKnapsack("IP");
    } else if (pinnedCable === "3+1" || pinnedCable === "coaxial") {
      selectedCablePlan = solveCableKnapsack("HD");
    } else {
      // For new HD Setup: HD supports both 3+1 and CAT6 cable.
      // Compare both cable options and automatically select the cheaper cable cost for the customer.
      // If equal, prefer CAT6 for future-proof IP upgradability.
      const planHD = solveCableKnapsack("HD");
      const planCAT6 = solveCableKnapsack("IP");
      if (planCAT6.bestCombination.totalRetail <= planHD.bestCombination.totalRetail) {
        selectedCablePlan = planCAT6;
      } else {
        selectedCablePlan = planHD;
      }
    }
  } else {
    selectedCablePlan = solveCableKnapsack("HD");
  }

  const { bestCombination, cableTypeLabel, perMeterProductId, finalRatePerMeter, costPerMeterFinal, isConduit } = selectedCablePlan;

  // 6. Push Line Items
  const typeLabelStr = isConduit ? `Conduit Pipe + ${cableTypeLabel}` : `${cableTypeLabel} (Open)`;
  
  if (bestCombination.bundleCount > 0) {
    const b = bestCombination.bundle;
    const bLen = (b as any).parsed_length;
    items.push({
      product_id: b.id!,
      display_name: `${isConduit ? "Conduit Pipe + " : ""}${b.display_name} (Bundle)`,
      category: "cable",
      qty: bestCombination.bundleCount,
      unit_price: bestCombination.finalBundleRetail,
      line_total: bestCombination.bundleCount * bestCombination.finalBundleRetail,
      base_cost_at_quote: Math.round(bestCombination.finalBundleCost ?? (b.base_cost || 0))
    });
  }

  if (bestCombination.remainderMeters > 0) {
    items.push({
      product_id: perMeterProductId,
      display_name: `${typeLabelStr} (~${bestCombination.remainderMeters}m) @ ₹${finalRatePerMeter}/m`,
      category: "cable",
      qty: bestCombination.remainderMeters,
      unit_price: finalRatePerMeter,
      line_total: bestCombination.remainderMeters * finalRatePerMeter,
      base_cost_at_quote: Number(costPerMeterFinal.toFixed(2))
    });
  }

  if (wirelessCameraCount > 0) {
    const { elecItems, elecRetail, elecCost } = calculateElectricalPowerWire(wirelessCameraCount);
    items.push(...elecItems);
    return { 
      items, 
      totalRetail: bestCombination.totalRetail + elecRetail, 
      totalCost: bestCombination.totalCost + elecCost 
    };
  }

  return { items, totalRetail: bestCombination.totalRetail, totalCost: bestCombination.totalCost };
}

function isQuotableCatalogAccessory(p: any): boolean {
  if (!p) return false;
  const price = Number(p.unit_price ?? p.price ?? 0);
  const cost = Number(p.base_cost ?? 0);
  return (
    p.is_active !== false &&
    p.is_deleted !== true &&
    p.stock_status !== "discontinued" &&
    p.is_quotation_eligible !== false &&
    (price > 0 || cost > 0)
  );
}

function isPackAccessory(p: any): boolean {
  const name = String(p?.display_name || p?.technical_name || p?.name || "");
  return /\bpack\s*of\s*\d+\b/i.test(name);
}

function findCatalogAccessoryByIds(catalogPool: any[], ids: string[]): any | null {
  for (const id of ids) {
    const match = catalogPool.find(
      (p) => isQuotableCatalogAccessory(p) && (p.id === id || p.sku === id)
    );
    if (match) return match;
  }
  return null;
}

function resolveCatalogHdConnectors(catalogPool: any[]): { bnc: any | null; dc: any | null; combined: any | null } {
  const bnc =
    findCatalogAccessoryByIds(catalogPool, ["connector_bnc_copper"]) ||
    catalogPool.find((p) => {
      if (!isQuotableCatalogAccessory(p) || isPackAccessory(p) || p.category !== "connector") return false;
      const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
      return text.includes("bnc") && !/\bdc\b|\bset\b/i.test(text);
    }) ||
    null;

  const dc =
    findCatalogAccessoryByIds(catalogPool, ["connector_dc_pin"]) ||
    catalogPool.find((p) => {
      if (!isQuotableCatalogAccessory(p) || isPackAccessory(p) || p.category !== "connector") return false;
      const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
      return /\bdc\b/.test(text) && !text.includes("bnc");
    }) ||
    null;

  const combined =
    !bnc && !dc
      ? findCatalogAccessoryByIds(catalogPool, ["connector_bnc_dc", "conn_bnc_dc"])
      : null;

  return { bnc, dc, combined };
}

function resolveCatalogRj45Connector(catalogPool: any[]): any | null {
  const nonPack = catalogPool.find((p) => {
    if (!isQuotableCatalogAccessory(p) || isPackAccessory(p)) return false;
    if (p.category !== "connector" && !String(p.id || "").includes("rj45")) return false;
    const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
    return text.includes("rj45");
  });
  if (nonPack) return nonPack;

  // Fallback to Pack-of-N RJ45 ONLY when explicitly configured with pack_size > 1 or per_piece_cost > 0
  return (
    catalogPool.find((p) => {
      if (!isQuotableCatalogAccessory(p)) return false;
      const hasPackMeta = Number(p.pack_size ?? 0) > 1 || Number(p.per_piece_cost ?? 0) > 0;
      if (!hasPackMeta) return false;
      if (p.category !== "connector" && !String(p.id || "").includes("rj45")) return false;
      const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
      return text.includes("rj45");
    }) || null
  );
}

function resolveCatalogJunctionBox(catalogPool: any[], targetTech: "HD" | "IP"): any | null {
  if (targetTech === "IP") {
    return (
      findCatalogAccessoryByIds(catalogPool, ["mount_pvc_junction_box_ip_475"]) ||
      catalogPool.find((p) => {
        if (!isQuotableCatalogAccessory(p) || p.category !== "camera_mount") return false;
        const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
        return text.includes("ip") || text.includes("4.75") || text.includes("475");
      }) ||
      findCatalogAccessoryByIds(catalogPool, ["mount_pvc_junction_box_4x4"]) ||
      catalogPool.find((p) => isQuotableCatalogAccessory(p) && p.category === "camera_mount") ||
      null
    );
  }
  return (
    findCatalogAccessoryByIds(catalogPool, ["mount_pvc_junction_box_4x4"]) ||
    catalogPool.find((p) => {
      if (!isQuotableCatalogAccessory(p) || p.category !== "camera_mount") return false;
      const text = `${p.id || ""} ${p.sku || ""} ${p.display_name || ""}`.toLowerCase();
      return !/ip[_ -]?475|\bfor ip\b|4\.75/i.test(text);
    }) ||
    catalogPool.find((p) => isQuotableCatalogAccessory(p) && p.category === "camera_mount") ||
    null
  );
}

function countWiredByTech(
  selection: ConfiguratorSelection,
  tech: string,
  wiredCameraCount: number
): { hdCount: number; ipCount: number } {
  const upperTech = String(tech || "HD").toUpperCase();
  const mixed = selection.mixed_camera_requirements;
  if (Array.isArray(mixed) && mixed.length > 0) {
    let hdCount = 0;
    let ipCount = 0;
    for (const req of mixed) {
      const t = (req.type || "").toLowerCase();
      const techStr = String(req.technology || "").toUpperCase();
      if (
        t.includes("solar") ||
        t.includes("4g") ||
        t.includes("wifi") ||
        t.includes("wi-fi") ||
        t.includes("wireless") ||
        techStr === "WIRELESS" ||
        techStr === "WIFI"
      ) {
        continue;
      }
      const cnt = Number(req.count) || 0;
      if (techStr === "IP" || (!techStr && upperTech === "IP")) {
        ipCount += cnt;
      } else {
        hdCount += cnt;
      }
    }
    if (hdCount + ipCount > 0) {
      return { hdCount, ipCount };
    }
  }
  return upperTech === "IP"
    ? { hdCount: 0, ipCount: wiredCameraCount }
    : { hdCount: wiredCameraCount, ipCount: 0 };
}

function catalogPoolForNetwork(products: Product[], addons: Addon[], id: string): any | null {
  return products.find((p) => p.id === id || (p as any).sku === id) || addons.find((a) => a.id === id) || null;
}

function calculateConnectors(
  selection: ConfiguratorSelection,
  settings: AppSettings,
  tech: string,
  products: Product[],
  addons: Addon[]
) {
  const items: QuoteLineItem[] = [];
  
  const upperTech = String(tech || "").toUpperCase();
  const networkAddonItems = (selection.selected_addons || [])
    .map((id) => catalogPoolForNetwork(products, addons, id))
    .filter(Boolean) as any[];
  const hasNetworkDemand =
    selection.broadband_status === "sim_router" ||
    selection.broadband_status === "wifi_extender" ||
    networkAddonItems.some((a) => {
      const t = `${a.display_name || ""} ${a.name || ""}`.toLowerCase();
      return a.category === "network" || t.includes("router") || t.includes("extender") || t.includes("repeater") || t.includes("p2p") || t.includes("cpe");
    });

  if ((upperTech === "WIFI" || upperTech === "WIRELESS") && !hasNetworkDemand) {
    return { items, totalRetail: 0, totalCost: 0 };
  }
  
  const rawCamCount = Number(selection.camera_count);
  let wiredCameraCount = Number.isFinite(rawCamCount) ? rawCamCount : 0;
  if (wiredCameraCount <= 0 && (!selection.mixed_camera_requirements || selection.mixed_camera_requirements.length === 0)) {
    return { items, totalRetail: 0, totalCost: 0 };
  }
  if (selection.wifi_camera_count && Number(selection.wifi_camera_count) > 0) {
    wiredCameraCount = Math.max(0, wiredCameraCount - Number(selection.wifi_camera_count));
  } else if (selection.mixed_camera_requirements && selection.mixed_camera_requirements?.length > 0) {
    wiredCameraCount = selection.mixed_camera_requirements
      .filter(req => {
        const t = (req.type || "").toLowerCase();
        const techStr = String(req.technology || "").toUpperCase();
        return (
          !t.includes("solar") &&
          !t.includes("4g") &&
          !t.includes("wifi") &&
          !t.includes("wi-fi") &&
          !t.includes("wireless") &&
          techStr !== "WIRELESS" &&
          techStr !== "WIFI"
        );
      })
      .reduce((sum, req) => sum + Number(req.count), 0);
  }
  
  if (wiredCameraCount <= 0 && !hasNetworkDemand) {
    return { items, totalRetail: 0, totalCost: 0 };
  }

  let totalRetail = 0;
  let totalCost = 0;
  const catalogPool = [...products, ...addons];

  // Check if user explicitly selected a connector or camera mount
  const userConnectorId = (selection.selected_addons || []).find(id => {
    const a = catalogPool.find(x => x.id === id || (x as any).sku === id);
    return a && a.category === "connector";
  });
  const userConnector = userConnectorId ? catalogPool.find(x => x.id === userConnectorId || (x as any).sku === userConnectorId) : null;
  
  const userMountId = (selection.selected_addons || []).find(id => {
    const a = catalogPool.find(x => x.id === id || (x as any).sku === id);
    return a && a.category === "camera_mount";
  });
  const userMount = userMountId ? catalogPool.find(x => x.id === userMountId || (x as any).sku === userMountId) : null;

  const { hdCount, ipCount } = wiredCameraCount > 0 ? countWiredByTech(selection, tech, wiredCameraCount) : { hdCount: 0, ipCount: 0 };
  const connectorMarginPct = (settings as any).margin_connectors || 50;
  const pushCatalogLine = (prod: any, qty: number) => {
    const hasPackMeta = Number(prod.pack_size ?? 0) > 1 || Number(prod.per_piece_cost ?? 0) > 0 || isPackAccessory(prod);
    if (hasPackMeta) {
      const solved = solvePackOrLooseKnapsack(prod, qty, Number(prod.margin_percentage ?? connectorMarginPct));
      if (solved.packCount > 0) {
        items.push({
          product_id: prod.id || prod.sku,
          display_name: `${prod.display_name || prod.name} (Pack of ${solved.pricing.packSize})`,
          brand: prod.brand || "",
          category: "accessory",
          qty: solved.packCount,
          unit_price: solved.pricing.packUnitPrice,
          line_total: solved.packCount * solved.pricing.packUnitPrice,
          ...(solved.pricing.packBaseCost > 0 ? { base_cost_at_quote: solved.pricing.packBaseCost } : {})
        });
      }
      if (solved.looseQty > 0) {
        items.push({
          product_id: prod.id || prod.sku,
          display_name: solved.pricing.isPack
            ? `${prod.display_name || prod.name} (Per Piece from Pack of ${solved.pricing.packSize})`
            : (prod.display_name || prod.name),
          brand: prod.brand || "",
          category: "accessory",
          qty: solved.looseQty,
          unit_price: solved.pricing.looseUnitPrice,
          line_total: solved.looseQty * solved.pricing.looseUnitPrice,
          ...(solved.pricing.looseBaseCost > 0 ? { base_cost_at_quote: solved.pricing.looseBaseCost } : {})
        });
      }
      totalRetail += solved.totalRetail;
      totalCost += solved.totalCost;
      return;
    }

    const rate = prod.unit_price || prod.price || 0;
    const lineTotal = rate * qty;
    items.push({
      product_id: prod.id || prod.sku,
      display_name: prod.display_name || prod.name,
      brand: prod.brand || "",
      category: "accessory",
      qty,
      unit_price: rate,
      line_total: lineTotal,
      ...(prod.base_cost !== undefined && prod.base_cost !== null ? { base_cost_at_quote: Number(prod.base_cost) } : {})
    });
    totalRetail += lineTotal;
    totalCost += (Number(prod.base_cost) || 0) * qty;
  };

  if (userConnector) {
    const isUserRj45 = `${userConnector.id || ""} ${userConnector.display_name || ""}`.toLowerCase().includes("rj45");
    if (isUserRj45) {
      const transmission = ipCount > 0 ? resolveTransmission({ ...selection, camera_count: ipCount }, catalogPool as any[], "IP") : undefined;
      const transQty = transmission && ipCount > 0 ? Math.ceil(ipCount / (transmission.max_cameras || 4)) : 0;
      const rj45Qty = calculateRequiredRj45Count({
        ipCameraCount: ipCount,
        poeSwitchCount: transQty,
        hasNvr: ipCount > 0,
        hasCoreSwitch: transQty >= 3,
        hasOnlineDvr: hdCount > 0,
        broadbandStatus: selection.broadband_status,
        wantsRemoteViewing: selection.wants_remote_viewing,
        networkAddonItems,
        includeNvrConnectivity: Boolean(selection.broadband_status || networkAddonItems.length > 0 || transQty >= 3),
      });
      pushCatalogLine(userConnector, Math.max(1, rj45Qty));
    } else {
      pushCatalogLine(userConnector, Math.max(1, wiredCameraCount));
    }
  } else {
    const transmission = ipCount > 0 ? resolveTransmission({ ...selection, camera_count: ipCount }, catalogPool as any[], "IP") : undefined;
    const transQty = transmission && ipCount > 0 ? Math.ceil(ipCount / (transmission.max_cameras || 4)) : 0;
    const catalogRj45 = resolveCatalogRj45Connector(catalogPool);
    const hasLivePackOrPerPiece = Boolean(
      catalogRj45 && (Number(catalogRj45.pack_size ?? 0) > 1 || Number(catalogRj45.per_piece_cost ?? 0) > 0)
    );
    const totalRj45Qty = calculateRequiredRj45Count({
      ipCameraCount: ipCount,
      poeSwitchCount: transQty,
      hasNvr: ipCount > 0,
      hasCoreSwitch: transQty >= 3,
      hasOnlineDvr: hdCount > 0 && (hasNetworkDemand || hasLivePackOrPerPiece),
      broadbandStatus: selection.broadband_status,
      wantsRemoteViewing: selection.wants_remote_viewing,
      networkAddonItems,
      includeNvrConnectivity: Boolean(hasLivePackOrPerPiece || hasNetworkDemand || transQty >= 3),
    });

    // IP cameras, NVR connectivity, and network devices (4G Router / Repeater / P2P / Online DVR) require RJ45 connectors
    if (totalRj45Qty > 0) {
      if (catalogRj45) {
        pushCatalogLine(catalogRj45, totalRj45Qty);
      } else {
        const costPerPiece = settings.connector_rj45_cost || 5;
        const retailPerPiece = Math.round(costPerPiece * (1 + connectorMarginPct / 100));
        const lineTotal = retailPerPiece * totalRj45Qty;
        items.push({
          product_id: "connector_rj45",
          display_name: "RJ45 Connectors (Camera, Switch, NVR & Network ends)",
          category: "accessory",
          qty: totalRj45Qty,
          unit_price: retailPerPiece,
          line_total: lineTotal,
          base_cost_at_quote: costPerPiece
        });
        totalRetail += lineTotal;
        totalCost += costPerPiece * totalRj45Qty;
      }
    }

    // HD Analog cameras ALWAYS require BNC + DC connectors (Rule 12: CAT6 & 3+1 both pair with BNC/DC for HD analog cameras)
    if (hdCount > 0) {
      const { bnc, dc, combined } = resolveCatalogHdConnectors(catalogPool);
      if (bnc || dc) {
        if (bnc) pushCatalogLine(bnc, hdCount * 2); // 2 BNC connectors per camera (camera + DVR)
        if (dc) pushCatalogLine(dc, hdCount);      // 1 DC power pin per camera
      } else if (combined) {
        pushCatalogLine(combined, hdCount);
      } else {
        // Synthetic fallback ONLY when no quotation-eligible Firestore connector SKU exists
        const costPerSet = settings.connector_bnc_dc_cost || 20;
        const retailPerSet = Math.round(costPerSet * (1 + connectorMarginPct / 100));
        const lineTotal = retailPerSet * hdCount;
        items.push({
          product_id: "connector_bnc_dc",
          display_name: "BNC & DC Connector Set",
          category: "accessory",
          qty: hdCount,
          unit_price: retailPerSet,
          line_total: lineTotal,
          base_cost_at_quote: costPerSet
        });
        totalRetail += lineTotal;
        totalCost += costPerSet * hdCount;
      }
    }
  }

  if (userMount) {
    pushCatalogLine(userMount, wiredCameraCount);
  } else {
    const hdMount = hdCount > 0 ? resolveCatalogJunctionBox(catalogPool, "HD") : null;
    const ipMount = ipCount > 0 ? resolveCatalogJunctionBox(catalogPool, "IP") : null;
    const junctionCost = (settings as any).junction_box_cost || 20;
    const junctionMarginPct = (settings as any).margin_junction_box || 50;
    const junctionRate = Math.round(junctionCost * (1 + junctionMarginPct / 100));

    const pushSyntheticJunction = (qty: number) => {
      const junctionTotal = junctionRate * qty;
      items.push({
        product_id: "acc_junction_box",
        display_name: "PVC Weatherproof Camera Junction Box",
        brand: "TEAM CCTV",
        category: "accessory",
        qty,
        unit_price: junctionRate,
        line_total: junctionTotal,
        base_cost_at_quote: junctionCost
      });
      totalRetail += junctionTotal;
      totalCost += junctionCost * qty;
    };

    const hdMountId = hdMount ? (hdMount.id || hdMount.sku) : "acc_junction_box";
    const ipMountId = ipMount ? (ipMount.id || ipMount.sku) : "acc_junction_box";

    if (hdCount > 0 && ipCount > 0 && hdMountId === ipMountId) {
      if (hdMount) pushCatalogLine(hdMount, hdCount + ipCount);
      else pushSyntheticJunction(hdCount + ipCount);
    } else {
      if (hdCount > 0) {
        if (hdMount) pushCatalogLine(hdMount, hdCount);
        else pushSyntheticJunction(hdCount);
      }
      if (ipCount > 0) {
        if (ipMount) pushCatalogLine(ipMount, ipCount);
        else pushSyntheticJunction(ipCount);
      }
    }
  }

  return { items, totalRetail, totalCost };
}

function calculateAddons(params: {
  selection: ConfiguratorSelection;
  addons: Addon[];
  products?: Product[];
  settings: AppSettings;
  baseHardwareCost: number;
  activeOffer?: any;
  selectedAddonIds: string[];
}) {
  const { selection, addons, products = [], settings, baseHardwareCost, activeOffer, selectedAddonIds } = params;
  const items: QuoteAddon[] = [];
  let totalRetail = 0;
  let totalCost = 0;

  const amcAddonId = (settings as any).amc_addon_id || "amc_1yr";
  const dynamicAmcIds = new Set([amcAddonId, "amc_1yr", "amc_2yr", "amc_3yr"]);

  // Skip the dynamic AMC IDs here — handled below as % of hardware
  // to avoid double-counting and to attach service AMC fulfillment cost.
  let staticAddonIds = [...selectedAddonIds].filter(id => !dynamicAmcIds.has(id));

  // Conditional injection for SIM Router (No Broadband + Close Locations)
  if (selection.broadband_status === "sim_router") {
    const router = addons.find(a => {
      const name = (a.technical_name || a.display_name || "").toLowerCase();
      return name.includes("sim router") || name.includes("4g router") || name.includes("4g 4 antenna");
    }) || products.find(p => {
      const name = (p.technical_name || p.display_name || "").toLowerCase();
      return p.id === "ACC-4G-ROUTER" || name.includes("sim router") || name.includes("4g router") || name.includes("4g 4 antenna");
    });
    const routerId = router?.id || "ACC-4G-ROUTER";
    if (!staticAddonIds.includes(routerId)) {
      staticAddonIds.push(routerId);
    }
  }

  // Conditional injection for Wi-Fi Range Extender (Broadband at site but distant outdoor spots)
  if (selection.broadband_status === "wifi_extender") {
    const extender = addons.find(a => {
      const name = (a.technical_name || a.display_name || "").toLowerCase();
      return a.id === "ACC-WIFI-EXTENDER" || name.includes("extender") || name.includes("repeater");
    }) || products.find(p => {
      const name = (p.technical_name || p.display_name || "").toLowerCase();
      return p.id === "ACC-WIFI-EXTENDER" || name.includes("extender") || name.includes("repeater");
    });
    const extenderId = extender?.id || "ACC-WIFI-EXTENDER";
    if (!staticAddonIds.includes(extenderId)) {
      staticAddonIds.push(extenderId);
    }
  }

  staticAddonIds.forEach(id => {
    let addon = addons.find(a => a.id === id) || products.find(p => p.id === id || p.sku === id);
    if (!addon) {
      const FALLBACK_CATALOG: Record<string, { display_name: string; unit_price: number; base_cost: number; category: string }> = {
        "HDMI-1.5M": { display_name: "High-Speed HDMI Cable (1.5 MTR)", unit_price: 220, base_cost: 120, category: "hdmi_cable" },
        "HDMI-3M": { display_name: "High-Speed HDMI Cable (3 MTR)", unit_price: 350, base_cost: 210, category: "hdmi_cable" },
        "HDMI-5M": { display_name: "High-Speed HDMI Cable (5 MTR)", unit_price: 550, base_cost: 360, category: "hdmi_cable" },
        "HDMI-10M": { display_name: "High-Speed HDMI Cable (10 MTR)", unit_price: 420, base_cost: 300, category: "hdmi_cable" },
        "HDMI-15M": { display_name: "High-Speed HDMI Cable (15 MTR)", unit_price: 630, base_cost: 450, category: "hdmi_cable" },
        "HDMI-20M": { display_name: "High-Speed HDMI Cable (20 MTR)", unit_price: 910, base_cost: 650, category: "hdmi_cable" },
        "ACC-2U-RACK-RECORDER": { display_name: "2U Metal DVR/NVR Rack", unit_price: 1150, base_cost: 880, category: "rack" },
        "ACC-4U-RACK-RECORDER": { display_name: "4U Metal DVR/NVR Rack", unit_price: 1850, base_cost: 1450, category: "rack" },
        "ACC-PVC-RACK-POE": { display_name: "PVC Weatherproof Rack", unit_price: 630, base_cost: 450, category: "rack" },
        "DISP-19-INCH": { display_name: "19\" Security LED Display", unit_price: 5200, base_cost: 4522, category: "display" },
        "ACC-4G-ROUTER": { display_name: "4G SIM WiFi Router (Dual Antenna)", unit_price: 1280, base_cost: 1110, category: "network" },
        "ACC-WIFI-EXTENDER": { display_name: "High-Speed Wi-Fi Range Extender (Dual Antenna)", unit_price: 1299, base_cost: 900, category: "network" },
      };
      if (FALLBACK_CATALOG[id]) {
        addon = { id, ...FALLBACK_CATALOG[id] } as any;
      }
    }
    if (!addon) return;
    if (addon.category === "connector" || addon.category === "camera_mount") return;

    let qty = 1;
    if ((addon as any).unit_multiplier === "camera_count") qty = selection.camera_count;
    
    const price = addon.unit_price || addon.price || 0;
    const lineTotal = price * qty;
    items.push({
      addon_id: addon.id || (addon as any).sku,
      display_name: addon.display_name,
      category: addon.category || "accessory",
      price: price,
      qty,
      ...(addon.base_cost !== undefined && addon.base_cost !== null ? { base_cost_at_quote: Number(addon.base_cost) } : {})
    });
    totalRetail += lineTotal;
    totalCost += (addon.base_cost || 0) * qty;
  });

  // Dynamic AMC Logic (price is % of hardware; fulfillment visit cost is tracked in Service bucket)
  const amcFulfillmentPct = settings.amc_fulfillment_cost_percent ?? 35;
  const selectedAmcIds = Array.from(new Set(selectedAddonIds.filter(id => dynamicAmcIds.has(id))));
  for (const amcId of selectedAmcIds) {
    const is3Yr = amcId === "amc_3yr";
    const is2Yr = amcId === "amc_2yr";
    const pct = is3Yr
      ? (settings.amc_3yr_pct || 10)
      : is2Yr
        ? (settings.amc_2yr_pct || 8)
        : (settings.amc_1yr_pct || 15);
    const labelPrefix = is3Yr ? "3-Year" : is2Yr ? "2-Year" : "1-Year";
    const amcPrice = Math.round(baseHardwareCost * (pct / 100));
    const amcFulfillmentCost = Math.round(amcPrice * (amcFulfillmentPct / 100));

    if (activeOffer?.type === "free_amc" && amcId === amcAddonId) {
      // Show both lines so customer sees the saving; technician PM visit liability remains a real service cost
      items.push({
        addon_id: amcId,
        display_name: `${labelPrefix} Annual Maintenance Contract (${pct}%)`,
        category: "service",
        price: amcPrice,
        qty: 1,
        base_cost_at_quote: amcFulfillmentCost
      });
      items.push({
        addon_id: "promo_free_amc",
        display_name: "Promotion: Free 1st Year AMC",
        category: "service",
        price: -amcPrice,
        qty: 1,
        base_cost_at_quote: 0
      });
      // Net zero revenue — no change to totalRetail
    } else {
      items.push({
        addon_id: amcId,
        display_name: `${labelPrefix} Annual Maintenance Contract (${pct}%)`,
        category: "service",
        price: amcPrice,
        qty: 1,
        base_cost_at_quote: amcFulfillmentCost
      });
      totalRetail += amcPrice;
    }
    totalCost += amcFulfillmentCost;
  }

  return { items, totalRetail, totalCost };
}

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * RESOLUTION HELPERS (PURE FUNCTIONS)
 * ──────────────────────────────────────────────────────────────────────────────
 */

/** 
 * Forward-estimates the total quote value for a specific camera to allow budget filtering 
 */
function estimateQuoteTotal(cam: Product, selection: ConfiguratorSelection, products: Product[], addons: Addon[], settings: AppSettings, tech: string): number {
  const qty = selection.camera_count;
  const camTotal = resolveUnitPrice(cam, qty) * qty;
  
  const camMP = parseResolutionMP(cam);
  const recorder = resolveRecorder({ ...selection, resolution_preference: `${camMP}MP` }, products, tech, camMP);
  const recTotal = recorder ? recorder.unit_price : 0;
  
  const hdd = resolveHDD(selection, [...products, ...addons] as any[], tech, recorder, cam, settings);
  const hddTotal = hdd ? (hdd.unit_price || hdd.price || 0) : 0;

  const transmission = resolveTransmission(selection, [...products, ...addons] as any[], tech);
  const transQty = transmission ? Math.ceil(qty / (transmission.max_cameras || 4)) : 0;
  const transTotal = transmission ? (transmission.unit_price || transmission.price || 0) * transQty : 0;

  const baseHardware = camTotal + recTotal + hddTotal + transTotal;

  const laborRate = tech === "IP" ? (settings.labor_ip_per_camera || 500) : (settings.labor_hd_per_camera || 400);
  const laborTotal = laborRate * qty;

  const defaultMeters = 15;
  let totalMeters = 0;
  const rawTotalLen = selection.total_cable_length_meters;
  const rawPerCamLen = selection.cable_length_meters;
  if (rawTotalLen !== undefined && rawTotalLen !== null && Number.isFinite(Number(rawTotalLen)) && Number(rawTotalLen) >= 0) {
     totalMeters = Number(rawTotalLen);
  } else if (rawPerCamLen !== undefined && rawPerCamLen !== null && Number.isFinite(Number(rawPerCamLen)) && Number(rawPerCamLen) >= 0) {
     totalMeters = Number(rawPerCamLen) * qty;
  } else {
     totalMeters = defaultMeters * qty;
  }
  const cableRate = tech === "IP" ? (settings.cable_copper_coated_ip || 12) : (settings.cable_copper_coated_hd || 8);
  const cableTotal = cableRate * totalMeters;

  let amcTotal = 0;
  const amcAddonId = (settings as any).amc_addon_id || "amc_1yr";
  if ((selection.selected_addons || []).includes(amcAddonId)) {
    const pct = settings.amc_1yr_pct || 15;
    amcTotal = Math.round(baseHardware * (pct / 100));
  }

  const subtotal = baseHardware + laborTotal + cableTotal + amcTotal;
  return reverseInclusiveGst(subtotal, settings.gst_rate).grossAmount;
}

function resolveCamera(selection: ConfiguratorSelection, products: Product[], addons: Addon[], settings: AppSettings, tech: string) {
  // Comply strictly with BUSINESS_RULES.md Section 1.1: Active products are quotation eligible regardless of stock status
  const isAvailable = (p: Product) => p.is_active && p.stock_status !== "discontinued" && p.is_deleted !== true && p.is_quotation_eligible !== false;

  if (selection.selected_camera_id) {
    const cam = products.find(p => p.id === selection.selected_camera_id);
    if (cam && isAvailable(cam) && isTechMatch(cam, tech)) {
      return cam;
    }
  }

  let pool = products.filter(p => {
    if ((p.category !== "cctv_camera" && (p.category as any) !== "camera") || !isAvailable(p)) return false;
    return isTechMatch(p, tech);
  });

  // ── Specialty Camera Guardrail ──────────────────────────────
  // Prevent high specification packages from accidentally picking highly expensive PTZ/Solar/4G/Wireless cameras
  // unless the customer explicitly requested them.
  const requestedSpecialties = (selection.requested_features || []).map(f => f.toLowerCase().trim());
  const hasSpecialtyRequest = requestedSpecialties.some(rf => 
    ["ptz", "solar", "4g", "wireless", "panoramic"].includes(rf)
  ) || ((selection as any).type && ["ptz", "solar", "4g", "wireless"].some(t => (selection as any).type.toLowerCase().includes(t)));

  const isWirelessTech = String(tech || "").toLowerCase().includes("wire") || String(tech || "").toLowerCase().includes("wifi");
  if (!hasSpecialtyRequest && !isWirelessTech) {
    const nonSpecialtyPool = pool.filter(cam => {
      const name = (cam.technical_name + " " + cam.display_name).toLowerCase();
      const feats = (cam.features || []).map(f => f.toLowerCase());
      const isSpecialty = ["ptz", "solar", "4g", "wireless", "panoramic"].some(
        sp => name.includes(sp) || feats.includes(sp)
      );
      return !isSpecialty;
    });
    // Fallback: only apply if it doesn't empty the pool
    if (nonSpecialtyPool.length > 0) {
      pool = nonSpecialtyPool;
    }
  }

  const reqType = String((selection as any).type || "").toLowerCase();
  const reqFeatures = (selection.requested_features || []).map(f => f.toLowerCase().trim());
  const isOutdoorReq = reqType.includes("outdoor") || reqType.includes("bullet") || reqFeatures.includes("outdoor") || reqFeatures.includes("bullet");
  const isIndoorReq = reqType.includes("indoor") || reqType.includes("dome") || reqFeatures.includes("indoor") || reqFeatures.includes("dome");
  const isWifiReq = reqType.includes("wi-fi") || reqType.includes("wifi") || reqFeatures.includes("wifi") || reqFeatures.includes("wireless");

  // Filter by Brand
  if (selection.brand_preference && selection.brand_preference !== "all") {
    const brandFiltered = pool.filter(cam => isBrandMatch(cam, selection.brand_preference!));
    // Fallback: If strict brand matching eliminates ALL cameras, drop the filter
    if (brandFiltered.length > 0) {
      pool = brandFiltered;
    }
  }

  // ── Physical Environmental Invariant (CRITICAL) ──────────────
  // An indoor-only camera must NEVER be selected for an outdoor requirement,
  // and an outdoor-only bullet camera should not be selected for indoor if domes/indoor PT exist.
  if (isOutdoorReq) {
    const outdoorPool = pool.filter(cam => isCameraWeatherproof(cam));
    if (outdoorPool.length > 0) {
      pool = outdoorPool;
    } else {
      // If brand has no outdoor cameras in this tech pool, search entire catalog of available cameras for that tech that are weatherproof
      const fallbackOutdoor = products.filter(p => (p.category === "cctv_camera" || (p.category as any) === "camera") && isAvailable(p) && isTechMatch(p, tech) && isCameraWeatherproof(p));
      if (fallbackOutdoor.length > 0) {
        pool = fallbackOutdoor;
      }
    }
  } else if (isIndoorReq) {
    const indoorPool = pool.filter(cam => isCameraIndoorSafe(cam));
    if (indoorPool.length > 0) {
      pool = indoorPool;
    }
  }

  // ── Wireless Sub-Technology Preference (4G Cellular vs. Wi-Fi) ─────────────────
  const is4GExplicit = selection.broadband_status === "independent_4g" ||
                       reqFeatures.includes("4g") ||
                       reqFeatures.includes("sim") ||
                       reqType.includes("4g") ||
                       reqType.includes("sim");

  if (is4GExplicit && isWirelessTech) {
    const simPool = pool.filter(cam => {
      const feats = (cam.features || []).map(f => f.toLowerCase());
      const name = (cam.technical_name + " " + cam.display_name).toLowerCase();
      const techArr = (cam.technologies || []).map(t => String(t).toLowerCase());
      return !!(cam as any).has_4g || !!(cam as any).has_4g_sim || feats.includes("4g") || feats.includes("sim") || name.includes("4g") || techArr.includes("4g");
    });
    if (simPool.length > 0) {
      pool = simPool;
    }
  } else if (isWifiReq && isWirelessTech) {
    const wifiPool = pool.filter(cam => {
      const feats = (cam.features || []).map(f => f.toLowerCase());
      const name = (cam.technical_name + " " + cam.display_name).toLowerCase();
      const techArr = (cam.technologies || []).map(t => String(t).toLowerCase());
      return feats.includes("wifi") || !!cam.has_wifi || name.includes("wi-fi") || name.includes("wifi") || techArr.includes("wifi");
    });
    if (wifiPool.length > 0) {
      pool = wifiPool;
    }
  }

  // ── Resolution Matching & Smart Auto-Upgrade ─────────────────
  if (selection.resolution_preference && selection.resolution_preference !== "all") {
    const resPref = String(selection.resolution_preference).toUpperCase().replace(/\s+/g, "").replace("MEGAPIXEL", "MP");
    const targetMP = parseResolutionMP(resPref);

    const resFiltered = pool.filter(cam => {
      const camMP = parseResolutionMP(cam);
      return camMP === targetMP;
    });

    if (resFiltered.length > 0) {
      pool = resFiltered;
    } else {
      // Auto-upgrade: find cameras with closest higher resolution (or closest available)
      const sortedByResolutionDistance = [...pool].sort((a, b) => {
        const aMP = parseResolutionMP(a);
        const bMP = parseResolutionMP(b);
        const aDiff = aMP >= targetMP ? (aMP - targetMP) : (100 + (targetMP - aMP));
        const bDiff = bMP >= targetMP ? (bMP - targetMP) : (100 + (targetMP - bMP));
        if (aDiff !== bDiff) return aDiff - bDiff;
        return (a.unit_price || 0) - (b.unit_price || 0);
      });
      if (sortedByResolutionDistance.length > 0) {
        const bestMP = parseResolutionMP(sortedByResolutionDistance[0]);
        pool = pool.filter(c => parseResolutionMP(c) === bestMP);
      }
    }
  }

  // Filter by remaining requested features (Specifications first)
  const remainingFeatures = (selection.requested_features || []).filter(f => {
    const fl = f.toLowerCase().trim();
    return fl !== "bullet" && fl !== "dome" && fl !== "outdoor" && fl !== "indoor" && fl !== "wifi" && fl !== "wireless";
  });

  if (remainingFeatures.length > 0) {
    const filteredPool = pool.filter(cam => {
      const feats = (cam.features || []).map(f => f.toLowerCase().trim());
      const name = (cam.technical_name + " " + cam.display_name).toLowerCase();
      const formFactor = (cam.form_factor || "").toLowerCase();
      
      return remainingFeatures.every(rf => {
        const rfLower = rf.toLowerCase().trim();
        // Check structured specifications first, then feature tags/names
        if (rfLower === "mic" || rfLower === "audio") {
          return cam.has_audio === true || (cam as any).has_mic === true || (cam as any).has_2way_audio === true ||
                 feats.some(f => f.includes("mic") || f.includes("audio") || f.includes("2-way") || f.includes("two-way") || f.includes("two way")) ||
                 name.includes("mic") || name.includes("audio") || name.includes("2-way") || name.includes("two-way") || name.includes("two way");
        }
        if (rfLower === "2-way" || rfLower === "two-way" || rfLower === "two way") {
          return cam.has_speaker === true || (cam as any).has_2way_audio === true ||
                 feats.some(f => f.includes("2-way") || f.includes("two-way") || f.includes("two way") || f.includes("speaker")) ||
                 name.includes("2-way") || name.includes("two-way") || name.includes("two way") || name.includes("speaker");
        }
        if (rfLower === "color") {
          return cam.night_vision_type === "color" || cam.night_vision_type === "dual_light" || cam.night_vision_type === "starlight" ||
                 feats.some(f => f.includes("color") || f.includes("colour") || f.includes("night")) ||
                 name.includes("color") || name.includes("colour");
        }
        if (rfLower === "pt" || rfLower === "pan_tilt") {
          return cam.is_pt === true || formFactor.includes("pt") || feats.some(f => f === "pt" || f.includes("pan_tilt"));
        }
        if (rfLower === "ptz") {
          return cam.is_ptz === true || formFactor === "ptz" || (Number(cam.optical_zoom_x) > 1) || feats.some(f => f.includes("ptz")) || name.includes("ptz");
        }
        if (rfLower === "multi_lens" || rfLower === "multi-lens" || rfLower === "dual_lens") {
          return (cam as any).is_dual_lens === true || (cam as any).is_triple_lens === true || (cam as any).is_quad_lens === true ||
                 feats.some(f => f.includes("lens")) || formFactor.includes("lens") || name.includes("dual") || name.includes("triple");
        }
        return feats.includes(rfLower) || name.includes(rfLower);
      });
    });
    
    // Fallback: If strict feature matching eliminates ALL cameras, 
    // drop the filter so we don't return an invalid (camera-less) quote.
    if (filteredPool.length > 0) {
       pool = filteredPool;
    }
  }

  // 6b. Filter by explicit sensor preference (standard IR vs ColorVu)
  const sensorPref = String(selection.sensor_preference || "").toLowerCase().trim();
  if (sensorPref === "standard_ir") {
    const irFiltered = pool.filter(cam => {
      const isColor = cam.night_vision_type === "color" || 
        cam.night_vision_type === "dual_light" || 
        cam.night_vision_type === "starlight" ||
        (cam.features || []).some(f => {
          const fl = f.toLowerCase();
          return fl.includes("color") || fl.includes("colour") || fl.includes("dual_light");
        }) ||
        (cam.technical_name + " " + cam.display_name).toLowerCase().includes("colorvu") ||
        (cam.technical_name + " " + cam.display_name).toLowerCase().includes("full color");
      return !isColor;
    });
    if (irFiltered.length > 0) {
      pool = irFiltered;
    }
  } else if (sensorPref === "colorvu" || sensorPref === "color") {
    const colorFiltered = pool.filter(cam => {
      const isColor = cam.night_vision_type === "color" || 
        cam.night_vision_type === "dual_light" || 
        cam.night_vision_type === "starlight" ||
        (cam.features || []).some(f => {
          const fl = f.toLowerCase();
          return fl.includes("color") || fl.includes("colour") || fl.includes("dual_light");
        }) ||
        (cam.technical_name + " " + cam.display_name).toLowerCase().includes("colorvu") ||
        (cam.technical_name + " " + cam.display_name).toLowerCase().includes("full color");
      return isColor;
    });
    if (colorFiltered.length > 0) {
      pool = colorFiltered;
    }
  }

  // Filter by Max Budget (Total Quote Value Forward-Estimation)
  if (selection.max_budget) {
    const budgetFiltered = pool.filter(cam => {
      const predictedTotal = estimateQuoteTotal(cam, selection, products, addons, settings, tech);
      return predictedTotal <= selection.max_budget!;
    });
    // Fallback: If strict budget matching eliminates ALL cameras, keep the cheapest camera available
    if (budgetFiltered.length > 0) {
      pool = budgetFiltered;
    } else {
      // If budget is impossibly low, we sort by price and just take the absolute cheapest one
      pool.sort((a, b) => a.unit_price - b.unit_price);
      pool = [pool[0]];
    }
  }

  // Always sort ascending by price for deterministic results
  pool.sort((a, b) => a.unit_price - b.unit_price);

  if (pool.length === 0) return undefined;

  // Use explicit option number if provided (1, 2, 3)
  // But wait, CompareCards relies on 1,2,3 to mean Budget, Recommended, Premium!
  if (selection.selected_camera_option) {
    const opt = selection.selected_camera_option;
    if (opt === 1 || selection.plan_type === "budget") {
      // 1. Budget: Absolute lowest price
      return pool[0];
    } else if (opt === 3 || selection.plan_type === "premium") {
      // 3. Highest resolution / top specification
      return pool[pool.length - 1];
    } else {
      // 2. Recommended / Smart Choice
      if (pool.length <= 2) return pool[pool.length - 1];
      

      const medianIdx = Math.floor(pool.length / 2);
      const medianPrice = pool[medianIdx].unit_price;

      // ── Focus Product (Silent Margin Boost) ─────────────────
      // Find active focus products (is_focus_product === true AND unexpired)
      const now = new Date().toISOString();
      const focusProducts = pool.filter(cam => {
        if (!cam.is_focus_product) return false;
        // Check expiration if set
        if (cam.focus_active_until && typeof cam.focus_active_until === 'string') {
           if (now > cam.focus_active_until) return false;
        }
        // Guardrail: Only boost if price is within ±30% of median
        // This prevents forcing an ₹80,000 8MP camera when the median is ₹20,000
        const isWithinBudgetGuardrail = cam.unit_price >= (medianPrice * 0.7) && cam.unit_price <= (medianPrice * 1.3);
        return isWithinBudgetGuardrail;
      });

      if (focusProducts.length > 0) {
        // Sort by boost priority (highest first)
        focusProducts.sort((a, b) => (b.focus_boost_priority || 50) - (a.focus_boost_priority || 50));
        return focusProducts[0];
      }
      
      // ── Fallback Property-Aware Logic ───────────────────────
      const propStr = String(selection.property_type);
      if (propStr === "factory" || propStr === "warehouse" || propStr === "office" || propStr === "shop") {
        // Find a high-spec camera near the 60th-80th percentile
        // Prioritize cameras with 4MP+, audio, or PTZ
        const highSpec = pool.slice(Math.floor(pool.length / 2)).find(cam => {
          const feats = (cam.features || []).join(" ").toLowerCase();
          const name = (cam.technical_name || "").toLowerCase();
          return feats.includes("mic") || feats.includes("audio") || feats.includes("2-way") || feats.includes("two-way") || feats.includes("ptz") || name.includes("4mp") || name.includes("5mp") || name.includes("8mp");
        });
        return highSpec || pool[Math.floor(pool.length * 0.7)]; // Fallback to 70th percentile
      } else {
        // Residential (home, bungalow) -> Median price / solid value
        return pool[medianIdx];
      }
    }
  }

  // Fallback to plan_type if option number is not provided (should not happen with new logic, but safe)
  if (selection.plan_type === "budget" || sensorPref === "standard_ir") {
     return pool[0];
  } else if (selection.plan_type === "premium") {
     return pool[pool.length - 1];
  } else {
     return pool[Math.floor(pool.length / 2)];
  }
}

function resolveRecorder(selection: ConfiguratorSelection, products: Product[], tech: string, requiredMaxMP?: number) {
  const isAvailable = (p: Product) => p.is_active && p.stock_status !== "discontinued" && p.is_deleted !== true && p.is_quotation_eligible !== false;
  const isIP = String(tech || "").toUpperCase() === "IP";
  const targetMP = requiredMaxMP || parseResolutionMP(selection.resolution_preference || "2MP");

  if (selection.selected_recorder_id) {
    if (selection.selected_recorder_id === "none") return undefined;
    const rec = products.find(p => p.id === selection.selected_recorder_id);
    if (rec && isAvailable(rec) && isTechMatch(rec, tech)) {
      const recChannels = getProductChannelCapacity(rec);
      const recMaxMP = getRecorderMaxSupportedMP(rec);
      const name = `${rec.technical_name || ""} ${rec.display_name || ""} ${(rec.tags || []).join(" ")}`.toLowerCase();
      const techMismatch = (isIP && name.includes("dvr") && !name.includes("nvr")) || (!isIP && name.includes("nvr") && !name.includes("dvr"));

      // Strictly verify hardware separation, resolution compatibility, and camera count capacity
      if (!techMismatch && recMaxMP >= targetMP && recChannels >= selection.camera_count) {
        // If camera count is small (<= 4) and recorder is >= 8ch, check if smaller compatible recorders exist
        if (selection.camera_count <= 4 && recChannels >= 8) {
          const smallerExists = products.some(p => 
            p.category === "recorder" && 
            isAvailable(p) && 
            isTechMatch(p, tech) && 
            getRecorderMaxSupportedMP(p) >= targetMP &&
            getProductChannelCapacity(p) >= selection.camera_count && 
            getProductChannelCapacity(p) < recChannels
          );
          if (!smallerExists) return rec;
        } else {
          return rec;
        }
      }
    }
    // Disqualified or incompatible pinned recorder - fall through to auto-resolution!
  }

  const targetUpper = String(tech || "HD").toUpperCase();
  if (targetUpper === "WIFI" || targetUpper === "WIRELESS") return undefined;

  const compatibleRecorders = products.filter(p => {
    if (p.category !== "recorder" || !isAvailable(p)) return false;
    if (!isTechMatch(p, tech)) return false;

    // Strict hardware separation: DVR for HD, NVR for IP (Specifications first)
    const recType = String((p as any).recorder_type || "").toUpperCase();
    const name = `${p.technical_name || ""} ${p.display_name || ""} ${(p.tags || []).join(" ")}`.toLowerCase();
    if (isIP) {
      if (recType === "DVR") return false;
      if (name.includes("dvr") && !name.includes("nvr")) return false;
    } else {
      if (recType === "NVR") return false;
      if (name.includes("nvr") && !name.includes("dvr")) return false;
    }

    if (getProductChannelCapacity(p) < selection.camera_count) return false;

    // Technical Compatibility: Recorder must support at least the camera's resolution
    const recMaxMP = getRecorderMaxSupportedMP(p);
    if (recMaxMP < targetMP) {
      return false; // Cannot run higher MP camera on a lower MP recorder
    }

    return true;
  });

  if (compatibleRecorders.length === 0) return undefined;

  // Handle Brand Matching
  const brandPref = selection.brand_preference;
  const isBudget = brandPref === "Budget" || brandPref === "Budget Brand";
  const isSpecificBrand = brandPref && brandPref !== "all" && brandPref !== "Budget" && brandPref !== "Budget Brand";

  let candidates = compatibleRecorders;

  if (isSpecificBrand) {
    const brandMatched = compatibleRecorders.filter(p => isBrandMatch(p, brandPref!));
    if (brandMatched.length > 0) {
      candidates = brandMatched;
    }
  } else if (isBudget) {
    const budgetMatched = compatibleRecorders.filter(p => p.brand?.toLowerCase().includes("budget") || p.display_name?.toLowerCase().includes("budget"));
    if (budgetMatched.length > 0) {
      candidates = budgetMatched;
    }
  }

  // Sort strategy:
  // 1. Channel count (smallest channel tier that fits: 4Ch < 8Ch < 16Ch < 32Ch)
  // 2. Lowest Price: If a 5MP recorder is cheaper than a 2MP recorder, it will naturally be chosen here!
  candidates.sort((a, b) => {
    const aCh = getProductChannelCapacity(a);
    const bCh = getProductChannelCapacity(b);
    if (aCh !== bCh) return aCh - bCh;

    return (a.unit_price || 0) - (b.unit_price || 0);
  });

  return candidates[0];
}

/** Safely resolves storage capacity in TB from a product.
 *  Prefers dedicated storage fields, falls back to TB/GB name parsing.
 */
function resolveHDDCapacity(product: Addon & { storage_tb?: number; storage_capacity_tb?: number; capacity?: string }): number {
  if (typeof product.storage_tb === "number" && product.storage_tb > 0) {
    return product.storage_tb;
  }
  if (typeof product.storage_capacity_tb === "number" && product.storage_capacity_tb > 0) {
    return product.storage_capacity_tb;
  }

  const text = (product.technical_name || "") + " " + (product.display_name || "") + " " + (product.capacity || "");
  const tbMatch = text.match(/(\d+(?:\.\d+)?)\s*TB/i);
  if (tbMatch) return parseFloat(tbMatch[1]);

  const gbMatch = text.match(/(\d+(?:\.\d+)?)\s*GB/i);
  if (gbMatch) {
    const gb = parseFloat(gbMatch[1]);
    return gb >= 100 ? gb / 1000 : gb;
  }

  // Last resort: any leading number, only if TB or GB is in the name
  const numMatch = text.match(/(\d+)/);
  if (numMatch && text.match(/TB|GB/i)) {
    const val = parseFloat(numMatch[1]);
    return val >= 100 ? val / 1000 : val;
  }
  return 0;
}

function resolveHDD(selection: ConfiguratorSelection, addons: Addon[], tech: string, recorder?: Product, cameraProduct?: Product, settings?: AppSettings) {
  if (selection.selected_storage_id) {
    if (selection.selected_storage_id === "none") return undefined; // Explicit no-storage request
    const pinned = addons.find(a => a.id === selection.selected_storage_id);
    if (pinned && pinned.is_active !== false && (pinned as any).is_deleted !== true) {
      return pinned;
    }
  }

  const recordingDays = selection.recording_days ?? 7;
  if (recordingDays === 0) return undefined;

  const hdds = addons.filter(a => a.category === "storage" && a.is_active !== false && (a as any).is_deleted !== true);
  if (hdds.length === 0) return undefined;

  const upperTech = String(tech || "").toUpperCase();
  if (upperTech === "WIFI" || upperTech === "WIRELESS") {
    const sdCards = hdds.filter(a => {
      const name = (a.display_name || "").toLowerCase();
      return (a as any).storage_type === "Micro SD" || 
             name.includes("sd card") || 
             name.includes("sdcard") || 
             name.includes("micro sd") || 
             name.includes("microsd") || 
             name.includes("memory card");
    });
    if (sdCards.length > 0) {
      // 1. Bitrate determination based on camera resolution (H.265 baseline)
      const res = String(selection.resolution_preference || cameraProduct?.resolution || "").toUpperCase();
      let baseGbPerDay = 10.5; // Default 2MP continuous baseline
      if (res.includes("8MP") || res.includes("4K") || res.includes("6MP")) baseGbPerDay = 25.0;
      else if (res.includes("4MP") || res.includes("3MP") || res.includes("5MP")) baseGbPerDay = 16.0;
      else baseGbPerDay = 10.5;

      // 2. Recording Mode: Continuous (1.0) vs Smart Motion (0.43 -> ~4.5GB for 2MP)
      const recordingMode = (selection as any).recording_mode || "motion";
      const modeMultiplier = recordingMode === "motion" ? 0.43 : 1.0;

      // 3. TARGET FOR SINGLE CAMERA (each camera has independent MicroSD slot)
      const singleCameraDailyGb = Math.max(3.0, Math.round(baseGbPerDay * modeMultiplier * 10) / 10);
      const requiredCardGb = singleCameraDailyGb * recordingDays;

      const getCardGb = (c: any): number => {
        if (typeof c.storage_capacity_gb === "number" && c.storage_capacity_gb > 0) {
          return c.storage_capacity_gb;
        }
        const text = `${c.display_name || ""} ${c.technical_name || ""} ${c.capacity || ""}`;
        const match = text.match(/(\d+)\s*GB/i);
        if (match) return parseInt(match[1], 10);
        return 32;
      };

      // 4. Cap MicroSD cards by the camera's max supported capacity (defaults to 128GB for safety)
      const maxCameraCardGb = cameraProduct?.max_sd_capacity_gb || 128;
      const eligibleCards = sdCards.filter(c => getCardGb(c) <= maxCameraCardGb);
      const candidates = eligibleCards.length > 0 ? eligibleCards : sdCards;

      // 5. Find cheapest active card that satisfies requiredCardGb within camera hardware support
      const sortedCards = [...candidates].sort((a, b) => getCardGb(a) - getCardGb(b));
      let chosenCard = sortedCards.find(c => getCardGb(c) >= requiredCardGb);

      let storageOverflow = false;
      if (!chosenCard) {
        // Exceeds max card capacity supported by camera or available in catalog
        chosenCard = sortedCards[sortedCards.length - 1];
        storageOverflow = true;
      }

      const chosenCapGb = getCardGb(chosenCard);
      const approxDays = Math.max(1, Math.floor(chosenCapGb / singleCameraDailyGb));
      const modeLabel = recordingMode === "motion" ? "Motion" : "24×7";

      return {
        ...chosenCard,
        display_name: `${chosenCard.display_name} (~${approxDays} Days Backup per Camera · ${modeLabel})`,
        approx_days: approxDays,
        storage_overflow: storageOverflow,
        storage_type: "Micro SD",
        capacity_gb: chosenCapGb
      };
    }
    return undefined;
  }

  // 1. Bitrate & Daily GB determination based on technology & resolution (Surveillance Industry Standard)
  const isIP = upperTech.includes("IP");
  const res = String(selection.resolution_preference || cameraProduct?.resolution || "").toUpperCase();
  const numMP = parseResolutionMP(res || cameraProduct || "2MP");

  let baseDailyGb = 14.0; // Modern H.265 / H.265+ encoding (industry standard across HD & IP)
  if (numMP >= 7.5) {
    baseDailyGb = 35.0; // 8MP / 4K
  } else if (numMP >= 3.5) {
    baseDailyGb = 20.0; // 4MP / 5MP / 6MP
  } else {
    baseDailyGb = 14.0; // 2MP, 2.4MP, 3MP baseline
  }

  // 2. Recording mode: Continuous (1.0) vs Smart Motion (0.85 sustained daytime activity)
  const recordingMode = (selection as any).recording_mode || "continuous";
  const modeMultiplier = recordingMode === "motion" ? 0.85 : 1.0;

  // 3. Effective daily GB per camera and total required GB across all wired cameras
  const effectiveDailyGb = Math.round(baseDailyGb * modeMultiplier * 10) / 10;
  const cameraCount = Math.max(1, selection.camera_count || 1);
  const totalDailyGb = cameraCount * effectiveDailyGb;
  const requiredGB = totalDailyGb * recordingDays;
  const requiredTB = requiredGB / 1000;

  // 4. Compression indicator for display note
  const compression = isIP ? "H.265" : ((recorder?.compression as string) || "H.265");

  // 5. In-stock hard disks only
  const isAvailable = (p: any) => 
    p.is_active !== false && 
    (p as any).is_deleted !== true &&
    p.stock_status !== "out_of_stock" && 
    p.stock_status !== "on_order" && 
    p.stock_status !== "discontinued" && 
    (p.stock_quantity === undefined || p.stock_quantity > 0);

  const hardDisks = hdds.filter(a => {
    const name = a.display_name.toLowerCase();
    return !((a as any).storage_type === "Micro SD" || name.includes("sd card") || name.includes("sdcard") || name.includes("micro sd") || name.includes("microsd") || name.includes("memory card"));
  });
  if (hardDisks.length === 0) return undefined;

  const inStockDisks = hardDisks.filter(isAvailable);
  const candidateDisks = inStockDisks.length > 0 ? inStockDisks : hardDisks;

  // 6. Quality-Tier Storage Selection:
  // - Budget/Economy quotes prefer Budget Brand / Refurbished HDDs.
  // - Standard/Premium branded quotes prefer 100% Genuine Surveillance HDDs (Seagate SkyHawk / WD Purple).
  const preferredStorageBrand = String((selection as any).preferred_storage_brand || (selection as any).target_storage_brand || "").toLowerCase().trim();
  const isBudgetBrand = 
    selection.brand_preference === "budget" || 
    (selection.brand_preference || "").toLowerCase().includes("budget") ||
    (selection.brand_preference || "").toLowerCase().includes("a+");
  const isEconomyStorage = (selection as any).is_economy_storage === true || (selection as any).target_storage_tb === 0.5 || selection.recording_days === 7;
  const isBudgetDriveRequested = preferredStorageBrand === "budget" || preferredStorageBrand.includes("refurbished");
  const isBudgetRequested = isBudgetBrand || isEconomyStorage || isBudgetDriveRequested;

  const eligibleDisks = candidateDisks.filter(d => {
    const isBud = (d.brand || "").toLowerCase().includes("budget") || 
                  (d.id || "").startsWith("HDD-BUD") ||
                  (d.brand || "").toLowerCase().includes("pullout") || 
                  (d.brand || "").toLowerCase().includes("pull out") || 
                  (d.display_name || "").toLowerCase().includes("pull out") || 
                  (d.display_name || "").toLowerCase().includes("pullout");
    if (isBudgetRequested) return true; // Budget packages can use budget/refurbished drives
    return !isBud; // Branded quotes (CP Plus, Hikvision, etc.) must use Genuine Surveillance HDDs
  });
  const disksToUse = eligibleDisks.length > 0 ? eligibleDisks : candidateDisks;

  // Sort by capacity, then price
  disksToUse.sort((a, b) => {
    const capDiff = resolveHDDCapacity(a) - resolveHDDCapacity(b);
    if (capDiff !== 0) return capDiff;
    return (a.unit_price || 0) - (b.unit_price || 0);
  });

  // Support explicit target capacity & preferred storage brand
  let explicitTargetTB = (selection as any).target_storage_tb;
  if (!explicitTargetTB && selection.recording_days && (selection.camera_count || 4) <= 8) {
    if (selection.recording_days === 7 || (selection as any).is_economy_storage) explicitTargetTB = 0.5;
    else if (selection.recording_days === 15) explicitTargetTB = 1.0;
    else if (selection.recording_days === 30) explicitTargetTB = 2.0;
    else if (selection.recording_days === 60) explicitTargetTB = 4.0;
  }
  let chosenHdd: any = undefined;

  let brandDisks = disksToUse;
  if (preferredStorageBrand && preferredStorageBrand !== "all") {
    const matched = disksToUse.filter(h => {
      const bName = String(h.brand || "").toLowerCase();
      const dName = String(h.display_name || "").toLowerCase();
      if (preferredStorageBrand === "wd" || preferredStorageBrand.includes("purple") || preferredStorageBrand.includes("western")) {
        return bName === "wd" || bName.includes("western") || dName.includes("wd") || dName.includes("purple");
      }
      if (preferredStorageBrand === "seagate" || preferredStorageBrand.includes("skyhawk")) {
        return bName.includes("seagate") || dName.includes("skyhawk");
      }
      if (preferredStorageBrand === "toshiba" || preferredStorageBrand.includes("s300")) {
        return bName.includes("toshiba") || dName.includes("toshiba") || dName.includes("s300");
      }
      if (preferredStorageBrand === "budget" || preferredStorageBrand.includes("refurbished")) {
        return bName.includes("budget") || (h.id || "").startsWith("HDD-BUD") || dName.includes("budget");
      }
      return bName.includes(preferredStorageBrand) || dName.includes(preferredStorageBrand);
    });
    if (matched.length > 0) {
      brandDisks = matched;
    }
  }

  if (explicitTargetTB) {
    chosenHdd = brandDisks.find(h => Math.abs(resolveHDDCapacity(h) - explicitTargetTB) < 0.1);
    if (!chosenHdd && brandDisks !== disksToUse) {
      chosenHdd = disksToUse.find(h => Math.abs(resolveHDDCapacity(h) - explicitTargetTB) < 0.1);
    }
  }

  // If no explicit target or not found, find best fit HDD that satisfies required storage with 15% engineering tolerance
  if (!chosenHdd) {
    chosenHdd = brandDisks.find(h => resolveHDDCapacity(h) >= (requiredTB * 0.85));
    if (!chosenHdd && brandDisks !== disksToUse) {
      chosenHdd = disksToUse.find(h => resolveHDDCapacity(h) >= (requiredTB * 0.85));
    }
  }
  let storageOverflow = false;
  let storageOverflowInfo: any = undefined;
  if (!chosenHdd) {
    // Storage requirement exceeds largest available drive. Pick largest drive as best-effort.
    chosenHdd = disksToUse[disksToUse.length - 1];
    storageOverflow = true;
    const largestCapacityTB = resolveHDDCapacity(chosenHdd);
    storageOverflowInfo = {
      required_tb: Number(requiredTB.toFixed(2)),
      available_tb: largestCapacityTB,
      shortfall_tb: Number((requiredTB - largestCapacityTB).toFixed(2)),
      required_gb: requiredGB,
      camera_count: cameraCount,
      recording_days: recordingDays,
      recording_mode: recordingMode,
      daily_gb_per_camera: effectiveDailyGb,
      message: `Customer requires ${requiredTB.toFixed(1)}TB storage but the largest available HDD is ${largestCapacityTB}TB. A custom configuration is needed. Our team will contact you to arrange the right BOM for your requirement.`
    };
  }

  // 7. Calculate realistic actual backup days based on chosen drive (strictly inversely proportional to camera count)
  const capacityTB = resolveHDDCapacity(chosenHdd);
  const capacityGB = capacityTB * 1000;
  const approxDays = Math.max(1, Math.floor(capacityGB / (totalDailyGb || 1)));

  // 8. Return enriched HDD with approx backup days in display name
  const modeLabel = recordingMode === "motion" ? "Motion" : "24×7";
  const backupNote = storageOverflow
    ? `(Approx. ${approxDays} Days Backup · ${modeLabel} @ ${compression} · ⚠️ ${recordingDays} Days requires ${requiredTB.toFixed(1)}TB)`
    : `(Approx. ${approxDays} Days Backup · ${modeLabel} @ ${compression})`;

  const isRefurbished = 
    (chosenHdd.brand || "").toLowerCase().includes("budget") ||
    (chosenHdd.display_name || "").toLowerCase().includes("budget") ||
    (chosenHdd.id || "").startsWith("HDD-BUD") ||
    capacityTB <= 0.5;

  return {
    ...chosenHdd,
    display_name: `${chosenHdd.display_name} ${backupNote}`,
    approx_days: approxDays,
    compression_used: compression,
    storage_overflow: storageOverflow,
    storage_overflow_info: storageOverflowInfo,
    is_refurbished: isRefurbished,
    warranty_months: isRefurbished ? 12 : 36
  };
}

function resolveTransmission(selection: ConfiguratorSelection, addons: Addon[], tech: string) {
  const isIP = String(tech || "").toUpperCase() === "IP";

  const isPoe = (p: Addon | Product) => {
    const item = p as any;
    const name = `${item.technical_name || ""} ${item.display_name || ""} ${(item.tags || []).join(" ")} ${item.sku || ""}`.toLowerCase();
    const isRouterOrAccessory = name.includes("router") || name.includes("4g") || name.includes("sim") || name.includes("injector") || name.includes("cable") || name.includes("splitter");
    return (name.includes("poe") || name.includes("p.o.e") || name.includes("p-o-e")) && !name.includes("adapter") && !isRouterOrAccessory;
  };

  const isSmps = (p: Addon | Product) => {
    const item = p as any;
    const name = `${item.technical_name || ""} ${item.display_name || ""} ${(item.tags || []).join(" ")} ${item.sku || ""}`.toLowerCase();
    const isRouterOrAccessory = name.includes("router") || name.includes("4g") || name.includes("sim") || name.includes("injector") || name.includes("cable") || name.includes("splitter");
    const isSingleAdapter = (name.includes("adapter") || name.includes("pin") || name.includes("0.5a") || name.includes("0.6a")) && !name.includes("smps") && !name.includes("4ch") && !name.includes("8ch");
    return (name.includes("psu") || name.includes("smps") || name.includes("power")) && !(name.includes("poe") || name.includes("p.o.e") || name.includes("p-o-e")) && !isRouterOrAccessory && (!isSingleAdapter || selection.camera_count === 1);
  };

  const getCapacity = (a: any) => {
    const cap = getProductChannelCapacity(a);
    if (cap > 0) return cap;
    if (a.max_cameras && a.max_cameras > 0) return a.max_cameras;
    const name = `${a.technical_name || ""} ${a.display_name || ""}`.toLowerCase();
    if (name.includes("adapter") || name.includes("pin") || name.includes("0.5a") || name.includes("0.6a") || name.includes("1a")) {
      return 1;
    }
    const ampMatch = name.match(/(\d+)\s*(?:a|amp|amperes?)\b/i);
    if (ampMatch) {
      const amps = parseInt(ampMatch[1], 10);
      if (amps >= 20) return 16;
      if (amps >= 10) return 8;
      if (amps >= 5) return 4;
      if (amps >= 2) return 2;
    }
    return 1;
  };

  const withMaxCameras = <T extends Record<string, any>>(item: T, cap: number): T => ({
    ...item,
    max_cameras: cap,
  });

  if (selection.selected_power_id) {
    const pinned = addons.find(a => a.id === selection.selected_power_id);
    if (pinned && pinned.is_active !== false && (pinned as any).is_deleted !== true) {
      const matchTech = isTechMatch(pinned, tech);
      const matchHardware = isIP ? isPoe(pinned) : isSmps(pinned);
      const cap = getCapacity(pinned);
      if (matchTech && matchHardware && cap >= selection.camera_count) {
        return withMaxCameras(pinned, cap);
      }
    }
    // Disqualified or incompatible pinned power supply - fall through to auto-resolution!
  }

  const options = addons.filter(a => {
    if (a.is_active === false || (a as any).is_deleted === true) return false;
    const cat = (a.category || "").toLowerCase();
    const isPowerCat = cat.includes("power") || cat.includes("transmission") || cat.includes("switch") || cat.includes("network") || cat.includes("addon");
    if (!isPowerCat) return false;
    
    if (isIP) {
      return isPoe(a) && isTechMatch(a, "IP");
    } else {
      return isSmps(a) && isTechMatch(a, "HD");
    }
  });

  const sortPowerDevices = (arr: any[]) => {
    return arr.sort((a, b) => {
      const aCh = getCapacity(a);
      const bCh = getCapacity(b);
      if (isIP) {
        if (aCh !== bCh) return aCh - bCh;
        return (a.unit_price || a.price || 0) - (b.unit_price || b.price || 0);
      } else {
        const pDiff = (a.unit_price || a.price || 0) - (b.unit_price || b.price || 0);
        if (pDiff !== 0) return pDiff;
        return aCh - bCh;
      }
    });
  };

  if (options.length === 0) {
    // Fallback: If strict category filters fail, search all addons
    const fallbackOptions = addons.filter(a => {
      if (a.is_active === false || (a as any).is_deleted === true) return false;
      if (isIP) return isPoe(a);
      return isSmps(a);
    });
    
    if (fallbackOptions.length === 0) return undefined;
    
    const validFallbacks = fallbackOptions.filter(o => getCapacity(o) >= selection.camera_count);
    if (validFallbacks.length > 0) {
      sortPowerDevices(validFallbacks);
      const fallback = validFallbacks[0];
      return withMaxCameras(fallback, getCapacity(fallback));
    }
    
    fallbackOptions.sort((a, b) => getCapacity(b) - getCapacity(a));
    const fallback = fallbackOptions[0];
    return withMaxCameras(fallback, getCapacity(fallback));
  }

  const validOptions = options.filter(o => getCapacity(o) >= selection.camera_count);
  
  if (validOptions.length === 0) {
    // If none meet capacity, pick the largest one available
    options.sort((a, b) => getCapacity(b) - getCapacity(a));
    const finalTrans = options[0];
    return withMaxCameras(finalTrans, getCapacity(finalTrans));
  }

  // Handle Brand Matching for Power Supplies / PoE
  const brandPref = selection.brand_preference;
  const isBudget = brandPref === "Budget" || brandPref === "Budget Brand";
  const isSpecificBrand = brandPref && brandPref !== "all" && brandPref !== "Budget" && brandPref !== "Budget Brand";

  let candidates = validOptions;
  if (isSpecificBrand) {
    const brandMatched = validOptions.filter(p => isBrandMatch(p as Product, brandPref!));
    if (brandMatched.length > 0) {
      candidates = brandMatched;
    }
  } else if (isBudget) {
    const budgetMatched = validOptions.filter(p => p.brand?.toLowerCase().includes("budget") || p.display_name?.toLowerCase().includes("budget"));
    if (budgetMatched.length > 0) {
      candidates = budgetMatched;
    }
  }

  sortPowerDevices(candidates);
  const finalTrans = candidates[0];
  return finalTrans ? withMaxCameras(finalTrans, getCapacity(finalTrans)) : undefined;
}

function resolveUnitPrice(product: Product, qty: number) {
  if (product.bulk_discount_threshold && qty >= product.bulk_discount_threshold) {
    return product.bulk_unit_price || product.unit_price || 0;
  }
  return product.unit_price || 0;
}

/**
 * Generates an authoritative pricing snapshot for a resolved system configuration.
 * Consolidates margin engine calculations, catalog pricing, addons, labor, and cabling.
 */
export function generatePricingSnapshot(
  resolvedSystem: ResolvedSystem,
  req: CCTVRequirement,
  rawAddons: any[] = [],
  selectedAddonIds: string[] = [],
  settings: AppSettings,
  activeOffer?: any,
  referralDiscountPercent: number = 0,
  referralDiscountFlat: number = 0,
  rawProducts: Product[] = []
): QuoteDelivery {
  const engineGst = normalizeGstPercent(settings?.gst_rate, 18);
  const addons = (rawAddons || []).map((a) => normalizeExGstItemToGstPaid(a, engineGst));
  const products = (rawProducts || []).map((p) => normalizeExGstItemToGstPaid(p, engineGst));
  const normalizedSystem: ResolvedSystem = resolvedSystem
    ? {
        ...resolvedSystem,
        cameras: (resolvedSystem.cameras || []).map((c: any) => ({
          ...c,
          product: normalizeExGstItemToGstPaid(c.product, engineGst),
        })),
        recorder: resolvedSystem.recorder
          ? normalizeExGstItemToGstPaid(resolvedSystem.recorder, engineGst)
          : resolvedSystem.recorder,
        storage: resolvedSystem.storage
          ? normalizeExGstItemToGstPaid(resolvedSystem.storage, engineGst)
          : resolvedSystem.storage,
        power: resolvedSystem.power
          ? normalizeExGstItemToGstPaid(resolvedSystem.power, engineGst)
          : resolvedSystem.power,
        cables: (resolvedSystem.cables || []).map((c: any) => ({
          ...c,
          product: normalizeExGstItemToGstPaid(c.product, engineGst),
        })),
        accessories: (resolvedSystem.accessories || []).map((a: any) => ({
          ...a,
          product: normalizeExGstItemToGstPaid(a.product, engineGst),
        })),
      }
    : resolvedSystem;
  resolvedSystem = normalizedSystem;
  const rawReqCount = req?.camera_count;
  const resolvedCameraCount = Array.isArray(resolvedSystem?.cameras)
    ? resolvedSystem.cameras.reduce((sum, cam) => sum + (Number(cam?.qty) || 0), 0)
    : 0;
  const invalidReqCount =
    rawReqCount !== undefined &&
    rawReqCount !== null &&
    (!Number.isFinite(Number(rawReqCount)) || Number(rawReqCount) <= 0);

  if (invalidReqCount || resolvedCameraCount <= 0) {
    const gstRate = normalizeGstPercent(settings?.gst_rate);
    return {
      error: true,
      error_message: "At least 1 camera is required for a quotation.",
      plan_type: resolvedSystem?.plan_type || "custom",
      technology: resolvedSystem?.plan_type?.split("_")[0] || "HD",
      items: [],
      addons: [],
      base_hardware_cost: 0,
      cabling_cost: 0,
      labor_cost: 0,
      addons_total: 0,
      gross_subtotal: 0,
      referral_discount: 0,
      net_taxable_amount: 0,
      gst_rate: gstRate,
      gst_amount: 0,
      total_payable: 0,
      total_purchase_cost: 0,
      gross_profit_value: 0,
      gross_profit_percent: 0,
      margin_warnings: ["Invalid camera count: at least 1 camera is required."],
      recommendation_reasons: [],
      margin_breakup: calculateQuotationProfitBreakup(null, settings)
    };
  }

  const lineItems: any[] = [];
  const quoteAddons: any[] = [];
  
  let totalPurchaseCost = 0;
  let baseHardwareCost = 0;
  let cablingCost = 0;
  let laborCost = 0;
  let addonsTotal = 0;
  const marginWarnings: string[] = [];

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
  // CRITICAL: Settings stores gst_rate as an integer (e.g. 18 for 18%).
  // The margin engine's calculateDocumentTotals() expects it as a decimal (e.g. 0.18).
  // Normalize here to prevent 1800% GST calculation bug.
  if (marginPolicy.gst_rate > 1) {
    marginPolicy.gst_rate = marginPolicy.gst_rate / 100;
  }
  const planType = (resolvedSystem.plan_type || "recommended") as PlanType;

  const resolveAuthUnitPrice = (prod: any, qty: number): number | undefined => {
    if (!prod) return undefined;
    const resolved = resolveUnitPrice(prod, qty);
    if (typeof resolved === "number" && Number.isFinite(resolved) && resolved > 0) {
      return resolved;
    }
    const fallbackPrice = Number(prod.price ?? 0);
    return Number.isFinite(fallbackPrice) && fallbackPrice > 0 ? fallbackPrice : undefined;
  };

  // 1. Cameras
  for (const cam of resolvedSystem.cameras) {
    const qty = cam.qty;
    const baseCost = cam.product.base_cost ?? cam.product.unit_price ?? 0;
    const authUnitPrice = resolveAuthUnitPrice(cam.product, qty);
    const calc = MarginEngine.calculateUnitPricing(baseCost, cam.product.category, planType, marginPolicy, cam.product.brand, authUnitPrice);
    
    lineItems.push({
      product_id: cam.product.id,
      display_name: cam.product.display_name,
      qty,
      unit_price: calc.sellingPriceExTax,
      line_total: roundCurrency(calc.sellingPriceExTax * qty),
      base_cost_at_quote: baseCost,
      stock_status_at_quote: cam.product.stock_status,
      brand: cam.product.brand,
      hsn_code: cam.product.hsn_code || "8525",
      gst_rate: cam.product.gst_rate ?? 18
    });
    baseHardwareCost += roundCurrency(calc.sellingPriceExTax * qty);
    totalPurchaseCost += calc.workingCost * qty;
  }

  // 2. Recorder
  if (resolvedSystem.recorder) {
    const baseCost = resolvedSystem.recorder.base_cost ?? resolvedSystem.recorder.unit_price ?? 0;
    const authUnitPrice = resolveAuthUnitPrice(resolvedSystem.recorder, 1);
    const calc = MarginEngine.calculateUnitPricing(baseCost, resolvedSystem.recorder.category, planType, marginPolicy, resolvedSystem.recorder.brand, authUnitPrice);
    lineItems.push({
      product_id: resolvedSystem.recorder.id,
      display_name: resolvedSystem.recorder.display_name,
      qty: 1,
      unit_price: calc.sellingPriceExTax,
      line_total: calc.sellingPriceExTax,
      base_cost_at_quote: baseCost,
      stock_status_at_quote: resolvedSystem.recorder.stock_status,
      brand: resolvedSystem.recorder.brand,
      hsn_code: resolvedSystem.recorder.hsn_code || "8521",
      gst_rate: resolvedSystem.recorder.gst_rate ?? 18
    });
    baseHardwareCost += calc.sellingPriceExTax;
    totalPurchaseCost += calc.workingCost;
  }

  // 3. Storage
    if (resolvedSystem.storage) {
      const nameStr = (resolvedSystem.storage.display_name || "").toLowerCase();
      const isSdCard = resolvedSystem.storage.category === "memory_card" || nameStr.includes("sd card") || nameStr.includes("micro sd") || nameStr.includes("memory card");
      const storageQty = isSdCard ? req.camera_count : 1;
      const baseCost = resolvedSystem.storage.base_cost ?? resolvedSystem.storage.unit_price ?? 0;
      const authUnitPrice = resolveAuthUnitPrice(resolvedSystem.storage, storageQty);
      const calc = MarginEngine.calculateUnitPricing(baseCost, "storage", planType, marginPolicy, resolvedSystem.storage.brand, authUnitPrice);

      lineItems.push({
        product_id: resolvedSystem.storage.id,
        display_name: resolvedSystem.storage.display_name,
        qty: storageQty,
        unit_price: calc.sellingPriceExTax,
        line_total: roundCurrency(calc.sellingPriceExTax * storageQty),
        base_cost_at_quote: baseCost,
        stock_status_at_quote: resolvedSystem.storage.stock_status,
        brand: resolvedSystem.storage.brand,
        hsn_code: resolvedSystem.storage.hsn_code || "8471",
        gst_rate: resolvedSystem.storage.gst_rate ?? 18
      });
      baseHardwareCost += roundCurrency(calc.sellingPriceExTax * storageQty);
      totalPurchaseCost += (calc.workingCost * storageQty);
    }

  // 4. Power Supply
    if (resolvedSystem.power) {
      let pwrQty = 1;
      const maxCams = resolvedSystem.power.max_cameras || resolvedSystem.power.channels || 0;
      if (maxCams > 0 && maxCams < req.camera_count) {
         pwrQty = Math.ceil(req.camera_count / maxCams);
      }
      const baseCost = resolvedSystem.power.base_cost ?? resolvedSystem.power.unit_price ?? 0;
      const authUnitPrice = resolveAuthUnitPrice(resolvedSystem.power, pwrQty);
      const calc = MarginEngine.calculateUnitPricing(baseCost, resolvedSystem.power.category, planType, marginPolicy, resolvedSystem.power.brand, authUnitPrice);

      lineItems.push({
        product_id: resolvedSystem.power.id,
        display_name: resolvedSystem.power.display_name,
        qty: pwrQty,
        unit_price: calc.sellingPriceExTax,
        line_total: roundCurrency(calc.sellingPriceExTax * pwrQty),
        base_cost_at_quote: baseCost,
        stock_status_at_quote: resolvedSystem.power.stock_status,
        brand: resolvedSystem.power.brand,
        hsn_code: resolvedSystem.power.hsn_code || "8504",
        gst_rate: resolvedSystem.power.gst_rate ?? 18
      });
      baseHardwareCost += roundCurrency(calc.sellingPriceExTax * pwrQty);
      totalPurchaseCost += (calc.workingCost * pwrQty);
    }

  // 5. Cable (Fetch from DB, fallback to settings)
  const isWirelessSnap = resolvedSystem.plan_type?.includes("Wireless") || (req as any).technology === "Wireless" || (req as any).technology_preference === "Wireless";
  const snapPowerWiringOption = (req as any).power_wiring_option;
  const snapTotalPowerMeters = (req as any).total_power_cable_meters;
  const snapNeedsPowerWire = isWirelessSnap && (
    snapPowerWiringOption === "wire_needed" || 
    (typeof snapTotalPowerMeters === "number" && snapTotalPowerMeters > 0)
  );

  if (resolvedSystem.cable_meters > 0 || snapNeedsPowerWire) {
    const isIP = resolvedSystem.plan_type?.includes("IP");
    const effectiveTech = isWirelessSnap ? "Wireless" : (isIP ? "IP" : "HD");
    const camBrand = resolvedSystem.cameras.length > 0 ? (resolvedSystem.cameras[0].product.brand || "budget") : "budget";
    
    const cabling = calculateCabling(req as any, settings, effectiveTech, undefined, 1.0, products, camBrand);
    
    lineItems.push(...cabling.items);
    cablingCost += cabling.totalRetail;
    totalPurchaseCost += cabling.totalCost;
  }
    
  // 6 & 7 counts: Wired camera count
  const wiredCameraCount = resolvedSystem.cameras.reduce((sum: number, c: any) => {
    const pTech = String(c.product?.technology || "").toLowerCase();
    const isWire = c.product?.technologies?.some((t: string) => String(t).toLowerCase() === "wireless" || String(t).toLowerCase() === "wifi") || pTech === "wireless" || pTech === "wifi";
    return isWire ? sum : (sum + Number(c.qty));
  }, 0);

  // 6. Connectors & Junction Boxes (Catalog-Backed SKUs first, synthetic fallback only if catalog lacks SKUs)
  if (wiredCameraCount > 0 || resolvedSystem.connectors_qty > 0) {
    const isIP = Boolean(resolvedSystem.plan_type?.includes("IP"));
    const isCat6Hd = !isIP && req?.cable_type === "cat6";
    const catalogPool = [...products, ...addons];
    const selectedAddonSet = new Set(selectedAddonIds || []);
    const hasUserConnectorAddon = catalogPool.some(p => selectedAddonSet.has(p.id) && p.category === "connector");
    const hasUserMountAddon = catalogPool.some(p => selectedAddonSet.has(p.id) && p.category === "camera_mount");

    const pushSnapAccessory = (prod: any, qty: number, fallbackCat: string) => {
      const hasPackMeta = Number(prod.pack_size ?? 0) > 1 || Number(prod.per_piece_cost ?? 0) > 0 || isPackAccessory(prod);
      if (hasPackMeta) {
        const solved = solvePackOrLooseKnapsack(prod, qty, Number(prod.margin_percentage ?? marginPolicy.margin_connectors ?? 50));
        if (solved.packCount > 0) {
          const calc = MarginEngine.calculateUnitPricing(
            solved.pricing.packBaseCost,
            prod.category || fallbackCat,
            planType,
            marginPolicy,
            prod.brand,
            solved.pricing.packUnitPrice
          );
          lineItems.push({
            product_id: prod.id || prod.sku,
            display_name: `${prod.display_name || prod.name} (Pack of ${solved.pricing.packSize})`,
            brand: prod.brand || "",
            category: "accessory",
            qty: solved.packCount,
            unit_price: calc.sellingPriceExTax,
            line_total: roundCurrency(calc.sellingPriceExTax * solved.packCount),
            ...(solved.pricing.packBaseCost > 0 ? { base_cost_at_quote: solved.pricing.packBaseCost } : {})
          });
          baseHardwareCost += roundCurrency(calc.sellingPriceExTax * solved.packCount);
          totalPurchaseCost += calc.workingCost * solved.packCount;
        }
        if (solved.looseQty > 0) {
          const calc = MarginEngine.calculateUnitPricing(
            solved.pricing.looseBaseCost,
            prod.category || fallbackCat,
            planType,
            marginPolicy,
            prod.brand,
            solved.pricing.looseUnitPrice
          );
          lineItems.push({
            product_id: prod.id || prod.sku,
            display_name: solved.pricing.isPack
              ? `${prod.display_name || prod.name} (Per Piece from Pack of ${solved.pricing.packSize})`
              : (prod.display_name || prod.name),
            brand: prod.brand || "",
            category: "accessory",
            qty: solved.looseQty,
            unit_price: calc.sellingPriceExTax,
            line_total: roundCurrency(calc.sellingPriceExTax * solved.looseQty),
            ...(solved.pricing.looseBaseCost > 0 ? { base_cost_at_quote: solved.pricing.looseBaseCost } : {})
          });
          baseHardwareCost += roundCurrency(calc.sellingPriceExTax * solved.looseQty);
          totalPurchaseCost += calc.workingCost * solved.looseQty;
        }
        return;
      }

      const baseCost = prod.base_cost ?? prod.unit_price ?? 0;
      const authUnitPrice = resolveAuthUnitPrice(prod, qty);
      const calc = MarginEngine.calculateUnitPricing(baseCost, prod.category || fallbackCat, planType, marginPolicy, prod.brand, authUnitPrice);
      lineItems.push({
        product_id: prod.id || prod.sku,
        display_name: prod.display_name || prod.name,
        brand: prod.brand || "",
        category: "accessory",
        qty,
        unit_price: calc.sellingPriceExTax,
        line_total: roundCurrency(calc.sellingPriceExTax * qty),
        ...(prod.base_cost !== undefined && prod.base_cost !== null ? { base_cost_at_quote: Number(prod.base_cost) } : {})
      });
      baseHardwareCost += roundCurrency(calc.sellingPriceExTax * qty);
      totalPurchaseCost += calc.workingCost * qty;
    };

    if (!hasUserConnectorAddon) {
      // Rule 12 & 13: HD Analog systems ALWAYS use BNC + DC connectors even over CAT6 cable
      if (isIP) {
        const qty = resolvedSystem.connectors_qty > 0
          ? resolvedSystem.connectors_qty
          : (isIP ? wiredCameraCount * 2 + 2 : wiredCameraCount * 2);
        const catalogRj45 = resolveCatalogRj45Connector(catalogPool);
        if (catalogRj45) {
          pushSnapAccessory(catalogRj45, qty, "connector");
        } else {
          const baseCost = settings.connector_rj45_cost || 5;
          const calc = MarginEngine.calculateUnitPricing(baseCost, "connector", planType, marginPolicy);
          lineItems.push({
            product_id: "conn_rj45",
            display_name: "RJ45 Connectors",
            category: "accessory",
            qty,
            unit_price: calc.sellingPriceExTax,
            line_total: calc.sellingPriceExTax * qty,
            base_cost_at_quote: baseCost
          });
          baseHardwareCost += calc.sellingPriceExTax * qty;
          totalPurchaseCost += calc.workingCost * qty;
        }
      } else {
        const camQty = wiredCameraCount > 0 ? wiredCameraCount : Math.max(1, resolvedSystem.connectors_qty);
        const { bnc, dc, combined } = resolveCatalogHdConnectors(catalogPool);
        if (bnc || dc) {
          if (bnc) pushSnapAccessory(bnc, camQty * 2, "connector");
          if (dc) pushSnapAccessory(dc, camQty, "connector");
        } else if (combined) {
          pushSnapAccessory(combined, camQty, "connector");
        } else {
          const baseCost = settings.connector_bnc_dc_cost || 20;
          const calc = MarginEngine.calculateUnitPricing(baseCost, "connector", planType, marginPolicy);
          lineItems.push({
            product_id: "conn_bnc_dc",
            display_name: "BNC & DC Connectors",
            category: "accessory",
            qty: camQty,
            unit_price: calc.sellingPriceExTax,
            line_total: calc.sellingPriceExTax * camQty,
            base_cost_at_quote: baseCost
          });
          baseHardwareCost += calc.sellingPriceExTax * camQty;
          totalPurchaseCost += calc.workingCost * camQty;
        }
      }
    }

    if (!hasUserMountAddon && wiredCameraCount > 0) {
      const mount = resolveCatalogJunctionBox(catalogPool, isIP ? "IP" : "HD");
      if (mount) {
        pushSnapAccessory(mount, wiredCameraCount, "camera_mount");
      } else {
        const junctionBase = (settings as any).junction_box_cost || 20;
        const calc = MarginEngine.calculateUnitPricing(junctionBase, "junction_box", planType, marginPolicy);
        lineItems.push({
          product_id: "acc_junction_box",
          display_name: "PVC Weatherproof Camera Junction Box",
          brand: "TEAM CCTV",
          category: "accessory",
          qty: wiredCameraCount,
          unit_price: calc.sellingPriceExTax,
          line_total: calc.sellingPriceExTax * wiredCameraCount,
          base_cost_at_quote: junctionBase
        });
        baseHardwareCost += calc.sellingPriceExTax * wiredCameraCount;
        totalPurchaseCost += calc.workingCost * wiredCameraCount;
      }
    }
  }

  // 7. Labor & Prep (Derived from Settings rather than hardcoded 500/400)

  if (wiredCameraCount > 0) {
    const isIP = resolvedSystem.plan_type?.includes("IP");
    const isCablingDone = Boolean(req.cabling_done);

    if (isCablingDone) {
      const smallJobThreshold = settings.labor_no_cabling_small_job_threshold ?? 2;
      const smallJobFlatRate = settings.labor_no_cabling_small_job_rate ?? 500;
      const visitCharge = settings.labor_no_cabling_visit_charge ?? 500;
      const hdFittingRate = settings.labor_hd_fitting_only ?? 200;
      const ipFittingRate = settings.labor_ip_fitting_only ?? 300;

      if (wiredCameraCount <= smallJobThreshold) {
        const unitRate = Math.round(smallJobFlatRate);
        const lineTotal = unitRate * wiredCameraCount;
        lineItems.push({
          product_id: "labor_small_job_minimum",
          display_name: `Camera Installation & Setup (Small Job Flat Rate: ₹${unitRate}/cam)`,
          qty: wiredCameraCount,
          unit_price: unitRate,
          line_total: lineTotal,
          base_cost_at_quote: unitRate
        });
        laborCost += lineTotal;
        totalPurchaseCost += unitRate * wiredCameraCount;
      } else {
        const baseRate = isIP ? ipFittingRate : hdFittingRate;
        const rate = Math.round(baseRate);
        const laborTotal = rate * wiredCameraCount;

        lineItems.push({
          product_id: "labor_fitting_only",
          display_name: `${isIP ? "IP" : "HD"} Camera Mounting & Termination (Existing Cabling)`,
          qty: wiredCameraCount,
          unit_price: rate,
          line_total: laborTotal,
          base_cost_at_quote: baseRate
        });
        laborCost += laborTotal;
        totalPurchaseCost += baseRate * wiredCameraCount;

        const minFreeV2 = Math.round(Number((settings as any).min_amount_for_free_survey ?? 0));
        const preVisitSubtotalV2 = baseHardwareCost + laborCost;
        if (visitCharge > 0 && !(minFreeV2 > 0 && preVisitSubtotalV2 >= minFreeV2)) {
          const visitPrice = Math.round(visitCharge);
          lineItems.push({
            product_id: "labor_visit_charge",
            display_name: "Technician Site Visit & Mobilization Fee",
            qty: 1,
            unit_price: visitPrice,
            line_total: visitPrice,
            base_cost_at_quote: visitCharge
          });
          laborCost += visitPrice;
          totalPurchaseCost += visitCharge;
        }
      }
    } else {
      const rawCablingNeeded = (req as any).cabling_needed_cameras;
      const isMixed = typeof rawCablingNeeded === "number" && rawCablingNeeded > 0 && rawCablingNeeded < wiredCameraCount;
      const cablingQty = isMixed ? rawCablingNeeded : wiredCameraCount;
      const fittingOnlyQty = isMixed ? (wiredCameraCount - cablingQty) : 0;

      const defaultRate = isIP ? 500 : 400;
      const baseRate = isIP 
        ? (settings.labor_ip_per_camera ?? defaultRate)
        : (settings.labor_hd_per_camera ?? settings.labor_full_installation_rate ?? defaultRate);
      const rate = Math.round(baseRate);
      const laborTotal = rate * cablingQty;

      lineItems.push({
        product_id: "labor_install",
        display_name: isMixed
          ? `Standard ${isIP ? "IP" : "HD"} Cabling & Installation (${cablingQty} camera spot${cablingQty > 1 ? "s" : ""})`
          : `Installation & Termination (${resolvedSystem.plan_type?.split("_")[0] || "HD"})`,
        qty: cablingQty,
        unit_price: rate,
        line_total: laborTotal,
        base_cost_at_quote: baseRate
      });
      laborCost += laborTotal;
      totalPurchaseCost += baseRate * cablingQty;

      if (isMixed && fittingOnlyQty > 0) {
        const hdFittingRate = settings.labor_hd_fitting_only ?? 200;
        const ipFittingRate = settings.labor_ip_fitting_only ?? 300;
        const baseFittingRate = isIP ? ipFittingRate : hdFittingRate;
        const fittingRate = Math.round(baseFittingRate);
        const fittingTotal = fittingRate * fittingOnlyQty;

        lineItems.push({
          product_id: "labor_fitting_only",
          display_name: `${isIP ? "IP" : "HD"} Camera Mounting & Setup (${fittingOnlyQty} replacement${fittingOnlyQty > 1 ? "s" : ""} on existing cables)`,
          qty: fittingOnlyQty,
          unit_price: fittingRate,
          line_total: fittingTotal,
          base_cost_at_quote: baseFittingRate
        });
        laborCost += fittingTotal;
        totalPurchaseCost += baseFittingRate * fittingOnlyQty;
      }
    }
  }

  // 8. Site Prep Surcharges
  const flags = (resolvedSystem as any).site_surcharge_flags || {};
  const prepCfg = (settings as any).site_preparation || {
    ladderArrangementFee: 500,
    marbleLaborSurcharge: 400,
    metalInstallationSurcharge: 200,
    furnishedSiteSurcharge: 300,
    heavyWallDrillingSurcharge: 600
  };

  const addSurcharge = (id: string, name: string, cost: number) => {
    const price = Math.round(cost);
    lineItems.push({
      product_id: id,
      display_name: name,
      qty: 1,
      unit_price: price,
      line_total: price,
      base_cost_at_quote: cost
    });
    laborCost += price;
    totalPurchaseCost += cost;
  };

  if (flags.requiresLadderFee) addSurcharge("surcharge_ladder", "Ladder / Scaffolding Arrangement Fee", prepCfg.ladderArrangementFee ?? 500);
  if (flags.requiresMarbleSurcharge) addSurcharge("surcharge_marble", "Specialized Drilling (Marble/Stone)", prepCfg.marbleLaborSurcharge ?? 400);
  if (flags.requiresMetalSurcharge) addSurcharge("surcharge_metal", "Metal/Pole Installation Surcharge", prepCfg.metalInstallationSurcharge ?? 200);
  if (flags.requiresFurnishedSurcharge) addSurcharge("surcharge_furnished", "Furnished Site Care & Cleanup Premium", prepCfg.furnishedSiteSurcharge ?? 300);
  if (flags.requiresHeavyDrillingSurcharge) addSurcharge("surcharge_wall_drilling", "Heavy Wall/Floor Penetration Surcharge", prepCfg.heavyWallDrillingSurcharge ?? 600);

  // 9. Add-ons (CRITICAL FIX: Support Addons - Do Not Drop!)
  if (selectedAddonIds && selectedAddonIds.length > 0 && addons && addons.length > 0) {
    const addonCounts = selectedAddonIds.reduce((acc, id) => {
      acc[id] = (acc[id] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    for (const [addonId, qty] of Object.entries(addonCounts)) {
      const addonObj = addons.find((a: any) => a.id === addonId);
      if (addonObj) {
        const baseCost = addonObj.base_cost ?? addonObj.unit_price ?? 0;
        const authUnitPrice = resolveAuthUnitPrice(addonObj, qty);
        const calc = MarginEngine.calculateUnitPricing(baseCost, addonObj.category || 'accessory', planType, marginPolicy, addonObj.brand, authUnitPrice);
        const lineTotal = roundCurrency(calc.sellingPriceExTax * qty);
        
        quoteAddons.push({
          addon_id: addonObj.id,
          display_name: addonObj.display_name || addonObj.name,
          category: addonObj.category || "addon",
          unit_price: calc.sellingPriceExTax,
          qty,
          line_total: lineTotal,
        });

        lineItems.push({
          product_id: addonObj.id,
          display_name: addonObj.display_name || addonObj.name,
          qty,
          unit_price: calc.sellingPriceExTax,
          line_total: lineTotal,
          base_cost_at_quote: baseCost,
          hsn_code: addonObj.hsn_code || (addonObj.category === "service" ? "9987" : "8525"),
          gst_rate: addonObj.gst_rate ?? 18
        });

        addonsTotal += lineTotal;
        totalPurchaseCost += calc.workingCost * qty;
      }
    }
  }

  // 10. Geo Multiplier
  const geoMultiplier = (settings as any).geo_multiplier || 1.0;

  // 11. Final Financials with MarginEngine (All Prices & Costs are 18% GST-Inclusive)
  const mappedLineItems = lineItems.map(li => ({ sellingPriceExTax: li.unit_price, qty: li.qty }));
  const totals = MarginEngine.calculateDocumentTotals(mappedLineItems, 0, geoMultiplier, marginPolicy);

  const baseGross = totals.totalPayable;
  const grossSubtotal = roundCurrency(baseGross);

  // Apply referral discount on gross GST-inclusive total BEFORE reverse-GST decomposition
  const referralDiscount = roundCurrency(
    Math.round(grossSubtotal * (referralDiscountPercent / 100)) + referralDiscountFlat
  );
  const payableAfterDiscount = Math.max(0, roundCurrency(grossSubtotal - referralDiscount));
  const gstDecomp = reverseInclusiveGst(payableAfterDiscount, marginPolicy.gst_rate);

  const netTaxableAmount = gstDecomp.taxableAmount;
  const gstRate = gstDecomp.gstRate;
  const gstAmount = gstDecomp.gstAmount;
  const totalPayable = gstDecomp.grossAmount;

  const grossProfitValue = roundCurrency(totalPayable - totalPurchaseCost);
  const grossProfitPercent = totalPayable > 0 ? (grossProfitValue / totalPayable) * 100 : 0;

  return {
    plan_type: resolvedSystem.plan_type,
    technology: (resolvedSystem.plan_type?.split("_")[0] || "HD"),
    items: lineItems,
    addons: quoteAddons,
    base_hardware_cost: baseHardwareCost,
    cabling_cost: cablingCost,
    labor_cost: laborCost,
    addons_total: addonsTotal,
    gross_subtotal: grossSubtotal,
    referral_discount: referralDiscount,
    net_taxable_amount: netTaxableAmount,
    gst_rate: gstRate,
    gst_amount: gstAmount,
    total_payable: totalPayable,
    total_purchase_cost: totalPurchaseCost,
    gross_profit_value: grossProfitValue,
    gross_profit_percent: Number(grossProfitPercent.toFixed(2)),
    margin_warnings: marginWarnings,
    recommendation_reasons: [],
    margin_breakup: calculateQuotationProfitBreakup({
      items: lineItems,
      addons: quoteAddons,
      labor_cost: laborCost,
      gross_subtotal: grossSubtotal,
      referral_discount: referralDiscount,
      net_taxable_amount: netTaxableAmount,
      gst_rate: gstRate,
      gst_amount: gstAmount,
      total_payable: totalPayable,
      total_purchase_cost: totalPurchaseCost
    }, settings)
  };
}










