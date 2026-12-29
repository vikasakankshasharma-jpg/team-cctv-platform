import { unstable_cache } from "next/cache";
import { adminDb } from "@/lib/firebase-admin";
import { SETTINGS_DOC_ID } from "@/lib/constants";
import { toPlainSerializable } from "@/lib/serialization";
import { AppSettings } from "@/types";

export const DEFAULT_APP_SETTINGS: AppSettings = {
  company_name: "TEAM CCTV",
  company_legal_name: "Team (Proprietor: Akanksha Sharma)",
  company_tagline: "Smart CCTV Quotation & Surveillance Platform",
  company_logo_url: "/logo-horizontal.jpg",
  pdf_logo_url: "/logo-horizontal.jpg",
  company_address_line1: "no. S1/51, Maheshpuri, Jhotwara",
  company_address_line2: "Jaipur, Rajasthan",
  company_city: "Jaipur",
  company_state: "Rajasthan",
  company_state_code: "08",
  company_pincode: "302012",
  company_gstin: "08CRVPS7390M1ZF",
  company_pan: "CRVPS7390M",
  company_phone: "+91 97726 99395",
  company_email: "support@cctvquotation.com",
  company_website: "cctvquotation.com",
  
  bank_name: "HDFC Bank",
  bank_account_name: "TEAM CCTV SOLUTIONS",
  bank_account_no: "50200062325372",
  bank_ifsc: "HDFC0001844",
  bank_branch: "Jaipur",
  bank_upi_id: "teamcctv@okhdfc",

  authorized_signatory_label: "Authorised Signatory — TEAM CCTV",
  jurisdiction_city: "Jaipur",
  gst_rate: 18,
  labor_fitting_only_rate: 500,
  labor_full_installation_rate: 1200,
  wire_cost_per_meter: 25,
  brand_tabs_order: ["all", "budget", "cpplus", "hikvision", "dahua"],
  tier_budget_label: "VALUE:",
  tier_budget_multiplier: 0.85,
  tier_recommended_label: "PROFESSIONAL:",
  tier_recommended_multiplier: 1.0,
  tier_premium_label: "ELITE:",
  tier_premium_multiplier: 1.25,

  // Technical Logic
  max_supported_cameras: 16,
  labor_ip_per_camera: 500,
  labor_hd_per_camera: 400,

  // Existing Cabling (No Cabling Required) Labor & Visit Charges
  labor_hd_fitting_only: 200,
  labor_ip_fitting_only: 300,
  labor_no_cabling_visit_charge: 500,
  labor_no_cabling_small_job_threshold: 2,
  labor_no_cabling_small_job_rate: 500,
  labor_excess_cabling_per_meter: 15,

  // Technician Labor Payout Costs & Services Margins
  cost_labor_hd_per_camera: 250,
  cost_labor_ip_per_camera: 300,
  cost_labor_wireless_per_camera: 200,
  cost_labor_hd_fitting_only: 120,
  cost_labor_ip_fitting_only: 180,
  cost_labor_visit_charge: 300,
  cost_labor_small_job_rate: 350,
  cost_conduit_per_meter: 12,
  labor_wireless_pro_per_camera: 349,

  // Site Preparation & Difficulty Surcharges (0% Margin Pass-Through)
  site_preparation: {
    ladderArrangementFee: 500,
    marbleLaborSurcharge: 400,
    metalInstallationSurcharge: 200,
    furnishedSiteSurcharge: 300,
    heavyWallDrillingSurcharge: 600,
  },

  cable_copper_coated_ip: 40,
  cable_copper_coated_hd: 25,
  cable_pure_copper: 65,
  connector_rj45_cost: 5,
  connector_bnc_dc_cost: 20,
  cable_overage_per_mtr: 12,
  conduit_cost_per_meter: 20,
  visit_charge: 500,
  min_amount_for_free_survey: 15000,
  small_order_surcharge_enabled: true,
  cap_surcharge_at_shortfall: true,
  waive_surcharge_for_wireless_diy: true,
  paid_service_visit_charge: 500,
  paid_service_min_free_amount: 15000,
  adjust_visit_fee_on_order: true,
  amc_1yr_pct: 5,
  amc_2yr_pct: 8,
  amc_3yr_pct: 10,
  amc_fulfillment_cost_percent: 35,
  payment_gateway_fee_percent: 2.36,
  warranty_reserve_percent: 2,
  logistics_consumables_per_job: 150,
  travel_fee_payout_percent: 85,
  emi_enabled: true,
  emi_annual_interest_rate: 14,
  emi_min_order_amount: 3000,
  emi_limited_min_amount: 1000,
  no_cost_emi_enabled: false,
  no_cost_emi_tenures: [3, 6],
  no_cost_emi_min_amount: 5000,
  quote_validity_days: 3,
  high_reach_fee: 500,
  minimum_margin_threshold: 15,

  // Hardware Component Margins (%)
  margin_hdd: 5,
  margin_hdd_budget: 10,
  margin_cctv_camera: 15,
  margin_cctv_camera_budget: 30,
  margin_recorder: 15,
  margin_junction_box: 50,
  margin_connectors: 50,
  margin_hdmi_cable: 20,
  margin_rack: 30,
  margin_power_supply: 25,

  affordable_pincodes: ["302001", "302002", "302003", "302004", "302005", "302006", "302015", "302016"],
  default_cable_length_per_camera: 20,
  promoter_commission_percent: 2,
  customer_referral_discount_percent: 3,

  system_mode: "LIVE",
  payments_enabled: true,
  whatsapp_template: "",
  pricing_cache_ttl_seconds: 3600,
  otp_provider: "firebase_phone",
};

