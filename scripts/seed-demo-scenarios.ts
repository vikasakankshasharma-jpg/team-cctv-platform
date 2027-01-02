/**
 * @file scripts/seed-demo-scenarios.ts
 * @description Cross-Synced End-to-End Scenario Seed Pack (scenario_pack_v1).
 *
 * Seeds realistic, 100% cross-linked dummy data across all 4 Admin Console pillars,
 * Field Team & Sales, Partner Network, Dispatch, Support/Warranty/AMC, Stock & Procurement,
 * Finance & Payouts, Omnichannel WhatsApp Inbox, Analytics, and Public Delivery Magic Links (/d/[token]).
 *
 * STRICT SAFETY & DOMAIN INVARIANTS:
 * - Every document ID uses the deterministic `DEMO_` prefix (or `9190000010xx` for WhatsApp sessions)
 *   and carries `{ is_demo: true, demo_batch: "scenario_pack_v1" }` for instant 100% clean rollback
 *   via `npm run demo:purge` (never touches Vikas Kumar Sharma or any genuine record/product/admin).
 * - Zero real phone numbers or emails: strictly `90000010xx` and `*@demo.teamcctv.local`.
 * - Zero banned marketing tier names ("Essential", "Smart Plus", "Pro Elite", "Value", "Pro", "Premium", "Elite").
 * - Authentic specification naming: `{count}-Camera {brand} {resolution} {technology} Package ({storage})`.
 * - Exact 18% GST-inclusive reverse tax reconciliation (Base + CGST + SGST === Gross, ₹0.00 variance).
 * - Strict hardware topology alignment (HD->DVR+SMPS+BNC+DC, IP->NVR+PoE+RJ45, Wireless->1 MicroSD/cam).
 * - Zero "2 years onsite warranty" copy; zero "Unknown" locations.
 * - Uses genuine live product SKUs from Firestore `products`.
 *
 * Usage:
 *   npm run demo:seed -- --dry-run
 *   npm run demo:seed
 */

import * as dotenv from "dotenv";
import * as path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import admin from "firebase-admin";
import { adminDb } from "../lib/firebase-admin";

const DEMO_BATCH = "scenario_pack_v1";
const IS_DRY_RUN = process.argv.includes("--dry-run");
const Timestamp = admin.firestore.Timestamp;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function reverseGst(gross: number) {
  const taxable = round2(gross / 1.18);
  const gst = round2(gross - taxable);
  const cgst = round2(gst / 2);
  const sgst = round2(gst - cgst);
  return { gross, taxable, gst, cgst, sgst };
}

function getISTDateString(daysOffset = 0): string {
  const d = new Date(Date.now() + daysOffset * 86400_000);
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
  } catch {
    return d.toISOString().split("T")[0];
  }
}

function tsDaysFromNow(daysOffset: number) {
  return Timestamp.fromDate(new Date(Date.now() + daysOffset * 86400_000));
}

function isoDaysFromNow(daysOffset: number) {
  return new Date(Date.now() + daysOffset * 86400_000).toISOString();
}

function tsHoursFromNow(hoursOffset: number) {
  return Timestamp.fromDate(new Date(Date.now() + hoursOffset * 3600_000));
}

function isoHoursFromNow(hoursOffset: number) {
  return new Date(Date.now() + hoursOffset * 3600_000).toISOString();
}

interface WriteOp {
  collection: string;
  id: string;
  data: Record<string, any>;
  subcollection?: { parentCollection: string; parentId: string; name: string };
}

const ops: WriteOp[] = [];
const countsByCollection: Record<string, number> = {};

function stage(collection: string, id: string, data: Record<string, any>) {
  ops.push({
    collection,
    id,
    data: {
      ...data,
      is_demo: true,
      demo_batch: DEMO_BATCH,
    },
  });
  countsByCollection[collection] = (countsByCollection[collection] || 0) + 1;
}

function stageSub(
  parentCollection: string,
  parentId: string,
  subName: string,
  id: string,
  data: Record<string, any>
) {
  const key = `${parentCollection}/${subName}`;
  ops.push({
    collection: subName,
    id,
    subcollection: { parentCollection, parentId, name: subName },
    data: {
      ...data,
      is_demo: true,
      demo_batch: DEMO_BATCH,
    },
  });
  countsByCollection[key] = (countsByCollection[key] || 0) + 1;
}

