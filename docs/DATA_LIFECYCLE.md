# Data Lifecycle & Firestore Entities

## All Discovered Collections

- `addon_rules`
- `addons`
- `admins`
- `ai_brain`
- `amc_contracts`
- `amc_plans`
- `analytics_rejections`
- `app_config`
- `audit_logs`
- `catalog`
- `change_orders`
- `city_impressions`
- `commission_records`
- `comparison_card_layouts`
- `coverage_zones`
- `customer_warranty_items`
- `customers`
- `data_migration_review`
- `deals`
- `demand_impressions`
- `feature_tags`
- `followup_campaigns`
- `followup_tasks`
- `franchise_dealers`
- `geo_pricing_rules`
- `hubs`
- `industrial_leads`
- `installer_applications`
- `installers`
- `interest_leads`
- `inventory`
- `inventory_exceptions`
- `inventory_ledger`
- `invoices`
- `jobs`
- `leads`
- `ledger_transactions`
- `otp_verifications`
- `otps`
- `payment_transactions`
- `payout_requests`
- `price_change_log`
- `price_match_requests` (subcollection of `leads`)
- `pricing_audit_logs`
- `product_groups`
- `products`
- `profitability_snapshots`
- `promoters`
- `purchase_orders`
- `quoteDeliveries`
- `quote_events`
- `quote_sessions`
- `quotes`
- `rate_limits`
- `receipts`
- `recommendation_rules`
- `rma_tickets`
- `salespeople`
- `salespersons`
- `serial_assets`
- `service_areas`
- `service_tickets`
- `settings`
- `site_visit_bookings`
- `specification_knowledge`
- `staged_products`
- `staged_vendor_products`
- `stock_ledger`
- `temp_otps`
- `transactions`
- `vendor_categories`
- `vendor_sync_runs`
- `vendors`
- `warranty_certificates`
- `wizard_steps`

## Core Object Lifecycles

### 1. Lead / Customer Requirement
- **Creation**: Generated via `/wizard`, `/pro-builder`, or `/onboarding`.
- **States**: `NEW` -> `QUOTE_SENT` -> `NEGOTIATING` -> `WON` / `LOST`.
- **Collection**: `leads`, `requirements`

### 2. Quote & Invoicing Modalities
- **Creation**: Server-generated in `lib/pricing-engine.ts`.
- **States**: `DRAFT` -> `PENDING_CUSTOMER_APPROVAL` -> `BOOKED` (Advance Paid) / `PAID` (Smart Pay Full Discount).
- **Smart Pay (100% Upfront)**: Generates full **TAX INVOICE** (`INV-xxxx`) with `PAID` watermark, `amount_due = 0`, and 2% discount itemization.
- **Milestone (₹500 Booking)**: Generates **Advance Receipt** with remaining balance due at delivery (90%) and install (10%).
- **Immutability**: Once settled, original tax invoices cannot be overwritten; revisions spawn `v2/v3` quotes, and on-site extra work spawns Supplementary Invoices.

### 3. Payment & Field Collection Modalities
- **Creation**: Created via Razorpay webhook or Fallback Verification API.
- **On-Screen Dynamic UPI QR**: Instant dynamic QR rendered on technician smartphone screens (`DynamicOnScreenQRCodeModal`). Polled every 2.5s with instant 3s verification and audio confirmation chime.
- **Cash Authority Gate**: Gated by `cash_collection_approved: boolean` on lead/quote. Technicians submit `/api/installer/cash-approval/request`; Admins approve via `/api/admin/leads/[leadId]/approve-cash`.
- **States**: `PENDING` -> `ADVANCE_PAID` -> `DELIVERY_PAID` -> `PAID` -> `FAILED` / `REFUNDED`.

### 4. Job / Installation & On-Site Change Orders
- **Creation**: Triggered when Quote transitions to `BOOKED` or `PAID`.
- **States**: `UNASSIGNED` -> `ASSIGNED` -> `IN_PROGRESS` -> `COMPLETED` -> `VERIFIED`.
- **Change Orders (`change_orders` collection)**:
  - Triggered by installer via `InstallerChangeOrderModal` for on-site extra cabling, conduit, junction boxes, or labor.
  - States: `pending_customer_approval` -> `approved` -> `paid`.
  - Spawns an official **Supplementary Tax Invoice** (`INV-xxxx-S1`) preserving base invoice GST compliance.

### 5. Invoice & Supplementary Tax Invoices
- **Creation**: Base invoices generated on quote acceptance (`/api/invoice/generate`); supplementary invoices generated on change order creation (`/api/invoice/change-order`).
- **Types**: Base Tax Invoice (`INV-yyyy-xxxxx`), Advance Receipt (`REC-yyyy-xxxxx`), Supplementary Tax Invoice (`INV-yyyy-xxxxx-S1`).
- **States**: `DRAFT` -> `ISSUED` -> `PAID`.

