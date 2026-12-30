/**
 * Read-Only Forensic Audit: Active Product Catalog + Pricing Engine + Lead Quote Re-check
 *
 * Strictly zero Firestore writes! Inspects:
 *  1. All `products` docs for pricing, negative margins, missing cable per-meter,
 *     missing brand/tech/resolution/channels/storage capacity, and vendor-missing flags.
 *  2. All non-demo leads with saved quotes: compares saved v1 quote vs live engine logic
 *     (topology, stale tech metadata, total_payable, cable meters, storage days, negative margin).
 */

import fs from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";

function loadEnvLocal() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

async function main() {
  loadEnvLocal();
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    });
  }
  const db = admin.firestore();

  const [prodSnap, leadsSnap, quotesSnap] = await Promise.all([
    db.collection("products").get(),
    db.collection("leads").get(),
    db.collection("quotes").get(),
  ]);

  // ── 1. PRODUCT CATALOG LOGICAL AUDIT ──
  const catCounts: Record<string, number> = {};
  const issues: Array<{ id: string; name: string; cat: string; problem: string }> = [];
  let activeCount = 0;
  let inactiveCount = 0;
  let deferredHsnCount = 0;

  for (const d of prodSnap.docs) {
    const p = d.data() || {};
    const name = String(p.display_name || p.name || d.id);
    const cat = String(p.category || "uncategorized").toLowerCase();
    const isActive = p.is_active !== false && p.is_deleted !== true;
    if (isActive) activeCount++;
    else inactiveCount++;
    if (!isActive) continue;

    catCounts[cat] = (catCounts[cat] || 0) + 1;
    const sell = Number(p.unit_price ?? p.customer_price ?? p.selling_price ?? p.price ?? 0);
    const cost = Number(p.base_cost ?? p.dealer_cost ?? p.cost_price ?? 0);
    const tech = String(p.technology || "").trim();
    const isCamera = cat === "cctv_camera";
    const isCable = cat === "cable";
    const isRecorder = cat === "recorder" || cat.includes("dvr") || cat.includes("nvr");
    const isStorage = cat === "storage" || cat.includes("hdd") || cat.includes("sd");

    if (sell <= 0) issues.push({ id: d.id, name, cat, problem: `SELL_PRICE_ZERO(${sell})` });
    if (cost <= 0) issues.push({ id: d.id, name, cat, problem: `COST_ZERO(${cost})` });
    if (sell > 0 && cost > 0 && sell < cost) issues.push({ id: d.id, name, cat, problem: `NEGATIVE_MARGIN(sell:${sell}<cost:${cost})` });
    if (sell > 0 && cost > 0 && sell >= cost && (sell - cost) / sell < 0.05) {
      issues.push({ id: d.id, name, cat, problem: `TINY_MARGIN(${(((sell - cost) / sell) * 100).toFixed(1)}%, sell:${sell}, cost:${cost})` });
    }
    if (!p.brand) issues.push({ id: d.id, name, cat, problem: "MISSING_BRAND" });
    if (!p.hsn_code && !p.hsn) deferredHsnCount++;
    if (isCable && /\b(90|100|180|305)\s*(m|y|yd|yds|yard|yards)\b/i.test(name)) {
      const len = Number(p.cable_length_m ?? p.length_meters ?? 0);
      const yardMatch = name.match(/\b(\d+(?:\.\d+)?)\s*(?:y|yd|yds|yard|yards)\b/i);
      if (yardMatch) {
        const maxMeters = Math.ceil(parseFloat(yardMatch[1]) * 0.9144);
        if (len > maxMeters) {
          issues.push({ id: d.id, name, cat, problem: `CABLE_YARD_LENGTH_MISMATCH(len:${len}m > ${yardMatch[1]}yd=${maxMeters}m)` });
        }
      }
      const perMSell = Number(p.per_meter_price ?? p.unit_per_meter_price ?? p.meter_price ?? 0);
      const perMCost = Number(p.cost_per_meter ?? p.per_meter_cost ?? 0);
      if (len <= 0) issues.push({ id: d.id, name, cat, problem: `CABLE_MISSING_LENGTH_FIELD` });
      if (p.cable_length_m && !p.length_meters) issues.push({ id: d.id, name, cat, problem: `CABLE_LEGACY_LEN_FIELD(cable_length_m:${p.cable_length_m})` });
      if (perMSell <= 0) issues.push({ id: d.id, name, cat, problem: `CABLE_NO_PER_METER_SELL(len:${len}, costPerM:${perMCost}, bundleSell:${sell})` });
      if (perMCost <= 0) issues.push({ id: d.id, name, cat, problem: `CABLE_NO_PER_METER_COST(len:${len}, sellPerM:${perMSell}, bundleCost:${cost})` });
    }
    if (isCamera && !tech) {
      issues.push({ id: d.id, name, cat, problem: "CAMERA_MISSING_TECH" });
    }
    if (isCamera && !p.form_factor) {
      issues.push({ id: d.id, name, cat, problem: "CAMERA_MISSING_FORM_FACTOR" });
    }
    if (isCamera && !p.resolution && !(Number(p.resolution_mp) > 0)) {
      issues.push({ id: d.id, name, cat, problem: "CAMERA_MISSING_RESOLUTION" });
    }
    if (isRecorder && !(Number(p.channels) > 0)) {
      issues.push({ id: d.id, name, cat, problem: "RECORDER_MISSING_CHANNELS" });
    }
    if (isStorage && !(Number(p.storage_gb || p.capacity_gb || p.capacity_tb || p.size_gb) > 0) && !/\b(128|256|512|64|32|500)\s*gb|\b(1|2|4|6|8|10)\s*tb/i.test(name)) {
      issues.push({ id: d.id, name, cat, problem: "STORAGE_MISSING_CAPACITY" });
    }
    if (isStorage && sell > 0 && cost > 0 && sell < cost * 1.08) {
      issues.push({ id: d.id, name, cat, problem: `STORAGE_LOW_MARGIN(${(((sell - cost) / sell) * 100).toFixed(1)}%, sell:${sell}, cost:${cost})` });
    }
    if (p.vendor_missing === true || p.vendor_status === "missing") issues.push({ id: d.id, name, cat, problem: "ACTIVE_BUT_VENDOR_MISSING" });
    if (p.stock_status === "out_of_stock") issues.push({ id: d.id, name, cat, problem: "ACTIVE_OUT_OF_STOCK" });
  }

  const problemCounts: Record<string, number> = {};
  for (const it of issues) {
    const key = it.problem.split("(")[0];
    problemCounts[key] = (problemCounts[key] || 0) + 1;
  }

  console.log("=== PRODUCT CATALOG AUDIT ===");
  console.log(JSON.stringify({
    totalDocs: prodSnap.size,
    activeCount,
    inactiveCount,
    deferredHsnNote: `${deferredHsnCount} active products awaiting vendor purchase HSN entry`,
    catCounts,
    problemCounts,
  }, null, 2));
  console.log("\nCRITICAL PRODUCT ISSUES (price/margin/cable/vendor):");
  issues
    .filter((i) => !["MISSING_HSN", "MISSING_BRAND"].includes(i.problem))
    .slice(0, 40)
    .forEach((i) => console.log(`  [${i.cat}] ${i.id} | ${i.name.slice(0, 48)} | ${i.problem}`));

  // ── 2. CHECK ALL LEADS' QUOTES FOR REVISION CANDIDATES ──
  const quotesById = new Map<string, any>();
  quotesSnap.docs.forEach((d) => quotesById.set(d.id, { id: d.id, ...d.data() }));

  const candidates: any[] = [];
  let checkedWithQuotes = 0;
  for (const d of leadsSnap.docs) {
    if (d.id.startsWith("DEMO_")) continue;
    const l = d.data() || {};
    const qId = String(l.latest_quote_id || l.last_quote_id || l.won_quote_id || l.quote_id || d.id);
    const q = quotesById.get(qId);
    if (!q) continue;
    checkedWithQuotes++;

    const items: any[] = q.items || q.pricingSnapshot?.items || [];
    const tech = String(q.technology || q.pricingSnapshot?.technology || l.technology_choice || "").trim();
    const recDays = l.wizard_answers?.recording_days ?? l.wizard_answers?.storage_days;
    const cabDone = Boolean(l.cabling_done ?? l.wizard_answers?.cabling_done);
    const total = Number(q.total_payable ?? q.pricingSnapshot?.total_payable ?? 0);
    const reasons: string[] = [];

    const hasDvr = items.some((i) => /\bdvr\b/i.test(String(i.display_name || i.name || "")));
    const hasNvr = items.some((i) => /\bnvr\b/i.test(String(i.display_name || i.name || "")));
    const hasPoe = items.some((i) => /\bpoe\b/i.test(String(i.display_name || i.name || "")));
    const hasSmps = items.some((i) => /\bsmps\b/i.test(String(i.display_name || i.name || "")));
    const hasHddOrSd = items.some((i) => /\b(hdd|hard disk|microsd|sd card)\b/i.test(String(i.display_name || i.name || i.product_id || "")));
    const hasCable = items.some((i) => /\b(cable|3\+1|cat6|wire)\b/i.test(String(i.display_name || i.name || i.product_id || "")));
    const excessLines = items.filter((i) => /excess cabling/i.test(String(i.display_name || i.name || "")));
    const camLines = items.filter((i) => {
      const label = String(i.display_name || i.name || "");
      const pid = String(i.product_id || i.id || "");
      if (/\b(power jack|dc pin|bnc|rj45|adapter|supply|smps|poe|junction|box|cable|bracket|mount|mounting|install|labor|fitting|app setup|app pairing|concealment|connector|hdd|sd|dvr|nvr|rack|hdmi|monitor|router)\b/i.test(label)) return false;
      if (/^(connector_|mount_|cable|cab-|hdd|sd-|rec-|psu|poe|rack|hdmi|display_|labor_)/i.test(pid)) return false;
      return /\b(camera|bullet|dome|ptz)\b/i.test(label);
    });
    const camSum = camLines.reduce((s, i) => s + Number(i.qty || 0), 0);

    if (/^HD$/i.test(tech) && (hasNvr || hasPoe)) reasons.push("STALE_TECH_HD_ON_IP_BOM");
    if (/^IP$/i.test(tech) && (hasDvr || hasSmps)) reasons.push("STALE_TECH_IP_ON_HD_BOM");
    if ((recDays === 0 || l.wizard_answers?.recording_mode === "live_only") && hasHddOrSd) reasons.push("LIVE_ONLY_HAS_STORAGE");
    if (cabDone && hasCable) reasons.push("CONCEALED_HAS_CABLE");
    if (camSum > 0 && Number(l.camera_count || 0) > 0 && camSum !== Number(l.camera_count)) {
      reasons.push(`CAM_COUNT_MISMATCH(L:${l.camera_count}/Q:${camSum})`);
    }
    if (excessLines.some((i) => Number(i.qty || 0) > 100 && Number(l.wizard_answers?.total_cable_length_meters || 0) <= 150)) {
      reasons.push("EXCESS_LABOR_MULT_BUG");
    }
    if (total > 0 && Number(q.gross_profit_percent ?? q.pricingSnapshot?.gross_profit_percent ?? 100) < 10) {
      reasons.push(`LOW_MARGIN(${Number(q.gross_profit_percent ?? q.pricingSnapshot?.gross_profit_percent).toFixed(1)}%)`);
    }
    if (l.amount_paid && l.total_payable && typeof l.amount_due === "number" && Math.abs(l.amount_due - Math.max(0, Math.round(l.total_payable - l.amount_paid))) > 1) {
      reasons.push(`DUE_DRIFT(${l.amount_due} vs ${Math.max(0, Math.round(l.total_payable - l.amount_paid))})`);
    }
    if (total > 0 && Number(q.gst_amount ?? q.pricingSnapshot?.gst_amount ?? 0) <= 0) {
      reasons.push("ZERO_GST");
    }
    // Check if quote uses any currently INACTIVE product
    const inactiveUsed = items.filter((i) => {
      const pid = String(i.product_id || i.id || "");
      const prod = prodSnap.docs.find((pd) => pd.id === pid)?.data();
      return prod && (prod.is_active === false || prod.is_deleted === true);
    });
    if (inactiveUsed.length > 0) reasons.push(`USES_INACTIVE_SKU(${inactiveUsed.length})`);

    // Check missing v1 version snapshot
    const versionsSnap = await db.collection("leads").doc(d.id).collection("quotes").get().catch(() => ({ size: 0 }));

    if (reasons.length > 0) {
      candidates.push({
        leadId: d.id,
        name: l.customer_name,
        status: l.status,
        quoteId: qId,
        tech,
        total,
        paid: Number(l.amount_paid ?? l.paid_amount ?? 0),
        versionsCount: versionsSnap.size,
        reasons,
      });
    }
  }

  console.log(`\n=== LEAD QUOTE LOGICAL AUDIT (${checkedWithQuotes} non-demo leads with quotes) ===`);
  console.log(`Candidates with issues: ${candidates.length}`);
  candidates.forEach((c) => console.log(`  ${c.leadId} | ${c.name} | ${c.status} | ₹${c.total} (paid:₹${c.paid}) | vCount:${c.versionsCount} | ${c.reasons.join(", ")}`));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