function buildScenarioData() {
  const todayIST = getISTDateString(0);
  const tomorrowIST = getISTDateString(1);
  const yesterdayIST = getISTDateString(-1);
  const twoDaysLaterIST = getISTDateString(2);

  // -------------------------------------------------------------------------
  // 1. HUBS (Live Jaipur Warehouses — fixes "0 Live Hubs")
  // -------------------------------------------------------------------------
  stage("hubs", "DEMO_HUB_JAIPUR_CENTRAL", {
    name: "Jaipur Central Hub (MI Road)",
    city_name: "Jaipur",
    manager_name: "Rohan Kulshreshtha (Demo)",
    mobile_number: "9000001091",
    email: "hub.central@demo.teamcctv.local",
    is_active: true,
    latitude: 26.9154,
    longitude: 75.8069,
    pincode_coverage: ["302001", "302002", "302003", "302004", "302006", "302015", "302016"],
    stock_capacity: 1500,
    inventory_value: 642500,
    location: {
      full_address: "Plot 14, Jayanti Bazar Lane, MI Road, Jaipur, Rajasthan 302001",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302001",
      coordinates: { lat: 26.9154, lng: 75.8069 },
    },
    created_at: isoDaysFromNow(-45),
    updated_at: isoDaysFromNow(-1),
  });

  stage("hubs", "DEMO_HUB_JAIPUR_SOUTH", {
    name: "Jaipur South Hub (Mansarovar)",
    city_name: "Jaipur",
    manager_name: "Karan Tiwari (Demo)",
    mobile_number: "9000001092",
    email: "hub.south@demo.teamcctv.local",
    is_active: true,
    latitude: 26.8682,
    longitude: 75.7647,
    pincode_coverage: ["302017", "302018", "302019", "302020", "302021", "302022", "302029"],
    stock_capacity: 900,
    inventory_value: 318400,
    location: {
      full_address: "Shop 8, New Sanganer Road, Mansarovar, Jaipur, Rajasthan 302020",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302020",
      coordinates: { lat: 26.8682, lng: 75.7647 },
    },
    created_at: isoDaysFromNow(-30),
    updated_at: isoDaysFromNow(-1),
  });

  // -------------------------------------------------------------------------
  // 2. INSTALLERS (All 3 team types, KYC/Bank/Active/Inactive/COD Cash Held)
  // -------------------------------------------------------------------------
  stage("installers", "DEMO_INST_OWNED_1", {
    name: "Rajesh Verma [DEMO]",
    mobile_number: "9000001011",
    email: "rajesh.installer@demo.teamcctv.local",
    team_type: "owned",
    entity_type: "individual",
    company_name: null,
    team_size: 2,
    daily_capacity: 4,
    acceptance_sla_minutes: 30,
    availability_status: "available",
    working_hours: { start_time: "09:00", end_time: "19:00", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: true, overtime_consent_required: true },
    city: "Jaipur",
    years_experience: 7,
    serviceable_pincodes: ["302001", "302002", "302003", "302004", "302015", "302016"],
    territory: {
      coverage_type: "hybrid",
      base_pincode: "302001",
      base_address_text: "MI Road, Jaipur, Rajasthan 302001",
      base_coordinates: { lat: 26.9124, lng: 75.7873 },
      free_radius_km: 8,
      max_radius_km: 25,
      operating_radius_km: 25,
      travel_rate_per_km: 10,
      allowed_pincodes: ["302001", "302002", "302003", "302004", "302015"],
      allowed_cities: ["Jaipur"],
      allowed_states: ["Rajasthan"],
    },
    skills: ["cctv_installation", "analog_hd", "ip_cameras", "amc_maintenance", "structured_cabling"],
    kyc_status: "verified",
    pan_number: "ABCDE1234F",
    gst_number: null,
    bank_account: "001122334455",
    bank_ifsc: "HDFC0001234",
    bank_verified_name: "Rajesh Verma",
    bank_account_verified: true,
    is_active: true,
    is_trusted_payment_collector: true,
    sla_score: 96,
    avg_rating: 4.9,
    jobs_completed: 14,
    sla_breaches: 0,
    wallet_balance: 3200,
    cash_in_hand: 4500,
    created_at: tsDaysFromNow(-40),
    updated_at: tsDaysFromNow(-1),
  });

  stage("installers", "DEMO_INST_ALLIANCE_1", {
    name: "Mahesh Yadav [DEMO]",
    mobile_number: "9000001012",
    email: "mahesh.alliance@demo.teamcctv.local",
    team_type: "alliance",
    alliance_partner_name: "Jaipur SecureTech Solutions",
    entity_type: "firm",
    company_name: "Jaipur SecureTech Solutions",
    team_size: 3,
    daily_capacity: 6,
    acceptance_sla_minutes: 45,
    availability_status: "available",
    working_hours: { start_time: "09:30", end_time: "19:30", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    city: "Jaipur",
    years_experience: 9,
    serviceable_pincodes: ["302019", "302020", "302021", "302024", "302029"],
    territory: {
      coverage_type: "hybrid",
      base_pincode: "302021",
      base_address_text: "Vaishali Nagar, Jaipur, Rajasthan 302021",
      base_coordinates: { lat: 26.9154, lng: 75.7341 },
      free_radius_km: 10,
      max_radius_km: 30,
      operating_radius_km: 30,
      travel_rate_per_km: 12,
      allowed_pincodes: ["302019", "302020", "302021", "302024"],
      allowed_cities: ["Jaipur"],
      allowed_states: ["Rajasthan"],
    },
    skills: ["cctv_installation", "ip_cameras", "analog_hd", "structured_cabling", "solar_cctv"],
    kyc_status: "verified",
    pan_number: "AABCJ4321D",
    gst_number: "08AABCJ4321D1Z5",
    bank_account: "998877665544",
    bank_ifsc: "ICIC0002345",
    bank_verified_name: "Jaipur SecureTech Solutions",
    bank_account_verified: true,
    is_active: true,
    is_trusted_payment_collector: false,
    sla_score: 92,
    avg_rating: 4.7,
    jobs_completed: 28,
    sla_breaches: 1,
    wallet_balance: 11800,
    cash_in_hand: 0,
    created_at: tsDaysFromNow(-35),
    updated_at: tsDaysFromNow(-1),
  });

  stage("installers", "DEMO_INST_ALLIANCE_2", {
    name: "Deepak Choudhary [DEMO]",
    mobile_number: "9000001013",
    email: "deepak.alliance@demo.teamcctv.local",
    team_type: "alliance",
    alliance_partner_name: "PinkCity Vision Infra",
    entity_type: "firm",
    company_name: "PinkCity Vision Infra",
    team_size: 2,
    daily_capacity: null,
    acceptance_sla_minutes: 30,
    availability_status: "busy",
    working_hours: { start_time: "10:00", end_time: "18:30", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    city: "Jaipur",
    years_experience: 4,
    serviceable_pincodes: ["302017", "302018", "302022", "302025"],
    territory: {
      coverage_type: "radius",
      base_pincode: "302017",
      base_address_text: "Malviya Nagar, Jaipur, Rajasthan 302017",
      base_coordinates: { lat: 26.8549, lng: 75.8243 },
      free_radius_km: 6,
      max_radius_km: 20,
      operating_radius_km: 20,
      travel_rate_per_km: 10,
      allowed_cities: ["Jaipur"],
      allowed_states: ["Rajasthan"],
    },
    skills: ["cctv_installation", "analog_hd", "amc_maintenance"],
    kyc_status: "pending",
    pan_number: null,
    gst_number: "08AABCP9876E1Z2",
    bank_account: null,
    bank_ifsc: null,
    bank_verified_name: null,
    bank_account_verified: false,
    is_active: true,
    sla_score: 88,
    avg_rating: 4.5,
    jobs_completed: 5,
    sla_breaches: 0,
    wallet_balance: 0,
    cash_in_hand: 0,
    created_at: tsDaysFromNow(-12),
    updated_at: tsDaysFromNow(-1),
  });

  stage("installers", "DEMO_INST_FREE_CASH", {
    name: "Sandeep Jangid [DEMO]",
    mobile_number: "9000001014",
    email: "sandeep.free@demo.teamcctv.local",
    team_type: "freelancer",
    entity_type: "individual",
    team_size: 1,
    daily_capacity: null,
    acceptance_sla_minutes: 30,
    availability_status: "available",
    working_hours: { start_time: "09:30", end_time: "18:30", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    city: "Jaipur",
    years_experience: 5,
    serviceable_pincodes: ["302020", "302019", "302029"],
    territory: {
      coverage_type: "radius",
      base_pincode: "302020",
      base_address_text: "Mansarovar Sector 4, Jaipur, Rajasthan 302020",
      base_coordinates: { lat: 26.8682, lng: 75.7647 },
      free_radius_km: 5,
      max_radius_km: 18,
      operating_radius_km: 18,
      travel_rate_per_km: 10,
      allowed_cities: ["Jaipur"],
      allowed_states: ["Rajasthan"],
    },
    skills: ["cctv_installation", "analog_hd", "solar_cctv"],
    kyc_status: "verified",
    pan_number: null, // Intentionally missing PAN for Section 206AA 20% penal TDS demo
    bank_account: "554433221100",
    bank_ifsc: "SBIN0004321",
    bank_verified_name: null,
    bank_account_verified: false,
    is_active: true,
    sla_score: 79,
    avg_rating: 4.2,
    jobs_completed: 9,
    sla_breaches: 2,
    wallet_balance: 2100,
    cash_in_hand: 12450,
    created_at: tsDaysFromNow(-22),
    updated_at: tsDaysFromNow(-1),
  });

  stage("installers", "DEMO_INST_INACTIVE", {
    name: "Arjun Rathore [DEMO]",
    mobile_number: "9000001015",
    email: "arjun.inactive@demo.teamcctv.local",
    team_type: "freelancer",
    entity_type: "individual",
    team_size: 1,
    availability_status: "on_leave",
    working_hours: { start_time: "10:00", end_time: "18:00", weekly_off_days: [0, 6], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    city: "Jaipur",
    years_experience: 2,
    serviceable_pincodes: ["302012", "302013"],
    skills: ["analog_hd"],
    kyc_status: "suspended",
    bank_account_verified: false,
    is_active: false,
    sla_score: 58,
    avg_rating: 3.4,
    jobs_completed: 3,
    sla_breaches: 3,
    wallet_balance: 0,
    cash_in_hand: 0,
    created_at: tsDaysFromNow(-60),
    updated_at: tsDaysFromNow(-5),
  });

  // Inbound Installer Applications
  stage("installer_applications", "DEMO_INST_APP_1", {
    name: "Harish Saini [DEMO]",
    mobile_number: "9000001016",
    company_name: "Saini CCTV Works",
    primary_pincode: "302015",
    years_experience: 6,
    gstin: "08AAKFS1234M1Z1",
    status: "pending",
    created_at: tsDaysFromNow(-2),
    updated_at: tsDaysFromNow(-2),
  });

  stage("installer_applications", "DEMO_INST_APP_2", {
    name: "Nitin Agarwal [DEMO]",
    mobile_number: "9000001017",
    company_name: "Apex Fiber & Security",
    primary_pincode: "302021",
    years_experience: 4,
    status: "reviewed",
    created_at: tsDaysFromNow(-4),
    updated_at: tsDaysFromNow(-1),
  });

  stage("installer_applications", "DEMO_INST_APP_3", {
    name: "Mohit Kumawat [DEMO]",
    mobile_number: "9000001018",
    company_name: "",
    primary_pincode: "302020",
    years_experience: 1,
    status: "rejected",
    created_at: tsDaysFromNow(-9),
    updated_at: tsDaysFromNow(-7),
  });

  // -------------------------------------------------------------------------
  // 3. SALESPEOPLE (In-house staff with discount ceilings & pinned zones)
  // -------------------------------------------------------------------------
  stage("salespeople", "DEMO_SP_NORTH", {
    name: "Priya Sharma [DEMO]",
    mobile_number: "9000001021",
    email: "priya.sales@demo.teamcctv.local",
    ownership_type: "in_house",
    is_active: true,
    daily_capacity: 15,
    availability_status: "available",
    working_hours: { start_time: "09:30", end_time: "19:00", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    assigned_zone_ids: ["wK3ccaIUmuziy7ykO9OB"],
    assigned_pincodes: ["302001", "302002", "302003", "302004", "302015"],
    assigned_cities: ["Jaipur"],
    assigned_states: ["Rajasthan"],
    territory: {
      coverage_type: "radius",
      base_pincode: "302001",
      base_address_text: "C-Scheme, Jaipur, Rajasthan 302001",
      base_coordinates: { lat: 26.9068, lng: 75.7995 },
      free_radius_km: 12,
      max_radius_km: 25,
      operating_radius_km: 25,
      travel_rate_per_km: 8,
    },
    max_discount_approval_percent: 5,
    use_global_commission: true,
    total_won_leads: 8,
    total_ex_tax_business: 246000,
    created_at: tsDaysFromNow(-50),
    updated_at: tsDaysFromNow(-1),
  });

  stage("salespeople", "DEMO_SP_SOUTH", {
    name: "Ankit Pareek [DEMO]",
    mobile_number: "9000001022",
    email: "ankit.sales@demo.teamcctv.local",
    ownership_type: "in_house",
    is_active: true,
    daily_capacity: 12,
    availability_status: "available",
    working_hours: { start_time: "10:00", end_time: "19:30", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    assigned_zone_ids: ["wK3ccaIUmuziy7ykO9OB"],
    assigned_pincodes: ["302017", "302018", "302019", "302020", "302021"],
    assigned_cities: ["Jaipur"],
    assigned_states: ["Rajasthan"],
    territory: {
      coverage_type: "radius",
      base_pincode: "302020",
      base_address_text: "Mansarovar, Jaipur, Rajasthan 302020",
      base_coordinates: { lat: 26.8682, lng: 75.7647 },
      free_radius_km: 10,
      max_radius_km: 22,
      operating_radius_km: 22,
      travel_rate_per_km: 8,
    },
    max_discount_approval_percent: 8,
    use_global_commission: true,
    total_won_leads: 5,
    total_ex_tax_business: 184500,
    created_at: tsDaysFromNow(-38),
    updated_at: tsDaysFromNow(-1),
  });

  // -------------------------------------------------------------------------
  // 4. PROMOTERS / CHANNEL PARTNERS (PAN Verified 5% TDS vs No-PAN 20% TDS vs Beat Plan)
  // -------------------------------------------------------------------------
  stage("promoters", "DEMO_PROMO_PAN_OK", {
    id: "DEMO_PROMO_PAN_OK",
    name: "Rakesh Gupta [DEMO]",
    business_name: "Gupta Interior Studio",
    referral_code: "DEMO-GUPTA",
    mobile_number: "9000001031",
    email: "rakesh.partner@demo.teamcctv.local",
    partner_type: "builder_architect",
    is_active: true,
    use_global_commission: false,
    commission_slabs: [
      { from: 0, to: 25000, type: "percent", value: 5 },
      { from: 25000, to: null, type: "percent", value: 7 },
    ],
    promoter_incentive_type: "percent",
    promoter_incentive_value: 7,
    discount_type: "flat",
    discount_value: 500,
    pan_number: "ABCPR5678G",
    pan_verified: true,
    bank_details: {
      account_number: "112233445566",
      ifsc_code: "AXIS0000987",
      account_holder_name: "Gupta Interior Studio",
    },
    total_won_leads: 4,
    total_ex_tax_business: 142000,
    address: {
      full_address: "B-12, Ashok Marg, C-Scheme, Jaipur 302001",
      city: "Jaipur",
      locality: "C-Scheme",
      pincode: "302001",
      coordinates: { lat: 26.9068, lng: 75.7995 },
    },
    coordinates: { lat: 26.9068, lng: 75.7995 },
    visit_frequency_days: 15,
    scheduled_visit_date: todayIST,
    scheduled_visit_slot: "morning",
    route_order: 1,
    assigned_to_salesperson_id: "DEMO_SP_NORTH",
    assigned_salesperson_id: "DEMO_SP_NORTH",
    last_visited_at: isoDaysFromNow(-16),
    created_at: tsDaysFromNow(-60),
    updated_at: tsDaysFromNow(-1),
  });

  stage("promoters", "DEMO_PROMO_NO_PAN", {
    id: "DEMO_PROMO_NO_PAN",
    name: "Dinesh Khandelwal [DEMO]",
    business_name: "Khandelwal Electricals",
    referral_code: "DEMO-KELEC",
    mobile_number: "9000001032",
    email: "dinesh.partner@demo.teamcctv.local",
    partner_type: "electrician",
    is_active: true,
    use_global_commission: true,
    promoter_incentive_type: "percent",
    promoter_incentive_value: 5,
    pan_number: null, // Triggers Section 206AA 20% penal TDS scenario
    pan_verified: false,
    bank_details: null,
    total_won_leads: 2,
    total_ex_tax_business: 64000,
    address: {
      full_address: "Shop 22, Ridhi Sidhi Circle, Gopalpura, Jaipur 302018",
      city: "Jaipur",
      locality: "Gopalpura",
      pincode: "302018",
      coordinates: { lat: 26.8636, lng: 75.7912 },
    },
    coordinates: { lat: 26.8636, lng: 75.7912 },
    visit_frequency_days: 21,
    scheduled_visit_date: tomorrowIST,
    scheduled_visit_slot: "afternoon",
    route_order: 2,
    assigned_to_salesperson_id: "DEMO_SP_SOUTH",
    assigned_salesperson_id: "DEMO_SP_SOUTH",
    last_visited_at: isoDaysFromNow(-24),
    created_at: tsDaysFromNow(-45),
    updated_at: tsDaysFromNow(-2),
  });

  stage("promoters", "DEMO_PROMO_QR_BEAT", {
    id: "DEMO_PROMO_QR_BEAT",
    name: "Sunita Joshi [DEMO]",
    business_name: "Joshi Hardware & Paints",
    referral_code: "DEMO-QR001",
    mobile_number: "9000001033",
    email: "sunita.partner@demo.teamcctv.local",
    partner_type: "dealer",
    is_preprinted: true,
    batch_id: "DEMO_BATCH_QR_2026",
    is_active: true,
    use_global_commission: true,
    total_won_leads: 1,
    total_ex_tax_business: 20000,
    address: {
      full_address: "Main Market, Vaishali Nagar, Jaipur 302021",
      city: "Jaipur",
      locality: "Vaishali Nagar",
      pincode: "302021",
      coordinates: { lat: 26.9154, lng: 75.7341 },
    },
    coordinates: { lat: 26.9154, lng: 75.7341 },
    visit_frequency_days: 30,
    scheduled_visit_date: todayIST,
    scheduled_visit_slot: "afternoon",
    route_order: 2,
    assigned_to_salesperson_id: "DEMO_SP_SOUTH",
    assigned_salesperson_id: "DEMO_SP_SOUTH",
    last_visited_at: isoDaysFromNow(-8),
    created_at: tsDaysFromNow(-30),
    updated_at: tsDaysFromNow(-1),
  });

  // -------------------------------------------------------------------------
  // 5. INVENTORY (Real SKUs — includes 3 LOW-STOCK items for Action Center alert)
  // -------------------------------------------------------------------------
  const inventoryItems = [
    { id: "DEMO_INV_CP_HD_BLT", sku: "CAM-CP-HD-TC24PL3C-L-V2", displayName: "CP-Plus 2.4MP Hybrid HD Bullet Camera", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 28, reservedQty: 4, minStockLevel: 10 },
    { id: "DEMO_INV_CP_HD_DOM", sku: "CAM-CP-HD-DC24PL3C-L-V2", displayName: "CP-Plus 2.4MP Hybrid HD Dome Camera", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 22, reservedQty: 2, minStockLevel: 10 },
    { id: "DEMO_INV_CP_DVR_4", sku: "REC-CP-DVR-0401E2", displayName: "CP-Plus 4ch H.265 HD DVR", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 3, reservedQty: 2, minStockLevel: 5 }, // LOW STOCK
    { id: "DEMO_INV_HIK_NVR_4", sku: "REC-HIK-NVR-7104NI", displayName: "Hikvision 4ch H.265+ 4K NVR", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 2, reservedQty: 1, minStockLevel: 4 }, // LOW STOCK
    { id: "DEMO_INV_HDD_2TB_WD", sku: "hdd_2tb_wd_purple", displayName: "WD Purple 2TB Surveillance HDD", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 14, reservedQty: 3, minStockLevel: 5 },
    { id: "DEMO_INV_HDD_2TB_SG", sku: "hdd_2tb_seagate_skyhawk", displayName: "Seagate SkyHawk 2TB Surveillance HDD", hubId: "DEMO_HUB_JAIPUR_SOUTH", availableQty: 1, reservedQty: 1, minStockLevel: 4 }, // LOW STOCK
    { id: "DEMO_INV_CAT6_100M", sku: "CABLE-PRA-CAT6-100M", displayName: "Prama CAT6 Pure Copper 100m", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 18, reservedQty: 2, minStockLevel: 6 },
    { id: "DEMO_INV_31_90Y", sku: "CABLE-SEC-31-90Y", displayName: "Securelink 3+1 CCTV Copper Cable 90y", hubId: "DEMO_HUB_JAIPUR_SOUTH", availableQty: 24, reservedQty: 3, minStockLevel: 8 },
    { id: "DEMO_INV_POE_4", sku: "poe_switch_4port_securelink", displayName: "Securelink 4-Port PoE Switch (65W)", hubId: "DEMO_HUB_JAIPUR_CENTRAL", availableQty: 9, reservedQty: 1, minStockLevel: 3 },
    { id: "DEMO_INV_SD_128", sku: "SD-SANDISK-128GB-HE", displayName: "SanDisk High Endurance 128GB MicroSD", hubId: "DEMO_HUB_JAIPUR_SOUTH", availableQty: 16, reservedQty: 4, minStockLevel: 6 },
  ];

  for (const item of inventoryItems) {
    stage("inventory", item.id, {
      ...item,
      lastRestockedDate: isoDaysFromNow(-7),
      updated_at: isoDaysFromNow(-1),
    });
  }

  // Purchase Orders
  stage("purchase_orders", "DEMO_PO_ISSUED", {
    id: "DEMO_PO_ISSUED",
    po_number: "PO-DEMO-901",
    vendor_id: "cpplus_direct",
    supplierName: "CP PLUS Direct",
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    status: "issued",
    total_amount: 46800,
    expectedDeliveryDate: twoDaysLaterIST,
    items: [
      { sku: "REC-CP-DVR-0401E2", name: "CP-Plus 4ch H.265 HD DVR", qty: 10, unit_cost: 2818 },
      { sku: "CAM-CP-HD-TC24PL3C-L-V2", name: "CP-Plus 2.4MP Hybrid HD Bullet", qty: 16, unit_cost: 1194 },
    ],
    createdAt: isoDaysFromNow(-2),
    created_at: isoDaysFromNow(-2),
    updated_at: isoDaysFromNow(-1),
  });

  stage("purchase_orders", "DEMO_PO_RECEIVED", {
    id: "DEMO_PO_RECEIVED",
    po_number: "PO-DEMO-902",
    vendor_id: "cpplus_direct",
    supplierName: "Seagate Distributor Jaipur",
    hub_id: "DEMO_HUB_JAIPUR_SOUTH",
    status: "received",
    total_amount: 56532,
    expectedDeliveryDate: yesterdayIST,
    items: [
      { sku: "hdd_2tb_seagate_skyhawk", name: "Seagate SkyHawk 2TB Surveillance HDD", qty: 6, unit_cost: 9422 },
    ],
    createdAt: tsDaysFromNow(-10).toDate().toISOString(),
    created_at: isoDaysFromNow(-10),
    updated_at: isoDaysFromNow(-1),
  });

  // -------------------------------------------------------------------------
  // 6. STORYLINE LEADS, QUOTES, PAYMENTS, INVOICES, JOBS, WARRANTIES, AMC, TICKETS
  // -------------------------------------------------------------------------

  // ==== SCENARIO 1: Completed Paid HD Analog Install (Exact GST, Invoice, Warranty, Paid AMC, Commission) ====
  const s1Tax = reverseGst(23600);
  const s1Items = [
    { product_id: "CAM-CP-HD-TC24PL3C-L-V2", display_name: "CP-Plus 2.4MP Regular Hybrid HD Bullet Camera", brand: "CP PLUS", qty: 2, unit_price: 1750, line_total: 3500 },
    { product_id: "CAM-CP-HD-DC24PL3C-L-V2", display_name: "CP-Plus 2.4MP Regular Hybrid HD Dome Camera", brand: "CP PLUS", qty: 2, unit_price: 1650, line_total: 3300 },
    { product_id: "REC-CP-DVR-0401E2", display_name: "CP-Plus 4ch 1 SATA H.265 HD DVR", brand: "CP PLUS", qty: 1, unit_price: 3900, line_total: 3900 },
    { product_id: "hdd_2tb_wd_purple", display_name: "WD Purple 2TB Surveillance Hard Disk", brand: "WD", qty: 1, unit_price: 6800, line_total: 6800 },
    { product_id: "psu_4ch_cpplus", display_name: "CP Plus 4-Channel 12V 5A Metal SMPS", brand: "CP PLUS", qty: 1, unit_price: 650, line_total: 650 },
    { product_id: "CABLE-SEC-31-90Y", display_name: "Securelink 3+1 CCTV Cable Copper 90y", brand: "Securelink", qty: 1, unit_price: 1350, line_total: 1350 },
    { product_id: "connector_bnc_copper", display_name: "Copper BNC Video Connector", brand: "Generic", qty: 8, unit_price: 45, line_total: 360 },
    { product_id: "connector_dc_pin", display_name: "Male DC Power Pin (12V)", brand: "Generic", qty: 4, unit_price: 35, line_total: 140 },
    { product_id: "SERVICE_INSTALL_HD", display_name: "Professional Installation & Commissioning", brand: "TEAM", qty: 4, unit_price: 450, line_total: 1800 },
    { product_id: "amc_1yr", display_name: "Annual Maintenance Plan (1 Year, 2 Visits)", brand: "TEAM", qty: 1, unit_price: 1800, line_total: 1800 },
  ];

  stage("leads", "DEMO_LEAD_01_WON", {
    customer_name: "Sharma Medical Store [DEMO]",
    mobile_number: "9000001001",
    email: "sharma.medical@demo.teamcctv.local",
    preferred_language: "hi",
    property_type: "shop",
    technology_choice: "HD",
    cabling_done: false,
    camera_count: 4,
    is_hot_lead: true,
    is_b2b: true,
    company_name: "Sharma Medical Store",
    gst_number: "08AABCS1429B1Z1",
    timeline: "asap",
    priority: "HOT",
    status: "won",
    payment_status: "paid",
    total_payable: s1Tax.gross,
    amount_paid: s1Tax.gross,
    amount_due: 0,
    paid_at: isoDaysFromNow(-11),
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    promoter_id: "DEMO_PROMO_PAN_OK",
    referral_code_used: "DEMO-GUPTA",
    referral_code: "DEMO-GUPTA",
    assigned_salesperson_id: "DEMO_SP_NORTH",
    assigned_to_salesperson_id: "DEMO_SP_NORTH",
    assigned_salesperson_name: "Priya Sharma [DEMO]",
    assigned_to_salesperson_name: "Priya Sharma [DEMO]",
    assigned_installer_id: "DEMO_INST_OWNED_1",
    assigned_to_installer_id: "DEMO_INST_OWNED_1",
    latest_quote_id: "DEMO_QUOTE_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    quote_ids: ["DEMO_QUOTE_01_WON"],
    detected_pincode: "302001",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    detected_city_slug: "jaipur",
    locality: "MI Road",
    service_status: "active",
    is_reference_quote: false,
    source: "referral_qr",
    address: {
      full_address: "Shop 4, Panch Batti Circle, MI Road, Jaipur, Rajasthan 302001",
      locality: "MI Road",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302001",
      coordinates: { lat: 26.9165, lng: 75.8091 },
    },
    wizard_answers: {
      installation_type: "new_wired",
      technology: "HD",
      camera_count: 4,
      outdoor_camera_count: 2,
      indoor_camera_count: 2,
      recording_days: 30,
      recording_mode: "continuous",
    },
    follow_up_notes: [
      "Scenario 1: B2B 4-Camera CP Plus 2MP HD Package (2TB Storage) completed.",
      "Exact 18% GST-inclusive invoice generated; paid AMC active; referral 5% TDS settled.",
    ],
    last_visited_at: isoDaysFromNow(-12),
    last_called_at: isoDaysFromNow(-11),
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-14),
    updated_at: tsDaysFromNow(-9),
  });

  stage("quotes", "DEMO_QUOTE_01_WON", {
    id: "DEMO_QUOTE_01_WON",
    quoteId: "DEMO_QUOTE_01_WON",
    lead_id: "DEMO_LEAD_01_WON",
    leadId: "DEMO_LEAD_01_WON",
    dealId: "DEMO_LEAD_01_WON",
    package_title: "4-Camera CP Plus 2MP HD Package (2TB Storage)",
    customer_name: "Sharma Medical Store [DEMO]",
    customer_mobile: "9000001001",
    customer_email: "sharma.medical@demo.teamcctv.local",
    is_b2b: true,
    gst_number: "08AABCS1429B1Z1",
    company_name: "Sharma Medical Store",
    status: "COMPLETED",
    leadStatus: "WON",
    delivery_status: "DELIVERED",
    payment_status: "paid",
    payment_preference: "online_all",
    total_payable: s1Tax.gross,
    net_taxable_amount: s1Tax.taxable,
    gst_amount: s1Tax.gst,
    cgst_amount: s1Tax.cgst,
    sgst_amount: s1Tax.sgst,
    amount_paid: s1Tax.gross,
    advance_payment_amount: 500,
    paid_at: isoDaysFromNow(-11),
    version: 1,
    source: "referral_qr",
    promoter_id: "DEMO_PROMO_PAN_OK",
    referral_code_used: "DEMO-GUPTA",
    items: s1Items,
    configuration_snapshot: s1Items,
    configurationSnapshot: { items: s1Items },
    selection: {
      camera_count: 4,
      brand_preference: "CP PLUS",
      technology: "HD",
      resolution_preference: "2MP",
      storage_days: 30,
      selected_addons: ["amc_1yr"],
    },
    pricingSnapshot: {
      technology: "HD",
      base_hardware_cost: 17500,
      cabling_cost: 1850,
      labor_cost: 1800,
      addons_total: 1800,
      referral_discount: 500,
      total_purchase_cost: 14950,
      gross_subtotal: s1Tax.gross,
      net_taxable_amount: s1Tax.taxable,
      gst_rate: 18,
      gst_amount: s1Tax.gst,
      total_payable: s1Tax.gross,
      gross_profit_percent: 31.2,
    },
    address: {
      full_address: "Shop 4, Panch Batti Circle, MI Road, Jaipur, Rajasthan 302001",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302001",
      coordinates: { lat: 26.9165, lng: 75.8091 },
    },
    created_at: isoDaysFromNow(-14),
    createdAt: isoDaysFromNow(-14),
    updated_at: isoDaysFromNow(-9),
  });

  // Payment History (Advance + 90% Razorpay w/ MDR + Final 10% Direct UPI ₹0 MDR)
  stage("payment_history", "DEMO_PAY_01_ADV", {
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    amount: 500,
    method: "razorpay",
    stage: "advance_booking",
    razorpay_payment_id: "pay_demo_s1_adv",
    razorpay_fee: 11.8,
    status: "captured",
    created_at: tsDaysFromNow(-13),
  });
  stage("payment_history", "DEMO_PAY_01_90", {
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    amount: 20740,
    method: "razorpay",
    stage: "milestone_90",
    razorpay_payment_id: "pay_demo_s1_90",
    razorpay_fee: 489.46,
    status: "captured",
    created_at: tsDaysFromNow(-11),
  });
  stage("payment_history", "DEMO_PAY_01_10", {
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    amount: 2360,
    method: "upi_direct",
    stage: "final_10",
    razorpay_fee: 0,
    status: "captured",
    created_at: tsDaysFromNow(-9),
  });

  // Tax Invoice (B2B GST-inclusive exact split)
  stage("invoices", "DEMO_INV_01_B2B", {
    invoice_number: "TEAM/26-27/D001",
    doc_type: "tax_invoice",
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    dealId: "DEMO_LEAD_01_WON",
    customer_name: "Sharma Medical Store [DEMO]",
    customer_mobile: "9000001001",
    company_name: "Sharma Medical Store",
    gst_number: "08AABCS1429B1Z1",
    is_b2b: true,
    totalAmount: s1Tax.gross,
    gross_total: s1Tax.gross,
    taxable_value: s1Tax.taxable,
    gst_rate: 18,
    gst_amount: s1Tax.gst,
    cgst_amount: s1Tax.cgst,
    sgst_amount: s1Tax.sgst,
    status: "PAID",
    createdAt: isoDaysFromNow(-9),
    created_at: tsDaysFromNow(-9),
  });

  // Completed Job + Serial Assets + Active Warranty + Paid AMC
  stage("jobs", "DEMO_JOB_01_DONE", {
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    dealId: "DEMO_LEAD_01_WON",
    invoice_ids: ["DEMO_INV_01_B2B"],
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    installer_id: "DEMO_INST_OWNED_1",
    type: "installation",
    status: "completed",
    acceptance_status: "accepted",
    labourCost: 1800,
    customer: { name: "Sharma Medical Store [DEMO]", mobile: "9000001001" },
    address: {
      full_address: "Shop 4, Panch Batti Circle, MI Road, Jaipur, Rajasthan 302001",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302001",
      coordinates: { lat: 26.9165, lng: 75.8091 },
    },
    time_slot: "10:00 AM - 01:00 PM",
    completion_data: {
      serial_numbers: [
        { product_id: "CAM-CP-HD-TC24PL3C-L-V2", serial: "CP-DEMO-B001" },
        { product_id: "REC-CP-DVR-0401E2", serial: "CP-DEMO-DVR01" },
        { product_id: "hdd_2tb_wd_purple", serial: "WD-DEMO-2TB01" },
      ],
    },
    created_at: tsDaysFromNow(-11),
    createdAt: isoDaysFromNow(-11),
    updated_at: tsDaysFromNow(-9),
    updatedAt: isoDaysFromNow(-9),
  });

  stage("serial_assets", "DEMO_SER_01_DVR", {
    dealId: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    product_id: "REC-CP-DVR-0401E2",
    serial_number: "CP-DEMO-DVR01",
    unitPurchaseCost: 2818,
    status: "INSTALLED",
    warranty_end: isoDaysFromNow(356),
    created_at: tsDaysFromNow(-9),
  });
  stage("serial_assets", "DEMO_SER_01_HDD", {
    dealId: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    product_id: "hdd_2tb_wd_purple",
    serial_number: "WD-DEMO-2TB01",
    unitPurchaseCost: 9619,
    status: "INSTALLED",
    warranty_end: isoDaysFromNow(1085),
    created_at: tsDaysFromNow(-9),
  });

  stage("warranties", "DEMO_WARR_01", {
    quote_id: "DEMO_QUOTE_01_WON",
    lead_id: "DEMO_LEAD_01_WON",
    customer_name: "Sharma Medical Store [DEMO]",
    customer_mobile: "9000001001",
    plan_name: "Genuine Hardware Manufacturer Warranty + 2 Service Visits",
    start_date: isoDaysFromNow(-9),
    end_date: isoDaysFromNow(356),
    amc_visits_total: 2,
    amc_visits_used: 0,
    status: "active",
    created_at: tsDaysFromNow(-9),
    updated_at: tsDaysFromNow(-9),
  });

  stage("amc_subscriptions", "DEMO_AMC_SUB_01_PAID", {
    customerId: "DEMO_LEAD_01_WON",
    leadId: "DEMO_LEAD_01_WON",
    quoteId: "DEMO_QUOTE_01_WON",
    customerName: "Sharma Medical Store [DEMO]",
    customerMobile: "9000001001",
    customerEmail: "sharma.medical@demo.teamcctv.local",
    siteAddress: "Shop 4, Panch Batti Circle, MI Road, Jaipur 302001",
    planName: "Annual Maintenance Plan (1 Year)",
    durationMonths: 12,
    amountPaid: 1800,
    includedVisits: 2,
    visitsUsed: 0,
    isComplimentary: false,
    status: "ACTIVE",
    startDate: isoDaysFromNow(-9),
    endDate: isoDaysFromNow(356),
    createdAt: isoDaysFromNow(-9),
  });

  // Settled Promoter Commission (5% Sec 194H TDS — valid PAN)
  stage("commission_records", "DEMO_COMM_01_PAID", {
    lead_id: "DEMO_LEAD_01_WON",
    quote_id: "DEMO_QUOTE_01_WON",
    promoter_id: "DEMO_PROMO_PAN_OK",
    ex_tax_amount: s1Tax.taxable,
    commission_amount: 1000,
    tds_section: "194H",
    tds_rate_percent: 5,
    tds_amount: 50,
    net_payable: 950,
    status: "paid",
    payout_id: "DEMO_PAYOUT_01_PAID",
    utr_number: "UTR202612DEMO001",
    created_at: tsDaysFromNow(-9),
    updated_at: tsDaysFromNow(-4),
  });

  stage("payout_requests", "DEMO_PAYOUT_01_PAID", {
    recipient_type: "promoter",
    recipient_id: "DEMO_PROMO_PAN_OK",
    recipient_name: "Rakesh Gupta [DEMO]",
    gross_amount: 1000,
    tds_section: "194H",
    tds_amount: 50,
    net_amount: 950,
    status: "paid",
    utr_number: "UTR202612DEMO001",
    created_at: tsDaysFromNow(-6),
    paid_at: tsDaysFromNow(-4),
  });

  // ==== SCENARIO 2: Hybrid IP + Wi-Fi + Brownfield CAT6 + Competitor Price Match (Pending Manager Approval) ====
  const s2Tax = reverseGst(47200);
  stage("leads", "DEMO_LEAD_02_PM", {
    customer_name: "Mehta Textiles Pvt Ltd [DEMO]",
    mobile_number: "9000001002",
    email: "mehta.textiles@demo.teamcctv.local",
    preferred_language: "en",
    property_type: "office",
    technology_choice: "Hybrid",
    cabling_done: true,
    existing_cable_type: "cat6",
    camera_count: 5,
    is_hot_lead: true,
    is_b2b: true,
    company_name: "Mehta Textiles Pvt Ltd",
    gst_number: "08AABCM8812F1Z9",
    timeline: "this_week",
    priority: "HOT",
    status: "negotiation",
    price_match_status: "pending",
    requires_manager_approval: true,
    payment_status: "pending",
    total_payable: s2Tax.gross,
    amount_paid: 0,
    amount_due: s2Tax.gross,
    assigned_salesperson_id: "DEMO_SP_SOUTH",
    assigned_to_salesperson_id: "DEMO_SP_SOUTH",
    assigned_salesperson_name: "Ankit Pareek [DEMO]",
    assigned_to_salesperson_name: "Ankit Pareek [DEMO]",
    latest_quote_id: "DEMO_QUOTE_02_HYBRID",
    quote_id: "DEMO_QUOTE_02_HYBRID",
    quote_ids: ["DEMO_QUOTE_02_HYBRID"],
    detected_pincode: "302021",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    detected_city_slug: "jaipur",
    locality: "Vaishali Nagar",
    service_status: "active",
    source: "wizard",
    address: {
      full_address: "2nd Floor, Amrapali Circle, Vaishali Nagar, Jaipur, Rajasthan 302021",
      locality: "Vaishali Nagar",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302021",
      coordinates: { lat: 26.9128, lng: 75.7438 },
    },
    wizard_answers: {
      installation_type: "existing_upgrade",
      existing_cable: "cat6",
      technology: "IP",
      is_hybrid: true,
      camera_count: 5,
      outdoor_camera_count: 2,
      indoor_camera_count: 2,
      wifi_camera_count: 1,
      recording_days: 30,
    },
    scheduled_visit_date: todayIST,
    scheduled_visit_slot: "morning",
    route_order: 1,
    follow_up_notes: [
      "Scenario 2: Brownfield CAT6 upgrade supports both HD & IP. Customer chose IP + 1 Wi-Fi PT.",
      "Competitor counter-offer ₹41,500 (-12%) exceeds salesperson 8% ceiling — requires manager approval.",
    ],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-3),
    updated_at: tsHoursFromNow(-4),
  });

  stage("quotes", "DEMO_QUOTE_02_HYBRID", {
    id: "DEMO_QUOTE_02_HYBRID",
    quoteId: "DEMO_QUOTE_02_HYBRID",
    lead_id: "DEMO_LEAD_02_PM",
    leadId: "DEMO_LEAD_02_PM",
    package_title: "5-Camera CP Plus 4MP IP + Wi-Fi Hybrid Package (2TB Storage)",
    customer_name: "Mehta Textiles Pvt Ltd [DEMO]",
    customer_mobile: "9000001002",
    status: "NEGOTIATING",
    leadStatus: "NEGOTIATION",
    total_payable: s2Tax.gross,
    net_taxable_amount: s2Tax.taxable,
    gst_amount: s2Tax.gst,
    cgst_amount: s2Tax.cgst,
    sgst_amount: s2Tax.sgst,
    items: [
      { product_id: "CAM-CP-IP-4MP-BULLET", display_name: "CP-Plus 4MP IP Bullet Camera", brand: "CP PLUS", qty: 2, unit_price: 4450, line_total: 8900 },
      { product_id: "CAM-CP-IP-4MP-DOME", display_name: "CP-Plus 4MP IP illumax Dome Camera", brand: "CP PLUS", qty: 2, unit_price: 4350, line_total: 8700 },
      { product_id: "CAM-CP-WIFI-E35A", display_name: "CP-Plus 3MP Wi-Fi PT Camera", brand: "CP PLUS", qty: 1, unit_price: 2450, line_total: 2450 },
      { product_id: "SD-SANDISK-128GB-HE", display_name: "SanDisk High Endurance 128GB MicroSD", brand: "SanDisk", qty: 1, unit_price: 2950, line_total: 2950 },
      { product_id: "REC-HIK-NVR-7104NI", display_name: "Hikvision 4ch H.265+ 4K NVR", brand: "HIKVISION", qty: 1, unit_price: 5400, line_total: 5400 },
      { product_id: "poe_switch_4port_securelink", display_name: "Securelink 4-Port PoE Switch (65W)", brand: "Securelink", qty: 1, unit_price: 2350, line_total: 2350 },
      { product_id: "hdd_2tb_wd_purple", display_name: "WD Purple 2TB Surveillance HDD", brand: "WD", qty: 1, unit_price: 11200, line_total: 11200 },
      { product_id: "CABLE-PRA-CAT6-100M", display_name: "Prama CAT6 Pure Copper 100m", brand: "PRAMA", qty: 1, unit_price: 3450, line_total: 3450 },
      { product_id: "connector_rj45_cat6", display_name: "CAT6 RJ45 Gold-Plated Connectors", brand: "A+ Products", qty: 1, unit_price: 350, line_total: 350 },
      { product_id: "SERVICE_INSTALL_IP", display_name: "IP + Wi-Fi Hybrid Installation & Config", brand: "TEAM", qty: 1, unit_price: 1450, line_total: 1450 },
    ],
    selection: { camera_count: 5, brand_preference: "CP PLUS", technology: "Hybrid", resolution_preference: "4MP", storage_days: 30 },
    pricingSnapshot: { technology: "Hybrid", gross_subtotal: s2Tax.gross, net_taxable_amount: s2Tax.taxable, gst_rate: 18, gst_amount: s2Tax.gst, total_payable: s2Tax.gross, total_purchase_cost: 34200, gross_profit_percent: 24.8 },
    created_at: isoDaysFromNow(-3),
    createdAt: isoDaysFromNow(-3),
    updated_at: isoHoursFromNow(-4),
  });

  // Price match stored strictly in lead subcollection (matches app convention & collectionGroup query in /admin/price-match)
  const pmPayload = {
    lead_id: "DEMO_LEAD_02_PM",
    quote_id: "DEMO_QUOTE_02_HYBRID",
    customer_name: "Mehta Textiles Pvt Ltd [DEMO]",
    customer_mobile: "9000001002",
    selected_package_title: "5-Camera CP Plus 4MP IP + Wi-Fi Hybrid Package (2TB Storage)",
    selected_package_price: 47200,
    competitor_name: "Local Vaishali Nagar Dealer",
    competitor_price: 41500,
    competitor_total: 41500,
    discount_requested: 5700,
    discount_percent: 12.08,
    salesperson_id: "DEMO_SP_SOUTH",
    uploaded_by: "salesperson",
    uploaded_by_name: "Ankit Pareek [DEMO]",
    requires_manager_approval: true,
    notes: "Local Vaishali Nagar dealer quoted ₹41,500 without surveillance-grade HDD confirmation.",
    status: "pending",
    created_at: tsHoursFromNow(-5),
    updated_at: tsHoursFromNow(-5),
  };
  stageSub("leads", "DEMO_LEAD_02_PM", "price_match_requests", "DEMO_PM_02", pmPayload);

  // ==== SCENARIO 3: Active Dispatch & 3rd-Party Courier Payment Lockout (/d/demo-lockout-token-302017) ====
  const s3Tax = reverseGst(21240);
  stage("leads", "DEMO_LEAD_03_LOCKOUT", {
    customer_name: "Khandelwal Sweets & Bakery [DEMO]",
    mobile_number: "9000001003",
    preferred_language: "hi",
    property_type: "shop",
    technology_choice: "HD",
    camera_count: 4,
    is_hot_lead: true,
    priority: "HOT",
    status: "booked",
    payment_status: "advance_paid",
    total_payable: s3Tax.gross,
    amount_paid: 500,
    amount_due: s3Tax.gross - 500,
    paid_at: isoDaysFromNow(-2),
    hub_id: "DEMO_HUB_JAIPUR_SOUTH",
    assigned_salesperson_id: "DEMO_SP_SOUTH",
    assigned_to_salesperson_id: "DEMO_SP_SOUTH",
    assigned_installer_id: "DEMO_INST_ALLIANCE_1",
    assigned_to_installer_id: "DEMO_INST_ALLIANCE_1",
    latest_quote_id: "DEMO_QUOTE_03_LOCKOUT",
    quote_id: "DEMO_QUOTE_03_LOCKOUT",
    detected_pincode: "302017",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Malviya Nagar",
    service_status: "active",
    source: "wizard",
    address: {
      full_address: "GT Central Road, Sector 3, Malviya Nagar, Jaipur, Rajasthan 302017",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302017",
      coordinates: { lat: 26.8549, lng: 75.8243 },
    },
    follow_up_notes: ["Scenario 3: ₹500 advance paid, 90% milestone unpaid. Courier magic link locked at PAYMENT_REQUIRED."],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-3),
    updated_at: tsDaysFromNow(-1),
  });

  stage("quotes", "DEMO_QUOTE_03_LOCKOUT", {
    id: "DEMO_QUOTE_03_LOCKOUT",
    quoteId: "DEMO_QUOTE_03_LOCKOUT",
    lead_id: "DEMO_LEAD_03_LOCKOUT",
    package_title: "4-Camera CP Plus 2MP HD Package (1TB Storage)",
    customer_name: "Khandelwal Sweets & Bakery [DEMO]",
    customer_mobile: "9000001003",
    status: "BOOKED",
    payment_status: "advance_paid",
    payment_preference: "online_all",
    delivery_status: "DISPATCHED",
    delivery_method: "third_party_porter",
    delivery_token: "demo-lockout-token-302017",
    delivery_otp: "4821",
    scheduled_delivery_date: todayIST,
    delivery_time_slot: "morning",
    delivery_route_order: 1,
    assigned_delivery_staff: { name: "Porter Rider — Vikram [DEMO]", phone: "9000001081" },
    hardware_cart: [{ title: "4-Camera CP Plus 2MP HD Package (1TB Storage)", quantity: 1 }],
    total_payable: s3Tax.gross,
    net_taxable_amount: s3Tax.taxable,
    gst_amount: s3Tax.gst,
    amount_paid: 500,
    advance_payment_amount: 500,
    paid_at: isoDaysFromNow(-2),
    pricingSnapshot: { technology: "HD", total_payable: s3Tax.gross, gross_subtotal: s3Tax.gross, gst_rate: 18, gst_amount: s3Tax.gst },
    address: {
      full_address: "GT Central Road, Sector 3, Malviya Nagar, Jaipur, Rajasthan 302017",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302017",
      coordinates: { lat: 26.8549, lng: 75.8243 },
    },
    created_at: isoDaysFromNow(-3),
    createdAt: isoDaysFromNow(-3),
    updated_at: isoDaysFromNow(-1),
  });

  // Stalled Paid Dispatch (>24h old PAID + PENDING) for Action Center
  stage("quotes", "DEMO_QUOTE_03B_STALLED", {
    id: "DEMO_QUOTE_03B_STALLED",
    quoteId: "DEMO_QUOTE_03B_STALLED",
    lead_id: "DEMO_LEAD_03_LOCKOUT",
    package_title: "4-Camera Hikvision 2MP HD Package (1TB Storage)",
    customer_name: "Bansal Opticals [DEMO]",
    customer_mobile: "9000001009",
    status: "PAID",
    payment_status: "paid",
    delivery_status: "PENDING",
    total_payable: 22420,
    amount_paid: 22420,
    paid_at: isoHoursFromNow(-38),
    scheduled_delivery_date: todayIST,
    delivery_time_slot: "afternoon",
    address: { full_address: "Johari Bazar, Jaipur 302003", city: "Jaipur", state: "Rajasthan", pincode: "302003" },
    created_at: isoDaysFromNow(-3),
    createdAt: isoDaysFromNow(-3),
    updated_at: isoHoursFromNow(-38),
  });

  // ==== SCENARIO 4: Delivery Exception + Freelancer COD Cash-in-Hand + Pending Offline UTR ====
  const s4Tax = reverseGst(29500);
  stage("leads", "DEMO_LEAD_04_COD", {
    customer_name: "Verma Electronics [DEMO]",
    mobile_number: "9000001004",
    preferred_language: "hi",
    property_type: "warehouse",
    technology_choice: "Wireless",
    camera_count: 4,
    priority: "HIGH",
    status: "booked",
    payment_status: "partial_paid",
    total_payable: s4Tax.gross,
    amount_paid: 12450,
    amount_due: s4Tax.gross - 12450,
    assigned_installer_id: "DEMO_INST_FREE_CASH",
    assigned_to_installer_id: "DEMO_INST_FREE_CASH",
    assigned_salesperson_id: "DEMO_SP_SOUTH",
    assigned_to_salesperson_id: "DEMO_SP_SOUTH",
    latest_quote_id: "DEMO_QUOTE_04_COD",
    quote_id: "DEMO_QUOTE_04_COD",
    detected_pincode: "302020",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Mansarovar",
    service_status: "active",
    source: "whatsapp",
    address: {
      full_address: "Plot 88, Sector 4, Mansarovar, Jaipur, Rajasthan 302020",
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      pincode: "302020",
      coordinates: { lat: 26.8682, lng: 75.7647 },
    },
    follow_up_notes: ["Scenario 4: Courier logged CUSTOMER_UNAVAILABLE; freelancer holds ₹12,450 COD cash awaiting deposit."],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-4),
    updated_at: tsHoursFromNow(-6),
  });

  stage("quotes", "DEMO_QUOTE_04_COD", {
    id: "DEMO_QUOTE_04_COD",
    quoteId: "DEMO_QUOTE_04_COD",
    lead_id: "DEMO_LEAD_04_COD",
    package_title: "4-Camera Trueview 3MP 4G SIM Package (128GB MicroSD)",
    customer_name: "Verma Electronics [DEMO]",
    customer_mobile: "9000001004",
    status: "BOOKED",
    delivery_status: "DISPATCHED",
    delivery_method: "third_party_porter",
    delivery_token: "demo-exception-token-302020",
    delivery_failure_reason: "CUSTOMER_UNAVAILABLE",
    payment_preference: "cash_on_delivery",
    installer_cash_status: "COLLECTED_BY_INSTALLER",
    installer_cash_amount: 12450,
    assigned_installer: { id: "DEMO_INST_FREE_CASH", name: "Sandeep Jangid [DEMO]", phone: "9000001014" },
    cash_collection_status: "COLLECTED_BY_STAFF",
    cash_collected_amount: 4500,
    assigned_delivery_staff: { name: "Rajesh Verma [DEMO]", phone: "9000001011" },
    total_payable: s4Tax.gross,
    net_taxable_amount: s4Tax.taxable,
    gst_amount: s4Tax.gst,
    amount_paid: 12450,
    items: [
      { product_id: "CAM-TV-4G-PT-T18120SF", display_name: "Trueview 3MP 4G SIM Pan-Tilt Camera", brand: "TRUEVIEW", qty: 4, unit_price: 4200, line_total: 16800 },
      { product_id: "SD-SANDISK-128GB-HE", display_name: "SanDisk High Endurance 128GB MicroSD", brand: "SanDisk", qty: 4, unit_price: 2650, line_total: 10600 },
      { product_id: "SERVICE_INSTALL_WIFI", display_name: "4G Camera Mounting & App Pairing", brand: "TEAM", qty: 4, unit_price: 525, line_total: 2100 },
    ],
    pricingSnapshot: { technology: "4G SIM", total_payable: s4Tax.gross, gross_subtotal: s4Tax.gross, gst_rate: 18, gst_amount: s4Tax.gst },
    address: { full_address: "Plot 88, Sector 4, Mansarovar, Jaipur, Rajasthan 302020", city: "Jaipur", state: "Rajasthan", pincode: "302020" },
    created_at: isoDaysFromNow(-4),
    createdAt: isoDaysFromNow(-4),
    updated_at: isoHoursFromNow(-6),
  });

  stage("pending_cash_settlements", "DEMO_CASH_04", {
    lead_id: "DEMO_LEAD_04_COD",
    quote_id: "DEMO_QUOTE_04_COD",
    collector_id: "DEMO_INST_FREE_CASH",
    collector_name: "Sandeep Jangid [DEMO]",
    collector_role: "installer",
    amount: 12450,
    status: "pending",
    created_at: tsDaysFromNow(-1),
    updated_at: tsDaysFromNow(-1),
  });

  stage("offline_verifications", "DEMO_OFFLINE_04", {
    lead_id: "DEMO_LEAD_04_COD",
    quote_id: "DEMO_QUOTE_04_COD",
    customer_name: "Verma Electronics [DEMO]",
    amount: 4500,
    payment_mode: "upi_utr",
    utr_number: "635789102345",
    submitted_by_name: "Rajesh Verma [DEMO]",
    status: "pending",
    created_at: tsHoursFromNow(-8),
  });

  // ==== SCENARIO 5: Stage 2B Partial Refund + Section 34 Credit Note & Stage 1 ₹500 Refund ====
  const s5Credit = reverseGst(5900);
  stage("leads", "DEMO_LEAD_05_REFUND", {
    customer_name: "Gupta Residency [DEMO]",
    mobile_number: "9000001005",
    property_type: "home",
    technology_choice: "HD",
    camera_count: 4,
    priority: "NORMAL",
    status: "won",
    payment_status: "partial_refunded",
    total_payable: 17700,
    amount_paid: 17700,
    refunded_amount: s5Credit.gross,
    latest_quote_id: "DEMO_QUOTE_05_REFUND",
    quote_id: "DEMO_QUOTE_05_REFUND",
    detected_pincode: "302001",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "C-Scheme",
    service_status: "active",
    source: "wizard",
    address: { full_address: "Plot 19, Prithviraj Road, C-Scheme, Jaipur 302001", city: "Jaipur", state: "Rajasthan", pincode: "302001" },
    follow_up_notes: ["Scenario 5: Stage 2B hardware downgrade refund (₹5,900) with Section 34 GST Credit Note."],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-8),
    updated_at: tsDaysFromNow(-2),
  });

  stage("quotes", "DEMO_QUOTE_05_REFUND", {
    id: "DEMO_QUOTE_05_REFUND",
    lead_id: "DEMO_LEAD_05_REFUND",
    package_title: "4-Camera CP Plus 2MP HD Package (1TB Storage)",
    customer_name: "Gupta Residency [DEMO]",
    customer_mobile: "9000001005",
    status: "PARTIAL_REFUNDED",
    total_payable: 17700,
    net_taxable_amount: 15000,
    gst_amount: 2700,
    pricingSnapshot: { technology: "HD", total_payable: 17700, gross_subtotal: 17700, net_taxable_amount: 15000, gst_rate: 18, gst_amount: 2700 },
    cgst_amount: 1350,
    sgst_amount: 1350,
    refunded_amount: s5Credit.gross,
    refund_stage: "STAGE_2B",
    created_at: isoDaysFromNow(-8),
    createdAt: isoDaysFromNow(-8),
    updated_at: isoDaysFromNow(-2),
  });

  // Stage 1 Advance Booking ₹500 Refund (cancellation prior to dispatch)
  const s5bCredit = reverseGst(500);
  stage("leads", "DEMO_LEAD_05B_CANCEL", {
    customer_name: "Neha Kulkarni [DEMO]",
    mobile_number: "9000001045",
    property_type: "home",
    technology_choice: "Wireless",
    camera_count: 2,
    priority: "NORMAL",
    status: "lost",
    payment_status: "refunded",
    total_payable: 8850,
    amount_paid: 500,
    refunded_amount: 500,
    detected_pincode: "302016",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Shastri Nagar",
    service_status: "active",
    source: "wizard",
    address: { full_address: "Shastri Nagar, Jaipur 302016", city: "Jaipur", state: "Rajasthan", pincode: "302016" },
    follow_up_notes: ["Scenario 5B: Stage 1 full cancellation of ₹500 advance booking prior to dispatch."],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-6),
    updated_at: tsDaysFromNow(-3),
  });
  stage("invoices", "DEMO_CN_05B_STAGE1", {
    invoice_number: "CN/26-27/D006",
    doc_type: "credit_note",
    section: "Section 34 CGST Act",
    refund_stage: "STAGE_1_ADVANCE",
    lead_id: "DEMO_LEAD_05B_CANCEL",
    dealId: "DEMO_LEAD_05B_CANCEL",
    customer_name: "Neha Kulkarni [DEMO]",
    is_b2b: false,
    totalAmount: -s5bCredit.gross,
    gross_total: -s5bCredit.gross,
    taxable_value: -s5bCredit.taxable,
    gst_rate: 18,
    gst_amount: -s5bCredit.gst,
    cgst_amount: -s5bCredit.cgst,
    sgst_amount: -s5bCredit.sgst,
    status: "CREDITED",
    createdAt: isoDaysFromNow(-3),
    created_at: tsDaysFromNow(-3),
  });
  stage("payment_history", "DEMO_PAY_05B_REFUND", {
    lead_id: "DEMO_LEAD_05B_CANCEL",
    amount: -500,
    method: "razorpay_refund",
    stage: "stage_1_advance",
    idempotency_key: "refund_pay_demo_s5b_500_001",
    razorpay_fee: 0,
    status: "refunded",
    created_at: tsDaysFromNow(-3),
  });

  stage("invoices", "DEMO_CN_05_SEC34", {
    invoice_number: "CN/26-27/D005",
    doc_type: "credit_note",
    section: "Section 34 CGST Act",
    refund_stage: "STAGE_2B_DOWNGRADE",
    original_invoice_ref: "TEAM/26-27/D004",
    lead_id: "DEMO_LEAD_05_REFUND",
    quote_id: "DEMO_QUOTE_05_REFUND",
    dealId: "DEMO_LEAD_05_REFUND",
    customer_name: "Gupta Residency [DEMO]",
    is_b2b: false,
    totalAmount: -s5Credit.gross,
    gross_total: -s5Credit.gross,
    taxable_value: -s5Credit.taxable,
    gst_rate: 18,
    gst_amount: -s5Credit.gst,
    cgst_amount: -s5Credit.cgst,
    sgst_amount: -s5Credit.sgst,
    status: "CREDITED",
    createdAt: isoDaysFromNow(-2),
    created_at: tsDaysFromNow(-2),
  });

  stage("payment_history", "DEMO_PAY_05_REFUND", {
    lead_id: "DEMO_LEAD_05_REFUND",
    quote_id: "DEMO_QUOTE_05_REFUND",
    amount: -5900,
    method: "razorpay_refund",
    stage: "stage_2b_downgrade",
    idempotency_key: "refund_pay_demo_s5_5900_001",
    razorpay_fee: 0,
    status: "refunded",
    created_at: tsDaysFromNow(-2),
  });

  // ==== SCENARIO 6: Post-Install Support Tickets (all 3 Kanban columns), Promo Free AMC, Expiring/Expired AMC, Declined/Expired Jobs ====
  stage("leads", "DEMO_LEAD_06_SUPPORT", {
    customer_name: "PinkCity Dental Clinic [DEMO]",
    mobile_number: "9000001006",
    property_type: "office",
    technology_choice: "HD",
    camera_count: 8,
    priority: "NORMAL",
    status: "won",
    payment_status: "paid",
    total_payable: 38940,
    amount_paid: 38940,
    assigned_installer_id: "DEMO_INST_OWNED_1",
    assigned_to_installer_id: "DEMO_INST_OWNED_1",
    latest_quote_id: "DEMO_QUOTE_06_SUPPORT",
    quote_id: "DEMO_QUOTE_06_SUPPORT",
    detected_pincode: "302015",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Bapu Nagar",
    service_status: "active",
    source: "wizard",
    address: { full_address: "B-42, Lal Kothi Scheme, Bapu Nagar, Jaipur 302015", city: "Jaipur", state: "Rajasthan", pincode: "302015" },
    follow_up_notes: ["Scenario 6: Free promo AMC + active support tickets across all 3 Kanban columns."],
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-25),
    updated_at: tsDaysFromNow(-1),
  });

  stage("quotes", "DEMO_QUOTE_06_SUPPORT", {
    id: "DEMO_QUOTE_06_SUPPORT",
    lead_id: "DEMO_LEAD_06_SUPPORT",
    package_title: "8-Camera CP Plus 2MP HD Package (2TB Storage)",
    customer_name: "PinkCity Dental Clinic [DEMO]",
    customer_mobile: "9000001006",
    status: "COMPLETED",
    delivery_status: "DELIVERED",
    total_payable: 38940,
    net_taxable_amount: 33000,
    gst_amount: 5940,
    selected_addons: ["promo_free_amc"],
    created_at: isoDaysFromNow(-25),
    createdAt: isoDaysFromNow(-25),
    updated_at: isoDaysFromNow(-1),
  });

  stage("amc_subscriptions", "DEMO_AMC_SUB_06_PROMO", {
    customerId: "DEMO_LEAD_06_SUPPORT",
    leadId: "DEMO_LEAD_06_SUPPORT",
    quoteId: "DEMO_QUOTE_06_SUPPORT",
    customerName: "PinkCity Dental Clinic [DEMO]",
    customerMobile: "9000001006",
    siteAddress: "B-42, Lal Kothi Scheme, Bapu Nagar, Jaipur 302015",
    planName: "Complimentary Launch Promo AMC (1 Year)",
    durationMonths: 12,
    amountPaid: 0,
    includedVisits: 2,
    visitsUsed: 1,
    isComplimentary: true,
    status: "ACTIVE",
    startDate: isoDaysFromNow(-20),
    endDate: isoDaysFromNow(345),
    createdAt: isoDaysFromNow(-20),
  });

  stage("amc_contracts", "DEMO_AMC_CON_EXPIRING", {
    customerId: "DEMO_LEAD_01_WON",
    leadId: "DEMO_LEAD_01_WON",
    quoteId: "DEMO_QUOTE_EXPIRING_REF",
    customerName: "Hotel Amber Courtyard [DEMO]",
    customerMobile: "9000001041",
    siteAddress: "Amer Road, Jaipur 302002",
    planName: "Commercial 2-Year AMC Plan",
    durationMonths: 24,
    agreedPrice: 4500,
    amountPaid: 4500,
    includedVisits: 4,
    usedVisits: 3,
    status: "ACTIVE",
    startDate: isoDaysFromNow(-718),
    endDate: isoDaysFromNow(12), // Expiring soon!
    createdAt: isoDaysFromNow(-718),
  });

  stage("amc_contracts", "DEMO_AMC_CON_EXPIRED", {
    customerId: "DEMO_LEAD_05_REFUND",
    leadId: "DEMO_LEAD_05_REFUND",
    quoteId: "DEMO_QUOTE_EXPIRED_REF",
    customerName: "Surya Cold Storage [DEMO]",
    customerMobile: "9000001042",
    siteAddress: "VKI Industrial Area, Jaipur 302013",
    planName: "Industrial Annual Maintenance Contract",
    durationMonths: 12,
    agreedPrice: 6000,
    amountPaid: 6000,
    includedVisits: 4,
    usedVisits: 4,
    status: "EXPIRED",
    startDate: isoDaysFromNow(-395),
    endDate: isoDaysFromNow(-30), // Expired
    createdAt: isoDaysFromNow(-395),
  });

  // Support Tickets (drives /admin/support Kanban: open, assigned, resolved)
  stage("support_tickets", "DEMO_TKT_01_OPEN", {
    ticket_number: "ST-DEMO-101",
    customer_name: "PinkCity Dental Clinic [DEMO]",
    customer_mobile: "9000001006",
    lead_id: "DEMO_LEAD_06_SUPPORT",
    quote_id: "DEMO_QUOTE_06_SUPPORT",
    issue_description: "Outdoor Bullet Camera #3 showing night IR glare after dust storm — needs angle & lens cleaning.",
    status: "open",
    payment_status: "free_amc",
    created_at: tsHoursFromNow(-6),
    updated_at: tsHoursFromNow(-6),
  });
  stage("support_tickets", "DEMO_TKT_02_OPEN_PAID", {
    ticket_number: "ST-DEMO-102",
    customer_name: "Gupta Residency [DEMO]",
    customer_mobile: "9000001005",
    lead_id: "DEMO_LEAD_05_REFUND",
    quote_id: "DEMO_QUOTE_05_REFUND",
    issue_description: "DVR power adapter damaged due to voltage spike — warranty part check + chargeable visit.",
    status: "open",
    payment_status: "chargeable_labor",
    created_at: tsDaysFromNow(-1),
    updated_at: tsDaysFromNow(-1),
  });
  stage("support_tickets", "DEMO_TKT_03_ASSIGNED", {
    ticket_number: "ST-DEMO-103",
    customer_name: "Surya Cold Storage [DEMO]",
    customer_mobile: "9000001042",
    issue_description: "Relocate 2 cameras after mezzanine extension (AMC expired — out-of-warranty chargeable).",
    status: "assigned",
    payment_status: "fully_chargeable",
    assigned_installer_id: "DEMO_INST_ALLIANCE_1",
    created_at: tsDaysFromNow(-2),
    updated_at: tsHoursFromNow(-10),
  });
  stage("support_tickets", "DEMO_TKT_04_RESOLVED", {
    ticket_number: "ST-DEMO-104",
    customer_name: "Sharma Medical Store [DEMO]",
    customer_mobile: "9000001001",
    lead_id: "DEMO_LEAD_01_WON",
    warranty_id: "DEMO_WARR_01",
    issue_description: "Mobile app remote view re-paired after ISP router replacement.",
    status: "resolved",
    payment_status: "free_amc",
    assigned_installer_id: "DEMO_INST_OWNED_1",
    created_at: tsDaysFromNow(-5),
    updated_at: tsDaysFromNow(-4),
  });

  // Mirror ticket in `service_tickets` for /api/operations/tickets
  stage("service_tickets", "DEMO_STKT_01", {
    id: "DEMO_STKT_01",
    ticketNo: "ST-DEMO-101",
    customerId: "DEMO_LEAD_06_SUPPORT",
    dealId: "DEMO_LEAD_06_SUPPORT",
    jobId: "DEMO_JOB_01_DONE",
    category: "CAMERA_CLEANING",
    priority: "HIGH",
    status: "OPEN",
    billingType: "AMC",
    eligibilityReason: "Active complimentary promo AMC coverage",
    amcContractId: "DEMO_AMC_SUB_06_PROMO",
    description: "Outdoor Bullet Camera #3 night IR glare — lens cleaning requested.",
    affectedAssetIds: ["DEMO_SER_01_DVR"],
    createdAt: isoHoursFromNow(-6),
  });

  // Unacknowledged Jobs (declined + expired acceptance — triggers High-Priority alerts in Action Center!)
  stage("jobs", "DEMO_JOB_02_DECLINED", {
    lead_id: "DEMO_LEAD_03_LOCKOUT",
    quote_id: "DEMO_QUOTE_03_LOCKOUT",
    hub_id: "DEMO_HUB_JAIPUR_SOUTH",
    installer_id: "DEMO_INST_FREE_CASH",
    type: "installation",
    status: "assigned",
    acceptance_status: "declined",
    decline_reason: "Schedule clash with ongoing site cabling",
    customer: { name: "Khandelwal Sweets & Bakery [DEMO]", mobile: "9000001003" },
    address: { full_address: "GT Central Road, Malviya Nagar, Jaipur 302017", city: "Jaipur", state: "Rajasthan", pincode: "302017" },
    time_slot: "02:00 PM - 05:00 PM",
    created_at: tsHoursFromNow(-5),
    updated_at: tsHoursFromNow(-2),
  });

  stage("jobs", "DEMO_JOB_03_EXPIRED", {
    lead_id: "DEMO_LEAD_04_COD",
    quote_id: "DEMO_QUOTE_04_COD",
    hub_id: "DEMO_HUB_JAIPUR_SOUTH",
    installer_id: "DEMO_INST_ALLIANCE_2",
    type: "installation",
    status: "pending",
    acceptance_status: "expired",
    customer: { name: "Verma Electronics [DEMO]", mobile: "9000001004" },
    address: { full_address: "Plot 88, Sector 4, Mansarovar, Jaipur 302020", city: "Jaipur", state: "Rajasthan", pincode: "302020" },
    time_slot: "10:00 AM - 01:00 PM",
    created_at: tsHoursFromNow(-8),
    updated_at: tsHoursFromNow(-6),
  });

  // Pending Promoter Commissions (Valid PAN 5% 194H vs Missing PAN 20% 206AA) + Installer 194C Payouts
  stage("commission_records", "DEMO_COMM_02_PAN5", {
    lead_id: "DEMO_LEAD_02_PM",
    quote_id: "DEMO_QUOTE_02_HYBRID",
    promoter_id: "DEMO_PROMO_PAN_OK",
    ex_tax_amount: 40000,
    commission_amount: 2800,
    tds_section: "194H",
    tds_rate_percent: 5,
    tds_amount: 140,
    net_payable: 2660,
    status: "pending",
    created_at: tsDaysFromNow(-4),
    updated_at: tsDaysFromNow(-4),
  });

  stage("commission_records", "DEMO_COMM_03_NOPAN20", {
    lead_id: "DEMO_LEAD_04_COD",
    quote_id: "DEMO_QUOTE_04_COD",
    promoter_id: "DEMO_PROMO_NO_PAN",
    ex_tax_amount: 25000,
    commission_amount: 1250,
    tds_section: "194H / 206AA",
    tds_rate_percent: 20,
    tds_amount: 250,
    net_payable: 1000,
    status: "pending",
    created_at: tsDaysFromNow(-7),
    updated_at: tsDaysFromNow(-7),
  });

  stage("commissions", "DEMO_ICOMM_01_194C_1", {
    user_type: "installer",
    user_id: "DEMO_INST_OWNED_1",
    lead_id: "DEMO_LEAD_01_WON",
    commission_amount: 1800,
    tds_section: "194C (Individual)",
    tds_rate_percent: 1,
    tds_amount: 18,
    net_payable: 1782,
    status: "pending",
    created_at: tsDaysFromNow(-5),
  });

  stage("commissions", "DEMO_ICOMM_02_194C_2", {
    user_type: "installer",
    user_id: "DEMO_INST_ALLIANCE_1",
    lead_id: "DEMO_LEAD_06_SUPPORT",
    commission_amount: 3200,
    tds_section: "194C (Firm)",
    tds_rate_percent: 2,
    tds_amount: 64,
    net_payable: 3136,
    status: "pending",
    created_at: tsDaysFromNow(-8),
  });

  stage("commissions", "DEMO_ICOMM_03_206AA", {
    user_type: "installer",
    user_id: "DEMO_INST_FREE_CASH",
    lead_id: "DEMO_LEAD_04_COD",
    commission_amount: 1400,
    tds_section: "194C / 206AA (No PAN)",
    tds_rate_percent: 20,
    tds_amount: 280,
    net_payable: 1120,
    status: "pending",
    created_at: tsDaysFromNow(-10),
  });

  // ==== SCENARIO 7: Unmapped Territory Waitlist, Escalation & 48h+ Stale Lead ====
  stage("leads", "DEMO_LEAD_07_WAITLIST", {
    customer_name: "Patel Agro Warehouse [DEMO]",
    mobile_number: "9000001007",
    preferred_language: "te",
    property_type: "warehouse",
    technology_choice: "IP",
    camera_count: 16,
    priority: "HIGH",
    status: "new",
    is_escalated: true,
    service_status: "waitlist",
    is_reference_quote: true,
    waitlist_confirmed: false,
    total_payable: 94400,
    amount_paid: 0,
    detected_pincode: "508001",
    detected_city: "Nalgonda",
    detected_district: "Nalgonda",
    detected_state: "Telangana",
    detected_city_slug: "nalgonda",
    locality: "Nalgonda Town",
    source: "wizard",
    address: { full_address: "NH-65 Bypass, Nalgonda, Telangana 508001", city: "Nalgonda", district: "Nalgonda", state: "Telangana", pincode: "508001" },
    follow_up_notes: ["Scenario 7: Unmapped outstation territory + >48h stale new lead (triggers Sales Action Center badge)."],
    is_deleted: false,
    is_test: false,
    created_at: tsHoursFromNow(-72), // Stale >48h!
    updated_at: tsHoursFromNow(-72),
  });

  stage("leads", "DEMO_LEAD_07B_UDAIPUR", {
    customer_name: "Jain Jewellers [DEMO]",
    mobile_number: "9000001008",
    preferred_language: "hi",
    property_type: "shop",
    technology_choice: "IP",
    camera_count: 8,
    priority: "HOT",
    status: "new",
    is_escalated: true,
    service_status: "waitlist",
    is_reference_quote: true,
    waitlist_confirmed: true,
    total_payable: 56640,
    detected_pincode: "313001",
    detected_city: "Udaipur",
    detected_district: "Udaipur",
    detected_state: "Rajasthan",
    detected_city_slug: "udaipur",
    locality: "Bapu Bazar",
    source: "marketing_qr",
    address: { full_address: "Bapu Bazar Main Road, Udaipur, Rajasthan 313001", city: "Udaipur", district: "Udaipur", state: "Rajasthan", pincode: "313001" },
    is_deleted: false,
    is_test: false,
    created_at: tsHoursFromNow(-54),
    updated_at: tsHoursFromNow(-20),
  });

  // ==== SCENARIO 8: Site Visits Today/Tomorrow, Site Surveys, Beat Stops, Omnichannel WhatsApp & Growth ====
  stage("leads", "DEMO_LEAD_08_SURVEY", {
    customer_name: "Agarwal Villa [DEMO]",
    mobile_number: "9000001010",
    preferred_language: "en",
    property_type: "home",
    technology_choice: "HD",
    camera_count: 6,
    priority: "HOT",
    status: "site_visit",
    total_payable: 31860,
    amount_paid: 500,
    payment_status: "advance_paid",
    assigned_salesperson_id: "DEMO_SP_NORTH",
    assigned_to_salesperson_id: "DEMO_SP_NORTH",
    assigned_installer_id: "DEMO_INST_OWNED_1",
    assigned_to_installer_id: "DEMO_INST_OWNED_1",
    detected_pincode: "302004",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Raja Park",
    service_status: "active",
    scheduled_visit_date: todayIST,
    scheduled_visit_slot: "afternoon",
    route_order: 2,
    source: "whatsapp",
    address: { full_address: "Lane 5, Adarsh Nagar, Raja Park, Jaipur, Rajasthan 302004", city: "Jaipur", district: "Jaipur", state: "Rajasthan", pincode: "302004", coordinates: { lat: 26.8981, lng: 75.8295 } },
    is_deleted: false,
    is_test: false,
    created_at: tsDaysFromNow(-1),
    updated_at: tsHoursFromNow(-3),
  });

  stage("site_visit_bookings", "DEMO_BOOKING_TODAY", {
    id: "DEMO_BOOKING_TODAY",
    lead_id: "DEMO_LEAD_08_SURVEY",
    customer_name: "Agarwal Villa [DEMO]",
    customer_mobile: "9000001010",
    preferred_date: todayIST,
    time_slot: "02:00 PM - 05:00 PM",
    preferred_time: "02:00 PM - 05:00 PM",
    address: { full_address: "Lane 5, Adarsh Nagar, Raja Park, Jaipur 302004", pincode: "302004", area: "Raja Park" },
    special_notes: "Check boundary wall height for outdoor bullets.",
    status: "confirmed",
    assigned_installer_id: "DEMO_INST_OWNED_1",
    is_test: false,
    created_at: tsHoursFromNow(-18),
  });

  stage("site_visit_bookings", "DEMO_BOOKING_TMRW", {
    id: "DEMO_BOOKING_TMRW",
    lead_id: "DEMO_LEAD_02_PM",
    customer_name: "Mehta Textiles Pvt Ltd [DEMO]",
    customer_mobile: "9000001002",
    preferred_date: tomorrowIST,
    time_slot: "10:00 AM - 01:00 PM",
    preferred_time: "10:00 AM - 01:00 PM",
    address: { full_address: "Amrapali Circle, Vaishali Nagar, Jaipur 302021", pincode: "302021", area: "Vaishali Nagar" },
    special_notes: "Inspect existing CAT6 drops and server rack space.",
    status: "pending",
    is_test: false,
    created_at: tsHoursFromNow(-6),
  });

  stage("site_surveys", "DEMO_SURVEY_COMPLETED", {
    lead_id: "DEMO_LEAD_08_SURVEY",
    customer_name: "Agarwal Villa [DEMO]",
    customer_phone: "9000001010",
    site_address: "Lane 5, Adarsh Nagar, Raja Park, Jaipur 302004",
    pincode: "302004",
    preferred_date: todayIST,
    time_slot: "10:00 AM - 01:00 PM",
    assigned_installer_id: "DEMO_INST_OWNED_1",
    status: "completed",
    cable_estimate_meters: 115,
    camera_count_confirmed: 6,
    notes: "Existing conduit covers 2 indoor runs; 45m outdoor PVC casing recommended.",
    created_at: tsDaysFromNow(-1),
    updated_at: tsHoursFromNow(-1),
  });

  // Follow-up Tasks (Overdue + Today + Upcoming)
  stage("followup_tasks", "DEMO_TASK_OVERDUE", {
    id: "DEMO_TASK_OVERDUE",
    lead_id: "DEMO_LEAD_07_WAITLIST",
    priority: "HIGH",
    campaign_type: "unmapped_territory_callback",
    status: "pending",
    due_at: tsHoursFromNow(-12),
    notes: "Check Telangana partner availability for 16-cam IP warehouse.",
    created_at: tsDaysFromNow(-2),
  });
  stage("followup_tasks", "DEMO_TASK_TODAY", {
    id: "DEMO_TASK_TODAY",
    lead_id: "DEMO_LEAD_02_PM",
    priority: "HOT",
    campaign_type: "price_match_escalation",
    status: "pending",
    due_at: tsHoursFromNow(2),
    notes: "Share genuine WD Purple vs refurbished 500GB comparison after manager review.",
    created_at: tsHoursFromNow(-4),
  });

  // Multi-Language WhatsApp Sessions + Messages (en, hi, mr, gu, ta + media fallback + human handoff)
  const waConfigs = [
    {
      phone: "919000001001",
      name: "Sharma Medical Store [DEMO]",
      lang: "hi",
      state: "COMPLETED",
      leadId: "DEMO_LEAD_01_WON",
      quoteId: "DEMO_QUOTE_01_WON",
      needsHuman: false,
      unread: 0,
      msgs: [
        { dir: "in", text: "2 (हिन्दी)", sender: "customer" },
        { dir: "out", text: "नमस्ते! आपकी दुकान के लिए कितने कैमरे चाहिए? (बाहर + अंदर)", sender: "bot" },
        { dir: "in", text: "4", sender: "customer" },
        { dir: "out", text: "4-Camera CP Plus 2MP HD Package (2TB Storage) — ₹23,600 (18% GST पहले से शामिल है)", sender: "bot" },
      ],
    },
    {
      phone: "919000001004",
      name: "Verma Electronics [DEMO]",
      lang: "hi",
      state: "PAUSED_FOR_AGENT",
      leadId: "DEMO_LEAD_04_COD",
      quoteId: "DEMO_QUOTE_04_COD",
      needsHuman: true,
      unread: 2,
      msgs: [
        { dir: "in", text: "[Image uploaded: warehouse entrance photo]", sender: "customer", type: "image" },
        { dir: "out", text: "फोटो मिल गई! साइट सर्वे के दौरान इंजीनियर इसे देखेंगे। अभी हम कौन सा काम पूरा करें?", sender: "bot" },
        { dir: "in", text: "Bhaiya courier wala call nahi utha raha, aaj delivery ho jayegi kya?", sender: "customer" },
      ],
    },
    {
      phone: "919000001051",
      name: "Deshmukh Hardware [DEMO]",
      lang: "mr",
      state: "SHOW_BRAND_VARIATIONS",
      leadId: null,
      quoteId: null,
      needsHuman: false,
      unread: 1,
      msgs: [
        { dir: "in", text: "3 (मराठी)", sender: "customer" },
        { dir: "out", text: "नमस्कार! दुकानसाठी वायरवाले (Wired) की बिनतारी (Wireless) कॅमेरे हवेत?", sender: "bot" },
      ],
    },
    {
      phone: "919000001052",
      name: "Patel Diamond Studio [DEMO]",
      lang: "gu",
      state: "BOOKING_SLOT",
      leadId: null,
      quoteId: null,
      needsHuman: false,
      unread: 0,
      msgs: [
        { dir: "in", text: "4 (ગુજરાતી)", sender: "customer" },
        { dir: "out", text: "₹500 ટોકનથી સાઇટ વિઝિટ સ્લોટ કન્ફર્મ કરો.", sender: "bot" },
      ],
    },
    {
      phone: "919000001053",
      name: "Murugan Supermarket [DEMO]",
      lang: "ta",
      state: "ASK_CAMERA_EDIT_CHOICE",
      leadId: null,
      quoteId: null,
      needsHuman: false,
      unread: 0,
      msgs: [
        { dir: "in", text: "5 (தமிழ்)", sender: "customer" },
        { dir: "out", text: "எத்தனை வெளிப்புற (Outdoor) மற்றும் உட்புற (Indoor) கேமராக்கள் மாற்ற வேண்டும்?", sender: "bot" },
      ],
    },
  ];

  for (let i = 0; i < waConfigs.length; i++) {
    const wc = waConfigs[i];
    const lastMsg = wc.msgs[wc.msgs.length - 1];
    stage("whatsapp_sessions", wc.phone, {
      phone_number: wc.phone,
      customer_name: wc.name,
      language: wc.lang,
      state: wc.state,
      lead_id: wc.leadId,
      quote_id: wc.quoteId,
      needs_human_attention: wc.needsHuman,
      unread_count: wc.unread,
      utm_source: i % 2 === 0 ? "whatsapp_direct" : "marketing_qr",
      last_inbound_text: wc.msgs.filter((m) => m.dir === "in").slice(-1)[0]?.text || "",
      last_message_preview: lastMsg.text,
      last_message_direction: lastMsg.dir,
      last_message_sender: lastMsg.sender,
      last_message_at: tsHoursFromNow(-(i + 1)),
      last_message_at_iso: isoHoursFromNow(-(i + 1)),
      last_customer_message_at: tsHoursFromNow(-(i + 1.5)),
      last_customer_message_iso: isoHoursFromNow(-(i + 1.5)),
      created_at: tsDaysFromNow(-(i + 1)),
      updated_at: tsHoursFromNow(-(i + 1)),
    });

    wc.msgs.forEach((m, mi) => {
      stageSub("whatsapp_sessions", wc.phone, "messages", `DEMO_MSG_${i}_${mi}`, {
        direction: m.dir,
        sender: m.sender,
        type: (m as any).type || "text",
        text: m.text,
        body: m.text,
        created_at: tsHoursFromNow(-(i + 1) - (wc.msgs.length - mi) * 0.1),
        timestamp: isoHoursFromNow(-(i + 1) - (wc.msgs.length - mi) * 0.1),
      });
    });
  }

  // Channel Transitions (Web <-> WhatsApp omnichannel handoffs — canonical schema)
  stage("channel_transitions", "DEMO_CT_01_W2WA", {
    sync_code: "D04W2A",
    lead_id: "DEMO_LEAD_04_COD",
    customer_name: "Verma Electronics [DEMO]",
    phone_number: "919000001004",
    from_channel: "web",
    to_channel: "whatsapp",
    departure_step: "Quote Review",
    landing_step: "WhatsApp Bot",
    fields_filled: 6,
    fields_total: 6,
    fields_preserved_pct: 100,
    outcome: "resumed",
    resumed: true,
    latency_ms: 4200,
    resume_latency_ms: 4200,
    converted: false,
    created_at: tsDaysFromNow(-3),
    created_at_iso: isoHoursFromNow(-72),
    resumed_at_iso: isoHoursFromNow(-72 + 4200 / 3600000),
  });
  stage("channel_transitions", "DEMO_CT_02_WA2W", {
    sync_code: "D01WA2",
    lead_id: "DEMO_LEAD_01_WON",
    customer_name: "Sharma Medical Store [DEMO]",
    phone_number: "919000001001",
    from_channel: "whatsapp",
    to_channel: "web",
    departure_step: "WhatsApp Bot",
    landing_step: "Booked (₹500 Token)",
    fields_filled: 6,
    fields_total: 6,
    fields_preserved_pct: 100,
    outcome: "booked",
    resumed: true,
    latency_ms: 2800,
    resume_latency_ms: 2800,
    converted: true,
    created_at: tsDaysFromNow(-12),
    created_at_iso: isoHoursFromNow(-288),
    resumed_at_iso: isoHoursFromNow(-288 + 2800 / 3600000),
  });

  // Audit Log + Marketing Template + Tour Events
  stage("audit_logs", "DEMO_AUDIT_01", {
    action: "PRICE_MATCH_ESCALATED",
    actor_id: "DEMO_SP_SOUTH",
    actor_email: "ankit.sales@demo.teamcctv.local",
    resource_type: "price_match_request",
    resource_id: "DEMO_PM_02",
    metadata: { requested_discount_pct: 12.08, ceiling_pct: 8 },
    timestamp: tsHoursFromNow(-5),
    created_at: isoHoursFromNow(-5),
  });
  stage("audit_logs", "DEMO_AUDIT_02", {
    action: "DISPATCH_ASSIGNED",
    actor_id: "DEMO_OPS_DISPATCH",
    actor_email: "dispatch@demo.teamcctv.local",
    resource_type: "job",
    resource_id: "DEMO_JOB_04_ENROUTE",
    metadata: { installer: "Rajesh Verma [DEMO]", hub: "DEMO_HUB_JAIPUR_CENTRAL" },
    timestamp: tsHoursFromNow(-3),
    created_at: isoHoursFromNow(-3),
  });
  stage("audit_logs", "DEMO_AUDIT_03", {
    action: "PAYOUT_APPROVED",
    actor_id: "DEMO_ACC_INT",
    actor_email: "accountant@demo.teamcctv.local",
    resource_type: "payout_request",
    resource_id: "DEMO_PAYOUT_01_PAID",
    metadata: { tds_section: "194H", tds_rate_percent: 5, net_amount: 950 },
    timestamp: tsDaysFromNow(-4),
    created_at: isoDaysFromNow(-4),
  });
  stage("audit_logs", "DEMO_AUDIT_04", {
    action: "INVENTORY_PO_ISSUED",
    actor_id: "DEMO_INV_ADMIN",
    actor_email: "inventory@demo.teamcctv.local",
    resource_type: "purchase_order",
    resource_id: "DEMO_PO_ISSUED",
    metadata: { supplier: "CP PLUS Direct", total_amount: 46800 },
    timestamp: tsDaysFromNow(-2),
    created_at: isoDaysFromNow(-2),
  });
  stage("audit_logs", "DEMO_AUDIT_05", {
    action: "STAFF_ROLE_UPDATED",
    actor_id: "team.rajasthan.001@gmail.com",
    actor_email: "ca.auditor@demo.teamcctv.local",
    resource_type: "staff",
    resource_id: "ca.auditor@demo.teamcctv.local",
    metadata: { role: "external_ca", access: "read_only_financials_and_tax_exports" },
    timestamp: tsDaysFromNow(-1),
    created_at: isoDaysFromNow(-1),
  });

  // -------------------------------------------------------------------------
  // 7. ALL INTERNAL RBAC STAFF ROLES (`admins` — powers /admin/staff)
  // -------------------------------------------------------------------------
  const basePerms = {
    crm_sales: { view_all_leads: false, reassign_leads: false, override_quotation_price: false, approve_price_match: false, manage_campaigns: false },
    operations: { manage_dispatch: false, manage_installers: false, manage_hubs: false },
    catalog: { edit_catalog: false, run_imports: false, manage_compatibility: false },
    financial: { edit_global_pricing: false, view_financials: false, process_refunds: false, approve_payouts: false, reconcile_cash: false, export_tax_reports: false },
    system: { manage_staff: false, manage_settings: false, view_audit_logs: false },
  };

  const demoStaff = [
    {
      email: "sales.manager@demo.teamcctv.local",
      name: "Vikram Malhotra [DEMO]",
      mobile_number: "9000002001",
      role: "sales_manager",
      is_active: true,
      hub_id: "all",
      permissions: { ...basePerms, crm_sales: { view_all_leads: true, reassign_leads: true, override_quotation_price: true, approve_price_match: true, manage_campaigns: true } },
    },
    {
      email: "priya.sales@demo.teamcctv.local",
      name: "Priya Sharma [DEMO]",
      mobile_number: "9000001021",
      role: "sales_staff",
      is_active: true,
      hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
      linked_salesperson_id: "DEMO_SP_NORTH",
      permissions: { ...basePerms, crm_sales: { view_all_leads: false, reassign_leads: false, override_quotation_price: false, approve_price_match: false, manage_campaigns: false } },
    },
    {
      email: "dispatch@demo.teamcctv.local",
      name: "Suresh Meena [DEMO]",
      mobile_number: "9000002002",
      role: "dispatch_coordinator",
      is_active: true,
      hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
      permissions: { ...basePerms, operations: { manage_dispatch: true, manage_installers: false, manage_hubs: false } },
    },
    {
      email: "ops.manager@demo.teamcctv.local",
      name: "Rohan Kulshreshtha [DEMO]",
      mobile_number: "9000002006",
      role: "operations_manager",
      is_active: true,
      hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
      permissions: { ...basePerms, operations: { manage_dispatch: true, manage_installers: true, manage_hubs: true } },
    },
    {
      email: "inventory@demo.teamcctv.local",
      name: "Pooja Agarwal [DEMO]",
      mobile_number: "9000002003",
      role: "inventory_admin",
      is_active: true,
      hub_id: "all",
      permissions: { ...basePerms, catalog: { edit_catalog: true, run_imports: true, manage_compatibility: false } },
    },
    {
      email: "accountant@demo.teamcctv.local",
      name: "Amit Jain [DEMO]",
      mobile_number: "9000002004",
      role: "internal_accountant",
      is_active: true,
      hub_id: "all",
      permissions: { ...basePerms, financial: { edit_global_pricing: false, view_financials: true, process_refunds: true, approve_payouts: true, reconcile_cash: true, export_tax_reports: true } },
    },
    {
      email: "ca.auditor@demo.teamcctv.local",
      name: "CA Neha Bansal [DEMO]",
      mobile_number: "9000002005",
      role: "external_ca",
      is_active: true,
      hub_id: "all",
      permissions: { ...basePerms, financial: { edit_global_pricing: false, view_financials: true, process_refunds: false, approve_payouts: false, reconcile_cash: false, export_tax_reports: true } },
    },
    {
      email: "revoked.staff@demo.teamcctv.local",
      name: "Kunal Saxena [DEMO]",
      mobile_number: "9000002007",
      role: "custom",
      is_active: false,
      hub_id: "DEMO_HUB_JAIPUR_SOUTH",
      permissions: basePerms,
    },
  ];

  for (let i = 0; i < demoStaff.length; i++) {
    const s = demoStaff[i];
    stage("admins", s.email, {
      ...s,
      createdAt: tsDaysFromNow(-(20 - i)),
      updatedAt: tsDaysFromNow(-1),
    });
  }

  // Price Change Log (`/admin/staff?tab=price-log`)
  stage("price_change_log", "DEMO_PCL_01", {
    product_id: "hdd_2tb_wd_purple",
    product_display_name: "WD Purple 2TB Surveillance Hard Disk (3.5\" SATA)",
    changed_by: "inventory@demo.teamcctv.local",
    old_price: 9250,
    new_price: 9619,
    reason: "Vendor PID live check price drift (+3.99%)",
    created_at: isoDaysFromNow(-3),
  });
  stage("price_change_log", "DEMO_PCL_02", {
    product_id: "CAM-CP-HD-TC24PL3C-L-V2",
    product_display_name: "CP-Plus 2.4MP Regular Hybrid HD Bullet Camera",
    changed_by: "inventory@demo.teamcctv.local",
    old_price: 1240,
    new_price: 1194,
    reason: "Updated distributor slab discount",
    created_at: isoDaysFromNow(-6),
  });
  stage("price_change_log", "DEMO_PCL_03", {
    product_id: "poe_switch_4port_securelink",
    product_display_name: "Securelink 4-Port 100M PoE Switch + 2 Uplink (65W)",
    changed_by: "sales.manager@demo.teamcctv.local",
    old_price: 1450,
    new_price: 1515,
    reason: "Aligned with updated MegaCompuWorld listing",
    created_at: isoDaysFromNow(-9),
  });

  // AI Gateway Usage Ledger (`/admin/staff?tab=ai-usage`)
  const aiLogs = [
    { id: "DEMO_AI_01", purpose: "whatsapp_catalog_qa", model: "gemini-2.5-flash", caller_role: "customer", total_tokens: 642, estimated_cost_inr: 0.048, status: "OK", hrsAgo: -2 },
    { id: "DEMO_AI_02", purpose: "price_match_summary", model: "gemini-2.5-flash", caller_role: "sales_manager", total_tokens: 815, estimated_cost_inr: 0.062, status: "OK", hrsAgo: -5 },
    { id: "DEMO_AI_03", purpose: "spec_enrichment", model: "gemini-2.5-flash", caller_role: "inventory_admin", total_tokens: 924, estimated_cost_inr: 0.071, status: "CACHED", hrsAgo: -14 },
    { id: "DEMO_AI_04", purpose: "whatsapp_catalog_qa", model: "gemini-2.5-flash", caller_role: "customer", total_tokens: 0, estimated_cost_inr: 0, status: "FALLBACK", hrsAgo: -26 },
  ];
  for (const a of aiLogs) {
    stage("ai_usage_ledger", a.id, {
      purpose: a.purpose,
      model: a.model,
      caller_role: a.caller_role,
      total_tokens: a.total_tokens,
      tokens: a.total_tokens,
      estimated_cost_inr: a.estimated_cost_inr,
      status: a.status,
      created_at: tsHoursFromNow(a.hrsAgo),
    });
  }

  // -------------------------------------------------------------------------
  // 8. CUSTOMER ROLE PROFILES (`customers` — synced 1:1 with storyline leads)
  // -------------------------------------------------------------------------
  const demoCustomers = [
    { id: "DEMO_CUST_01_B2B", name: "Sharma Medical Store [DEMO]", phone: "9000001001", email: "sharma.medical@demo.teamcctv.local", customer_type: "b2b", company_name: "Sharma Medical Store", gst_number: "08AABCS1429B1Z1", city: "Jaipur", state: "Rajasthan", pincode: "302001", total_spent: 23600, quote_count: 1, amc_status: "active", lead_id: "DEMO_LEAD_01_WON" },
    { id: "DEMO_CUST_02_HYBRID", name: "Mehta Textiles Pvt Ltd [DEMO]", phone: "9000001002", email: "mehta.textiles@demo.teamcctv.local", customer_type: "b2b", company_name: "Mehta Textiles Pvt Ltd", gst_number: "08AABCM8812F1Z9", city: "Jaipur", state: "Rajasthan", pincode: "302021", total_spent: 0, quote_count: 1, amc_status: "none", lead_id: "DEMO_LEAD_02_PM" },
    { id: "DEMO_CUST_04_COD", name: "Verma Electronics [DEMO]", phone: "9000001004", email: "verma.elec@demo.teamcctv.local", customer_type: "retail", city: "Jaipur", state: "Rajasthan", pincode: "302020", total_spent: 12450, quote_count: 1, amc_status: "none", lead_id: "DEMO_LEAD_04_COD" },
    { id: "DEMO_CUST_06_AMC", name: "PinkCity Dental Clinic [DEMO]", phone: "9000001006", email: "pinkcity.dental@demo.teamcctv.local", customer_type: "commercial", city: "Jaipur", state: "Rajasthan", pincode: "302015", total_spent: 38940, quote_count: 1, amc_status: "promo_free_active", lead_id: "DEMO_LEAD_06_SUPPORT" },
  ];
  for (const c of demoCustomers) {
    stage("customers", c.id, { ...c, created_at: tsDaysFromNow(-15), updated_at: tsDaysFromNow(-1) });
  }

  // -------------------------------------------------------------------------
  // 9. DELIVERY AGENTS / LOGISTICS ROLE (`delivery_agents` + scheduled stop)
  // -------------------------------------------------------------------------
  stage("delivery_agents", "DEMO_DELIV_01_INTERNAL", {
    name: "Ramesh Singh [DEMO]",
    mobile_number: "9000001082",
    email: "ramesh.delivery@demo.teamcctv.local",
    agent_type: "internal_staff",
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    vehicle_number: "RJ14 CD 4521",
    is_active: true,
    cash_collection_allowed: true,
    cash_in_hand: 4500,
    deliveries_completed: 19,
    created_at: tsDaysFromNow(-25),
    updated_at: tsDaysFromNow(-1),
  });
  stage("delivery_agents", "DEMO_DELIV_02_PORTER", {
    name: "Porter Rider — Vikram [DEMO]",
    mobile_number: "9000001081",
    agent_type: "third_party_courier",
    provider: "Porter",
    is_active: true,
    cash_collection_allowed: false, // Zero-cash authority invariant
    deliveries_completed: 7,
    created_at: tsDaysFromNow(-14),
    updated_at: tsDaysFromNow(-1),
  });

  // Scheduled ready-to-deliver quote for today IST (`/delivery/route` + `/d/demo-ready-token-302004`)
  stage("quotes", "DEMO_QUOTE_09_READY", {
    id: "DEMO_QUOTE_09_READY",
    quoteId: "DEMO_QUOTE_09_READY",
    lead_id: "DEMO_LEAD_08_SURVEY",
    package_title: "6-Camera CP Plus 2MP HD Package (2TB Storage)",
    customer_name: "Agarwal Villa [DEMO]",
    customer_mobile: "9000001010",
    status: "BOOKED",
    payment_status: "paid",
    payment_preference: "online_all",
    delivery_status: "SCHEDULED",
    delivery_method: "internal_staff",
    delivery_token: "demo-ready-token-302004",
    delivery_otp: "7392",
    scheduled_delivery_date: todayIST,
    delivery_time_slot: "morning",
    delivery_route_order: 2,
    assigned_delivery_staff: { name: "Ramesh Singh [DEMO]", phone: "9000001082" },
    hardware_cart: [{ title: "6-Camera CP Plus 2MP HD Package (2TB Storage)", quantity: 1 }],
    total_payable: 31860,
    net_taxable_amount: 27000,
    gst_amount: 4860,
    amount_paid: 31860,
    advance_payment_amount: 500,
    pricingSnapshot: { technology: "HD", total_payable: 31860, gross_subtotal: 31860, net_taxable_amount: 27000, gst_rate: 18, gst_amount: 4860 },
    address: { full_address: "Lane 5, Adarsh Nagar, Raja Park, Jaipur 302004", city: "Jaipur", state: "Rajasthan", pincode: "302004", coordinates: { lat: 26.8981, lng: 75.8295 } },
    created_at: isoDaysFromNow(-1),
    createdAt: isoDaysFromNow(-1),
    updated_at: isoHoursFromNow(-2),
  });

  // -------------------------------------------------------------------------
  // 10. EXTRA ROLE STATES (Broadcasted Leads, Active Installer Jobs, Inactive Salesperson & Partner)
  // -------------------------------------------------------------------------
  stage("salespeople", "DEMO_SP_INACTIVE", {
    name: "Gaurav Jain [DEMO]",
    mobile_number: "9000001023",
    email: "gaurav.inactive@demo.teamcctv.local",
    ownership_type: "in_house",
    is_active: false,
    availability_status: "on_leave",
    working_hours: { start_time: "09:30", end_time: "18:30", weekly_off_days: [0], slot_buffer_minutes: 30, accepts_after_hours: false, overtime_consent_required: true },
    assigned_cities: ["Jaipur"],
    assigned_states: ["Rajasthan"],
    max_discount_approval_percent: 3,
    total_won_leads: 2,
    total_ex_tax_business: 42000,
    created_at: tsDaysFromNow(-75),
    updated_at: tsDaysFromNow(-12),
  });

  // Fresh HOT Broadcast Lead (visible to Salesperson & Installer broadcast queues)
  stage("leads", "DEMO_LEAD_09_BROADCAST", {
    customer_name: "Rathore Fitness Studio [DEMO]",
    mobile_number: "9000001046",
    preferred_language: "en",
    property_type: "office",
    technology_choice: "IP",
    camera_count: 6,
    priority: "HOT",
    is_hot_lead: true,
    status: "new",
    total_payable: 42480,
    broadcasted_to_salesperson_ids: ["DEMO_SP_NORTH", "DEMO_SP_SOUTH"],
    broadcasted_to_installer_ids: ["DEMO_INST_OWNED_1", "DEMO_INST_ALLIANCE_1"],
    detected_pincode: "302015",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Tonk Road",
    service_status: "active",
    source: "wizard",
    address: { full_address: "3rd Floor, Tonk Road, Bapu Nagar, Jaipur 302015", city: "Jaipur", district: "Jaipur", state: "Rajasthan", pincode: "302015" },
    follow_up_notes: ["Fresh broadcast lead visible in both Salesperson and Installer broadcast queues."],
    is_deleted: false,
    is_test: false,
    created_at: tsHoursFromNow(-1),
    updated_at: tsHoursFromNow(-1),
  });

  // Contacted Follow-up Lead (triggers Salesperson Dashboard todayFollowUps: 24-72h old)
  stage("leads", "DEMO_LEAD_10_FOLLOWUP", {
    customer_name: "Soni Coaching Classes [DEMO]",
    mobile_number: "9000001047",
    preferred_language: "hi",
    property_type: "office",
    technology_choice: "HD",
    camera_count: 4,
    priority: "HIGH",
    status: "contacted",
    total_payable: 20650,
    assigned_salesperson_id: "DEMO_SP_NORTH",
    assigned_to_salesperson_id: "DEMO_SP_NORTH",
    assigned_salesperson_name: "Priya Sharma [DEMO]",
    assigned_to_salesperson_name: "Priya Sharma [DEMO]",
    detected_pincode: "302003",
    detected_city: "Jaipur",
    detected_district: "Jaipur",
    detected_state: "Rajasthan",
    locality: "Johari Bazar",
    service_status: "active",
    source: "whatsapp",
    address: { full_address: "Near Sanganeri Gate, Johari Bazar, Jaipur 302003", city: "Jaipur", district: "Jaipur", state: "Rajasthan", pincode: "302003" },
    follow_up_notes: ["Follow-up due today (contacted 36h ago)."],
    is_deleted: false,
    is_test: false,
    created_at: tsHoursFromNow(-36),
    updated_at: tsHoursFromNow(-30),
  });

  // Active Installer Job Lifecycle States (for /installer/dashboard & /admin/dispatch)
  stage("jobs", "DEMO_JOB_04_ENROUTE", {
    lead_id: "DEMO_LEAD_08_SURVEY",
    quote_id: "DEMO_QUOTE_09_READY",
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    installer_id: "DEMO_INST_OWNED_1",
    type: "installation",
    status: "en_route",
    acceptance_status: "accepted",
    customer: { name: "Agarwal Villa [DEMO]", mobile: "9000001010" },
    address: { full_address: "Lane 5, Adarsh Nagar, Raja Park, Jaipur 302004", city: "Jaipur", state: "Rajasthan", pincode: "302004" },
    time_slot: "10:00 AM - 01:00 PM",
    created_at: tsHoursFromNow(-4),
    updated_at: tsHoursFromNow(-1),
  });
  stage("jobs", "DEMO_JOB_05_INPROG", {
    lead_id: "DEMO_LEAD_02_PM",
    quote_id: "DEMO_QUOTE_02_HYBRID",
    hub_id: "DEMO_HUB_JAIPUR_SOUTH",
    installer_id: "DEMO_INST_ALLIANCE_1",
    type: "survey",
    status: "in_progress",
    acceptance_status: "accepted",
    customer: { name: "Mehta Textiles Pvt Ltd [DEMO]", mobile: "9000001002" },
    address: { full_address: "Amrapali Circle, Vaishali Nagar, Jaipur 302021", city: "Jaipur", state: "Rajasthan", pincode: "302021" },
    time_slot: "02:00 PM - 05:00 PM",
    created_at: tsHoursFromNow(-6),
    updated_at: tsHoursFromNow(-1),
  });
  stage("jobs", "DEMO_JOB_06_APPROVAL", {
    lead_id: "DEMO_LEAD_06_SUPPORT",
    quote_id: "DEMO_QUOTE_06_SUPPORT",
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    installer_id: "DEMO_INST_OWNED_1",
    type: "amc_visit",
    status: "pending_customer_approval",
    acceptance_status: "accepted",
    customer: { name: "PinkCity Dental Clinic [DEMO]", mobile: "9000001006" },
    address: { full_address: "B-42, Lal Kothi Scheme, Bapu Nagar, Jaipur 302015", city: "Jaipur", state: "Rajasthan", pincode: "302015" },
    time_slot: "02:00 PM - 05:00 PM",
    created_at: tsDaysFromNow(-1),
    updated_at: tsHoursFromNow(-2),
  });
  stage("jobs", "DEMO_JOB_07_PENDING_DISP", {
    lead_id: "DEMO_LEAD_09_BROADCAST",
    hub_id: "DEMO_HUB_JAIPUR_CENTRAL",
    installer_id: "DEMO_INST_OWNED_1",
    type: "survey",
    status: "PENDING_DISPATCH",
    acceptance_status: "pending",
    customer: { name: "Rathore Fitness Studio [DEMO]", mobile: "9000001046" },
    address: { full_address: "3rd Floor, Tonk Road, Bapu Nagar, Jaipur 302015", city: "Jaipur", state: "Rajasthan", pincode: "302015" },
    time_slot: "04:00 PM - 06:30 PM",
    created_at: tsHoursFromNow(-1),
    updated_at: tsHoursFromNow(-1),
  });

  // Extra Promoter States (inactive partner + pending payout + rejected commission)
  stage("promoters", "DEMO_PROMO_INACTIVE", {
    id: "DEMO_PROMO_INACTIVE",
    name: "Kapil Devraj [DEMO]",
    business_name: "Devraj Security Traders",
    referral_code: "DEMO-INACT",
    mobile_number: "9000001034",
    email: "kapil.inactive@demo.teamcctv.local",
    partner_type: "dealer",
    is_active: false,
    use_global_commission: true,
    total_won_leads: 0,
    total_ex_tax_business: 0,
    address: { full_address: "Jhotwara, Jaipur 302012", city: "Jaipur", pincode: "302012" },
    created_at: tsDaysFromNow(-40),
    updated_at: tsDaysFromNow(-10),
  });
  stage("payout_requests", "DEMO_PAYOUT_02_PENDING", {
    recipient_type: "promoter",
    recipient_id: "DEMO_PROMO_NO_PAN",
    recipient_name: "Dinesh Khandelwal [DEMO]",
    gross_amount: 1250,
    tds_section: "194H / 206AA",
    tds_amount: 250,
    net_amount: 1000,
    status: "pending",
    created_at: tsDaysFromNow(-2),
  });
  stage("commission_records", "DEMO_COMM_04_REJECTED", {
    lead_id: "DEMO_LEAD_05B_CANCEL",
    promoter_id: "DEMO_PROMO_QR_BEAT",
    ex_tax_amount: 7500,
    commission_amount: 375,
    status: "rejected",
    rejection_reason: "Customer cancelled advance booking (Stage 1 refund).",
    created_at: tsDaysFromNow(-5),
    updated_at: tsDaysFromNow(-3),
  });

  stage("marketing_templates", "DEMO_MKT_TPL_01", {
    title: "Jaipur Shop Security — Pure Copper & Genuine Surveillance HDD",
    channel: "whatsapp",
    language: "hi",
    category: "acquisition",
    status: "active",
    body: "अपनी दुकान या घर के लिए 18% GST सहित पक्का कोटेशन पाएं। Genuine WD Purple / Seagate SkyHawk और 100% Pure Copper केबल।",
    created_at: tsDaysFromNow(-10),
  });

  stage("tour_events", "DEMO_TOUR_01", {
    event: "tour_started",
    page_id: "cctv-wizard",
    step_id: "wizard-setup-choice",
    locale: "hi",
    created_at: tsHoursFromNow(-4),
  });
  stage("tour_events", "DEMO_TOUR_02", {
    event: "tour_completed",
    page_id: "quote-catalog",
    locale: "hi",
    created_at: tsHoursFromNow(-3),
  });
}

