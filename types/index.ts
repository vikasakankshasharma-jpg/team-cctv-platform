export type Technology = "HD" | "IP" | "Wireless" | "Common";
export type PlanType = "budget" | "recommended" | "premium";
export type WizardAnswers = Record<string, unknown>;

export interface Address {
  pincode: string;
  landmark1: string;
  landmark2: string;
  full_address: string;
  city?: string;
  state?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
}

// ── New Execution Models (Hub & Spoke) ──────────────────────────────────────
export type JobStatus = 
  | "PENDING_DISPATCH" 
  | "BACKORDERED" 
  | "DISPATCHED"        // Material sent out for delivery
  | "DELIVERED"         // Material OTP verified, handed over to customer
  | "ASSIGNED" 
  | "IN_PROGRESS" 
  | "MATERIAL_SHORTAGE" 
  | "COMPLETED" 
  | "CANCELLED";

export interface SiteSurveySnapshot {
  mounting_height: string;
  surface_type: string;
  furnishing_status?: string;
  wall_penetration?: string;
  ladder_required: boolean;
  ladder_arrangement?: "customer" | "team";
  outdoor_camera_count: number;
  indoor_camera_count: number;
  wiring_type?: "open" | "conduit";
  power_socket_near_dvr?: boolean;
  router_near_dvr?: boolean;
  junction_box_count?: number;
}

export interface Job {
  id?: string;
  lead_id: string;
  quote_id?: string;
  invoice_ids?: string[];
  change_order_ids?: string[];
  
  address: Address;
  hub_id?: string | null;            
  installer_id?: string | null;      
  type: "survey" | "installation" | "amc_visit";
  
  status: JobStatus;
  
  site_survey?: SiteSurveySnapshot;
  inventory_alert?: string;
  
  customer?: {
    name?: string;
    mobile?: string;
  };
  time_slot?: string;
  special_notes?: string;
  
  completion_data?: {
    signature_url?: string;
    photo_urls?: string[];
    serial_numbers?: {
      product_id: string;
      serial: string;
    }[];
    notes?: string;
  };
  
  scheduled_at?: unknown;
  sla_deadline?: string | null;
  completed_at?: unknown;
  created_at: unknown;
  updated_at?: unknown;

  // Mandatory Acceptance Handshake, Backup Bench & Escalation
  acceptance_status?: "pending" | "accepted" | "declined" | "expired";
  acceptance_deadline_at?: unknown;
  accepted_at?: unknown;
  declined_at?: unknown;
  decline_reason?: string | null;
  acceptance_escalated?: boolean;
  acceptance_expired_at?: unknown;
  backup_installer_ids?: string[];
  assignment_attempts?: Array<{
    installer_id: string;
    name?: string;
    status: "assigned" | "accepted" | "declined" | "expired" | "reassigned";
    at: string;
    reason?: string;
  }>;
  estimated_effort_minutes?: number;
  recommended_crew?: number;
}

export interface LeadActivity {
  id?: string;
  lead_id: string;
  type: "note" | "call" | "call_attempted" | "email" | "site_visit" | "status_change" | "system";
  content: string;
  created_by_id: string;
  created_by_name: string;
  created_at: unknown;
}

export interface PriceMatchRequest {
  id?: string;
  lead_id: string;
  uploaded_by: string;
  uploaded_by_name: string;
  competitor_name?: string;
  competitor_quote_url: string;
  competitor_total?: number;
  notes?: string;
  status: "pending" | "under_review" | "approved" | "rejected" | "counter_offered";
  reviewer_id?: string;
  reviewer_name?: string;
  reviewer_role?: "admin" | "salesperson";
  review_notes?: string;
  approved_discount_percent?: number;
  approved_discount_flat?: number;
  counter_offer_amount?: number;
  our_original_total?: number;
  our_new_total?: number;
  selected_package_title?: string;
  selected_package_price?: number;
  selected_plan_type?: string;
  selected_technology?: string;
  selected_camera_count?: number;
  created_at: unknown;
  reviewed_at?: unknown;
  updated_at?: unknown;
}

export interface Lead {
  id?: string;
  customer_name: string;
  mobile_number: string;
  firebase_uid?: string; // Link to authenticated customer
  property_type: "home" | "shop" | "office" | "factory" | "warehouse" | "bungalow" | "residential" | "other";
  technology_choice: Technology;
  cabling_done: boolean;
  timeline?: string;
  priority?: LeadPriority;
  address?: Address; // Added for Site Details
  wizard_answers: Record<string, unknown>;
  referral_code?: string | null;
  competitor_quote_url?: string;
  
  // Assigned internal staff
  assigned_salesperson_id?: string | null;
  assigned_installer_id?: string | null;
  job_level_cash_authority?: boolean;
  
  // Uber-Style Broadcast Claiming
  broadcasted_to_salesperson_ids?: string[];
  broadcasted_to_installer_ids?: string[];
  
  // SLA Escalation
  sla_breach_at?: unknown; // Firestore Timestamp
  is_escalated?: boolean;
  
  // CRM & Route Planning Features
  next_followup_date?: string | null; // ISO Date String (YYYY-MM-DD)
  scheduled_date?: string | null;     // ISO Date String (YYYY-MM-DD)
  time_slot?: string | null;          // "morning" | "afternoon" | "evening" | custom
  route_order?: number | null;        // Sequential stop index (1, 2, 3...)
  
  status: "new" | "attempted" | "contacted" | "site_visit" | "quoted" | "won" | "lost" | "unreachable" | "busy" | "technical_error" | "pending_customer_approval";
  created_at: unknown;
  updated_at?: unknown;
  latest_quote_id?: string;
  won_quote_id?: string;
  last_quote_id?: string;
  total_payable?: number;
  paid_amount?: number;
  site_visit_date?: unknown;
  sla_breached?: boolean;
  sla_deadline?: string | null;
  promoter_id?: string | null;
  promoter_name?: string | null;      // NEW: Virtual field for UI
  promoter_business?: string | null;  // NEW: Virtual field for UI
  assigned_to_salesperson_id?: string | null;
  assigned_to_salesperson_name?: string | null;
  
  source?: string;
  utm_campaign?: string | null;

  // Hub & Spoke execution mapping
  hub_id?: string | null;
  hub_name?: string | null;
  assigned_installer_name?: string | null;
  completion_pin?: string;             // 6-digit OTP for installation completion
  payment_status?: "pending" | "advance_paid" | "delivery_paid" | "paid" | "partial" | "refunded";
  advance_payment_amount?: number;
  amount_paid?: number;                // Running total of all payments received
  booking_amount?: number;             // ₹500 fixed
  delivery_amount?: number;            // 90% of remaining at material handover
  installation_amount?: number;        // Final 10% after installation

  // Material Delivery Tracking (Chain of Custody)
  delivery_method?: "installer" | "salesperson" | "internal_staff" | "third_party";
  delivery_person_name?: string;
  delivery_person_phone?: string;
  delivery_otp?: string;               // 4-digit OTP sent to customer after 90% payment
  delivery_token?: string;             // Unique token for public /d/[token] link
  delivery_status?: "PENDING" | "DISPATCHED" | "DELIVERED";
  delivered_at?: unknown;

  // Follow-Up Engine
  followups_sent?: string[];
  active_offer?: {
    type: "discount_percent" | "free_amc";
    value?: number;
    campaign_id: string;
  };


  // Price Match
  price_match_request_id?: string | null;
  price_match_status?: "pending" | "under_review" | "approved" | "rejected" | "counter_offered" | null;

  // B2B / Corporate Lead Tagging
  is_b2b?: boolean;              // true when camera_count > 16
  company_name?: string | null;  // Collected in wizard for B2B leads
  gst_number?: string | null;    // GST number for B2B invoice
  billing_details?: BillingDetails | null;