### 6. Competitor Price Match Requests (`leads/{leadId}/price_match_requests`)
- **Creation**: Triggered when a customer submits a competitor quote from an on-card package anchor via `/api/leads/[id]/price-match`.
- **Payload**: Anchored package title & price, competitor quoted price, competitor file URL, notes, and submitter name/phone.
- **States**: `pending` -> `reviewed` -> `countered` / `declined`.
- **Self-Healing Hook**: Upon submission, triggers `getOrCreateLeadQuote()` to ensure `quotes/{leadId}` is populated with an authoritative 8-item BOM.
- **Admin Counter-Offer**: Recorded with admin email, timestamp, chosen strategy (`match`, `beat_500`, `custom`), and counter amount.

### 7. Deal Profitability Context & Services Accounting (`lib/profit-context.ts`, `lib/quotation-profit.ts`)
- **Context Hydration (`fetchSingleQuoteProfitContext`):** Joins `commission_records`, `commissions`, `promoters`, `salespersons`, `amc_subscriptions`, `amc_contracts`, `payment_history`, and `settings` for `/api/crm/quotes/[quoteId]` and `/api/analytics/profitability`.
- **Services Bucket:** Aggregates installation labor (`base_cost_at_quote`), `travel_fee` payout reserve, Paid AMC contracts & Free Promo AMC PM visit obligations (deduplicated against checkout add-ons), and Referral/Salesperson commission deductions.
- **True Net Pocket Profit (`overheads`):** Deducts Payment Gateway MDR (actual `payment_history.razorpay_fee`, ₹0 on cash/direct transfers, or configured `payment_gateway_fee_percent`), 1st-year warranty visit reserve, job consumables/logistics, and installer bonuses from Gross Profit without modifying customer tax invoices.

### 8. Vendor Ingestion & Price Drift Lifecycle (`vendor_sync_runs`, `staged_products`)
- **Sync Trigger**: Automated schedule (Vercel Cron / GitHub Actions via `/api/cron/vendor-cctv-sync`) or Admin on-demand click via `/admin/vendor-import`.
- **Sync Runs (`vendor_sync_runs` collection)**:
  - Appended on every execution with configurable `history_retention_days` (`30`/`60`/`90` days) and Firestore TTL (`expireAt`), storing delta-only changes (`unchanged_items: []` to avoid document bloat).
  - Fields: `started_at`, `completed_at`, `duration_ms`, `status`, `trigger_type`, `price_source_mode`, `source_gst_mode`, `source_price_role`, `summary`, `updated_items` (including `old_gst_paid`, `new_gst_paid`, `new_base_cost`, `new_base_cost_gst_paid`), `recommended_items` (including `dealer_base_cost`, `dealer_gst_paid`, `retail_pre_gst`, `retail_gst_paid`), `deactivated_items`, and `in_stock_delisted_items`.
- **Staging Products (`staged_products` collection)**:
  - Upserted deterministically by Vendor PID (`pid_<PID>`) with zero duplicates, holding `base_cost`, `unit_price`, `margin_percentage`, `vendor_product_url`, and CCTV specs for Admin review (with live inline Cost/Margin/Retail synchronization before approval).
- **Recommendation Dismissal Blacklist (`settings/vendor_sync`)**:
  - Contains `dismissed_vendor_pids: string[]`. When an admin clicks "Dismiss & Never Show", the vendor Product ID is blacklisted and permanently prevented from reappearing in future sync runs.
- **Production Catalog Mutation (`products` collection)**:
  - Only applied automatically for safe drift ($\le 5\%$) if `auto_apply_safe_updates: true` and `include_in_auto_sync !== false`, or upon explicit Admin approval in `/admin/vendor-import`. Mutates `unit_price`, `base_cost`, reverse-GST breakup fields, and `price_updated_at`.

### 9. Cloud Billing Budget Ledger & Regional Pincode Store (`settings/billing_budget`, `service_usage_monthly`)
- **Monthly Usage Counters (`service_usage_monthly/{YYYY-MM}`):** Atomically tracks per-factor counts and estimated INR spend across GCP Firestore reads/writes, Cloud Functions, MSG91 WhatsApp messages, Resend emails, and Maps requests via `recordServiceUsage()`.
- **Admin Configurable Budget Guard (`settings/billing_budget`):** Stores admin-editable monthly caps (default `₹1,000`), `80%` warning state, and hard auto-stop lock status (`auto_stopped`), enforced every 6 hours by `/api/cron/billing-guard` while keeping Customer Auth OTPs exempt.
- **Static Regional Pincode Dataset (`data/rj-dl-hr-pincodes.generated.json`):** Bundles `1,416` Rajasthan, Delhi, and Haryana pincodes in-memory via `lib/geo/regional-pincodes.ts` to eliminate paid external pincode lookups for core launch states.