async function run() {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  console.log(`\n=== DEMO SCENARIO SEED PACK (${DEMO_BATCH}) ===`);
  console.log(`Target Project : ${projectId}`);
  console.log(`Mode           : ${IS_DRY_RUN ? "DRY RUN (no writes)" : "LIVE WRITE"}`);

  buildScenarioData();

  console.log(`\nTotal documents staged: ${ops.length}`);
  for (const [col, count] of Object.entries(countsByCollection).sort()) {
    console.log(`  - ${col.padEnd(36)} ${count}`);
  }

  if (IS_DRY_RUN) {
    console.log("\nDry run complete. No Firestore documents were written.\n");
    process.exit(0);
  }

  // Commit in chunks of 400 (well under Firestore 500 batch limit)
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = adminDb.batch();
    for (const op of chunk) {
      const ref = op.subcollection
        ? adminDb
            .collection(op.subcollection.parentCollection)
            .doc(op.subcollection.parentId)
            .collection(op.subcollection.name)
            .doc(op.id)
        : adminDb.collection(op.collection).doc(op.id);
      batch.set(ref, op.data, { merge: false });
    }
    await batch.commit();
    console.log(`Committed batch ${Math.floor(i / CHUNK_SIZE) + 1} (${chunk.length} docs)...`);
  }

  console.log("\nDemo scenarios seeded successfully!");
  console.log("Test Public Delivery Magic Links:");
  console.log("  - Payment Lockout (PAYMENT_REQUIRED) : /d/demo-lockout-token-302017");
  console.log("  - Delivery Exception                 : /d/demo-exception-token-302020");
  console.log("Clean rollback anytime with: npm run demo:purge\n");
  process.exit(0);
}

run().catch((err) => {
  console.error("Failed to seed demo scenarios:", err);
  process.exit(1);
});