  // Site Visit Fee, Custom Remote Visit Quote, Adjustment/Refund & Remote Travel Allowance
  visit_charge?: number;
  installer_visit_payout?: number;
  remote_install_travel_surcharge?: number;
  remote_install_installer_payout?: number;
  min_amount_for_free_survey?: number;
  adjust_visit_fee_on_order?: boolean;
  visit_adjustment_mode?: "discount_adjustment" | "refund_to_source";
  visit_amount_paid?: number;
  visit_payment_status?: "not_required" | "awaiting_customer_approval" | "pending_payment" | "paid" | "adjusted_in_quote" | "refunded";
  visit_payment_id?: string | null;
  visit_fee_credit_applied?: number;
  visit_fee_refunded_amount?: number;
  nearest_hub_or_tech_summary?: string | null;
  visit_quote_notes?: string | null;
  last_visit_reminder_at?: string | null;
  visit_paid_at?: string | null;
  visit_credit_validity_days?: number;
  visit_credit_expires_at?: string | null;
  same_day_install_bonus?: boolean;
  site_survey_report?: {
    actual_cable_meters?: number;
    ladder_required?: boolean;
    surface_type?: "standard" | "marble" | "metal" | "furnished" | "heavy_drilling";
    recommended_camera_count?: number;
    site_photos?: string[];
    survey_remarks?: string;
    submitted_at?: string;
    submitted_by_installer_id?: string;
    submitted_by_installer_name?: string;
  };
}

export interface BillingDetails {
  is_business: boolean;
  company_name?: string;
  gstin?: string;
  pan?: string;
  customer_name: string;
  phone: string;
  email?: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  state_code?: string;
  pincode: string;
  same_as_installation?: boolean;
}


export interface FollowUpCampaign {
  id?: string;
  name: string;
  trigger_status: "new" | "contacted" | "site_visit" | "quoted";
  delay_hours: number;
  action_channel: "whatsapp" | "email";
  message_template: string;
  offer_type: "discount_percent" | "free_amc" | "none";
  offer_value?: number;
  is_active: boolean;
  created_at: unknown;
  updated_at?: unknown;
}

// ── Inventory Category Grouping (Tally-style) ───────────────────────────────
export interface ProductGroup {
  id?: string;
  name: string;               // e.g., "5MP", "Bullet"
  parent_id: string | null;   // Link to parent group. null if root.
  full_path: string;          // e.g., "CCTV/IP Cameras/5MP"
  is_active: boolean;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface Product {
  id?: string;
  technical_name: string;
  display_name: string;
  category: VendorCategory;
  technologies: Technology[];
  base_cost?: number;            // Cost to business
  margin_percentage?: number;    // Expected profit margin (bundle / full roll / standard)
  loose_margin_percentage?: number; // Separate profit margin % for loose /m or /pc sales
  cost_per_meter?: number;       // Derived or explicit per-meter cost for cables
  per_meter_price?: number;      // Derived or explicit per-meter selling price for cables
  per_piece_price?: number;      // Derived or explicit per-piece selling price for Pack-of-N items
  manual_loose_rate_override?: boolean; // Pin loose /m or /pc selling rate instead of auto-deriving
  unit_price: number;            // Computed or manual final selling price
  unit_price_budget?: number;    // Manual Budget price override
  unit_price_premium?: number;   // Manual Premium price override
  option_price_overrides?: Record<string, number>;
  hsn_code?: string;             // Mandatory GST HSN (Goods) or SAC (Services) code
  gst_rate?: number;             // Specific GST rate slab (e.g. 18, 12, 28, 5)
  is_active: boolean;
  vendor_id?: string;
  vendor_product_id?: string;
  vendor_product_url?: string;
  vendor_offers?: Record<string, VendorOffer>;
  active_supplier_vendor_id?: string;
  supplier_selection_mode?: "auto_lowest_in_stock" | "manual_pinned";
  model_code?: string;
  internal_sku?: string;
  sku?: string;
  markup_override?: number;
  is_quotation_eligible?: boolean;
  is_configurator_visible?: boolean;
  is_addon?: boolean;            // NEW: Treat this product as an optional Addon in the wizard
    enable_margin_slabs?: boolean;
    margin_slabs?: MarginSlab[];
  [key: string]: any; // Allow dynamic fields from DB
  features?: string[];           // Array of FeatureTag IDs
  
  // Tally-style Grouping
  group_id?: string | null;      // Link to ProductGroup
  group_path?: string | null;    // Denormalized path for quick display

  catalog_path?: string;         // Legacy string path
  compatible_paths?: string[];

  // Hardware Channel / Port capacity
  max_cameras?: number;
  min_cameras?: number;

  // Logic Hardening
  resolution_tier?: "good" | "very_clear" | "crystal_clear";
  channels?: number;                // Number of channels (recorder)
  
  // Real Quotation Alignment
  daily_gb_per_camera?: number;     // GB/day at H.265
  paired_dvr_id?: string;           // Legacy: For HD cameras, link to DVR suffix
  bulk_discount_threshold?: number; // Camera count for bulk price
  bulk_unit_price?: number;         // Lower price for bulk
  
  // Brand for premium-tier comparison logic
  brand?: string;

  // Price Freshness & Audit Telemetry
  price_updated_at?: any;
  last_synced_at?: any;
  last_sync_status?: "updated" | "no_change" | "manual" | "out_of_stock" | "delisted";
  price_update_source?: string;
  price_storage_basis?: "ex_gst" | "gst_paid";
  previous_unit_price?: number;
  include_in_auto_sync?: boolean; // Default true; set false to lock price from automated vendor sync
  vendor_sync_mode?: "full" | "price_only" | "manual_lock"; // 3-state per-product sync policy
  manually_deactivated?: boolean; // True when admin explicitly toggled Inactive (blocks auto-reactivation)
  vendor_missing_streak?: number;
  vendor_status?: "active" | "delisted_in_stock" | "delisted_deactivated" | "missing_review_pending" | "out_of_stock";

  // Resolution in megapixels — used by wizard to dynamically show available options.
  // Set this on every camera product: 2, 4, 5, 6, or 8.
  // Leave undefined for recorders, accessories, cables.
  resolution_mp?: number;

  image_url?: string;               // NEW: Option to upload an image for the product/kit
  optical_zoom_x?: number;          // Optical Zoom multiplier (e.g. 25 for 25x)
  digital_zoom_x?: number;          // Digital Zoom multiplier (e.g. 16 for 16x)

  // ── Camera Specifications (Structured) ──────────────────────────────
  // These replace fragile string-parsing of technical_name for spec comparison.
  night_vision_type?: "ir" | "color" | "dual_light" | "starlight";
  night_vision_range_m?: number;     // IR/color range in meters (e.g., 20, 30, 50)
  lens_mm?: number | string;         // Focal length e.g. 2.8, 3.6, or varifocal "2.8 - 12"
  is_varifocal?: boolean;            // Varifocal / Motorized zoom lens
  viewing_angle_deg?: number;        // Field of view in degrees (e.g., 90, 110)
  form_factor?: "dome" | "bullet" | "indoor_pt" | "outdoor_pt" | "ptz" | "multi_lens" | "dual_lens" | "turret" | "fisheye" | "wire_free_battery" | "video_doorbell" | string;
  body_material?: "metal" | "plastic" | "semi_metal"; // Enclosure material
  is_metal_body?: boolean;           // Quick flag: Metal Body
  ip_rating?: string;                // e.g., "IP67", "IP66", "IP65", "Indoor"
  compression?: "H.264" | "H.265" | "H.265+";
  wdr?: boolean;                     // Wide Dynamic Range
  has_audio?: boolean;               // Built-in microphone
  has_speaker?: boolean;             // Inbuilt speaker / 2-way talk
  has_siren?: boolean;               // Inbuilt Siren / Flashing Strobe (Active Deterrence)
  has_sd_slot?: boolean;             // Local SD card storage
  max_sd_capacity_gb?: number;       // Max supported MicroSD card capacity in GB (e.g., 64, 128, 256, 512)
  poe?: boolean;                     // Power over Ethernet
  
  // Lens & View Specs
  has_wifi?: boolean;                // WiFi Support
  is_360?: boolean;                  // 360 Degree / Panoramic / Fisheye
  is_dual_lens?: boolean;            // Dual Camera / Lens
  is_triple_lens?: boolean;          // Triple Camera / Lens
  is_quad_lens?: boolean;            // Quad Camera / Lens
  is_pt?: boolean;                   // PT Camera (Pan & Tilt)

  // Multi-Lens & Multi-Sensor Specifications
  lens_count?: number;               // Number of lenses: 2, 3, 4
  multi_lens_archetype?: "fixed_plus_pt" | "fixed_plus_ptz" | "panoramic_stitched" | "multi_directional" | string;
  lens_breakdown?: string;           // e.g. "3MP Fixed (2.8mm) + 3MP PT (6mm)"
  nvr_channels_consumed?: number;    // Channels consumed on NVR (e.g. 1, 2, 3, 4)
  recording_streams_count?: number;  // Number of active recording video feeds (e.g. 1, 2, 3, 4)

  // Connectivity & Power
  is_solar?: boolean;                // Solar Powered
  has_4g?: boolean;                  // 4G / SIM Support

  // ── AI Enrichment fields ─────────────────────────────────────────────
  // Populated automatically by the AI Spec Enrichment tool (/admin/products/enrich)
  camera_model?: string;             // Model number e.g. "CP-E28Q", "DS-2CD2143G2-I"
  recorder_model?: string;           // Model number e.g. "NR2A08-Q1"
  recorder_type?: "DVR" | "NVR" | "XVR" | "HVR"; // Recorder technology type
  hdd_slots?: number;                // Number of SATA HDD slots (1, 2, 4)
  max_resolution_rec?: string;       // Max recording resolution e.g. "4K", "5MP", "1080p"
  enriched_by_ai?: boolean;          // Set to true when AI enrichment has been applied
  enriched_at?: string;              // ISO timestamp of last AI enrichment

  rack_u_height?: number;            // For racks (e.g. 4, 6, 9, 12)
  cable_length_m?: number;           // For cables (e.g. 90, 305)
  cable_type?: string;               // e.g. "Cat6", "3+1 CCTV", "Fiber"
  pack_size?: number;                // For pack/bundle items (e.g. 100 for Pack of 100 RJ45)
  per_piece_cost?: number;           // Optional loose per-piece cost override (mirrors per_meter_cost for cables)
  power_voltage_v?: number;          // e.g. 12
  power_amperage_a?: number;         // e.g. 2, 5, 10
  power_wattage_w?: number;          // e.g. 60, 120
  storage_type?: string;             // e.g. "HDD", "SSD", "MicroSD"
  storage_capacity_tb?: number;      // e.g. 1, 2, 4
  certifications?: string[];         // e.g. ['STQC', 'BIS-ER', 'IP67']
  network_ports?: number;            // e.g. 4, 8, 16, 24
  network_speed?: string;            // e.g. "10/100", "10/100/1000", "1Gbps"
  custom_attributes?: { key: string; value: string }[];
  ai_features?: string[];            // e.g., ["person_detect", "vehicle_detect", "face_detect", "line_crossing"]
    // Warranty & Operations Tracking
    has_serial_number?: boolean;   // Whether the product requires a serial number scan
    warranty_months?: number;      // Warranty length in months
    warranty_years?: number;       // Legacy: 1, 2, 3, 5

  // ── Focus Product (Silent Margin Boost) ─────────────────────────────
  // Admin marks high-margin products for priority placement in the "Recommended" slot.
  // Customer sees "★ Our Pick" — never sees "Focus" or "Sponsored".
  is_focus_product?: boolean;
  focus_boost_priority?: number;     // 1-100: Higher = stronger preference
  focus_reason?: string;             // Internal note: "Q3 distributor deal", "High margin"
  focus_active_until?: unknown;      // Date: Auto-expires the boost

  // ── Inventory Tracking ───────────────────────────────────────────────────────
  stock_quantity?: number;           // Real-time stock for configurator syncing
  stock_status?: "in_stock" | "out_of_stock" | "on_order" | "discontinued"; // Vendor availability status

  created_at?: unknown;
  updated_at?: unknown;
  updated_by?: string;              // Admin UID who last updated this
}

export interface Addon {
  id?: string;
  display_name: string;
  price?: number;                 // Legacy support
  unit_price?: number;            // Actual DB field
  base_cost?: number;            // NEW: Cost to business
  is_active: boolean;
  
