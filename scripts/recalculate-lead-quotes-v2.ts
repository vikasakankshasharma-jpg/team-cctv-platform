/**
 * Batch Lead Quotation Audit & Immutable v+1 Revision Script
 *
 * Strictly preserves every lead's original v1 quote snapshot (never overwrites v1!),
 * and creates a new v+1 revision via `createQuoteVersion()` ONLY for leads whose
 * live-engine quotation differs logically or in price/BOM/topology/storage/cable/labor.
 *
 * Usage:
 *   Dry-run (default, 0 writes): npx ts-node -r tsconfig-paths/register --project tsconfig.scripts.json --transpile-only scripts/recalculate-lead-quotes-v2.ts --fix-catalog
 *   Apply to Firestore:          ... --fix-catalog --apply
 */

import fs from "node:fs";
import path from "node:path";

function loadEnvLocal() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

loadEnvLocal();

import type { Product, Addon } from "../types";

const APPLY = process.argv.includes("--apply");
const FIX_CATALOG = process.argv.includes("--fix-catalog");

const A_PLUS_CAMERA_PATCHES: Record<string, Record<string, any>> = {
  FkXVTgbq3JQdH6LkXUbc: {
    technology: "HD",
    technologies: ["HD", "2MP", "ColorVu", "Dome", "Indoor", "Audio"],
    form_factor: "dome",
    camera_subtype: "indoor_dome",
  },
  GnZhFlETwnldoLKparnV: {
    technology: "HD",
    technologies: ["HD", "ColorVu", "Audio", "Bullet", "2MP", "Outdoor"],
    form_factor: "bullet",
    camera_subtype: "outdoor_bullet",
  },
  W1avWkqIEikSCk9YFqFT: {
    technology: "HD",
    technologies: ["HD", "Audio", "PTZ", "2MP"],
    form_factor: "ptz",
    camera_subtype: "ptz",
    features: ["ptz", "audio", "mic", "2mp", "hd"],
    has_audio: true,
    has_mic: true,
  },
  kGJ5q0g7NG0uKT8mk3X6: {
    technology: "HD",
    technologies: ["HD", "ColorVu", "Audio", "Bullet", "2MP", "Outdoor"],
    form_factor: "bullet",
    camera_subtype: "outdoor_bullet",
    features: ["color", "mic", "audio", "bullet", "outdoor"],
    has_audio: true,
    has_mic: true,
    night_vision_type: "color",
  },
};

function isDemoLead(id: string, lead: Record<string, any>): boolean {
  if (id.startsWith("DEMO_")) return true;
  if (lead.is_demo === true) return true;
  return false;
}

function summarizeItems(items: any[]): string {
  const parts = (items || []).map((it) => `${it.product_id || it.id}:${it.qty}@${it.unit_price}`);
  return parts.sort().join("|");
}

function detectQuoteTechFromBom(items: any[], fallbackTech: string): string {
  const names = (items || []).map((i) => String(i.display_name || i.name || "")).join(" ");
  const hasNvrOrPoe = /\b(nvr|poe)\b/i.test(names);
  const hasDvrOrSmps = /\b(dvr|smps)\b/i.test(names);
  const hasWifi = /\b(wi-fi|wifi|wireless|4g sim)\b/i.test(names) && !hasNvrOrPoe && !hasDvrOrSmps;
  if (hasNvrOrPoe && !hasDvrOrSmps) return "IP";
  if (hasDvrOrSmps && !hasNvrOrPoe) return "HD";
  if (hasWifi) return "Wireless";
  return fallbackTech || "HD";
}

