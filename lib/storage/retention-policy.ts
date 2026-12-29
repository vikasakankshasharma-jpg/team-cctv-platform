/**
 * Single Source of Truth: Storage Retention, Lifecycle Tiers & Multi-Role Ownership Registry
 *
 * Designed for Strict ₹0 Mode on Firebase/Firestore while maintaining full statutory
 * compliance (Indian GST Act Sec. 36: 72 months / Income Tax Act Sec. 44AA / 8-year vault)
 * and supporting any current or future platform role without schema redesign.
 */

export type StorageTier =
  | "hot_live"        // Active work items: open leads, pending jobs, active chats (never TTL'd)
  | "warm_paginated"  // Operational history: closed jobs, resolved tickets (cursor-paginated)
  | "statutory_8yr"   // Immutable legal/tax/warranty vault (NEVER TTL'd, NEVER hard-deleted)
  | "auto_ttl";       // Ephemeral locks, OTPs, raw step events, cron logs (native Firestore TTL)

export type PlatformRole =
  | "customer"
  | "installer"
  | "promoter"
  | "salesperson"
  | "logistics"
  | "delivery_agent"
  | "dispatch"
  | "accountant"
  | "external_ca"
  | "support"
  | "inventory_admin"
  | "sales_manager"
  | "finance_staff"
  | "admin"
  | "super_admin"
  | "special_staff"
  | "system"
  | (string & {}); // Extensible for any future custom role without breaking types

export interface CollectionRetentionPolicy {
  collection: string;
  tier: StorageTier;
  ttlDays?: number;
  ttlField?: "expires_at";
  owners: PlatformRole[];
  notes: string;
  deprecated?: boolean;
}

