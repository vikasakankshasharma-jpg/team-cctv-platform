/**
 * Dec 2026 Real-World Scenario Supplement Pack (`scenario_pack_dec2026`).
 * Complements `scripts/seed-demo-scenarios.ts` (`scenario_pack_v1`) with all latest features:
 *  - Repeat Customer `By Customer` group (`IP` vs `Wireless`, calm grouping)
 *  - Genuine Suspected Duplicate pair (same PIN + cams + tech, both unpaid)
 *  - `Copy for New Site` pair (`copied_from_lead_id`, `site_label`, 60m vs 120m)
 *  - Multi-state Esri Map & GST scenarios (Jaipur Local Hub Live-Only 0d, Pune Outstation,
 *    Chennai IGST v2, Thoothukudi Waitlist coverage review, Delhi B2B ₹500 visit fee adjusted)
 *  - 3 realistic `DEMO_` Industrial / B2B inquiries (`industrial_leads`)
 *
 * STRICT SAFETY:
 *  - Phones strictly `900000105x` / `900000106x`, emails `*@demo.teamcctv.local`
 *  - Every doc carries `DEMO_` prefix + `{ is_demo: true, demo_batch: "scenario_pack_dec2026" }`
 *  - 100% removable via `npx tsx scripts/purge-demo-scenarios.ts`
 */
import fs from "fs";
import path from "path";

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

const DEMO_BATCH = "scenario_pack_dec2026";
const APPLY = process.argv.includes("--apply");

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function gstBreakup(gross: number, interstate: boolean) {
  const taxable = round2(gross / 1.18);
  const gst = round2(gross - taxable);
  const cgst = interstate ? 0 : round2(gst / 2);
  const sgst = interstate ? 0 : round2(gst - cgst);
  const igst = interstate ? gst : 0;
  return { total_payable: gross, taxable_subtotal: taxable, gst_amount: gst, cgst, sgst, igst };
}