  // NEW: Multiplier logic
  unit_multiplier?: "none" | "camera_count";
  stock?: number | "NA";
  brand?: string;                // NEW: Optional brand labeling
  stock_quantity?: number;       // NEW: Inventory tracking
  category?: "upgrade_camera" | "storage" | "power" | "cable" | "accessory" | "service" | string;
  storage_type?: "Micro SD" | "Hard Disk" | string;
  technology?: string;
  technical_name?: string;
  max_cameras?: number;
  channels?: number;
  hsn_code?: string;
  gst_rate?: number;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface FeatureTag {
  id?: string;
  technical_name: string;      // e.g., "IK10", "PTZ", "Audio_In"
  customer_label: string;      // e.g., "Hammer-Proof", "Remote Rotation", "Microphone"
  description?: string;        // e.g., "Cannot be easily broken"
  is_active: boolean;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface AddonRule {
  id?: string;
  addon_id: string;
  priority: number;
  action: "show_optional" | "show_mandatory" | "hide";
  conditions: {
    property_type?: string;
    technology?: Technology | string;
    cabling_done?: boolean;
  existing_cabling?: "3+1" | "cat6" | "coaxial" | "unsure";
  existing_recorder_channels?: number;
  existing_working_cameras?: number;
  force_new_recorder?: boolean;
  retain_existing_storage?: boolean;
  recorder_mode?: "single" | "dual";
  custom_recorder_channels?: number;
    requirements?: string[];
    
    // NEW: Scaling rules
    min_camera_count?: number;
    max_camera_count?: number;
  };
}

export interface MixedCameraRequirement {
  type: string; // e.g. "Indoor", "Outdoor", "PTZ", "Solar", "4G"
  count: number;
  resolution?: string; // Optional specific resolution override e.g. "4MP", "8MP"
  technology?: string; // Optional tech override if mixed
  features?: string[]; // NEW: Specific features required for this bucket
}

export interface ConfiguratorSelection {
  camera_count: number;
  picture_quality: "good" | "very_clear" | "crystal_clear";
  recording_days: number; // Changed from 7|15|30 to allow custom
  technology: Technology | string;
  selected_addons: string[];
  plan_type: "budget" | "recommended" | "premium";
  is_economy_storage?: boolean;
  target_storage_tb?: number;
  preferred_storage_brand?: string;
  sensor_preference?: string;
  selected_camera_option?: number; // 1-5 for IP, 1-2 for HD
  selected_camera_id?: string;     // Specific camera ID override
  selected_recorder_id?: string;   // Specific recorder ID override
  selected_storage_id?: string;    // Specific storage/HDD ID override
  selected_power_id?: string;      // Specific power/transmission ID override
  mixed_camera_requirements?: MixedCameraRequirement[]; // NEW: For advanced mixed configuration
  selected_mixed_camera_ids?: Record<string, string>; // NEW: Maps mixed camera requirement types to pinned camera IDs
  
  // NEW FIELDS FROM WIZARD REDESIGN
  is_hybrid?: boolean;
  hybrid_wired_technology?: "HD" | "IP";
  hybrid_storage_mode?: "both" | "wired_only" | "wireless_only" | "none";
  include_site_visit?: boolean;
  surface_types?: string[];
  ceiling_height?: "standard" | "high" | "very_high";
  ladder_arrangement?: "customer" | "team";
  requested_features?: string[];
  brand_preference?: string;
  resolution_preference?: string;
  installation_timeline?: string;
  wants_amc?: boolean;
  focus_point?: "price" | "quality";
  max_budget?: number | null;
  property_type?: "home" | "shop" | "office" | "factory" | "warehouse" | "bungalow" | "residential" | "other"; // Added for smart recommendations
  cable_length_meters?: number; // legacy (per camera)
  total_cable_length_meters?: number;
  cable_type?: "cat6" | "coaxial";
  wiring_type?: "open" | "conduit";
  lead_pincode?: string;
  wants_remote_viewing?: boolean;
  broadband_status?: "yes" | "no" | "sim_router" | "wifi_extender" | "independent_4g";
  recording_mode?: "continuous" | "motion" | "smart";
  indoor_camera_count?: number;
  outdoor_camera_count?: number;
  wifi_camera_count?: number;
  wifi_indoor_count?: number;
  wifi_outdoor_count?: number;
  wifi_indoor_ptz_count?: number;
  wifi_indoor_fixed_count?: number;
  wifi_outdoor_bullet_count?: number;
  wifi_outdoor_ptz_count?: number;
  wifi_4g_count?: number;
  power_socket_near_dvr?: boolean;
  router_near_dvr?: boolean;
  include_junction_boxes?: boolean;
  power_wiring_option?: "socket_available" | "wire_needed" | "site_survey";
  power_cable_meters?: number;
  total_power_cable_meters?: number;
  cabling_done?: boolean;
  existing_cabling?: "3+1" | "cat6" | "coaxial" | "unsure";
  existing_recorder_channels?: number;
  existing_working_cameras?: number;
  force_new_recorder?: boolean;
  retain_existing_storage?: boolean;
  recorder_mode?: "single" | "dual";
  custom_recorder_channels?: number;
  partner_id?: string;
  utm_source?: string;
  utm_campaign?: string;
  site_surcharge_flags?: {
    requiresLadderFee?: boolean;
    requiresMarbleSurcharge?: boolean;
    requiresMetalSurcharge?: boolean;
    requiresFurnishedSurcharge?: boolean;
    requiresHeavyDrillingSurcharge?: boolean;
  };
  installation_preference?: "diy" | "pro";
}

export interface QuoteLineItem {
  product_id: string;
  display_name: string;
  brand?: string;
  qty: number;
  unit_price: number;
  line_total: number;
  base_cost_at_quote?: number;
  category?: string;
  hsn_code?: string;
  gst_rate?: number;
}

export interface QuoteAddon {
  addon_id: string;
  display_name: string;
  price: number;
  qty?: number; // Added qty for multipliers
  base_cost_at_quote?: number;
  category?: string;
  hsn_code?: string;
  gst_rate?: number;
}

export interface PricingResult {
  key_difference?: string;
  sensor_type?: string;
  [key: string]: any; // Allow dynamic fields
  plan_type: "budget" | "recommended" | "premium";
  technology: Technology | string;
  items: QuoteLineItem[];
  addons: QuoteAddon[];
  
  base_hardware_cost: number;
  cabling_cost: number;
  labor_cost: number;
  addons_total: number;
  
  gross_subtotal: number;
  referral_discount: number;
  net_taxable_amount: number;
  
  gst_rate: number;
  gst_amount: number;
  total_payable: number;

  requiresIndustrialQuote?: boolean; // NEW: Flag for > 16 cameras
  
  // Quotation Versioning & Revisions
  version?: number;
  parent_quote_id?: string;
  is_revision?: boolean;
  revision_notes?: string;
  
  // Margin Intelligence
  total_purchase_cost?: number;
  gross_profit_value?: number;
  gross_profit_percent?: number;
  margin_warnings?: string[];
  margin_breakup?: any;

  // Remote Travel Allowance & Paid Visit Adjustment Snapshot
  remote_install_travel_surcharge?: number;
  remote_install_installer_payout?: number;
  installer_visit_payout?: number;
  visit_amount_paid?: number;
  visit_fee_adjustment_mode?: "discount_adjustment" | "refund_to_source";
  visit_fee_credit_applied?: number;
  visit_fee_refundable_amount?: number;
  min_amount_for_free_survey?: number;
  net_payable_after_visit_adjustment?: number;
  
  // Error state for missing essential hardware
  error?: boolean;
  error_message?: string;
}

export type Quote = PricingResult & { id?: string };

export interface AddonRuleResult {
  addon_id: string;
  action: "show_optional" | "show_mandatory" | "hide";
  applied_rule_id: string;
}

export interface AppSettings {
  company_name: string;
  company_logo_url: string | null;
  gst_rate: number;
  labor_fitting_only_rate: number;
  labor_full_installation_rate: number;
  wire_cost_per_meter: number;
  whatsapp_template: string;
  pricing_cache_ttl_seconds: number;
  otp_provider: "firebase_phone" | "other";

  // Company Profile & Invoicing Details
  company_legal_name?: string;
  company_tagline?: string;
  company_address_line1?: string;
  company_address_line2?: string;
  company_city?: string;
  company_state?: string;
  company_state_code?: string;
  company_pincode?: string;
  company_gstin?: string;
  company_pan?: string;
  company_phone?: string;
  company_email?: string;
  company_website?: string;

  // Bank & Settlement Details
  bank_name?: string;
  bank_account_name?: string;
  bank_account_no?: string;
  bank_ifsc?: string;
  bank_branch?: string;
  bank_upi_id?: string;

  // Signatory & Legal Jurisdiction
  authorized_signatory_label?: string;
  jurisdiction_city?: string;
  
  // Taxation & TDS Engine
  tds_194c_individual_rate?: number;
  tds_194c_firm_rate?: number;
  tds_194c_single_threshold?: number;
  tds_194c_annual_threshold?: number;
  tds_194h_rate?: number;
  tds_194h_annual_threshold?: number;
  tds_penal_rate?: number;
  
  // Brand Tabs Control
  brand_tabs_order?: string[];
  
  // Brand Tier Management
  tier_budget_label: string;
  tier_budget_multiplier: number;
  tier_recommended_label: string;
  tier_recommended_multiplier: number;
  tier_premium_label: string;
  tier_premium_multiplier: number;

  // NEW: High-Fidelity Logic (Real PDF Alignment)
  max_supported_cameras: number;
  gemini_api_keys?: string[];
  labor_ip_per_camera: number;
  labor_hd_per_camera: number;
  labor_hd_fitting_only?: number;
  labor_ip_fitting_only?: number;
  labor_no_cabling_visit_charge?: number;
  labor_no_cabling_small_job_threshold?: number;
  labor_no_cabling_small_job_rate?: number;
  labor_excess_cabling_per_meter?: number;  // Extra installation labor per meter beyond 15m/cam free limit (default 15, scaled by locationMultiplier)

  // Technician Labor Payout Costs & Services Margins
  cost_labor_hd_per_camera?: number;        // What company pays technician per HD camera (e.g. 250)
  cost_labor_ip_per_camera?: number;        // What company pays technician per IP camera (e.g. 300)
  cost_labor_wireless_per_camera?: number;  // What company pays technician per Wi-Fi camera (e.g. 200)
  cost_labor_hd_fitting_only?: number;      // Payout for HD fitting only (e.g. 120)
  cost_labor_ip_fitting_only?: number;      // Payout for IP fitting only (e.g. 180)
  cost_labor_visit_charge?: number;         // Payout for site survey / visit (e.g. 300)
  cost_labor_small_job_rate?: number;       // Payout for small jobs (e.g. 350)
  cost_labor_excess_cabling_per_meter?: number; // Payout for excess cabling labor per meter (default ~65% of retail)
  cost_conduit_per_meter?: number;          // Payout for conduit laying labor per meter (e.g. 12)
  cable_copper_coated_ip: number;
  cable_copper_coated_hd: number;
  cable_pure_copper: number;
  connector_rj45_cost: number;
  network_switch_cost?: number;
  connector_bnc_dc_cost: number;
  cable_overage_per_mtr: number;
  visit_charge: number;
  min_amount_for_free_survey?: number;
  small_order_surcharge_enabled?: boolean;
  cap_surcharge_at_shortfall?: boolean;
  waive_surcharge_for_wireless_diy?: boolean;
  paid_service_visit_charge?: number;
  paid_service_min_free_amount?: number;
  adjust_visit_fee_on_order?: boolean;
  amc_1yr_pct: number;
  amc_2yr_pct: number;
  amc_3yr_pct: number;
  quote_validity_days: number;
  minimum_margin_threshold?: number; // E.g., 20 for 20% minimum target margin
  high_reach_fee?: number;           // Fee for high ceilings
  labor_cost_margin_percent?: number; // Purchase cost of labor as % of retail (e.g. 70%)
  
  // Component & Hardware Margins (%)
  margin_hdd?: number;
  margin_hdd_budget?: number;
  margin_cctv_camera?: number;
  margin_cctv_camera_budget?: number;
  margin_recorder?: number;
  margin_junction_box?: number;
  margin_connectors?: number;
  margin_hdmi_cable?: number;
  margin_rack?: number;
  margin_power_supply?: number;
  margin_policy?: any;
  
  // NEW: PDF Quote Generation
  pdf_logo_url?: string | null;
  bank_details?: string | null;
  custom_terms?: string | null;
  pdf_terms?: string | null;

  conduit_cost_per_meter?: number;

  // NEW: Pincode and Cabling Config
  affordable_pincodes?: string[];
  default_cable_length_per_camera?: number;

  // NEW: Referral & Commission System
  promoter_commission_percent?: number;
  customer_referral_discount_percent?: number;
  amc_fulfillment_cost_percent?: number;   // Est. technician visit & support cost % for Paid/Free AMC (default 35%)
  payment_gateway_fee_percent?: number;    // Est. PG MDR + GST on online payments (default 2.36%)
  warranty_reserve_percent?: number;       // Est. 1st-year onsite care/RMA visit reserve % on hardware (default 2%)
  logistics_consumables_per_job?: number;  // Est. fasteners, tape, local porter/consumables per installation job (default 150)
  travel_fee_payout_percent?: number;      // % of travel_fee paid to technician for conveyance (default 85%)

  // EMI & Financing Controls
  emi_enabled?: boolean;                   // Show EMI financing options on quotes (default true)
  emi_annual_interest_rate?: number;       // Indicative bank reducing-balance interest % p.a. (default 14)
  emi_min_order_amount?: number;           // Multi-bank minimum order value for standard EMI (default 3000)
  emi_limited_min_amount?: number;         // Lowest card/axio bank EMI minimum order value (default 1000)
  no_cost_emi_enabled?: boolean;           // Enable ONLY when Razorpay Dashboard No-Cost EMI offers are live (default false)
  no_cost_emi_tenures?: number[];          // Tenures with active No-Cost EMI subvention (default [3, 6])
  no_cost_emi_min_amount?: number;         // Minimum order value for No-Cost EMI offer (default 5000)

  updated_at?: unknown;
  updated_by?: string | null;
  admin_notification_phone?: string;
  
  // Wireless & Smart Wi-Fi Controls
  labor_wireless_pro_per_camera?: number;
  labor_wireless_diy?: number;
  wireless_auto_multiply_storage?: boolean;
  wireless_max_sd_capacity_gb?: number;
  bitrate_daily_gb_2mp?: number;
  bitrate_daily_gb_4mp?: number;
  bitrate_daily_gb_8mp?: number;
  margin_microsd?: number;
  
  // SLA Settings
  default_sla_operating_hours?: {
    start_time: string; // HH:mm format, e.g. "10:00"
    end_time: string;   // HH:mm format, e.g. "18:00"
    days_off: number[]; // 0=Sunday, 1=Monday...
  };

  // Launch Kill Switch & Operational Controls
  system_mode?: "LIVE" | "MAINTENANCE";
  payments_enabled?: boolean;
  
  // Site Preparation & Difficulty Surcharges (0% Margin Pass-Through)
  site_preparation?: {
    ladderArrangementFee?: number;
    marbleLaborSurcharge?: number;
    metalInstallationSurcharge?: number;
    furnishedSiteSurcharge?: number;
    heavyWallDrillingSurcharge?: number;
  };
}

export type PartnerType = "percent" | "flat" | "campaign";

export interface Promoter {
  id?: string;
  name: string;
  business_name?: string;
  referral_code: string;
  mobile_number?: string;
  email?: string;
  firebase_uid?: string;         // Linked after first OTP login
  is_active: boolean;
  use_global_commission: boolean;
  commission_slabs?: CommissionSlab[];
  total_won_leads: number;
  total_ex_tax_business: number;

  // Partnership & Incentive Configuration (Sequential Bulk QR & Partner Types)
  partner_type?: PartnerType;
  promoter_incentive_type?: "percent" | "flat";
  promoter_incentive_value?: number;
  discount_type?: "flat" | "percent";
  discount_value?: number;
  min_order_value?: number;

  // Pre-printed batch assignment attribution
  is_preprinted?: boolean;
  batch_id?: string;

  custom_layout_id?: string | null;
  bank_details?: {
    account_number: string;
    ifsc_code: string;
    account_holder_name: string;
    pan_number: string;
  };
  razorpay_fund_account_id?: string;

  created_at?: unknown;
  updated_at?: unknown;
}

export interface PreprintedBatch {
  id: string;
  batch_name: string;
  prefix: string;
  start_number: number;
  end_number: number;
  total_cards: number;
  assigned_cards: number;
  created_at: string;
}

export interface PreprintedToken {
  id: string;
  code: string;
  batch_id: string;
  sequence_num: number;
  status: "unassigned" | "assigned" | "revoked";
  assigned_to_promoter_id?: string | null;
  assigned_to_promoter_name?: string | null;
  assigned_at?: string | null;
  created_at: string;
}

export interface PartnerSession {
  isAuthenticated: boolean;
  promoterId: string | null;
  promoterName: string | null;
  uid: string | null;
  role: "partner" | null;
}

export interface UserDeviceSession {
  id: string;
  uid: string;
  email: string;
  role: string;
  client_type: "pwa" | "browser";
  device_name: string;
  os: string;
  browser: string;
  device_type: "desktop" | "mobile" | "tablet";
  ip_address: string;
  device_id?: string;
  status: "active" | "revoked";
  created_at: string;
  last_active_at: string;
  revoked_at?: string;
  revoked_reason?: string;
  is_current?: boolean;
}

export interface InstallerSession {
  isAuthenticated: boolean;
  installerId: string | null;
  installerName: string | null;
  uid: string | null;
  role: "installer" | null;
}

export interface WizardOption {
  id?: string;
  label: string;
  value: string;
  position: number;
  pricing_tags?: string[];
  icon?: string;
  tier_hint?: string;
  badge?: string;
}

export interface WizardQuestion {
  id?: string;
  question_text: string;
  input_type: "single" | "multi" | "number";
  is_required: boolean;
  position: number;
  options?: WizardOption[];
}

export interface WizardStep {
  id?: string;
  title: string;
  description: string;
  position: number;
  is_active: boolean;
  created_at: unknown;
  questions?: WizardQuestion[];
}

export interface CommissionRecord {
  id?: string;
  lead_id: string;
  quote_id: string;
  promoter_id?: string; // Kept for backward compatibility
  user_id?: string;
  user_type?: "promoter" | "salesperson" | "installer";
  customer_name?: string;
  ex_tax_amount: number;
  commission_amount: number;
  status: "pending" | "paid";
  created_at: unknown;
  updated_at: unknown;
  paid_at?: unknown;
}

export interface CommissionSlab {
  from: number;
  to: number | null;
  value: number;
  type: "flat" | "percent";
}

export interface IndustrialLead {
  id?: string;
  phone: string;
  requested_camera_count: number;
  technology?: "HD" | "IP";
  property_type?: string;
  consent: boolean;
  status: "new" | "site_visit_scheduled" | "quoted";
  created_at: unknown;
}

export interface RecommendationRule {
  id?: string;
  priority: number;
  is_active: boolean;
  conditions: {
    property_types?: string[];
    technology?: "HD" | "IP";
    camera_count_min?: number;
    camera_count_max?: number;
    recording_days_min?: number;
    recording_days_max?: number;
  };
  recommendation: {
    camera_option: number;
    label: string;
    reason: string;
    is_featured: boolean;
  };
  created_at?: unknown;
  updated_at?: unknown;
}

export interface RecommendedOutput {
  camera_option: number;
  label: string;
  reason: string;
  is_featured: boolean;
  rule_id: string;
}

// ── Card Layout System (Phase 2) ─────────────────────────────────────────────
// Allows admin to control which 3 cards are shown per customer segment
// without code changes. Stored in Firestore `comparison_card_layouts`.

export interface CardSlot {
  slot: "budget" | "recommended" | "premium";
  technology: "HD" | "IP";
  camera_option: number;
  /** Optional override badge text, e.g. "Smart Upgrade" */
  badge?: string;
  is_featured?: boolean;
}

export interface CardLayoutRule {
  id?: string;
  name: string;                          // e.g. "IP Home Standard"
  description?: string;
  // Conditions — all must match for this layout to be selected
  technology_filter: "HD" | "IP" | "any";
  property_type_filter?: string[];       // e.g. ["home", "bungalow"]
  camera_count_min?: number;
  camera_count_max?: number;
  priority: number;                      // Lower = higher priority
  is_active: boolean;
  // The 3 card slots this layout defines
  cards: [CardSlot, CardSlot, CardSlot];
  created_at?: unknown;
  updated_at?: unknown;
}

// ── Geographic Zones (for Salesperson coverage) ───────────────────────────────
// Admin creates named zones (e.g. "Jaipur North"), each with a list of pincodes.
// Salespeople are assigned zones \u2192 they see only leads from those pincodes.

export interface CoverageZone {
  id?: string;
  name: string;                          // e.g. "Jaipur North", "Ajmer East"
  city: string;
  district?: string;
  state: string;
  pincodes: string[];                    // All pincodes in this zone
  pincodes_data?: any[];                 // Cached lat, lng, radius for each pincode
  is_active: boolean;
  coverage_type?: "pincodes" | "radius" | "polygon" | "hybrid";
  center_coordinates?: { lat: number; lng: number };
  radius_km?: number;
  polygon_coordinates?: { lat: number; lng: number }[];
  center_address_text?: string;
  created_at?: unknown;
  updated_at?: unknown;
}

// ── Salesperson (Internal Sales Team) ────────────────────────────────────────
// New role between Admin and Customer. Logs in via OTP (same as partners).
// Can only see/edit leads within their assigned geographic coverage.
// Admin creates accounts \u2014 cannot self-register.

export type InstallerTeamType = "owned" | "alliance" | "freelancer";

export interface FieldWorkingHours {
  start_time: string;                  // "09:30" (24h IST)
  end_time: string;                    // "18:30" (24h IST daytime cutoff)
  weekly_off_days?: number[];          // 0=Sun..6=Sat
  slot_buffer_minutes?: number;        // Travel/buffer mins between jobs (default 30)
  accepts_after_hours?: boolean;       // Opt-in to receive after-hours consent requests
  overtime_consent_required?: boolean; // Never auto-assign past end_time without consent
}

export interface FieldTerritoryConfig {
  allowed_pincodes?: string[];
  allowed_cities?: string[];
  allowed_states?: string[];
  operating_radius_km?: number;        // Backward-compat outer radius
  free_radius_km?: number;             // Inner ring: ₹0 extra travel from base pin
  max_radius_km?: number;              // Outer ring: max coverage (extended paid travel)
  travel_rate_per_km?: number;         // Round-trip ₹/km beyond free ring (default ₹10)
  base_coordinates?: { lat: number; lng: number };
  base_address_text?: string;
  base_pincode?: string;
  polygon_coordinates?: { lat: number; lng: number }[];
  coverage_type?: "pincodes" | "radius" | "polygon" | "hybrid";
}

export interface Salesperson {
  id?: string;
  name: string;
  mobile_number: string;
  email?: string | null;
  firebase_uid?: string;                 // Set after first OTP / Google login
  is_active: boolean;
  // Salespersons are ALWAYS in-house company staff
  ownership_type?: "in_house";
  daily_capacity?: number;
  availability_status?: "available" | "busy" | "on_leave";
  working_hours?: FieldWorkingHours;
  // Geographic coverage
  assigned_zone_ids?: string[];          // Optional reusable zone presets
  assigned_pincodes?: string[];          // Legacy direct pincode overrides
  assigned_cities?: string[];
  assigned_states?: string[];
  territory?: FieldTerritoryConfig;
  max_discount_approval_percent?: number;  // Admin-configured: max discount % this salesperson can approve
  
  // Commission settings (similar to Promoter)
  use_global_commission?: boolean;
  commission_slabs?: CommissionSlab[];
  discount_type?: "flat" | "percent";
  discount_value?: number;
  total_won_leads?: number;
  total_ex_tax_business?: number;

  created_at?: unknown;
  updated_at?: unknown;
}

// ── New Entities (Hub & Spoke / Geo-Pricing) ──────────────────────────────────

export interface Hub {
  id?: string;
  name: string;                          // e.g., "Jaipur North Hub"
  manager_name: string;
  mobile_number: string;                 // OTP login
  email?: string;
  firebase_uid?: string;
  is_active: boolean;

  // Inventory & Coverage
  pincode_coverage: string[];            // Which pincodes this hub serves for hardware
  location?: Address;
  stock_capacity?: number;
  inventory_value?: number;

  created_at?: unknown;
  updated_at?: unknown;
}

export interface InstallerApplication {
  id?: string;
  name: string;
  mobile_number: string;
  company_name?: string;
  primary_pincode: string;
  years_experience: number;
  gstin?: string;
  status: "pending" | "reviewed" | "approved" | "rejected";
  created_at: unknown;
  updated_at?: unknown;
}

export interface Installer {
  id?: string;
  name: string;
  mobile_number: string;                 // OTP login
  email?: string;
  firebase_uid?: string;
  kyc_status: "pending" | "verified" | "suspended";
  is_active: boolean;
  is_trusted_payment_collector?: boolean;

  // 3-Tier Service Team Taxonomy & Shift Governance
  team_type?: InstallerTeamType;         // "owned" | "alliance" (dealer tie-up) | "freelancer"
  alliance_partner_name?: string;        // Dealer / tie-up firm name when team_type === "alliance"
  team_size?: number;                    // Number of concurrent technicians in crew (default 1)
  daily_capacity?: number | null;        // OPTIONAL hard job cap; when unset, dynamic effort (scope + distance + crew) governs
  acceptance_sla_minutes?: number;       // Minutes to accept assigned job before high-priority escalation (default 30)
  availability_status?: "available" | "busy" | "on_leave";
  working_hours?: FieldWorkingHours;
  assigned_zone_ids?: string[];          // Optional reusable zone presets

  // SLA & Dispatch Routing
  serviceable_pincodes?: string[];        // Standard coverage
  serviceable_geohashes?: string[];      // For proximity fallback
  territory?: FieldTerritoryConfig;
  skills: string[];                      // e.g., ['ip_camera', 'analog']
  
  // Performance & Financials
  sla_score: number;                     // 0-100 rating for dispatch priority
  avg_rating: number;
  jobs_completed: number;
  sla_breaches: number;
  wallet_balance: number;                // Cash-in-hand collected via COD. If negative, they owe the platform.
  
  // Bank Details
  bank_account?: string;
  bank_ifsc?: string;
  bank_account_verified?: boolean;
  bank_verified_name?: string;
  
  bank_details?: {
    account_number: string;
    ifsc_code: string;
    account_holder_name: string;
    pan_number: string;
  };
  razorpay_fund_account_id?: string;
  entity_type?: "individual" | "firm";
  company_name?: string;
  pan_number?: string;
  gst_number?: string;
  years_experience?: number;
  city?: string;
  alternate_phone?: string;
  aadhaar_number?: string;

  created_at?: unknown;
  updated_at?: unknown;
}

export interface LedgerTransaction {
  id?: string;
  user_id: string;                       // Installer ID or Hub ID
  user_type: "installer" | "hub";
  amount: number;
  type: "cash_collected" | "payout" | "penalty" | "deposit";
  description: string;
  job_id?: string;
  created_at: unknown;
}

// Deterministic Geo-Pricing Rules
export interface GeoPricingRule {
  id?: string;
  level: "pincode" | "city" | "state" | "coverage_area" | "surge";
  target_value: string;                  // e.g., "302001", "Jaipur", "Rajasthan", "Jaipur Metro", "diwali2026"
  priority: number;                      // 1 = highest priority (Surge), 2 = Pincode...
  
  // Overrides
  labor_multiplier?: number;             // e.g., 1.2 (+20% labor)
  margin_override?: number;              // Fixed margin lock (skips global)
  flat_travel_fee?: number;              // Add Rs 500
  site_visit_mode?: "free_above_min" | "always_free" | "always_paid" | "out_of_coverage_review";
  min_amount_for_free_survey?: number;   // Default ₹15,000
  paid_service_visit_charge?: number;    // Default ₹500
  
  is_active: boolean;
  valid_until?: unknown;                 // For temporary surge/promos
  created_at?: unknown;
  updated_at?: unknown;
  updated_by?: string;
}

export interface HardwareLedger {
  id?: string;
  serial_number: string;
  sku_id: string;
  product_name: string;
  current_holder_id: string;             // hub_id or installer_id or customer_id
  holder_type: "hub" | "installer" | "customer";
  status: "in_hub" | "with_installer" | "installed" | "rma_defective";
  job_id?: string;
  updated_at: unknown;
}

export interface PayoutRequest {
  id?: string;
  user_id: string;
  user_type: "installer" | "promoter";
  user_name: string;
  gross_amount: number;
  tds_percent: number;
  tds_amount: number;
  net_amount: number;
  status: "pending" | "processing" | "success" | "failed";
  razorpay_transfer_id?: string;
  utr_number?: string;
  created_at: unknown;
  updated_at?: unknown;
}

export type VendorCategory = "cctv_camera" | "recorder" | "storage" | "connector" | "cable" | "power_device" | "display" | "camera_mount" | "rack" | "network" | "hdmi_cable" | "accessories" | "others" | "unidentified";

export interface VendorOffer {
  vendor_id: string;
  vendor_name: string;
  vendor_pid: string;
  vendor_url?: string;
  base_cost: number;
  unit_price: number;
  in_stock: boolean;
  last_synced_at: string;
  source_mode?: "retail_public" | "dealer_b2b";
}

export interface Vendor {
  id?: string;
  name: string;
  prefix: string; // Used for PO numbering or SKUs
  website_domain?: string;
  extractor_preset?: "megajaipur" | "generic_auto";
  price_source_mode?: "retail_public" | "dealer_b2b";
  source_gst_mode?: "pre_gst" | "gst_paid";
  source_price_role?: "customer_selling" | "purchase_cost";
  contact_person?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  address?: Address;
  status: "active" | "inactive";
  credit_limit?: number;
  payment_terms?: "advance" | "net_15" | "net_30" | "on_delivery";
  created_at?: unknown;
  updated_at?: unknown;
}

export interface PurchaseOrderItem {
  product_id: string;
  sku: string;
  name: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  received_quantity: number;
  serial_numbers?: string[]; // Logged during receiving
}

export type PODeliveryMode = "direct_to_customer" | "installer_pickup" | "hub_delivery";

export interface PurchaseOrder {
  id?: string;
  po_number: string; // e.g. PO-VEND-1001
  vendor_id: string;
  vendor_name: string;
  job_id?: string; // If this PO is tied directly to a customer job (JIT Drop-shipping)
  quote_id?: string;
  hub_id: string;
  
  delivery_mode: PODeliveryMode;
  shipping_address?: Address; // Customer address, Hub address, or null if installer pickup
  assigned_installer_id?: string; // Who is picking it up
  
  status: "draft" | "issued" | "accepted" | "ready_for_pickup" | "shipped" | "partially_received" | "completed" | "cancelled";
  
  items: PurchaseOrderItem[];
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  
  notes?: string;
  issued_at?: unknown;
  expected_delivery_date?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  created_by?: string;
}

export interface StagedProduct {
  id?: string;
  raw_title: string;
  vendor_product_id: string;
  vendor_product_url?: string;
  category: VendorCategory;
  base_cost: number;
  technologies: string[];
  image_url: string;
  brand?: string;
  resolution_mp?: number | null;
  channels?: number | null;
  vendor_id?: string;
  vendor_name?: string;
  model_code?: string;
  suggested_product_id?: string;
  suggested_product_name?: string;
  suggested_product_sku?: string;
  suggested_match_reason?: string;
  internal_sku?: string;
  sku?: string;
  markup_override?: number;
  is_quotation_eligible?: boolean;
  is_configurator_visible?: boolean;
  [key: string]: any; // Allow dynamic fields from DB
  in_stock?: boolean;
  _raw_specs?: string;
  ai_confidence_score?: number;
  ai_reasoning?: string;
  rack_u_height?: number | null;
  cable_length_m?: number | null;
  pack_size?: number | null;
  power_voltage_v?: number | null;
  power_amperage_a?: number | null;
  power_wattage_w?: number | null;
  poe?: boolean | null;
  storage_type?: string | null;
  storage_capacity_tb?: number | null;
  network_ports?: number | null;
  network_speed?: string | null;
  _ai_confidence?: number | null;
  _ai_reasoning?: string | null;
}

// ============================================================
// Sprint 1 Architecture Types (Code-freeze shim)
// ============================================================
export interface CCTVRequirement { [key: string]: any; }
export interface CCTVConfiguration { [key: string]: any; }
export interface ResolvedSystem { [key: string]: any; }
export interface BuilderSelection { [key: string]: any; }
export interface QuoteDelivery { [key: string]: any; }
export interface QuoteSnapshot { [key: string]: any; }



// ============================================================
// Phase 3: Financial Contracts & Change Orders
// ============================================================

export interface InvoiceItemSnapshot {
  product_id: string;
  display_name: string;
  qty: number;
  unit_price: number;
  line_total: number;
  base_cost_at_quote: number;
  stock_status_at_quote?: string;
  brand?: string;
}

export interface ChangeOrder {
  id: string;
  base_invoice_id: string;
  base_job_id: string;
  supplementary_quote_id: string;

  reason: "extra_material" | "extra_labor" | "site_change" | "customer_request";
  items: InvoiceItemSnapshot[];

  subtotal: number;
  gst_amount: number;
  total_payable: number;

  status: "draft" | "pending_customer_approval" | "approved" | "rejected" | "paid" | "cancelled";

  created_by: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  quote_id: string;
  base_invoice_id?: string;

  customer_mobile: string;
  customer_name?: string;
  company_name?: string;
  gstin?: string;
  billing_details?: BillingDetails;
  items: InvoiceItemSnapshot[];

  subtotal: number;
  gst_amount: number;
  total_payable: number;

  amount_paid: number;
  amount_due: number;
  payment_status: "unpaid" | "partial" | "paid";
  payment_references: string[];

  is_supplementary: boolean;
  change_order_id?: string;

  created_at: string;
}

// ============================================================
// Phase 3: Inventory & Stock Ledger
// ============================================================

export interface InventoryItem {
  id: string; // product_id
  total_stock: number;
  reserved_stock: number;
  available_stock: number; // total_stock - reserved_stock
  last_updated: string;
}

export interface InventoryLedgerEntry {
  id: string;
  product_id: string;
  qty: number; // Positive for addition/returns, negative for consumption
  type: "purchase" | "consumption" | "reservation" | "reversal" | "adjustment";
  reference_entity_id: string; // Job ID, Invoice ID, or ChangeOrder ID
  reference_entity_type: "job" | "invoice" | "change_order" | "manual";
  notes?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: "quote" | "invoice" | "change_order" | "job" | "inventory";
  entity_id: string;
  action: "created" | "updated" | "payment_success" | "payment_failed" | "inventory_deducted";
  actor: "system" | "webhook" | "admin" | "installer";
  details: Record<string, any>;
  created_at: string;
}

export interface PaymentTransaction {
  id: string;
  transaction_id: string;
  order_id: string;
  reference_entity_id: string; // Invoice ID or Change Order ID
  reference_entity_type: "invoice" | "change_order";
  amount: number;
  status: "SUCCESS" | "FAILED";
  gateway_response: Record<string, any>;
  created_at: string;
}


// ============================================================
// Phase 4A: CRM & Follow-up Queue
// ============================================================

export type LeadPriority = "HOT" | "WARM" | "NURTURE" | "COLD";
export type FollowUpStatus = "pending" | "sending" | "sent" | "failed" | "retry_pending" | "needs_manual_followup" | "cancelled";

export interface FollowUpTask {
  id: string; // Idempotent key (e.g., LEAD_ID-INITIAL_FOLLOWUP)
  lead_id: string;
  quote_id?: string;
  priority: LeadPriority;
  campaign_type: string;
  channel: "whatsapp" | "sms" | "email" | "call";
  
  due_at: string;
  attempt_count: number;
  max_attempts: number;
  
  status: FollowUpStatus;
  last_outcome?: string;
  assigned_to?: string;
  
  created_at: string;
  updated_at: string;
}
export interface OfflinePaymentVerification {
  id: string;
  lead_id: string;
  quote_id: string;
  installer_id: string;
  installer_name: string;
  amount: number;
  method: "cash" | "upi";
  utr_number?: string;
  status: "pending" | "approved" | "rejected";
  created_at: any;
  resolved_at?: any;
  resolved_by?: string;
  admin_notes?: string;
}
export * from "./whatsapp";


export interface MarginSlab {
  max_meters: number;
  margin_modifier: number;
}



// ── Beat Planning & Inactivity Tracking ─────────────────────────────────────
export interface BeatStop {
  id: string;
  entity_type: "lead" | "b2b_partner";
  title: string;
  subtitle?: string;
  business_name?: string;
  mobile_number?: string;
  address?: {
    street?: string;
    locality?: string;
    city?: string;
    pincode?: string;
    full_address?: string;
  };
  coordinates?: { lat: number; lng: number } | null;
  scheduled_date: string; // YYYY-MM-DD
  time_slot: "morning" | "afternoon" | "evening" | string;
  route_order: number;
  status: "scheduled" | "visited" | "rescheduled" | "cancelled" | "pending" | "active" | string;
  urgency?: string | null;
  priority?: string | null;
  total_value?: number;
  last_visited_at?: string | null;
  last_called_at?: string | null;
  last_whatsapp_at?: string | null;
  last_contacted_at?: string | null;
  days_since_last_visit?: number | null;
  days_since_last_contact?: number | null;
  health_status: "active" | "due" | "overdue" | "never";
  checkin_notes?: string | null;
  checkin_at?: string | null;
}

export interface TouchpointLogInput {
  entity_type: "lead" | "promoter";
  entity_id: string;
  touchpoint_type: "whatsapp" | "call" | "visit_checkin";
  notes?: string;
  coordinates?: { lat: number; lng: number };
}


// ============================================================
// Vendor Automated CCTV Ingestion & Sync Governance Types
// ============================================================

export interface VendorSyncSettings {
  enabled: boolean;
  frequency: "daily" | "weekly" | "manual";
  schedule_time: string; // e.g. "03:00" IST
  schedule_day_of_week?: number; // 0 = Sunday
  drift_threshold_percent: number; // default: 5%
  auto_apply_safe_updates: boolean; // default: true for <=5%
  auto_deactivate_missing_zero_stock?: boolean; // default: true (only when stock <= 0)
  missing_review_only?: boolean; // default: true — flag missing SKUs for review instead of silently deactivating
  history_retention_days?: number; // 30, 60, or 90 days (default: 60) for Firestore TTL
  price_source_mode?: "retail_public" | "dealer_b2b"; // Public customer vs logged-in dealer
  source_gst_mode?: "pre_gst" | "gst_paid"; // Whether vendor feed price is Ex-GST or 18% GST-Paid
  source_price_role?: "customer_selling" | "purchase_cost"; // Whether vendor feed price is Customer Selling or Our Cost
  dismissed_vendor_pids: string[]; // List of dismissed PIDs (Never show again)
  dismissed_product_titles: string[]; // List of dismissed titles
  last_run_at?: string;
  last_run_schedule_key?: string;
  last_run_status?: "success" | "warning" | "error";
  last_run_summary?: {
    total_scraped: number;
    updated: number;
    unchanged: number;
    recommended: number;
    rejected_clutter: number;
  };
  notification_email?: string;
  notify_on_high_drift?: boolean;
}

export interface VendorSyncRunRecord {
  id?: string;
  started_at: string;
  completed_at: string;
  expireAt?: Date | any; // Firestore TTL auto-prune timestamp
  duration_ms: number;
  status: "success" | "warning" | "error";
  trigger_type: "cron_daily" | "cron_weekly" | "admin_manual" | "batch_cli";
  feed_source?: "live_browser" | "static_snapshot";
  is_stale_snapshot?: boolean;
  price_source_mode?: "retail_public" | "dealer_b2b";
  source_gst_mode?: "pre_gst" | "gst_paid";
  source_price_role?: "customer_selling" | "purchase_cost";
  summary: {
    total_evaluated: number;
    cctv_eligible: number;
    exact_matches: number;
    safe_updates: number;
    high_drift_alerts: number;
    stock_changes: number;
    new_recommendations: number;
    dismissed_skipped: number;
    locked_skipped?: number;
    deactivated_zero_stock?: number;
    kept_active_in_stock?: number;
    rejected_clutter: number;
  };
  updated_items: {
    id: string;
    pid: string;
    title: string;
    old_price: number;
    new_price: number;
    old_gst_paid?: number;
    new_gst_paid?: number;
    old_base_cost?: number;
    old_base_cost_gst_paid?: number;
    new_base_cost?: number;
    new_base_cost_gst_paid?: number;
    drift_percent: number;
    signed_drift_percent?: number;
    drift_status: string;
    auto_applied?: boolean;
    taxable_base: number;
    total_gst: number;
  }[];
  unchanged_items: {
    id: string;
    pid: string;
    title: string;
    unit_price: number;
  }[];
  recommended_items: {
    pid: string;
    title: string;
    category: string;
    price: number;
    dealer_base_cost?: number;
    dealer_gst_paid?: number;
    retail_pre_gst?: number;
    retail_gst_paid?: number;
    in_stock: boolean;
  }[];
  deactivated_items?: {
    id: string;
    pid: string;
    title: string;
    stock: number;
  }[];
  in_stock_delisted_items?: {
    id: string;
    pid: string;
    title: string;
    stock: number;
  }[];
}