export function mergeAppSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw) return { ...DEFAULT_APP_SETTINGS };
  const isLegacyVisitCharge = raw.visit_charge === 300 && raw.min_amount_for_free_survey === undefined;
  return {
    ...DEFAULT_APP_SETTINGS,
    ...raw,
    visit_charge: isLegacyVisitCharge ? 500 : (raw.visit_charge ?? DEFAULT_APP_SETTINGS.visit_charge),
    small_order_surcharge_enabled: raw.small_order_surcharge_enabled ?? DEFAULT_APP_SETTINGS.small_order_surcharge_enabled ?? true,
    cap_surcharge_at_shortfall: raw.cap_surcharge_at_shortfall ?? DEFAULT_APP_SETTINGS.cap_surcharge_at_shortfall ?? true,
    waive_surcharge_for_wireless_diy: raw.waive_surcharge_for_wireless_diy ?? DEFAULT_APP_SETTINGS.waive_surcharge_for_wireless_diy ?? true,
    high_reach_fee: raw.high_reach_fee ?? (raw.site_preparation as any)?.ladderArrangementFee ?? DEFAULT_APP_SETTINGS.high_reach_fee ?? 500,
    minimum_margin_threshold: raw.minimum_margin_threshold ?? DEFAULT_APP_SETTINGS.minimum_margin_threshold ?? 15,
    amc_fulfillment_cost_percent: raw.amc_fulfillment_cost_percent ?? DEFAULT_APP_SETTINGS.amc_fulfillment_cost_percent ?? 35,
    payment_gateway_fee_percent: raw.payment_gateway_fee_percent ?? DEFAULT_APP_SETTINGS.payment_gateway_fee_percent ?? 2.36,
    warranty_reserve_percent: raw.warranty_reserve_percent ?? DEFAULT_APP_SETTINGS.warranty_reserve_percent ?? 2,
    logistics_consumables_per_job: raw.logistics_consumables_per_job ?? DEFAULT_APP_SETTINGS.logistics_consumables_per_job ?? 150,
    travel_fee_payout_percent: raw.travel_fee_payout_percent ?? DEFAULT_APP_SETTINGS.travel_fee_payout_percent ?? 85,
    emi_enabled: raw.emi_enabled ?? DEFAULT_APP_SETTINGS.emi_enabled ?? true,
    emi_annual_interest_rate: raw.emi_annual_interest_rate ?? DEFAULT_APP_SETTINGS.emi_annual_interest_rate ?? 14,
    emi_min_order_amount: raw.emi_min_order_amount ?? DEFAULT_APP_SETTINGS.emi_min_order_amount ?? 3000,
    emi_limited_min_amount: raw.emi_limited_min_amount ?? DEFAULT_APP_SETTINGS.emi_limited_min_amount ?? 1000,
    no_cost_emi_enabled: raw.no_cost_emi_enabled ?? DEFAULT_APP_SETTINGS.no_cost_emi_enabled ?? false,
    no_cost_emi_tenures: Array.isArray(raw.no_cost_emi_tenures) ? raw.no_cost_emi_tenures : (DEFAULT_APP_SETTINGS.no_cost_emi_tenures ?? [3, 6]),
    no_cost_emi_min_amount: raw.no_cost_emi_min_amount ?? DEFAULT_APP_SETTINGS.no_cost_emi_min_amount ?? 5000,
    conduit_cost_per_meter: raw.conduit_cost_per_meter ?? DEFAULT_APP_SETTINGS.conduit_cost_per_meter ?? 20,
    cable_overage_per_mtr: raw.cable_overage_per_mtr ?? DEFAULT_APP_SETTINGS.cable_overage_per_mtr ?? 12,
    site_preparation: {
      ...DEFAULT_APP_SETTINGS.site_preparation,
      ...(raw.site_preparation || {}),
    },
  };
}

export const getCachedAdminSettings = unstable_cache(
  async (): Promise<AppSettings> => {
    try {
      const doc = await adminDb.collection("settings").doc(SETTINGS_DOC_ID).get();
      if (doc.exists) {
        return toPlainSerializable(mergeAppSettings(doc.data() as AppSettings));
      }
    } catch (err) {
      console.warn("⚠️ Failed to fetch Firestore settings, falling back to defaults:", err);
    }
    return mergeAppSettings(null);
  },
  ["admin_settings_v3"],
  { revalidate: 60, tags: ["settings"] }
);