export const COLLECTION_RETENTION_POLICIES: readonly CollectionRetentionPolicy[] = [
  // ── TIER: STATUTORY 8-YEAR VAULT (NEVER TTL, NEVER HARD-DELETE) ──
  { collection: "invoices", tier: "statutory_8yr", owners: ["accountant", "external_ca", "finance_staff", "admin", "customer"], notes: "GST Tax Invoices & Advance Receipts (8-year immutable vault)" },
  { collection: "credit_notes", tier: "statutory_8yr", owners: ["accountant", "external_ca", "finance_staff", "admin"], notes: "CGST Section 34 Refund Credit Notes" },
  { collection: "payment_history", tier: "statutory_8yr", owners: ["accountant", "external_ca", "finance_staff", "admin"], notes: "Append-only idempotent payment & refund ledger (incl. Razorpay MDR)" },
  { collection: "transactions", tier: "statutory_8yr", owners: ["accountant", "external_ca", "finance_staff"], notes: "Manual/gateway transaction records" },
  { collection: "commission_records", tier: "statutory_8yr", owners: ["promoter", "salesperson", "accountant", "admin"], notes: "Canonical commission & Sec 194H TDS ledger" },
  { collection: "payout_requests", tier: "statutory_8yr", owners: ["promoter", "installer", "salesperson", "accountant", "admin"], notes: "Partner/contractor payout & Sec 194C/194H TDS history" },
  { collection: "pending_cash_settlements", tier: "statutory_8yr", owners: ["installer", "accountant", "admin"], notes: "Cash collection approvals & settlement trail" },
  { collection: "offline_verifications", tier: "statutory_8yr", owners: ["accountant", "finance_staff", "admin"], notes: "Bank/UPI transfer verification evidence" },
  { collection: "purchase_orders", tier: "statutory_8yr", owners: ["inventory_admin", "accountant", "admin"], notes: "Vendor PO & procurement ledger" },
  { collection: "stock_ledger", tier: "statutory_8yr", owners: ["inventory_admin", "accountant", "admin"], notes: "Immutable SKU stock movement ledger" },
  { collection: "serial_assets", tier: "statutory_8yr", owners: ["installer", "support", "inventory_admin", "customer"], notes: "Hardware serial tracking & warranty proof" },
  { collection: "warranties", tier: "statutory_8yr", owners: ["customer", "support", "admin"], notes: "Active & historical hardware warranty records" },
  { collection: "amc_contracts", tier: "statutory_8yr", owners: ["customer", "support", "installer", "admin"], notes: "Annual Maintenance Contracts & visit entitlements" },
  { collection: "amc_subscriptions", tier: "statutory_8yr", owners: ["customer", "support", "accountant", "admin"], notes: "Paid/promo AMC subscription records" },
  { collection: "price_change_log", tier: "statutory_8yr", owners: ["inventory_admin", "admin", "super_admin"], notes: "Catalog price & lock-in impact audit history" },

  // ── TIER: HOT LIVE (OPEN WORK ITEMS) ──
  { collection: "leads", tier: "hot_live", owners: ["salesperson", "sales_manager", "admin", "promoter", "customer"], notes: "Primary customer journey identity & status record" },
  { collection: "industrial_leads", tier: "hot_live", owners: ["salesperson", "sales_manager", "admin", "special_staff"], notes: "B2B/16+ camera & storage-overflow industrial inquiries" },
  { collection: "quotes", tier: "hot_live", owners: ["customer", "salesperson", "admin", "accountant"], notes: "Immutable v1 snapshots + revisions; paid/booked quotes legally retained 8 yrs" },
  { collection: "jobs", tier: "hot_live", owners: ["dispatch", "installer", "logistics", "delivery_agent", "admin"], notes: "Installation & dispatch jobs (split open vs closed queries)" },
  { collection: "site_visit_bookings", tier: "hot_live", owners: ["dispatch", "installer", "salesperson", "customer"], notes: "Canonical scheduled site visit bookings" },
  { collection: "support_tickets", tier: "hot_live", owners: ["support", "installer", "customer", "admin"], notes: "Canonical customer support & warranty tickets" },
  { collection: "whatsapp_sessions", tier: "hot_live", owners: ["salesperson", "support", "admin"], notes: "Active 11-language WhatsApp omnichannel conversation state" },
  { collection: "customers", tier: "hot_live", owners: ["customer", "salesperson", "support", "admin"], notes: "Customer identity directory" },
  { collection: "followup_tasks", tier: "hot_live", owners: ["salesperson", "sales_manager", "admin"], notes: "CRM follow-up queue (keep pending hot; archive sent >60d)" },
  { collection: "products", tier: "hot_live", owners: ["inventory_admin", "admin"], notes: "Active sovereign product catalog" },
  { collection: "inventory", tier: "hot_live", owners: ["inventory_admin", "dispatch", "admin"], notes: "Current warehouse stock counts" },
  { collection: "hubs", tier: "hot_live", owners: ["dispatch", "logistics", "admin"], notes: "Active service hubs & PIN coverage" },
  { collection: "service_areas", tier: "hot_live", owners: ["dispatch", "admin"], notes: "Active service territories" },
  { collection: "installers", tier: "hot_live", owners: ["dispatch", "installer", "admin"], notes: "Field technician roster & coverage rings" },
  { collection: "delivery_agents", tier: "hot_live", owners: ["logistics", "dispatch", "admin"], notes: "3rd-party/in-house delivery agents" },
  { collection: "promoters", tier: "hot_live", owners: ["promoter", "sales_manager", "admin"], notes: "Referral partners & commission slabs" },
  { collection: "salespeople", tier: "hot_live", owners: ["sales_manager", "admin"], notes: "Internal sales team & margin ceilings" },
  { collection: "admins", tier: "hot_live", owners: ["super_admin", "admin"], notes: "Staff & special-staff role permission directory" },
  { collection: "settings", tier: "hot_live", owners: ["super_admin", "admin"], notes: "Global platform & pricing configuration" },

  // ── TIER: WARM PAGINATED (HISTORICAL OPERATIONAL LOGS) ──
  { collection: "audit_logs", tier: "warm_paginated", owners: ["super_admin", "admin", "accountant", "external_ca"], notes: "Unified multi-role action history (statutory items preserved 8 yrs)" },
  { collection: "quoteDeliveries", tier: "warm_paginated", owners: ["salesperson", "admin"], notes: "Quote PDF/WhatsApp dispatch history" },
  { collection: "staged_products", tier: "warm_paginated", owners: ["inventory_admin", "admin"], notes: "Vendor import review queue (prune approved/rejected >30d)" },
  { collection: "channel_transitions", tier: "warm_paginated", owners: ["salesperson", "admin"], notes: "Canonical Web ↔ WhatsApp handoff events" },
  { collection: "vendor_sync_runs", tier: "warm_paginated", owners: ["inventory_admin", "admin"], notes: "Manual browser companion sync history" },
  { collection: "system_alerts", tier: "warm_paginated", owners: ["admin", "super_admin"], notes: "Operational & budget alerts" },
  { collection: "demand_impressions", tier: "warm_paginated", owners: ["admin"], notes: "Aggregated regional demand signals" },
  { collection: "city_impressions", tier: "warm_paginated", owners: ["admin"], notes: "City landing page traffic signals" },

  // ── TIER: AUTO-TTL (EPHEMERAL — NATIVE FIRESTORE TTL AT ₹0 EXTRA) ──
  { collection: "whatsapp_dedupe_locks", tier: "auto_ttl", ttlDays: 1, ttlField: "expires_at", owners: ["system"], notes: "Short-lived webhook replay locks" },
  { collection: "otp_verifications", tier: "auto_ttl", ttlDays: 1, ttlField: "expires_at", owners: ["system"], notes: "Ephemeral OTP verification tokens" },
  { collection: "automation_run_logs", tier: "auto_ttl", ttlDays: 30, ttlField: "expires_at", owners: ["system", "admin"], notes: "Routine cron execution logs" },
  { collection: "quote_sessions", tier: "auto_ttl", ttlDays: 30, ttlField: "expires_at", owners: ["system"], notes: "Abandoned wizard session drafts" },
  { collection: "quote_events", tier: "auto_ttl", ttlDays: 90, ttlField: "expires_at", owners: ["system", "admin"], notes: "Raw click/step telemetry (aggregate before expiry)" },
  { collection: "user_sessions", tier: "auto_ttl", ttlDays: 30, ttlField: "expires_at", owners: ["system"], notes: "Browser/PWA session tokens" },

  // ── DEPRECATED / LEGACY SPLIT COLLECTIONS (READ-ONLY — CONSOLIDATE GRADUALLY) ──
  { collection: "commissions", tier: "statutory_8yr", owners: ["accountant", "admin"], deprecated: true, notes: "Legacy split; canonical ledger is commission_records" },
  { collection: "site_surveys", tier: "warm_paginated", owners: ["dispatch", "installer"], deprecated: true, notes: "Legacy split; canonical collection is site_visit_bookings" },
  { collection: "service_tickets", tier: "warm_paginated", owners: ["support", "customer"], deprecated: true, notes: "Legacy split; canonical collection is support_tickets" },
  { collection: "journey_handoffs", tier: "warm_paginated", owners: ["salesperson", "admin"], deprecated: true, notes: "Legacy split; canonical collection is channel_transitions" },
  { collection: "pincode_cache", tier: "warm_paginated", owners: ["system"], deprecated: true, notes: "Superseded by zero-cost in-memory 403/403 India Post divisions + centroids.json" },
] as const;

export const PROTECTED_STATUTORY_COLLECTIONS: ReadonlySet<string> = new Set(
  COLLECTION_RETENTION_POLICIES.filter((p) => p.tier === "statutory_8yr").map((p) => p.collection)
);

export const AUTO_TTL_COLLECTIONS: readonly CollectionRetentionPolicy[] =
  COLLECTION_RETENTION_POLICIES.filter((p) => p.tier === "auto_ttl");

/**
 * Returns a Date `days` in the future for stamping `expires_at` on ephemeral documents.
 * Pass to Firestore Timestamp.fromDate(...) or directly (Firebase Admin serializes Date as Timestamp).
 */
export function buildExpiresAtDate(days: number, nowMs = Date.now()): Date {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  return new Date(nowMs + safeDays * 86_400_000);
}

/**
 * Checks whether a collection is allowed to carry a native Firestore TTL policy.
 * Always rejects statutory 8-year legal/tax/warranty collections.
 */
export function isTtlAllowed(collection: string): boolean {
  return !PROTECTED_STATUTORY_COLLECTIONS.has(collection);
}