function buildAuthoritativeSelection(lead: Record<string, any>, quote: Record<string, any> | null) {
  const wiz = (lead.wizard_answers || {}) as Record<string, any>;
  const qSel = (quote?.selection || {}) as Record<string, any>;
  const qReq = (quote?.requirementSnapshot || {}) as Record<string, any>;

  const rawOut = wiz.outdoor_camera_count ?? wiz.outdoor_bullets ?? qSel.outdoor_camera_count ?? qReq.outdoor_camera_count;
  const rawIn = wiz.indoor_camera_count ?? wiz.indoor_domes ?? qSel.indoor_camera_count ?? qReq.indoor_camera_count;
  const rawWifi = wiz.wifi_camera_count ?? qSel.wifi_camera_count ?? qReq.wifi_camera_count;

  const outCount = rawOut !== undefined && rawOut !== null && rawOut !== "" ? Math.max(0, Number(rawOut)) : undefined;
  const inCount = rawIn !== undefined && rawIn !== null && rawIn !== "" ? Math.max(0, Number(rawIn)) : undefined;
  const wifiCount = rawWifi !== undefined && rawWifi !== null && rawWifi !== "" ? Math.max(0, Number(rawWifi)) : 0;

  const sumBuckets = (outCount ?? 0) + (inCount ?? 0) + wifiCount;
  const wizCam = Number(wiz.camera_count || wiz.q_camera_count || wiz.q_cam_count || 0);
  const qSelCam = Number(qSel.camera_count || 0);
  const leadCam = Number(lead.camera_count || 0);

  let camCount = wizCam || qSelCam || leadCam || sumBuckets || 4;
  if (sumBuckets > 0 && wizCam > 0 && sumBuckets === wizCam) {
    camCount = wizCam;
  } else if (sumBuckets > 0 && qSelCam > 0 && sumBuckets === qSelCam && wizCam === 0) {
    camCount = qSelCam;
  }
  camCount = Math.max(1, Math.min(64, camCount));

  // Tech resolution: prefer explicit customer wizard tech; guard against stale/corrupted qSel.technology
  // (e.g., ryKCu9ETsuDny0zjq8ab had qSel.technology="Wireless" with 0 Wi-Fi cams on a 12-cam HD DVR BOM)
  const oldItemsForTech: any[] = quote?.items || quote?.pricingSnapshot?.items || [];
  const inferredBomTech = oldItemsForTech.length > 0 ? detectQuoteTechFromBom(oldItemsForTech, "") : "";
  const qSelTechUp = String(qSel.technology || "").trim().toUpperCase();
  const isCorruptedQSelWireless =
    (qSelTechUp === "WIRELESS" || qSelTechUp === "WIFI" || qSelTechUp === "WI-FI") &&
    !wiz.technology_preference &&
    wifiCount === 0 &&
    (inferredBomTech === "HD" || inferredBomTech === "IP");

  const rawTech = String(
    wiz.technology_preference ||
      wiz.q_technology ||
      wiz.q_tech ||
      (isCorruptedQSelWireless ? (inferredBomTech || lead.technology_choice || "HD") : qSel.technology) ||
      lead.technology_choice ||
      quote?.technology ||
      "HD"
  ).trim();
  const rawTechUp = rawTech.toUpperCase();
  const isPureWirelessByCounts =
    wifiCount > 0 &&
    (outCount ?? 0) + (inCount ?? 0) === 0 &&
    camCount === wifiCount;

  let tech: "HD" | "IP" | "Wireless" = "HD";
  if (
    rawTechUp === "WIRELESS" ||
    rawTechUp === "WIFI" ||
    rawTechUp === "WI-FI" ||
    rawTechUp === "4G" ||
    rawTechUp === "SOLAR" ||
    Boolean(wiz.is_4g) ||
    isPureWirelessByCounts
  ) {
    tech = "Wireless";
  } else if (rawTechUp === "IP") {
    tech = "IP";
  } else if (rawTechUp === "HD" || rawTechUp === "ANALOG") {
    tech = "HD";
  } else if (rawTechUp === "HYBRID") {
    // Hybrid quotes in pricing engine run on HD/IP wired base + wifi_camera_count
    const wiredBase = String(wiz.wired_technology || qSel.wired_technology || "HD").toUpperCase();
    tech = wiredBase === "IP" ? "IP" : "HD";
  }

  // Storage days resolution: honor explicit 0 / live_only
  const rawRec =
    wiz.recording_days !== undefined && wiz.recording_days !== null && wiz.recording_days !== ""
      ? wiz.recording_days
      : qSel.recording_days !== undefined && qSel.recording_days !== null && qSel.recording_days !== ""
      ? qSel.recording_days
      : qSel.storage_days !== undefined && qSel.storage_days !== null && qSel.storage_days !== ""
      ? qSel.storage_days
      : wiz.q_storage_days !== undefined && wiz.q_storage_days !== null && wiz.q_storage_days !== ""
      ? wiz.q_storage_days
      : qReq.recording_days !== undefined && qReq.recording_days !== null && qReq.recording_days !== ""
      ? qReq.recording_days
      : 7;

  const parsedRec = Number(rawRec);
  const recDays = Number.isFinite(parsedRec) && parsedRec >= 0 ? parsedRec : 7;
  const isLiveOnly =
    recDays === 0 ||
    qSel.selected_storage_id === "none" ||
    qSel.recording_mode === "live_only" ||
    wiz.recording_mode === "live_only";

  const isAllNewCabling = String(wiz.cabling_mode || qSel.cabling_mode || "").toLowerCase() === "all_new";
  const cablingDone =
    tech === "Wireless"
      ? true
      : isAllNewCabling
      ? false
      : Boolean(qSel.cabling_done ?? wiz.cabling_done ?? lead.cabling_done ?? false);

  const rawTotalCable = qSel.total_cable_length_meters ?? wiz.total_cable_length_meters;
  const parsedTotalCable = rawTotalCable !== undefined && rawTotalCable !== null && rawTotalCable !== "" ? Number(rawTotalCable) : NaN;
  const totalCableLengthMeters =
    Number.isFinite(parsedTotalCable) && parsedTotalCable >= 0 && !cablingDone ? parsedTotalCable : cablingDone ? 0 : undefined;

  const rawPerCamCable = qSel.cable_length_meters ?? wiz.cable_length_meters;
  const parsedPerCamCable = rawPerCamCable !== undefined && rawPerCamCable !== null && rawPerCamCable !== "" ? Number(rawPerCamCable) : NaN;
  const perCamCableLengthMeters =
    totalCableLengthMeters === undefined && Number.isFinite(parsedPerCamCable) && parsedPerCamCable >= 0 && !cablingDone
      ? parsedPerCamCable
      : undefined;

  const effectiveOut = outCount;
  const effectiveIn = inCount;
  // Pass wifi_camera_count when hybrid wired+wireless OR pure wireless
  const effectiveWifi = wifiCount > 0 ? wifiCount : undefined;

  // Brand preference: honor explicit quote brand if chosen in catalog, else wizard, else Mixed
  const brandPref =
    qSel.brand_preference ||
    wiz.brand_preference ||
    wiz.q_brand ||
    qReq.brand_preference ||
    "Mixed (Best Price)";

  const resPref =
    qSel.resolution_preference ||
    wiz.resolution_preference ||
    wiz.q_resolution ||
    qReq.resolution_preference ||
    "2MP";

  const selection: Record<string, any> = {
    plan_type: qSel.plan_type || lead.selectedPlan || wiz.plan_type || "recommended",
    technology: tech,
    camera_count: camCount,
    ...(effectiveOut !== undefined ? { outdoor_camera_count: effectiveOut } : {}),
    ...(effectiveIn !== undefined ? { indoor_camera_count: effectiveIn } : {}),
    ...(effectiveWifi !== undefined ? { wifi_camera_count: effectiveWifi } : {}),
    ...(qSel.mixed_camera_requirements || wiz.mixed_camera_requirements
      ? { mixed_camera_requirements: qSel.mixed_camera_requirements || wiz.mixed_camera_requirements }
      : {}),
    cabling_done: cablingDone,
    ...(totalCableLengthMeters !== undefined ? { total_cable_length_meters: totalCableLengthMeters } : {}),
    ...(perCamCableLengthMeters !== undefined ? { cable_length_meters: perCamCableLengthMeters } : {}),
    installation_preference: qSel.installation_preference || wiz.installation_preference || "pro",
    ...(qSel.power_wiring_option || wiz.power_wiring_option
      ? { power_wiring_option: qSel.power_wiring_option || wiz.power_wiring_option }
      : {}),
    ...(qSel.total_power_cable_meters ?? wiz.total_power_cable_meters
      ? { total_power_cable_meters: Number(qSel.total_power_cable_meters ?? wiz.total_power_cable_meters) }
      : {}),
    ...(!isAllNewCabling && (qSel.existing_cabling || wiz.existing_cabling || wiz.existing_cabling_type || lead.existing_cabling)
      ? { existing_cabling: qSel.existing_cabling || wiz.existing_cabling || wiz.existing_cabling_type || lead.existing_cabling }
      : {}),
    ...(qSel.hybrid_storage_mode || wiz.hybrid_storage_mode
      ? { hybrid_storage_mode: qSel.hybrid_storage_mode || wiz.hybrid_storage_mode }
      : {}),
    storage_days: isLiveOnly ? 0 : recDays,
    recording_days: isLiveOnly ? 0 : recDays,
    ...(isLiveOnly
      ? { recording_mode: "live_only", selected_storage_id: "none" }
      : qSel.recording_mode || wiz.recording_mode
      ? { recording_mode: qSel.recording_mode || wiz.recording_mode }
      : {}),
    brand_preference: brandPref,
    picture_quality: qSel.picture_quality || wiz.picture_quality || "good",
    resolution_preference: resPref,
    sensor_preference: qSel.sensor_preference || wiz.sensor_preference || (wiz.features?.color ? "colorvu" : "standard_ir"),
    requested_features: qSel.requested_features || wiz.requested_features || (effectiveOut && effectiveOut > 0 ? ["bullet", "outdoor"] : []),
    selected_addons: qSel.selected_addons || wiz.selected_addons || [],
    ...(qSel.wiring_type || wiz.wiring_type ? { wiring_type: qSel.wiring_type || wiz.wiring_type } : {}),
    ...(qSel.cable_type || wiz.cable_type ? { cable_type: qSel.cable_type || wiz.cable_type } : {}),
    ...(qSel.existing_recorder_channels || wiz.existing_recorder_channels || wiz.existing_channels
      ? { existing_recorder_channels: qSel.existing_recorder_channels || wiz.existing_recorder_channels || wiz.existing_channels }
      : {}),
    ...(qSel.existing_working_cameras || wiz.existing_working_cameras || wiz.working_cameras
      ? { existing_working_cameras: qSel.existing_working_cameras || wiz.existing_working_cameras || wiz.working_cameras }
      : {}),
    retain_existing_storage: Boolean(qSel.retain_existing_storage ?? wiz.retain_existing_storage ?? false),
    ...(qSel.selected_site_visit !== undefined ? { selected_site_visit: qSel.selected_site_visit } : {}),
    ...(wiz.include_site_visit !== undefined && qSel.selected_site_visit === undefined
      ? { selected_site_visit: Boolean(wiz.include_site_visit) }
      : {}),
  };

  return { selection, cablingDone, isLiveOnly, rawTechUp };
}