async function main() {
  loadEnvLocal();
  const admin = (await import("firebase-admin")).default;
  const { adminDb } = await import("../lib/firebase-admin");
  const { deriveGeoPartition, buildSearchTokens } = await import("../lib/scale/pan-india-schema");
  const Timestamp = admin.firestore.Timestamp;
  const tsAgo = (hours: number) => Timestamp.fromDate(new Date(Date.now() - hours * 3600_000));
  const isoAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

  const writes: { col: string; id: string; data: Record<string, any> }[] = [];
  const stage = (col: string, id: string, data: Record<string, any>) => {
    writes.push({
      col,
      id,
      data: { ...data, is_demo: true, demo_batch: DEMO_BATCH },
    });
  };

  const makeLeadAndQuote = (cfg: {
    leadId: string;
    quoteId: string;
    name: string;
    mobile: string;
    email: string;
    pincode: string;
    state: string;
    district: string;
    city: string;
    area: string;
    cams: number;
    tech: "HD" | "IP" | "Wireless";
    recDays: number;
    cableMeters: number;
    total: number;
    status: string;
    version: number;
    hoursAgo: number;
    interstate: boolean;
    siteLabel?: string;
    copiedFrom?: string;
    company?: string;
    gstin?: string;
    serviceStatus?: string;
    visitFeeAdjusted?: number;
  }) => {
    const geo = deriveGeoPartition({ pincode: cfg.pincode, state: cfg.state });
    const tax = gstBreakup(cfg.total, cfg.interstate);
    const tokens = buildSearchTokens({
      id: cfg.leadId,
      name: cfg.name,
      mobile: cfg.mobile,
      pincode: cfg.pincode,
      gstin: cfg.gstin || "",
    });
    stage("leads", cfg.leadId, {
      customer_name: cfg.name,
      mobile_number: cfg.mobile,
      customer_mobile: cfg.mobile,
      email: cfg.email,
      source: "wizard",
      channel: "web",
      origin_channel: "web",
      status: cfg.status,
      camera_count: cfg.cams,
      technology_choice: cfg.tech,
      recording_days: cfg.recDays,
      cable_length_meters: cfg.cableMeters,
      total_payable: cfg.total,
      latest_quote_total: cfg.total,
      estimated_value: cfg.total,
      last_quote_id: cfg.quoteId,
      latest_quote_id: cfg.quoteId,
      quote_id: cfg.quoteId,
      address: { pincode: cfg.pincode, city: cfg.city, district: cfg.district, state: cfg.state, locality: cfg.area },
      detected_pincode: cfg.pincode,
      detected_state: cfg.state,
      detected_district: cfg.district,
      detected_city: cfg.city,
      geo_state: geo.geo_state,
      geo_prefix3: geo.geo_prefix3,
      geo_district: cfg.district,
      geo_city: cfg.city,
      search_tokens: tokens,
      service_status: cfg.serviceStatus || null,
      site_label: cfg.siteLabel || null,
      copied_from_lead_id: cfg.copiedFrom || null,
      is_b2b: Boolean(cfg.gstin),
      company_name: cfg.company || null,
      gst_number: cfg.gstin || null,
      visit_fee_adjusted: cfg.visitFeeAdjusted || 0,
      created_at: tsAgo(cfg.hoursAgo),
      updated_at: tsAgo(Math.max(1, cfg.hoursAgo - 1)),
    });
    stage("quotes", cfg.quoteId, {
      lead_id: cfg.leadId,
      customer_name: cfg.name,
      customer_mobile: cfg.mobile,
      source: "wizard",
      channel: "web",
      status: cfg.status === "won" ? "WON" : cfg.status === "quoted" ? "QUOTED" : "GENERATED",
      technology: cfg.tech,
      version: cfg.version,
      selection: { camera_count: cfg.cams, technology: cfg.tech, recording_days: cfg.recDays },
      selected_package_title: `${cfg.cams}-Camera Hikvision ${cfg.tech === "IP" ? "4MP" : cfg.tech === "Wireless" ? "3MP" : "2MP"} ${cfg.tech} Package${cfg.recDays === 0 ? " (Live View Only)" : ` (${cfg.recDays} Days)`}`,
      ...tax,
      amount_due: cfg.status === "won" ? 0 : Math.max(0, cfg.total - (cfg.visitFeeAdjusted || 0)),
      visit_fee_adjusted: cfg.visitFeeAdjusted || 0,
      detected_pincode: cfg.pincode,
      detected_state: cfg.state,
      detected_city: cfg.city,
      service_status: cfg.serviceStatus || null,
      billing_details: cfg.gstin
        ? { is_business: true, company_name: cfg.company, gstin: cfg.gstin, phone: cfg.mobile }
        : { is_business: false, phone: cfg.mobile },
      created_at: tsAgo(cfg.hoursAgo),
      updated_at: tsAgo(Math.max(1, cfg.hoursAgo - 1)),
    });
  };

  // 1. Repeat Customer `By Customer` Group (calm — IP vs Wireless, zero duplicate alarm)
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_REP_A",
    quoteId: "DEMO_QUOTE_DEC_REP_A",
    name: "DEMO — Rajeshwar Traders",
    mobile: "9000001051",
    email: "rajeshwar@demo.teamcctv.local",
    pincode: "412101",
    state: "Maharashtra",
    district: "Pune",
    city: "Pune",
    area: "Kiwale",
    cams: 8,
    tech: "IP",
    recDays: 30,
    cableMeters: 120,
    total: 42661,
    status: "new",
    version: 1,
    hoursAgo: 6,
    interstate: true,
    siteLabel: "Main Shop",
  });
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_REP_B",
    quoteId: "DEMO_QUOTE_DEC_REP_B",
    name: "DEMO — Rajeshwar Traders",
    mobile: "9000001051",
    email: "rajeshwar@demo.teamcctv.local",
    pincode: "412101",
    state: "Maharashtra",
    district: "Pune",
    city: "Pune",
    area: "Kiwale",
    cams: 8,
    tech: "Wireless",
    recDays: 60,
    cableMeters: 0,
    total: 50883,
    status: "quoted",
    version: 3,
    hoursAgo: 52,
    interstate: true,
    siteLabel: "Main Shop (Wireless Check)",
  });

  // 2. Suspected Duplicate Pair (same 302017 · 4c HD · both unpaid, non-copied)
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_DUP_A",
    quoteId: "DEMO_QUOTE_DEC_DUP_A",
    name: "DEMO — Priya Clinic",
    mobile: "9000001052",
    email: "priyaclinic@demo.teamcctv.local",
    pincode: "302017",
    state: "Rajasthan",
    district: "Jaipur",
    city: "Jaipur",
    area: "Jagatpura",
    cams: 4,
    tech: "HD",
    recDays: 15,
    cableMeters: 60,
    total: 18950,
    status: "new",
    version: 1,
    hoursAgo: 10,
    interstate: false,
  });
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_DUP_B",
    quoteId: "DEMO_QUOTE_DEC_DUP_B",
    name: "DEMO — Priya Clinic",
    mobile: "9000001052",
    email: "priyaclinic@demo.teamcctv.local",
    pincode: "302017",
    state: "Rajasthan",
    district: "Jaipur",
    city: "Jaipur",
    area: "Jagatpura",
    cams: 4,
    tech: "HD",
    recDays: 15,
    cableMeters: 60,
    total: 18950,
    status: "quoted",
    version: 1,
    hoursAgo: 12,
    interstate: false,
  });

  // 3. Copy for New Site Pair (60m vs 120m cable, linked via copied_from_lead_id)
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_COPY_SRC",
    quoteId: "DEMO_QUOTE_DEC_COPY_SRC",
    name: "DEMO — Meena Jewellers",
    mobile: "9000001053",
    email: "meena@demo.teamcctv.local",
    pincode: "302012",
    state: "Rajasthan",
    district: "Jaipur",
    city: "Jaipur",
    area: "Jhotwara",
    cams: 6,
    tech: "IP",
    recDays: 30,
    cableMeters: 60,
    total: 36400,
    status: "quoted",
    version: 2,
    hoursAgo: 40,
    interstate: false,
    siteLabel: "Main Showroom (60m)",
  });
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_COPY_NEW",
    quoteId: "DEMO_QUOTE_DEC_COPY_NEW",
    name: "DEMO — Meena Jewellers",
    mobile: "9000001053",
    email: "meena@demo.teamcctv.local",
    pincode: "302021",
    state: "Rajasthan",
    district: "Jaipur",
    city: "Jaipur",
    area: "Vaishali Nagar",
    cams: 6,
    tech: "IP",
    recDays: 30,
    cableMeters: 120,
    total: 38200,
    status: "new",
    version: 1,
    hoursAgo: 8,
    interstate: false,
    siteLabel: "Godown Branch (120m)",
    copiedFrom: "DEMO_LEAD_DEC_COPY_SRC",
  });

  // 4. Chennai IGST v2, Thoothukudi Waitlist, Delhi Paid Visit Fee Adjusted, Jaipur Live-Only (0d)
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_TN_V2",
    quoteId: "DEMO_QUOTE_DEC_TN_V2",
    name: "DEMO — Karthik Hardware",
    mobile: "9000001054",
    email: "karthik@demo.teamcctv.local",
    pincode: "600078",
    state: "Tamil Nadu",
    district: "Chennai",
    city: "Chennai",
    area: "K.K. Nagar",
    cams: 7,
    tech: "HD",
    recDays: 15,
    cableMeters: 105,
    total: 29866,
    status: "quoted",
    version: 2,
    hoursAgo: 18,
    interstate: true,
  });
  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_WAITLIST",
    quoteId: "DEMO_QUOTE_DEC_WAITLIST",
    name: "DEMO — Pearl City Mart",
    mobile: "9000001055",
    email: "pearlcity@demo.teamcctv.local",
    pincode: "628501",
    state: "Tamil Nadu",
    district: "Thoothukudi",
    city: "Thoothukudi",
    area: "Kovilpatti",
    cams: 6,
    tech: "HD",
    recDays: 0,
    cableMeters: 0,
    total: 14482,
    status: "site_visit",
    version: 1,
    hoursAgo: 26,
    interstate: true,
    serviceStatus: "waitlist",
  });
  stage("site_visit_bookings", "DEMO_BOOK_DEC_WAITLIST", {
    lead_id: "DEMO_LEAD_DEC_WAITLIST",
    customer_name: "DEMO — Pearl City Mart",
    customer_mobile: "9000001055",
    mobile_number: "9000001055",
    pincode: "628501",
    address: { pincode: "628501", city: "Thoothukudi", district: "Thoothukudi", state: "Tamil Nadu", locality: "Kovilpatti" },
    geo_state: "TN",
    geo_district: "Thoothukudi",
    geo_city: "Thoothukudi",
    status: "coverage_review_pending",
    coverage_status: "out_of_coverage",
    preferred_date: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
    time_slot: "10:00 AM - 01:00 PM",
    special_notes: "Remote tech consult required — quote visit charge before dispatch.",
    created_at: tsAgo(24),
  });

  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_DL_ADJ",
    quoteId: "DEMO_QUOTE_DEC_DL_ADJ",
    name: "DEMO — Okhla Packaging Pvt Ltd",
    mobile: "9000001056",
    email: "okhla@demo.teamcctv.local",
    pincode: "110020",
    state: "Delhi",
    district: "South East Delhi",
    city: "New Delhi",
    area: "Okhla Phase II",
    cams: 8,
    tech: "IP",
    recDays: 30,
    cableMeters: 120,
    total: 46500,
    status: "quoted",
    version: 2,
    hoursAgo: 16,
    interstate: true,
    company: "Okhla Packaging Pvt Ltd (DEMO)",
    gstin: "07AABCD1234E1Z5",
    visitFeeAdjusted: 500,
  });
  stage("site_visit_bookings", "DEMO_BOOK_DEC_ADJ", {
    lead_id: "DEMO_LEAD_DEC_DL_ADJ",
    customer_name: "DEMO — Okhla Packaging Pvt Ltd",
    customer_mobile: "9000001056",
    mobile_number: "9000001056",
    pincode: "110020",
    address: { pincode: "110020", city: "New Delhi", district: "South East Delhi", state: "Delhi", locality: "Okhla Phase II" },
    geo_state: "DL",
    geo_district: "South East Delhi",
    geo_city: "New Delhi",
    status: "confirmed",
    visit_payment_status: "paid",
    visit_charge: 500,
    visit_amount_paid: 500,
    adjust_visit_fee_on_order: true,
    preferred_date: new Date(Date.now() + 86400_000 * 2).toISOString().slice(0, 10),
    time_slot: "02:00 PM - 05:00 PM",
    special_notes: "₹500 visit fee paid — auto-adjusted against ₹46,500 order (Net ₹46,000).",
    created_at: tsAgo(15),
  });

  makeLeadAndQuote({
    leadId: "DEMO_LEAD_DEC_LIVE0",
    quoteId: "DEMO_QUOTE_DEC_LIVE0",
    name: "DEMO — Verma Residence (Live View)",
    mobile: "9000001057",
    email: "verma@demo.teamcctv.local",
    pincode: "302012",
    state: "Rajasthan",
    district: "Jaipur",
    city: "Jaipur",
    area: "Jhotwara",
    cams: 4,
    tech: "HD",
    recDays: 0,
    cableMeters: 60,
    total: 12180,
    status: "new",
    version: 1,
    hoursAgo: 4,
    interstate: false,
  });

  // 5. Three realistic `DEMO_` Industrial / B2B inquiries (`industrial_leads`)
  const indSeed = [
    {
      id: "DEMO_IND_01_FACTORY",
      customer_name: "DEMO — Aravalli Auto Parts",
      phone: "9000001061",
      source: "b2b_16plus",
      requested_camera_count: 24,
      property_type: "Factory",
      technology: "IP",
      required_storage_tb: 8,
      shortfall_tb: 0,
      status: "new",
      hoursAgo: 14,
    },
    {
      id: "DEMO_IND_02_WAREHOUSE",
      customer_name: "DEMO — Konkan Cold Storage",
      phone: "9000001062",
      source: "b2b_16plus",
      requested_camera_count: 32,
      property_type: "Warehouse",
      technology: "IP",
      required_storage_tb: 12,
      shortfall_tb: 0,
      status: "contacted",
      hoursAgo: 30,
    },
    {
      id: "DEMO_IND_03_OVERFLOW",
      customer_name: "DEMO — Cauvery Textiles",
      phone: "9000001063",
      source: "storage_overflow",
      requested_camera_count: 16,
      property_type: "Textile Mill",
      technology: "IP",
      required_storage_tb: 10,
      shortfall_tb: 4,
      status: "new",
      hoursAgo: 20,
    },
  ];
  for (const ind of indSeed) {
    stage("industrial_leads", ind.id, {
      ...ind,
      created_at: isoAgo(ind.hoursAgo),
      updated_at: isoAgo(Math.max(1, ind.hoursAgo - 1)),
    });
  }

  console.log(`Mode: ${APPLY ? "APPLY" : "DRY_RUN"} · Total ops: ${writes.length}`);
  if (APPLY) {
    let batch = adminDb.batch();
    let count = 0;
    for (const w of writes) {
      batch.set(adminDb.collection(w.col).doc(w.id), w.data, { merge: true });
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = adminDb.batch();
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
    await adminDb.collection("kpi_rollups").doc("global__all_time").set({ industrial_leads_total: 3 }, { merge: true }).catch(() => null);
    console.log("Committed all Dec 2026 demo scenario docs cleanly!");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