function findDiffReasons(params: {
  lead: Record<string, any>;
  oldQuote: Record<string, any>;
  newPricing: Record<string, any>;
  selection: Record<string, any>;
  inactiveProductIds: Set<string>;
}): string[] {
  const { lead, oldQuote, newPricing, selection, inactiveProductIds } = params;
  const reasons: string[] = [];

  const oldTotal = Number(oldQuote.total_payable ?? oldQuote.pricingSnapshot?.total_payable ?? oldQuote.pricingSnapshot?.finalPrice ?? 0);
  const newTotal = Number(newPricing.total_payable ?? newPricing.finalPrice ?? 0);
  if (Math.abs(newTotal - oldTotal) >= 1) {
    reasons.push(`PRICE(${Math.round(oldTotal)}->${Math.round(newTotal)})`);
  }

  const oldItems: any[] = oldQuote.items || oldQuote.pricingSnapshot?.items || [];
  const newItems: any[] = newPricing.items || newPricing.breakdown?.items || [];

  const oldTechMeta = String(oldQuote.technology || oldQuote.pricingSnapshot?.technology || lead.technology_choice || "").trim();
  const oldBomTech = detectQuoteTechFromBom(oldItems, oldTechMeta);
  const newBomTech = detectQuoteTechFromBom(newItems, selection.technology);
  if (oldBomTech.toUpperCase() !== newBomTech.toUpperCase()) {
    reasons.push(`TOPOLOGY(${oldBomTech}->${newBomTech})`);
  } else if (oldTechMeta && oldTechMeta.toUpperCase() !== String(selection.technology || "").toUpperCase()) {
    reasons.push(`TECH_META(${oldTechMeta}->${selection.technology})`);
  }

  // Check double install labor
  const hasHdLabor = oldItems.some((i) => i.product_id === "labor_install");
  const hasWifiLabor = oldItems.some((i) => i.product_id === "labor_wireless_pro_fitting");
  if (hasHdLabor && hasWifiLabor && selection.technology === "Wireless") {
    reasons.push("DOUBLE_INSTALL_LABOR_FIXED");
  }

  // Check excess cabling labor bug
  if (oldItems.some((i) => i.product_id === "labor_cabling_excess" && Number(i.qty || 0) > 100 && Number(selection.total_cable_length_meters || 0) <= 150)) {
    reasons.push("EXCESS_LABOR_FIXED");
  }

  // Check concealed wiring having cable
  if (selection.cabling_done && oldItems.some((i) => /cable|cab-|wire/i.test(String(i.product_id || i.display_name || "")) && !/fitting|mounting|existing/i.test(String(i.display_name || "")))) {
    reasons.push("CONCEALED_CABLE_REMOVED");
  }

  // Check inactive SKUs
  const usesInactive = oldItems.some((i) => inactiveProductIds.has(String(i.product_id || i.id || "")));
  if (usesInactive) reasons.push("INACTIVE_SKU_REPLACED");

  // Check missing GST
  if (oldTotal > 0 && Number(oldQuote.gst_amount ?? oldQuote.pricingSnapshot?.gst_amount ?? 0) <= 0) {
    reasons.push("GST_BACKFILLED");
  }

  // Check amount_due drift on lead
  const paid = Number(lead.amount_paid ?? lead.paid_amount ?? 0);
  if (paid > 0 && typeof lead.amount_due === "number") {
    const expectedDue = Math.max(0, Math.round(newTotal - paid));
    if (Math.abs(lead.amount_due - expectedDue) > 1) {
      reasons.push(`DUE_SYNC(${lead.amount_due}->${expectedDue})`);
    }
  }

  // Check BOM item signature diff if price happened to match
  if (reasons.length === 0 && summarizeItems(oldItems) !== summarizeItems(newItems)) {
    reasons.push("BOM_UPDATED");
  }

  // Check camera count metadata drift on lead
  if (Number(lead.camera_count || 0) > 0 && Number(lead.camera_count) !== Number(selection.camera_count)) {
    reasons.push(`LEAD_CAM_COUNT(${lead.camera_count}->${selection.camera_count})`);
  }

  return reasons;
}

async function main() {
  loadEnvLocal();
  const [
    { adminDb },
    { mergeAppSettings },
    { calculatePricing },
    { applyRemoteTravelAndVisitCreditToPricing },
    { createQuoteVersion },
    { buildLooseRateFields },
    { toPlainSerializable },
  ] = await Promise.all([
    import("../lib/firebase-admin"),
    import("../lib/cached-settings"),
    import("../lib/pricing-engine"),
    import("../lib/geo/site-visit-policy"),
    import("../lib/quotation/versioning"),
    import("../lib/vendor/loose-rate-sync"),
    import("../lib/serialization"),
  ]);

  console.log(`=== BATCH LEAD QUOTE AUDIT & v+1 REVISION (${APPLY ? "APPLY MODE" : "DRY-RUN"}) ===`);

  const [prodSnap, addonSnap, settingsSnap, geoSnap, leadsSnap, quotesSnap] = await Promise.all([
    adminDb.collection("products").get(),
    adminDb.collection("addons").get(),
    adminDb.collection("settings").doc("app_config").get(),
    adminDb.collection("geo_pricing_rules").where("is_active", "==", true).get(),
    adminDb.collection("leads").get(),
    adminDb.collection("quotes").get(),
  ]);

  // ── STEP 1: CATALOG PATCH (4 A+ cameras + 4 bundle cables missing loose rates) ──
  const inactiveProductIds = new Set<string>();
  const products: Product[] = [];
  const catalogPatches: Array<{ id: string; fields: Record<string, any>; label: string }> = [];

  for (const d of prodSnap.docs) {
    const raw = d.data() as Record<string, any>;
    const merged = { ...raw };

    if (FIX_CATALOG && A_PLUS_CAMERA_PATCHES[d.id]) {
      const camPatch = A_PLUS_CAMERA_PATCHES[d.id];
      Object.assign(merged, camPatch);
      catalogPatches.push({ id: d.id, fields: camPatch, label: `CAM: ${raw.display_name}` });
    }

    if (
      FIX_CATALOG &&
      raw.category === "cable" &&
      raw.subcategory !== "electrical_wire" &&
      raw.is_active !== false &&
      raw.is_deleted !== true &&
      d.id !== "CABLE-SEC-31-90Y" && // Keep 90y coil flagged for admin (90 yards ≈ 82.3m, not 90m)
      (!raw.per_meter_price || !raw.cost_per_meter)
    ) {
      const loose = buildLooseRateFields(merged);
      if (Object.keys(loose).length > 0) {
        Object.assign(merged, loose);
        catalogPatches.push({ id: d.id, fields: loose, label: `CABLE: ${raw.display_name}` });
      }
    }

    if (merged.is_active === false || merged.is_deleted === true) {
      inactiveProductIds.add(d.id);
      continue;
    }
    if (merged.is_addon === true || merged.is_quotation_eligible === false) continue;

    if (!Array.isArray(merged.technologies)) {
      merged.technologies = merged.technology ? [merged.technology] : ["Common"];
    }
    products.push(toPlainSerializable({ id: d.id, ...merged }) as Product);
  }

  console.log(`\nCatalog patches queued: ${catalogPatches.length}`);
  for (const p of catalogPatches) {
    console.log(`  ${p.id} | ${p.label} | ${JSON.stringify(p.fields)}`);
  }

  if (APPLY && catalogPatches.length > 0) {
    for (const p of catalogPatches) {
      await adminDb.collection("products").doc(p.id).update({
        ...p.fields,
        updated_at: new Date().toISOString(),
      });
    }
    console.log(`Applied ${catalogPatches.length} product catalog patches.`);
  }

  const addons: Addon[] = addonSnap.docs
    .map((d) => toPlainSerializable({ id: d.id, ...d.data() }) as Addon)
    .filter((a: any) => a.is_active !== false && a.is_deleted !== true);

  for (const d of prodSnap.docs) {
    const data = d.data() as any;
    if (data.is_active === true && data.is_addon === true && data.is_deleted !== true) {
      addons.push({
        id: d.id,
        display_name: data.display_name || data.technical_name || "Addon",
        unit_price: data.unit_price || 0,
        base_cost: data.base_cost || 0,
        is_active: data.is_active,
        category: data.category || "accessory",
        features: data.features || [],
        image_url: data.image_url || data.thumbnail_url || null,
      } as unknown as Addon);
    }
  }

  // Fallback settings doc lookup
  let settingsRaw = settingsSnap.exists ? settingsSnap.data() : null;
  if (!settingsRaw) {
    const fallbackSnap = await adminDb.collection("settings").doc("global").get();
    settingsRaw = fallbackSnap.exists ? fallbackSnap.data() : null;
  }
  const settings = mergeAppSettings(settingsRaw as any);
  const geoRules = geoSnap.docs.map((d) => toPlainSerializable({ id: d.id, ...d.data() }));

  const quotesById = new Map<string, any>();
  quotesSnap.docs.forEach((d) => quotesById.set(d.id, { id: d.id, ...d.data() }));

  // ── STEP 2: RECALCULATE EVERY NON-DEMO LEAD ──
  const rows: any[] = [];
  let unchangedCount = 0;
  let skippedNoQuote = 0;
  let errorsCount = 0;

  for (const leadDoc of leadsSnap.docs) {
    const leadId = leadDoc.id;
    const lead = leadDoc.data() as Record<string, any>;
    if (isDemoLead(leadId, lead)) continue;

    const qId = String(
      lead.latest_quote_id || lead.last_quote_id || lead.won_quote_id || lead.quote_id || leadId
    );
    const oldQuote = quotesById.get(qId);
    if (!oldQuote) {
      skippedNoQuote++;
      continue;
    }

    try {
      const { selection, cablingDone } = buildAuthoritativeSelection(lead, oldQuote);
      const effectiveFlags =
        oldQuote.site_surcharge_flags ||
        lead.site_surcharge_flags ||
        selection.site_surcharge_flags ||
        {};
      const referralDiscountPercent = lead.referral_code
        ? Number(settings.customer_referral_discount_percent ?? 3)
        : 0;
      const pincode =
        lead.address?.pincode ||
        lead.detected_pincode ||
        lead.wizard_answers?.lead_pincode ||
        lead.wizard_answers?.pincode;

      const rawPricing = calculatePricing({
        selection: selection as any,
        products,
        addons,
        settings,
        cablingDone,
        cablingMeters: undefined,
        site_surcharge_flags: effectiveFlags,
        referralDiscountPercent,
        referralDiscountFlat: 0,
        activeOffer: lead.active_offer,
        geoRules,
        locationParams: { pincode },
      });

      const newPricing = applyRemoteTravelAndVisitCreditToPricing(
        JSON.parse(JSON.stringify(rawPricing)),
        lead as any,
        settings
      );

      const reasons = findDiffReasons({
        lead,
        oldQuote,
        newPricing,
        selection,
        inactiveProductIds,
      });

      const oldTotal = Number(
        oldQuote.total_payable ?? oldQuote.pricingSnapshot?.total_payable ?? 0
      );
      const newTotal = Number(newPricing.total_payable ?? newPricing.finalPrice ?? 0);
      const paid = Number(lead.amount_paid ?? lead.paid_amount ?? 0);

      if (reasons.length === 0) {
        unchangedCount++;
        continue;
      }

      const row = {
        leadId,
        name: lead.customer_name || "—",
        status: lead.status || "new",
        oldQuoteId: qId,
        oldVer: Number(oldQuote.version || 1),
        oldTotal: Math.round(oldTotal),
        newTotal: Math.round(newTotal),
        delta: Math.round(newTotal - oldTotal),
        paid,
        sel: `${selection.camera_count}c/${selection.technology}/${selection.recording_days}d/${selection.brand_preference}${selection.cabling_done ? "/exCab" : ""}`,
        reasons,
      };
      rows.push(row);

      if (APPLY) {
        const res = await createQuoteVersion({
          leadId,
          parentQuoteId: qId,
          parentQuoteData: oldQuote,
          leadData: lead,
          newPricing,
          selection,
          revisionReason: "SYSTEM_ENGINE_AUDIT_V2",
          revisionNotes: `System audit revision (v${row.oldVer} ₹${row.oldTotal.toLocaleString("en-IN")} -> v${row.oldVer + 1} ₹${row.newTotal.toLocaleString("en-IN")}): ${reasons.join(", ")}. Original v${row.oldVer} PDF preserved.`,
          revisedBy: {
            uid: "system_audit_v2",
            role: "super_admin",
            name: "TEAM Audit Engine",
          },
          status: oldQuote.status || "draft",
          siteSurchargeFlags: effectiveFlags,
        });

        // Also reconcile lead.camera_count if clearly drifted from authoritative selection
        if (Number(lead.camera_count || 0) !== Number(selection.camera_count)) {
          await adminDb.collection("leads").doc(leadId).update({
            camera_count: Number(selection.camera_count),
          });
        }

        row.newQuoteId = res.quoteId;
        row.newVer = res.version;
      }
    } catch (err: any) {
      errorsCount++;
      console.error(`ERROR on lead ${leadId} (${lead.customer_name}):`, err?.message || err);
    }
  }

  console.log(`\n=== SUMMARY ===`);
  console.log(JSON.stringify({
    totalNonDemoWithQuotes: unchangedCount + rows.length + errorsCount,
    skippedNoQuote,
    unchangedCount,
    toReviseCount: rows.length,
    errorsCount,
  }, null, 2));

  console.log(`\n=== LEADS ${APPLY ? "REVISED (v1 PRESERVED -> v+1 ACTIVE)" : "TO REVISE (DRY-RUN)"} ===`);
  for (const r of rows) {
    const sign = r.delta >= 0 ? "+" : "";
    console.log(
      `  ${r.leadId} | ${String(r.name).slice(0, 22).padEnd(22)} | ${String(r.status).padEnd(10)} | v${r.oldVer}->v${r.newVer ?? r.oldVer + 1} | ₹${r.oldTotal} -> ₹${r.newTotal} (${sign}₹${r.delta}) | paid:₹${r.paid} | ${r.sel} | ${r.reasons.join(", ")}`
    );
  }

  if (APPLY) {
    const outPath = path.resolve("../..", ".gemini/antigravity/brain/b014c296-0ab4-4b9d-8c6a-bdf473fc7ee5/scratch/v2-revision-manifest.json");
    try {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify({ appliedAt: new Date().toISOString(), catalogPatches, rows }, null, 2));
      console.log(`\nSaved revision manifest to ${outPath}`);
    } catch (_) {}
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
