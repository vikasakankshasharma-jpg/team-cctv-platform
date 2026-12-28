# TEAM CCTV PLATFORM — CORE AGENT INSTRUCTIONS & ARCHITECTURE RULES

## 1. Core Quotation Architecture: Brand & Resolution Matrix (Permanent Ban on 3-Tiers)

**CRITICAL INVARIANT:** Never confuse or revert the quotation presentation strategy for this project.

1. **Permanently Banned Old Strategy:**
   - **NO** `"Plan 1: Value / Budget"`, `"Plan 2: Recommended / Pro"`, `"Plan 3: Premium / 4K"`.
   - **NO** arbitrary marketing tiers (`"Essential"`, `"Smart Plus"`, `"Pro Elite"`, `"Value"`, `"Pro"`, `"Premium"`, `"Elite"`).
   - Real customers do not think in canned buckets. Do not generate, propose, or document 3-tier packages.

2. **The Ground Truth: Brand & Resolution Variations (`DynamicVariantGenerator.tsx`):**
   - Quotation variations are generated and identified strictly by **Hardware Attributes**:
     `${Brand}_${Technology}_${Resolution}`
   - **Active Brands:** CP PLUS, HIKVISION, DAHUA, TRUEVIEW, PRAMA, HI-FOCUS, Budget Brand.
   - **Active Resolutions:** 2MP Full HD, 3MP Super HD, 4MP Quad HD, 5MP Ultra HD, 8MP 4K Ultra.
   - **Active Technologies:** Standard HD (Analog Copper), Digital IP (Network PoE), Smart Wi-Fi (Wireless), 4G SIM Cellular (Standalone), Hybrid Pro (HD + Wi-Fi).
   - **Storage Durations:** 7 Days, 15 Days, 30 Days, 45 Days, 60 Days (using WD Purple, Seagate SkyHawk, or Toshiba Surveillance drives).
   - **Technical Feature Badges:** Built-in Mic Audio, Color Night Vision, Weatherproof IP67, 360° PTZ, 4G SIM.

3. **Authentic Specification Naming Mandate:**
   Package titles must ALWAYS and EXCLUSIVELY be derived from real hardware attributes:
   `{cameraCount}-Camera {brand} {resolution} {technology} Package [({storageDetails})]`
   *Examples:*
   - `4-Camera CP Plus 2MP HD Package (1TB Storage)`
   - `4-Camera Hikvision 5MP IP Package (2TB Storage)`
   - `4-Camera Trueview 3MP Smart Color Package (1TB Storage)`
   - `4-Camera TP-Link WiFi HD Wireless Package (128GB MicroSD)`

## 2. Commercial Accounting Invariant: All Prices Are GST-Paid (18% Inclusive Standard)

- All base wholesale costs and customer retail selling prices are **GST-PAID (18% inclusive standard)**.
- Reverse Tax Calculation:
  $$\text{Taxable Base} = \frac{\text{Gross Selling Price}}{1.18}$$
  $$\text{18% GST} = \text{Gross Selling Price} - \text{Taxable Base}$$
- Guaranteed ₹0.00 mathematical reconciliation: $\text{Taxable Base} + \text{18% GST} = \text{Gross Total}$.
- No customer is surprised with hidden tax additions at checkout.

## 3. Offline Tools & Parity
- Offline Excel Workbooks ([`TEAM_CCTV_Offline_Quotation_Engine.xlsx`](file:///c:/Users/hp/Documents/TEAM%20Website/TEAM_CCTV_Offline_Quotation_Engine.xlsx) in root and [`secure-easy/TEAM_CCTV_Offline_Quotation_Engine.xlsx`](file:///c:/Users/hp/Documents/TEAM%20Website/secure-easy/TEAM_CCTV_Offline_Quotation_Engine.xlsx)) are 1:1 duplicates of the live website, driven by the Brand & Resolution dropdown in Cell `D25` and Brand variation cards in Columns F, G, H.

## 4. WhatsApp Omnichannel Customer Journey & Resilience Invariants

1. **11-Language First-Touch Selection & Layman Phrasing:**
   - The very first interaction presents a bilingual (English + Hindi) welcome message offering numbered options (1 to 11) for all 11 supported Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`).
   - Customer communicates throughout in their chosen language.
   - All conversational copy strictly uses natural, colloquial layman phrasing (e.g., "घर / फ्लैट", "दुकान / ऑफिस", "तार वाला (Wired)", "बिना तार (Wireless)", "कम / ज्यादा") — no bureaucratic jargon or synthetic words like "अनुशंसित".

2. **Hybrid Direct Numeric Input + Quick-Tap Buttons:**
   - For all quantity prompts (outdoor bullets, indoor domes, wireless cameras), the system presents hybrid quick-tap buttons (`[ 2 ]`, `[ 4 ]`, `[ 8 ]`) AND natively accepts any direct typed integer (`1` to `32`).
   - Direct numerical reply takes immediate precedence, minimizing customer keystrokes and friction.

3. **Option A: 2-Button Checkpoint (`[ ✅ Done (Proceed) ]` and `[ ✏️ Change Qty ]`):**
   - At the camera configuration summary, the bot renders strictly 2 spacious action buttons complying with Meta Cloud API constraints ($\le 3$ buttons, title $\le 20$ chars):
     - `[ ✅ Done (Proceed) ]` (`wf_done_proceed`)
     - `[ ✏️ Change Qty ]` (`wf_change_qty`)
   - Banned: Asking redundant `"Add Wireless"` prompts when customer has already completed their camera count.

4. **Non-Destructive Camera Edit Flow (`ASK_CAMERA_EDIT_CHOICE`):**
   - Tapping `[ ✏️ Change Qty ]` or typing "change qty" / "edit camera" intercepts into an interactive modifier without wiping customer session data (Language, Property Type, Pincode remain 100% preserved).
   - Allows targeted re-prompting of Outdoor Bullets, Indoor Domes, or Wireless Cameras with real-time recalculation before returning to the 2-button confirmation.

5. **Media & Off-Topic Input Resilience Engine:**
   - **Unrelated Media / Images / Documents:** If a customer sends an image, sticker, audio, or video at any step, the journey NEVER breaks. The engine retains session state, acknowledges receipt, politely explains that images can be reviewed during the site survey, and re-prompts the exact pending question with its action buttons.
   - **Name Protection Filter:** Intercepts pricing queries (e.g., "rate kya hai", "price list", "discount") or generic greetings sent during the name capture step, preventing false customer names and politely re-asking for their real name.
   - **Accidental Mobile in Pincode Step:** Intercepts 10-digit mobile numbers typed at the pincode prompt, maps/validates phone, and re-prompts for the 6-digit area pincode.
   - **Universal Phone Normalization:** Standardizes all incoming phone variants (`+91`, `91`, `0`-prefix, 10-digit) to canonical `91XXXXXXXXXX`.
   - **Zero `[object Object]` Invariant:** All webhook loggers, customer notices, client error banners/toasts (`extractErrorMessage()` in `lib/utils.ts`), and API error handlers sanitize message inputs and error objects to guarantee human-readable strings.
   - **Env Sanitization & MSG91 OTP Dispatch Invariant:** Always sanitize integration env vars and sender phone numbers with `cleanEnvVar()` / `cleanPhoneEnvVar()` (`lib/env-utils.ts`) to prevent Vercel CRLF corruption, and route OTP templates through `Msg91WhatsAppProvider.sendOtpTemplate()` (`lib/whatsapp/msg91-provider.ts`).
   - **Cross-Device WhatsApp App Launcher Invariant:** Launchers in `lib/whatsapp.ts` and `WhatsAppOtpNotice.tsx` must use native synchronous `<a href="whatsapp://send?phone=...">` protocol links (never bare `whatsapp://` or hidden `<iframe>` elements) with iPadOS touch detection and adaptive `https://wa.me/...` (mobile) / `https://web.whatsapp.com` (desktop) fallback after `1600ms`.

## 5. Profit Waterfall, Services Accounting & Overhead Invariants

1. **Item Classification Precedence (`classifyItem()` in `lib/quotation-profit.ts`):**
   - Evaluates Services (`service`, `amc`, `commission` via word-boundary regex `/\bcommissions?\b/` and `/\bamc\b/` so items like `"Installation & Commissioning"` stay in `service`) before Cables (`cab-`, `3+1`, `cable`, `wire`) and Accessories/Junction Boxes before Cameras, preventing cables and boxes from inflating Camera counts.
2. **Services Bucket Accounting (Paid/Promo AMC & Referral Commissions):**
   - **Paid AMC & Free Promo AMC:** Quote AMC add-ons (`amc_1yr`, `amc_2yr`, `amc_3yr`, `promo_free_amc`) and linked `amc_subscriptions` / `amc_contracts` count directly inside the **Services** bucket with deduplication to prevent double-counting checkout AMC records; complimentary promo AMC carries technician PM visit fulfillment reserve.
   - **Referral & Partner Commissions (`resolvePromoterCommission()` in `lib/commission.ts`):** B2B commission slabs (`commission_slabs`), B2C ₹500 refer-and-earn payouts, salesperson commissions, and actual `commission_records` / `commissions` deduct inside the **Services** bucket (`services.cost` / `services.profit`) and never manufacture phantom commissions when a manual admin discount is applied without a referral code.
3. **True Net Pocket Profit & Operating Overheads (`lib/cached-settings.ts`, `SettingsForm.tsx`, `lib/profit-context.ts`):**
   - Admin-configurable reserves (`amc_fulfillment_cost_percent`, `payment_gateway_fee_percent`, `warranty_reserve_percent`, `logistics_consumables_per_job`, `travel_fee_payout_percent`) plus actual Razorpay MDR fees (`payment_history.razorpay_fee`, ₹0 for cash/direct UPI) compute `overheads` (`total_overheads`, `net_profit`, `net_margin_percent`) across CRM lead deals (`QuotationProfitBreakupCard.tsx`) and portfolio analytics (`/admin/analytics/profitability`) without altering GST-inclusive customer `total_payable`.

## 6. Interactive Page-by-Page Guided Tour Invariants (`components/tour/`)

1. **Journey-Wise / Per-Step Micro-Tours:**
   - Rather than a massive upfront walkthrough, guidance is delivered contextually per page or wizard step (`activeStep={step}`) or per page route via `InteractivePageTour.tsx`.
   - Focuses strictly on **Layman Hardware Impact**: explaining what changing camera quantities, technology (HD vs IP), or storage days actually does to hardware, cabling, and GST-inclusive pricing.
2. **User Agency & Non-Intrusive Controls:**
   - **`[ Next / Try It ]`**: Progresses to the next spotlighted element on the current step.
   - **`[ Skip ]`**: Closes the guide only for the *current step* (`team_tour_page_skip:<pageId>`).
   - **`[ Don't show guides automatically again ]`**: Globally disables auto-launching across the platform (`team_tour_skip_all: true` in `localStorage`).
   - **Header Persistent Trigger (`[ 💡 Guide ]`)**: A compact pill is pinned inside page/wizard headers via `renderTrigger`, ensuring zero layout overlap with floating WhatsApp widgets or sticky bottom CTA bars.
3. **Mobile-First UX & Compositor Motion:**
   - **Dynamic Viewport Inversion:** If the target element's center is in the lower half of the screen, the guide card flips to the top; if in the upper half, it docks to the bottom. Never obscures the button the user needs to touch.
   - **Body Scroll Locking:** Automatically locks body scroll (`document.body.style.overflow = "hidden"`) during active spotlights to prevent viewport misalignment on touchscreens.
   - **iOS Safe-Area:** Utilizes `env(safe-area-inset-bottom)` for iPhone home indicator safety.
   - **Compositor Motion:** Uses GPU-friendly `translate3d`, static `supports-[backdrop-filter]:backdrop-blur-[1px]`, ring-only pulsing (`animate-tour-pulse`), and `@media (prefers-reduced-motion: reduce)`.
4. **Full Omnichannel Persona Coverage:**
   - Customer Builder (`cctv-wizard`, `quote-catalog`, `quote-review`), Operations (`track-booking`, `customer-dashboard`), Admin Deal Closer (`admin-deal-tour`), Installer On-Site Mobile Card (`installer-job-tour`), and Partner Portal (`partner-leads-tour`, `partner-commissions-tour`).
5. **Decoupled Telemetry Layer (`lib/analytics/tour-analytics.ts`):**
   - Emits allow-listed events (`tour_started`, `tour_step_viewed`, `tour_completed`, `tour_skipped`, `tour_skip_all`) via synchronous custom DOM events and lazy-loaded Firebase Analytics. Enforces zero PII leakage (no customer names, phones, emails, order/quote IDs, or secret PINs).
6. **Certified Core Isolation:**
   - The tour engine is strictly a **read-only visual presenter / observer**. It has zero authority to mutate pricing, 18% GST tax math, hardware BOM, or quotation state.
7. **Tour Drop-off & Funnel Telemetry Dashboard (`lib/analytics/tour-funnel-calculator.ts`, `TourPerformanceWidget.tsx`):**
   - Pure functional aggregation converting raw tour telemetry into a structured `TourFunnelDataset` with per-screen `starts`, `completions`, `completionRate`, and step-by-step `dropOffRate` / `skipRate`.
   - Renders live in `/admin/analytics/funnel` with highest drop-off step detection and global "Skip All" metric.
8. **11-Language Modular Lazy-Loaded Localization Architecture (`locales/tours/[locale].json`, `lib/i18n/tour-translations.ts`):**
   - Supports all 11 Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`) dynamically loaded on-demand to protect mobile bundle size.
   - Enforces colloquial layman phrasing (e.g. "तार वाला", "बिना तार", "18% GST पहले से शामिल है", "हमारा बेहतर विकल्प", zero bureaucratic jargon).
9. **Exhaustive Multi-Option Guided Tour Coverage Invariant (Updated: Hybrid Story Guide + Role Help System):**
   - No wizard step or customer journey screen may present a single isolated option while dimming out legitimate alternatives.
   - `/wizard` uses the compact **3-Slide Story-Style Quick Guide (`components/help/QuickGuideModal.tsx`)** on first visit (pinned header/footer so `Back`/`Next` never clip, `☐ Don't show on next visit` persisted in `localStorage` + `/api/user/help-preferences` for signed-in users, optional on-tap demo video slot, and `Point at each item on screen instead →` launching `cctvWizardTour` on demand with `autoStart: false`).
   - All staff/operational roles (**Customer, Promoter/Partner, Salesperson, Installer, Logistics/Delivery, Accountant/External CA, Operations, Admin Staff**) share a single typed registry (`lib/help/help-registry.ts`) powering:
     - **Header `? Help` Slide-Over Drawer (`components/help/RoleHelpDrawer.tsx`)** with live button search, `Show me →` pulse highlight, slim non-blocking first-visit chip, and role-preview switcher.
     - **Inline `ⓘ` Micro-Help Tooltips (`components/help/ActionHelpTooltip.tsx`)** showing `What it does`, `Next step`, and amber irreversible caution tags.
   - Underlying `cctvWizardTour` step anchors remain preserved for all options:
     - **Step 1 (Installation Type):** All 4 architectures (`Wired HD/IP`, `Smart Wireless Wi-Fi`, `4G SIM / Solar`, and `Add to Existing System Upgrade`).
     - **Step 2 (Camera Counts & Hybrid):** `Outdoor Bullets`, `Indoor Domes`, `Smart Wireless Add-ons (Hybrid Setup)`, and `Priority Dispatch Timeline`.
     - **Step 3 (Storage Backup):** `Recording Days` and `Smart AI Motion Recording Hero Card`.
     - **Step 4 (Site Conditions):** `Mounting Height`, `Surface Type`, and `In-Wall Pre-Wiring vs New Cabling`.
     - **Step 5 (Mobile App & Internet):** `Lifetime Free Mobile App` and `Internet Connection Modes`.
     - **Step 6 (Instant Quote):** `Instant 18% GST-Paid Quotation Unlock`.

## 7. Global AI Gateway Single-Chokepoint Consolidation (`lib/ai/ai-gateway.ts`)

1. **Zero Direct AI Imports Outside Gateway:**
   - All generative AI, LLM inquiries, catalog enrichment, and natural language tasks must route strictly through `AIGateway.generateResponse()` (`lib/ai/ai-gateway.ts`).
   - Direct imports of `@google/genai`, `@google-cloud/vertexai`, or raw Gemini endpoints anywhere else in the repository are strictly prohibited.
2. **Deterministic Positive Authorization & Bounded Budgets:**
   - Every AI request requires positive authorization, purpose categorization, and bounded token allocations (maximum 1,024 output tokens per turn).
   - In-memory catalog caching and SHA-256 prompt fingerprinting prevent redundant API calls for unchanged catalog questions.
3. **L2 Persistent Observability Ledger (`ai_usage_ledger`):**
   - Every invocation logs token metrics, model execution latency, caller role, and resolution status to Firestore `ai_usage_ledger` for cost tracking and security auditing.
   - Non-blocking asynchronous writes ensure zero latency impact on customer-facing interactions.
4. **Zero-Cost Circuit Breakers:**
   - Rate limiters and fallback guards intercept quota exhaustion, gracefully returning pre-configured rule-based catalog fallback responses without degrading customer UX.

## 8. Multi-Stage Customer Refund Protocol & Section 34 Credit Notes (`app/api/payment/refund/route.ts`, `components/admin/RefundDialog.tsx`)

1. **3-Stage Refund Architecture:**
   - **Stage 1 (Advance Booking Refund):** Full cancellation prior to dispatch; 100% refund of the ₹500 booking token.
   - **Stage 2 (Part-Payment Dispatch Cancellation):**
     - *Stage 2A:* 100% cancellation after 90% payment prior to field handover (returns both booking fee and milestone payment).
     - *Stage 2B:* Partial adjustment / hardware downgrade while keeping the job active (refunds the price delta).
   - **Stage 3 (Post-Installation Settlement / Goodwill Refund):**
     - *Stage 3A:* Goodwill adjustment on final 10% payment for site discrepancies.
     - *Stage 3B:* Complete post-installation contract return and full refund upon physical equipment recovery.
2. **Statutory Reverse-GST Reconciliation (18% Inclusive Standard):**
   - In accordance with Section 34 of the CGST Act, every customer refund automatically issues a matching Credit Note.
   - Reversal math mirrors the 18% inclusive standard:
     $$\text{Credit Taxable Base} = \frac{\text{Refund Amount}}{1.18}$$
     $$\text{Credit 18% GST} = \text{Refund Amount} - \text{Credit Taxable Base}$$
   - Guaranteed ₹0.00 mathematical reconciliation across accounting ledgers.
3. **Razorpay API Integration & Idempotency:**
   - Programmatic refund execution routes through Razorpay with deterministic idempotency keys (`refund_${paymentId}_${amount}_${timestamp}`) and audit logging to prevent double-refunds.

## 9. Third-Party Delivery & Subcontractor Handshake Invariants (`app/d/[token]/`, `lib/taxation-engine.ts`)

1. **Public Magic Link Security (`/d/[token]`):**
   - Zero-authentication tokenized access for external couriers (Porter, Dunzo, third-party riders) with cryptographic UUID tokens, expiry guards, and strict field projection security.
2. **Strict Zero-Cash Authority Invariant:**
   - External delivery personnel and subcontractors have ZERO authority to collect cash.
   - If the 90% milestone payment remains unpaid, the token screen displays a payment lockout (`PAYMENT_REQUIRED`); the 4-digit delivery handover OTP cannot be validated until the payment is confirmed online via Razorpay/UPI.
3. **Subcontractor Section 194C TDS Withholding (`TaxationEngine` in `lib/taxation-engine.ts`):**
   - Applies statutory Indian Income Tax TDS rules on contractor payouts exceeding threshold:
     - 1% for Individual freelance contractors with valid PAN.
     - 2% for Registered Subcontractor Firms (e.g. Porter Logistics agency) with valid PAN.
     - 20% Penal Rate under Section 206AA if PAN is missing or invalid.
4. **Promoter Section 194H TDS Withholding:**
   - 5% statutory TDS on broker/partner referral commissions exceeding ₹15,000 threshold with valid PAN; 20% penal rate without PAN.
5. **Field Delivery Exception Handling:**
   - Couriers can submit standardized delivery failure reports (`CUSTOMER_UNAVAILABLE`, `PREMISES_CLOSED`, `REFUSED_DELIVERY`, `WRONG_ADDRESS`) via `reportPublicDeliveryFailure`, triggering instant alerts to the central dispatch hub and synchronizing `/track/[id]`.

## 10. Salesperson CRM & Lead Assignment Dual-Pointer Sync (`lib/salesperson-utils.ts`, `app/api/admin/salespersons/me/`)

1. **Atomic Dual-Pointer Synchronization:**
   - Whenever a lead is assigned or reassigned to a salesperson, both `assigned_to_salesperson_id` and `assigned_salesperson_id` must be updated atomically to guarantee consistency across `/salesperson/leads`, `/salesperson/dashboard`, and `/admin/leads`.
2. **Margin-Protected Price Match Governance:**
   - Salesperson manual discount authority is strictly bounded by individual commercial margin ceilings.
   - Competitor counter-offers exceeding the salesperson's discount ceiling automatically trigger an approval escalation flag (`requires_manager_approval: true`), requiring Sales Manager or Super Admin sign-off before quote synchronization.

## 11. Internal Catalog Price Sovereignty & Zero External Speculation Invariant

1. **Internal Catalog Ground Truth:**
   - The platform's internal product database (`data/mega-products.generated.json`, active inventory, Firestore `products`) is the **sole, immutable ground truth** for all wholesale costs, component rates, and GST-inclusive customer retail selling prices.
   - **Permanent Ban on External Speculative Price Auditing:** Never second-guess, dispute, override, or evaluate internal catalog prices against external memories, assumptions, or outdated third-party estimates.
   - Real-world surveillance-grade components (such as Toshiba S300, WD Purple, Seagate SkyHawk, high-end PoE switches) reflect real distributor and e-commerce listings (e.g. Amazon India listing Toshiba S300 2TB at ₹14,999+). The internal catalog rates (e.g. ₹12,065) represent verified vendor-backed pricing and must be respected 100% without modification unless explicitly updated by an authorized admin.
2. **Pricing Engine Determinism:**
   - The quotation and pricing engine (`pricing-engine.ts`) must strictly compute line items, margins, and taxes directly from the database and active vendor catalog snapshots.
   - No agent, AI gateway prompt, or automated test is permitted to flag or alter catalog item prices based on external web benchmarks.

## 12. Universal CAT6 Dual-Compatibility Invariant (HD Analog & IP Systems)

1. **Dual-Use CAT6 Standard:**
   - Installers and field technicians natively utilize CAT6 Pure Copper UTP cable for **both HD Analog and IP installations**.
   - Modern surveillance practice splits the 4 twisted pairs (8 cores) of CAT6 for HD Analog systems: dedicated twisted pairs are utilized directly for high-definition video transmission and 12V DC power delivery using standard BNC connectors and DC power pins.
   - For typical residential and commercial cable distances (< 60–90 meters), solid pure copper CAT6 carries 2MP, 3MP, and 5MP Turbo HD/AHD/CVI signals crisply without requiring external video baluns.
2. **Future-Proof Infrastructure Certification:**
   - Quoting CAT6 Pure Copper cable with BNC connectors and DC power pins is an authorized, standard, and superior installation topology.
   - It guarantees future-proofing: the customer gets high-grade network cabling today that is ready for an instant, seamless upgrade to digital IP cameras in the future without breaking walls or replacing wiring.
   - Agents, audit tools, and BOM verifiers must **never** flag CAT6 paired with BNC connectors or DC pins as a cabling mismatch.

## 13. Strict Hardware Topology Alignment, Cabling Optimization & Brownfield Decision Matrix

1. **Strict Hardware Topology Alignment (Permanent Ban on Frankenstein Mixing):**
   - The pricing and quotation engine enforces strict architectural separation between transmission and recording subsystems:
     - **HD Analog Systems:** Must ALWAYS and EXCLUSIVELY pair with an **HD DVR** (Digital Video Recorder), **12V Central SMPS Power Supply**, **BNC Video Connectors**, and **12V DC Power Pins**. NEVER quote an NVR or PoE Switch for HD analog cameras.
     - **Digital IP Systems:** Must ALWAYS and EXCLUSIVELY pair with an **NVR** (Network Video Recorder), **PoE Switch** (or PoE NVR), and **RJ45 Modular Connectors**. NEVER quote a DVR, SMPS, or BNC/DC pins for IP cameras.
     - **Hybrid Systems (Mixed Wired + Wi-Fi):** The wired portion strictly abides by its respective technology (HD DVR + SMPS + BNC/DC or NVR + PoE + RJ45), while the wireless cameras utilize dedicated MicroSD cards and mounting/pairing labor.
     - Package titles must dynamically reflect the true topology (e.g., `4-Camera CP Plus 2MP HD Package`, `4-Camera Hikvision 5MP IP Package`, `7-Camera Hikvision Hybrid HD + Wi-Fi Package`).

2. **Cable Cost Optimization for New HD Installations (3+1 vs. CAT6 Cheaper Price Check):**
   - HD Analog setups natively support two authorized cabling options: **3+1 Coaxial CCTV Cable** and **CAT6 Pure Copper LAN Cable**.
   - When a new HD quote is generated without explicit user cable pinning, the pricing engine runs a knapsack bundle/meter evaluation across BOTH cable types and automatically selects the **cheaper total retail cost to the customer**.
   - If costs are equal, CAT6 is prioritized because it offers the customer future-proof upgradability to digital IP cameras without rewiring.

3. **Brownfield / Existing Cabling Compatibility Matrix:**
   - **Existing 3+1 Coaxial Cabling:** 3+1 cable physically cannot transmit digital Ethernet/PoE signals. The pricing engine and quotation catalog strictly offer **HD Analog CCTV camera** packages only. Digital IP options are marked as incompatible ("Requires CAT6 cabling").
   - **Existing CAT6 Cabling:** CAT6 supports both digital IP (PoE) and HD Analog (via twisted pair cores). The quotation engine actively empowers the customer with **both HD Analog AND Digital IP** quotation options.
   - **Faulty Camera Replacement on Existing Setup:** Strictly quote **HD Analog CCTV cameras** on existing 3+1 cabling with 0 meters new cable, fitting-only mounting labor, and fresh BNC/DC connectors.
   - **Camera Expansion / Add-ons on Existing Setup:**
     - For existing HD Analog systems: New cameras must be HD Analog (to connect to existing DVR). For the *new cabling* portion, the engine compares 3+1 vs. CAT6 and selects the cheaper cable price.
     - For existing IP systems: New cameras must be IP, and new cabling strictly uses CAT6.

4. **Reverse-GST Accounting & Reconciliation in Quotation Documents:**
   - In accordance with Section 2, all catalog and quote prices are 18% GST-inclusive standard.
   - Every quotation PDF, receipt, and tax invoice must compute the reverse GST breakup:
     $$\text{Taxable Base} = \frac{\text{Gross Total}}{1.18}$$
     $$\text{18% GST} = \text{Gross Total} - \text{Taxable Base}$$
     $$\text{CGST 9%} = \frac{\text{18% GST}}{2}, \quad \text{SGST 9%} = \text{18% GST} - \text{CGST 9%}$$
   - Zero ₹0 CGST/SGST amounts are permitted on standard GST-paid customer quotes.

5. **Existing System Upgrade & Autonomous Wireless Invariant:**
   - In real-world Indian surveillance setups, wireless/Wi-Fi/4G cameras do NOT physically connect to the customer's existing analog DVR.
   - When a customer expands an existing setup and adds wireless cameras (or requests a hybrid setup):
     - Wireless cameras operate autonomously via Wi-Fi or 4G SIM with dedicated MicroSD cards and standalone mobile app view.
     - Wireless cameras consume 0 channels/ports on the existing recorder, require 0 meters of video cabling to the recorder (zero-cabling notice), and do NOT force an expensive DVR upgrade or multi-channel replacement.
     - The existing recorder expansion logic evaluates strictly wired cameras against spare physical channels.

## 14. Live Browser Companion Vendor Sync, Catalog Sovereignty & Price Drift Governance (`lib/vendor/cctv-domain-filter.ts`, `app/api/cron/vendor-cctv-sync/`)

1. **Internal Catalog Sovereignty & Whitelist Invariant:**
   - The platform's active system inventory/product list (`products` collection in Firestore / `mega-products.generated.json`) is the supreme, immutable ground truth.
   - Any hardware item already listed or previously approved by admin (e.g. `HDMI-10M`, `HDMI-15M`, `HDMI-20M`, `ACC-WIFI-EXTENDER`, specialized mounts) is **permanently whitelisted** and 100% immune to automated heuristic rejection.
   - The rejection gate applies exclusively to **new, unlisted incoming vendor items**.

2. **Strict CCTV Domain Validation & Non-CCTV Clutter Rejection:**
   - Evaluates vendor products using deterministic domain classification:
     - **Allowed CCTV Hardware:** Bullet/Dome cameras, PTZ cameras, 4G SIM cameras, Solar cameras, DVRs, NVRs, surveillance-grade HDDs (WD Purple, Seagate SkyHawk, Toshiba S300), MicroSD cards, CCTV SMPS power supplies, PoE Switches, BNC/DC/RJ45 connectors, CCTV 3+1 & CAT6 copper cables, short HDMI cables (1.5m–5m for DVR racks), CCTV junction boxes, camera wall/pole mounts, surveillance equipment racks (4U, 6U, 9U), and wireless P2P bridges/4G routers.
     - **Permanently Rejected Non-CCTV Electronics:** Consumer televisions (Sony Bravia, Samsung/LG OLED/Smart TVs unless dedicated CCTV monitors), unmanaged plastic desktop non-PoE switches, consumer PC SSDs (Kingston A400, NVMe drives unsuitable for 24×7 write streams), home Wi-Fi repeaters, general PC peripherals (keyboards, mousepads, multimedia speakers, PC motherboards), and long-run AV fiber cables (>10m).

3. **Statutory 18% GST-Paid Standard & Wholesale Margin Calibration:**
   - In accordance with Section 2, all vendor prices displayed on vendor feeds/portals are treated as **GST-inclusive retail customer prices**.
   - The reverse GST taxable base is calculated as:
     $$\text{Taxable Base} = \frac{\text{Vendor Price}}{1.18}$$
     $$\text{18% GST} = \text{Vendor Price} - \text{Taxable Base}$$
     $$\text{CGST 9%} = \frac{\text{18% GST}}{2}, \quad \text{SGST 9%} = \text{18% GST} - \text{CGST 9%}$$
   - Wholesale `base_cost` is calibrated from vendor retail via category margin percentage, ensuring mathematically verified ₹0.00 tax reconciliation.

4. **Permanent Removal of Cloud Auto-Sync & Admin Drift Governance (`settings/vendor_sync`):**
   - **No Automated Cloud Cron (Permanent Ban):** Because vendor Cloudflare protection blocks Vercel and GitHub datacenter cloud crawls, automated background vendor scheduling (`Daily` / `Weekly` @ `03:00 IST`, `[Run Live Sync Now]`, `/api/cron/vendor-cctv-sync` in `vercel.json`, and `schedule` in `.github/workflows/vendor-live-sync.yml`) has been **permanently removed**. Non-`?list_pids=1` `GET` calls and static `static_snapshot` fallbacks inside `/api/cron/vendor-cctv-sync` are blocked (`status: "disabled"`), guaranteeing `data/mega-products.generated.json` can never overwrite live catalog prices. `/api/admin/vendor/sync-settings` always enforces `enabled: false, frequency: "manual"` and never surfaces `"Automated vendor sync is ACTIVE"` messages. All live vendor syncs run exclusively via Admin **Live Browser Companion Sync** (`POST /api/cron/vendor-cctv-sync` with `feed_source: "live_browser"`) or **HTML Upload** (`sync-json`).
   - **Admin Drift & Rule Configuration:** Admin configures `drift_threshold_percent` (`1..100%`, enforcing strict `&&` auto-apply gating), `auto_apply_safe_updates`, `auto_deactivate_missing_zero_stock`, and Source Price Interpretation via `[ Save Preferences ]`.
   - **Safe Drift Auto-Approval:** Fluctuations within threshold (`|drift| <= drift_threshold_percent`) when `auto_apply_safe_updates` is ON apply automatically; fluctuations exceeding threshold divert cleanly to Staging for Admin review.
   - **Recommendation Blacklist ("Dismiss & Never Show Again"):** Clicking Dismiss on any new recommendation permanently registers the vendor PID in `dismissed_vendor_pids`. The engine permanently blacklists the SKU from future Live Sync or HTML imports, while maintaining an unblock/restore option in the dashboard.
   - **Zero-Cost Architecture:** Pure functional regex evaluation (0 LLM tokens) and minimal Firestore footprint (<0.4% daily quota) guarantee **₹0.00/month** operational cost.
   - **Anti-Staleness & Live Browser Companion Flow:** Cache-busting URLs (`_cb=<timestamp>`), in-tab Cloudflare-safe browser extraction (`1. Copy Extractor Script` → `2. Paste from Clipboard & Sync` or `Upload .json`), and `vendor_logged_in` checks guarantee fresh real-time pricing without any server cron failures.
   - **Vendor PID Primary Truth & `vendor_product_url` Live Monitoring (`lib/vendor/pid-matcher.ts`, `lib/vendor/vendor-url.ts`):**
     - `vendor_product_id` (Vendor PID) is the immutable primary identity key for matching vendor feeds against Firestore `products` (never falling back to title/`internal_sku` when a PID is present), enforced across `/api/cron/vendor-cctv-sync`, `/api/admin/vendor/sync-json`, `staged-products` approval, and `POST /api/admin/products` (`409` on duplicate active PID).
     - **Zero-Duplicate `staged_products` Upsert:** Both scheduled/live sync and HTML upload sync deduplicate intra-batch by normalized PID, refresh existing `pending` staged items in-place (latest price/stock/URL), and use deterministic `pid_<PID>` document IDs. `GET /api/admin/vendor/staged-products` also deduplicates by normalized PID.
     - `vendor_product_url` stores the direct MegaCompuWorld product page URL (extracted automatically by `scripts/cctv-live-browser-sync.ts`, backfilled via `/api/cron/vendor-cctv-sync`, preserved through `staged_products` approval, editable in Product Master, and exported in Product CSV).
     - 1-click **"Check Live Price ↗"** / **"Live PID Check ↗"** links are placed directly alongside Cost & Customer Price across Product Master (`PRICING GST PAID` column), the Product Edit **Pricing** tab, and Vendor Import Staging (`Base Cost` row), appending a fresh `_cb=<timestamp>` cache-buster on every click (falling back to `https://megajaipur.com/search?q=<PID>` if no direct URL is saved).
   - **Auto-Sync Source Price Interpretation & Per-SKU Lock (`settings/vendor_sync`, `include_in_auto_sync`):**
     - `Auto Sync & Schedule` configures `price_source_mode` (`retail_public` vs `dealer_b2b`), `source_gst_mode` (`pre_gst` vs `gst_paid`), and `source_price_role` (`customer_selling` vs `purchase_cost`), normalized via `resolveVendorSyncPricing()` (`lib/vendor/vendor-url.ts`).
     - Each product's **Customer Selling Price** header toggles `include_in_auto_sync` (`Auto-Synchronized` vs `🔒 Excluded from Auto-Sync`); excluded SKUs show a `🔒 Manual` badge and are skipped by `/api/cron/vendor-cctv-sync`.
   - **Vendor-Missing Auto-Deactivation with Stock-in-Hand Protection (`evaluateMissingVendorProduct`):**
     - On full catalog crawls (when `auto_deactivate_missing_zero_stock` is enabled), active vendor-linked (`vendor_product_id` present) and unlocked SKUs missing from the vendor feed are checked against `stock_quantity` and warehouse `inventory.availableQty`:
       - `stockInHand > 0`: kept **Active** and tagged `📦 Stock-Only` (`vendor_status: "delisted_in_stock"`).
       - `stockInHand <= 0`: increments `vendor_missing_streak` and auto-deactivates (`is_active: false`) after **2 consecutive missing full syncs** (`vendor_status: "delisted_deactivated"`).


## 15. Zero-Cost Universal Indian Postal Hierarchy & Zero "Unknown" Location Invariant (`lib/geo/pincode-resolver.ts`)

1. **100% In-Memory Static Indian Postal Hierarchy (Zero-Cost, Zero-Latency):**
   - Maps all 6-digit Indian PIN codes instantly through hierarchical resolution:
     - 2-Digit Postal Sub-Region -> State / Union Territory (all 28 states & 8 UTs).
     - 3-Digit Postal Division -> District & Division Hub (e.g. `508` -> Nalgonda, Telangana; `331` -> Churu, Rajasthan; `302` -> Jaipur, Rajasthan).
   - Zero external paid API calls (no Google Maps Geocoding bills, no external network timeouts).
2. **Permanent Ban on the String `"Unknown"` across Locations:**
   - Under NO circumstances may customer location, address banner, lead table, quote PDF, or CRM view render `"Unknown"` alongside or in place of a PIN code.
   - `formatLocationDisplay({ area, city, district, state, pincode })` always delivers authentic, human-readable Indian geographical context (e.g. `📍 Nalgonda, Telangana (508001)`).
3. **Dynamic Self-Healing on CRM & Ingestion Boundaries:**
   - Lead ingestion (`app/actions/lead.ts`, `app/api/submissions/route.ts`) and quote detail loading (`app/api/crm/quotes/[quoteId]/route.ts`, `app/api/crm/leads/[id]/route.ts`) automatically filter and self-heal any legacy lead records containing `"Unknown"`, replacing them with authentic district and state.

## 16. Indian Standard Time (IST) Date Boundary & Anti-Past Scheduling Invariant (`lib/date-utils.ts`)

1. **Strict Indian Standard Time (`Asia/Kolkata`, UTC+5:30) Enforcement:**
   - Eliminates UTC day-boundary drift (`new Date().toISOString().split("T")[0]`) which previously caused premature day rollovers before midnight in India.
   - `getTodayIST()` and `getTomorrowIST()` compute authentic dates matching the customer's Indian wall-clock calendar.
2. **Deterministic Anti-Past Scheduling Guard ($Date \ge Today_{IST}$):**
   - Enforced on both server APIs (`/api/bookings`, `/api/public/book-survey`, `/api/crm/beat-plan`, `updateNextFollowUp`) and client components (`SiteVisitBookingModal.tsx`, `BookSurveyClient.tsx`, `FollowUpManager.tsx`, `LeadIntelligencePanel.tsx`, `ProgressiveDialer.tsx`, `LeadDetailsDrawer.tsx`).
   - Any booking or scheduling attempt on a past date ($Date < Today_{IST}$) is blocked with HTTP 400 and user-friendly error banners.
3. **Intraday Slot Protection (`isPastSlotIST()`):**
   - For same-day bookings ($Date == Today_{IST}$), time slots that have already elapsed in Indian Standard Time (e.g., Morning slot after 1:00 PM IST, Afternoon slot after 5:00 PM IST, Evening slot after 8:00 PM IST) are intercepted and rejected, prompting the customer to select an upcoming slot or next day.


## 18. Layman Profitability Intelligence & Semantic Deal Health Invariant (`QuotationProfitBreakupCard.tsx`, `quotation-profit.ts`)

1. **Reassuring Green Confirmation for Healthy Deals:**
   - When a deal is healthy (`health.status === "healthy"`), the quotation intelligence card strictly renders a **reassuring Green status card** (`bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900`) with `<CheckCircle2 className="text-emerald-600" />` titled `✅ सुरक्षित व मुनाफे वाली डील (बढ़िया मार्जिन)` (EN: `✅ Safe & Profitable Deal (Healthy Margins)`).
   - Amber (`AlertTriangle`), Orange (`AlertCircle`), and Red (`AlertOctagon`) warning banners are strictly reserved for actual deal risks (`subsidized`, `low_margin`, or `critical`).
2. **Zero False Warnings from Normal Operating Overheads:**
   - Standard business overheads (Payment Gateway fee, 1st-year warranty reserve, local fittings/consumables) are expected operating deductions already transparently shown in the In-Hand Profit waterfall.
   - The pricing engine (`lib/quotation-profit.ts`) must NEVER push informational overhead deductions into `health.warnings` when a deal is healthy, preventing healthy deals from triggering false alert banners.
3. **Colloquial Layman Indian Market Phrasing:**
   - Academic corporate finance and MBA jargon is permanently replaced with natural Indian market terminology:
     - *"Waterfall"* $\rightarrow$ **"जेब में कितनी असली कमाई बचेगी? (खर्चे व सर्विस काटकर शुद्ध मुनाफा)"** / **"In-Hand Net Pocket Profit (After all expenses & warranty reserve)"**
     - *"Turnkey Composition"* $\rightarrow$ **"बिल का बंटवारा: 📦 सामान (कैमरा, DVR, HDD, तार) vs 🛠️ काम व फिटिंग (मजदूरी)"**
     - *"PG MDR (Est.)"* $\rightarrow$ **"💳 ऑनलाइन पेमेंट फीस (कार्ड / Razorpay चार्ज; कैश या डायरेक्ट UPI पर ₹0)"**
     - *"1st-Yr Warranty Reserve"* $\rightarrow$ **"🛡️ 1 साल सर्विस फंड (वारंटी विजिट का रिज़र्व)"**
     - *"Consumables & Local Ops"* $\rightarrow$ **"🔩 टेप, गिट्टी व पेच (लोकल फिटिंग व फुटकर सामान)"**
     - *"Total Overheads"* $\rightarrow$ **"📉 कुल अतिरिक्त खर्चे (सारे खर्चे मिलाकर)"**

## 18. System Expansion / Add-to-Existing Quotation Transparency & Recorder Upgrade Invariant (`CustomerJourneyBlueprint.tsx`, `LeadIntelligencePanel.tsx`)

1. **100% Visibility of Wizard Existing System Selections:**
   - Whenever a customer selects `"मौजूदा सिस्टम में जोड़ना (System Expansion / Add-on)"` (`installation_type: "addon"`), the Admin Lead Pipeline (`/admin/leads/[leadId]`) and Customer Journey Blueprint (`CustomerJourneyBlueprint.tsx`) must NEVER hide the underlying wizard equipment specifications.
   - The lead detail blueprint prominently displays the dedicated **"मौजूदा सिस्टम का विवरण (Existing System Blueprint)"** sub-card directly inside Box 1 (`परिसर व स्थापना का प्रकार`):
     - **तकनीकी स्पेसिफिकेशन्स स्थिति:** Customer Declared vs. Unknown Specs / Callback Required (`existing_system_known`).
     - **मौजूदा टेक्नोलॉजी:** `एनालॉग HD (BNC वायर)` vs `डिजिटल IP (CAT6 तार)`.
     - **मौजूदा रिकॉर्डर:** `{existing_recorder_channels} चैनल DVR/NVR`.
     - **सक्रिय कैमरे:** `{existing_working_cameras} चालू कैमरे`.
     - **खाली पोर्ट (Spare Capacity):** `{spare_channels} खाली पोर्ट उपलब्ध` ($\text{Spare} = \max(0, \text{Channels} - \text{Working})$).
     - **हार्ड डिस्क / स्टोरेज नीति:** Reusing existing HDD vs. New Surveillance HDD for total active cameras ($\text{TotalActive} = \text{New} + \text{Working}$).

2. **Deterministic Recorder Upgrade vs. Reuse Accounting:**
   - **Upgrade Required ($\text{TotalActive} > \text{ExistingChannels}$):** The blueprint and behavioral comparison table clearly explain why a new recorder was placed in the BOM:
     *`"⚠️ नया रिकॉर्डर अपग्रेड शामिल: {new} नए + {working} चालू = कुल {total} कैमरे। पुराने {channels}-Ch DVR की क्षमता कम होने से BOM में नया 16-चैनल DVR शामिल है।"`*
   - **Compatible / Reused ($\text{TotalActive} \le \text{ExistingChannels}$):** Explains that the customer's existing recorder is sufficient, recording ₹0 recorder cost and highlighting genuine customer savings:
     *`"✅ मौजूदा रिकॉर्डर कम्पैटिबल: {new} नए कैमरे पुराने {channels}-चैनल रिकॉर्डर में आसानी से जुड़ जाएंगे ({remaining} पोर्ट शेष रहेंगे)। रिकॉर्डर पर ₹0 अतिरिक्त खर्च।"`*
   - **Unknown Specs / Callback Scenario (`existing_system_known === false`):** Prominently displays:
     *`"🔍 तकनीकी स्पेसिफिकेशन्स अज्ञात (साइट सर्वे जरूरी): ग्राहक को पुराने रिकॉर्डर की क्षमता की जानकारी नहीं है। इंजीनियर कॉल या साइट पर बैक-पैनल चेक करके कम्पैटिबिलिटी तय करेंगे।"`*

3. **Lead Intelligence Panel Consistency (`LeadIntelligencePanel.tsx`):**
   - The installation type dropdown must natively support `"Addon"` (`"मौजूदा सिस्टम में जोड़ना"`) and auto-detect addon leads from `lead.wizard_answers.installation_type` instead of silently falling back to `"New"`.

## 19. Lowest-Storage Baseline & Anti-Competitor Shield Invariant (`DynamicVariantGenerator.tsx`, `ConfiguratorView.tsx`)

1. **Lowest Storage (7-Day / 500GB Economy Match) Entry Default:**
   - To eliminate competitor price-undercutting (where local competitors quote scrap 500GB drives to appear artificially cheaper), the quotation catalog opens by default with **7 Days (500GB / Economy Storage)** or customer-selected storage.
   - An elegant amber advisory pill renders on the card: `⚠️ Basic 500GB HDD · ~X Days Backup · 1-Yr Local [Advisory ⓘ]`, with an immediate 1-click upgrade button `[Switch to 1TB Rec. →]`.
   - Packages quoting 100% Genuine 24x7 Surveillance Drives (WD Purple / Seagate SkyHawk) display the Green Trust Badge with official 3-year warranty.

2. **Expansion Recorder Sizing Strategy (Dual DVR Exact vs. Dual DVR Future vs. Single Screen):**
   - When expanding an existing setup where capacity is exceeded ($\text{TotalCombinedWired} > \text{ExistingChannels}$):
     - The quotation catalog defaults to the **Dual DVR Combo (Exact Fit)** mode, sizing the additional recorder strictly for $\max(1, \text{Wired} - \text{SparePorts})$ (e.g. 4-Ch DVR), yielding the **cheapest headline price** and saving ₹4,856+ vs an all-in-one 16-Ch replacement.
     - **Interactive Channel Pills (`recorderStrategy`):**
       - `[ 💰 4-Ch न्यूनतम लागत (Exact Fit) ]`: Maximum immediate cost saving.
       - `[ 🚀 8-Ch फ्यूचर रेडी (+4 खाली) ]`: Sizes the add-on recorder to 8-Ch, providing spare ports for planned future expansion without re-purchasing a DVR later.
       - `[ 📺 16-Ch सिंगल स्क्रीन (ऑल-इन-वन) ]`: Replaces the old DVR with a single master recorder for 1 unified TV and mobile app screen.
     - Tapping any pill recalculates the entire quotation catalog in real-time ($0 reload latency).
     - **Cabling & Power Supply Protection:** SMPS and cabling are sized strictly for the new cameras being installed today ($\text{WiredCameraCount}$), never inflating accessories for future spare ports.


## 20. Universal Modal Viewport Containment & Zero-Trap Navigation Invariant (`TrackBookingModal.tsx`, `components/tour/InteractivePageTour.tsx`, `app/(public)/login/page.tsx`)

1. **React Portal Viewport Containment (`createPortal(..., document.body)`):**
   - In modern CSS and browser engines (Chromium, WebKit/Safari, Firefox), any ancestor container utilizing CSS `backdrop-filter` (e.g. `<header className="sticky top-0 backdrop-blur-md">`), `filter`, `transform`, or `perspective` establishes a new containing block for `position: fixed` elements.
   - Modals and floating overlays mounted inside such ancestors are constrained by the ancestor's bounds rather than the window, causing top cut-offs and hidden close buttons.
   - **Mandate:** All full-screen modals, dialogs, and floating sheets must mount via React `createPortal(modalContent, document.body)` with client-side mount guards (`mounted && typeof document !== "undefined"`).

2. **Quadruple Zero-Trap Exit Channels:**
   - Every modal and dialog must provide four redundant, frictionless exit channels so no user is ever trapped:
     1. **Top-Right Close Button:** Dedicated `[ ✕ ]` button with a minimum $44 \times 44\text{pt}$ touch target.
     2. **Explicit Bottom Action Button:** A visible `[ Cancel ]` or `[ Close ]` button paired alongside the primary action button.
     3. **Backdrop Click-to-Dismiss:** Dimmed overlay listener (`onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}`) allowing instant dismiss on tap outside.
     4. **Hardware / Keyboard Escape Key:** Global `keydown` listener (`event.key === "Escape"`) automatically closing the active modal.

3. **Laptop & Mobile Viewport Clamping & Negative-Offset Cutoff Prevention:**
   - On standard laptops (1366x768 resolution) and mobile viewports with virtual keyboards, active viewport height is reduced to ~500px.
   - Traditional CSS `flex items-center justify-center` with `overflow-y-auto` on the child causes top-cutoff defects because CSS flexbox centers content into negative space ($y < 0$) which cannot be reached via scrolling.
   - **Mandate:** All modal dialogs must enforce an outer backdrop with `fixed inset-0 overflow-y-auto bg-black/75 p-3 sm:p-4` wrapping an inner `<div className="min-h-full flex items-center justify-center py-4 sm:py-6">`. This ensures the dialog is centered on tall screens while scrolling naturally from the very top with full header and close button visibility on short viewports.
   - Body scroll locking (`document.body.style.overflow = "hidden"`) must engage on modal open and cleanly release on unmount.

4. **Zero Dead-End Navigation on Dedicated Pages:**
   - Secondary portal entry and standalone action pages (e.g., `/login`, `/customer/login`, `/register`, `/track/[id]`) must NEVER form navigation dead-ends.
   - They must render a prominent, accessible `← Back to Home` or `← Back to Portal Options` navigation link at the top, allowing users to return effortlessly to the main experience.

5. **Cross-Platform Device Optimization (Apple, Android, Windows & Linux):**
   - **Apple iOS / iPadOS:** Next.js `Viewport` export enforces `viewportFit: "cover"`; tours and modals observe `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` to protect against Dynamic Island and Home Indicator overlaps. Mobile touch gestures remain smooth without blocking modal scrolls.
   - **Android / Low-End Devices:** Text inflation is stabilized with `-webkit-text-size-adjust: 100%`; tap highlight flicker is eliminated via `-webkit-tap-highlight-color: transparent`.
   - **Horizontal Stability:** `body { overflow-x: clip; }` eliminates unintentional horizontal page jitter on narrow screens (280–360px) while preserving `position: sticky` headers.

6. **Compact Guided Tour Anchor Invariant & Dynamic MaxHeight Clamping:**
   - **Compact Anchor Requirement:** Guided tour spotlight targets (`data-tour`) across all 9 persona tours must strictly anchor to compact section headers ($\le 80\text{px}$ tall) rather than multi-item tall containers (e.g. BOM item lists, 5-stage steppers, job scanning cards).
   - **Smart Clearance-Seeking Scroll:** When available clearance on the docking side is $< 300\text{px}$, the engine pre-scrolls the element (`block: isLowerHalf ? "end" : "start"`) to maximize clearance to $400\dots 500\text{px}$.
   - **Dynamic MaxHeight Clamping:** The explanation dialog strictly bounds its height via inline style:
     $$\text{maxHeight} = \text{sideSpace} - 20\text{px}$$
     guaranteeing a minimum $12\text{px}$ to $20\text{px}$ collision-free clearance on every screen size ($360\times 800$, $375\times 667$, $390\times 844$, $412\times 915$). Overlapping spotlighted elements is physically and mathematically impossible.


## 20. Enterprise Inactivity Guard, Data-Safe Screen Lock & Multi-Device Active Sessions Invariant

1. **Silent Heartbeat & Inactivity Tracking (`components/auth/InactivityGuard.tsx`):**
   - Active users are tracked via throttled event listeners (`mousemove`, `keydown`, `click`, `scroll`, `touchstart`).
   - Every 10–12 minutes of active browsing, client fires a background silent heartbeat (`POST /api/auth/session` with `{ isHeartbeat: true }`), extending the session and refreshing `last_active_at` in Firestore `user_sessions`. Users actively configuring quotes, managing leads, or editing products never experience sudden session expiry or "Unauthorized" errors.

2. **Data-Safe Screen Lock Overlay (Zero-Unmounting / Zero-Data-Loss Invariant):**
   - For standard web browsing, after 30 minutes of continuous inactivity, the platform triggers a fullscreen React Portal overlay mounted at `document.body` (`z-[99999]`, `backdrop-blur-xl`).
   - **Crucial:** The underlying DOM tree, form inputs, unsaved product drafts, quotation configurator settings, and deal negotiations are 100% preserved and never unmounted or reloaded.
   - 1-click Quick Unlock (`[ 🔓 1-क्लिक अनलॉक करें (Quick Unlock) ]`) validates the token and immediately restores full interactive access without a page reload.

3. **PWA Standalone & Desktop App 14-Day Rolling Persistent Session (Firebase Limit Compliant):**
   - Detects `display-mode: standalone` (installed desktop or mobile PWA).
   - **Firebase SDK Hard Ceiling Compliance:** Firebase Auth Admin SDK enforces a strict mathematical constraint: $5\text{ minutes} \le \text{duration} \le 14\text{ days}$ ($1,209,600,000\text{ ms}$). Requesting $> 14\text{ days}$ throws `auth/invalid-session-cookie-duration`, failing session creation with a 401 Unauthorized error.
   - In PWA/Desktop app mode, sessions are configured with the maximum allowable 14-day persistent cookie (`client_type: "pwa"`).
   - The background heartbeat and `onAuthStateChanged` listener continuously roll the 14-day window forward whenever the app is launched or active. This provides installed app users with permanent, seamless persistence as long as the app is opened at least once every 14 days, with a 24-hour inactivity lock, without ever exceeding Firebase's duration ceiling.

4. **Multi-Device Active Sessions Ledger & Remote Logout (`components/admin/ActiveSessionsCard.tsx`, `app/api/auth/devices`):**
   - Every login registers an active device session in Firestore `user_sessions/{sessionId}` with device name, OS, browser, client type (`pwa` vs `browser`), IP address, and IST timestamps.
   - `components/admin/ActiveSessionsCard.tsx` in Admin Settings (`/admin/settings?tab=security`) provides real-time visibility into all logged-in devices with green `This device` indicator.
   - Empowers users to remotely terminate suspicious or old device sessions individually (`[ 🚪 इस डिवाइस से लॉगआउट करें ]`) or globally (`[ ⚠️ अन्य सभी डिवाइसेज से लॉगआउट करें ]`) with confirmation guards.
   - `lib/auth-server.ts` checks `cctv_session_id` against `user_sessions` status; any revoked session is instantly invalidated across all server components and APIs.


## 21. Dual Retail & Dealer 18% GST-Paid Admin Parity & Session Guard Invariant (`VendorImportClient.tsx`, `ProductInventory.tsx`, `PricingBoard.tsx`)

1. **Both Sides of GST Always Visible (Ex-GST + 18% GST-Paid):**
   - Admin catalog, pricing, vendor staging, execution history, and product CSV export views must always present **both** `Pre-GST (Ex-GST)` and `18% GST-Paid` numbers for **both** `Dealer / Purchase Cost` and `Retail / Selling Price`.
   - Never display only `Base Cost` without its `Retail GST-Paid` counterpart beside `Live PID ↗` links, preventing public `megajaipur.com` comparisons (e.g. `A3643`: `₹700` Ex-GST Dealer / `₹826` GST-Paid Dealer / `₹840` Ex-GST Retail / `₹991` GST-Paid Retail) from appearing mismatched.
2. **Synchronized Staging Triplet (`base_cost` ↔ `margin_percentage` ↔ `unit_price`):**
   - In Staging cards, editing `Dealer (Ex-GST)` or `Margin %` immediately updates `Retail (Ex-GST)` + both GST-paid pills; editing `Retail (Ex-GST)` recalculates `Margin %`, so `Approve & Import` persists mutually consistent pricing.
3. **Sync-Mode vs Browser Session Guard, Quick Filters & CSV Parity:**
   - Staging cards explicitly display a dynamic `Live Verified` (live-synced) or `Vendor Price` (snapshot) pill matching the active Source Price Interpretation setting, a 1-click `Copy PID` button beside `Live PID ↗`, Category/Brand/Stock (`In Stock` / `Out of Stock`) dropdowns, quick-filter pills (`All`, `🆕 New Discoveries`, `Margin < 20%`, `Price Drift`, `Missing Brand`), and alert Admin when `price_source_mode = "dealer_b2b"` (`Live PID ↗` in an unauthenticated browser opens public Retail pricing rather than Dealer portal pricing).
   - `/api/admin/products/export` includes `dealer_cost_gst_paid` and `retail_selling_gst_paid` audit columns, which `/api/admin/products/import` strips cleanly on round-trip upload.

## 22. Zero-Cost Cloud Guardrail, Billing Safety Guard, ₹1,000 Monthly Hard Auto-Stopper & Regional Pincode Prefetch (`lib/billing/`, `lib/geo/regional-pincodes.ts`)

1. **Real-Time Multi-Factor Cost Monitor (`/admin/finance`, `lib/billing/live-telemetry.ts`, `lib/billing/budget-tracker.ts`):**
   - Tracks live GCP Monitoring (Firestore reads/writes, Cloud Functions MTD, welcome credits), MSG91 prepaid wallet, Maps API, and Resend usage alongside Admin-editable INR monthly limits (default `₹1,000`).
2. **6-Hour Billing Safety Guard & Hard Stopper with Customer OTP Exemption (`/api/cron/billing-guard`):**
   - Alerts at `80%` quota/budget saturation and automatically blocks discretionary paid crons and marketing messages once the configured monthly spend limit is hit, while **always** exempting critical Customer Login / Auth OTPs (`msg91-provider.ts`).
3. **Zero-Cost Regional Pincode Bundle (`data/rj-dl-hr-pincodes.generated.json`):**
   - `1,416` open-data Rajasthan, Delhi, and Haryana pincodes resolve in memory inside `/api/pincode/[pin]` with `₹0.00` external API billing.

## 23. Unified Ex-GST -> GST-Paid Wizard Parity, Stale-Snapshot Protection & Live Browser Companion Sync (`pricing-engine.ts`, `vendor-cctv-sync`, `sync-json`, `VendorImportClient.tsx`)

1. **Zero-Regression Ex-GST to GST-Paid Wizard Parity (`price_storage_basis: "ex_gst"`):**
   - Because Milestone 66 Admin Product Master (`ProductInventory.tsx`, `PricingBoard.tsx`, `staged-products`), Pro Builder (`ProBuilderClient.tsx`, `/api/quote/save` Custom Build), and CSV exports store canonical Ex-GST `unit_price` & `base_cost` and apply `18%` GST at display/checkout, all vendor sync, staging, pricing board, and admin product writes stamp `price_storage_basis: "ex_gst"` (and synchronize `vendor_pid` + `vendor_product_id` + `revalidateTag("catalog" | "products")`).
   - `lib/pricing-engine.ts` (`calculatePricing()` & `generatePricingSnapshot()`) runs an idempotent boundary normalizer (`normalizeExGstItemToGstPaid`) on items marked `price_storage_basis === "ex_gst"` before running the certified reverse-GST engine, guaranteeing **₹0.00 discrepancy** between Guided Setup Wizard, Pro Builder, Admin Product Master, and live `megajaipur.com` retail prices while leaving frozen certification snapshots (`TEAM-CCTV-CERT-V1`) 100% untouched.
2. **End-to-End Vendor HTML & Sync Pipeline Parity (`sync-json/route.ts` & `vendor-cctv-sync/route.ts`):**
   - Both scheduled sync (`vendor-cctv-sync`) and manual HTML uploads (`sync-json`) read `settings/vendor_sync` (`source_gst_mode: "gst_paid"` default, `source_price_role`) and convert incoming retail GST-paid prices via `resolveVendorSyncPricing()`, eliminating double-18% GST inflation on HTML uploads.
   - Serverless fallback runs (`feed_source: "static_snapshot"`) are visibly flagged `CACHED` (`is_stale_snapshot: true`, `status: "warning"`) and strictly blocked from running `auto_deactivate_missing_zero_stock` (preventing active catalog items from ever being deactivated by incomplete/stale static JSON snapshots).
3. **Cloudflare-Safe Live Browser Companion Sync, 15-Category Discovery & Dealer B2B Login Sync (`VendorImportClient.tsx`, `scripts/cctv-live-browser-sync.ts`):**
   - `/admin/vendor-import` is consolidated into **2 clean tabs** (`Live Sync & HTML Import` + `Staging Area`), eliminating misleading serverless auto-schedule UI where `megajaipur.com` Cloudflare blocks cloud GET requests.
   - **Live Browser Companion Sync (`Cloudflare-Safe · ₹0 Cost`):** Offers `Full 15-Cat Discovery (~25s)` (scans Page 1–5 across all 15 CCTV categories + remaining catalog/staging PIDs, staging up to `100` new CCTV items/run with automatic `guessBrand()` detection) and `Known PIDs Only (~8s)` (4 concurrent workers across catalog + staging PIDs), with an on-page floating widget (`Copy Live Items` + `Download JSON`) and `Upload .json` support.
   - **Dealer B2B Login Support & Guard:** Uses `{ credentials: 'same-origin' }` inside the Admin's own logged-in `megajaipur.com` browser session (zero stored vendor passwords), detects `vendor_logged_in` status, and warns before overwriting Dealer Cost if `dealer_b2b` / `purchase_cost` mode is active while logged out.
   - **Out-of-Stock (`INQUIRE`) & Drift Threshold Parity:** Captures `Out of Stock` items without prices (`INQUIRE`) across extractor, `vendor-cctv-sync`, `sync-json`, and `cctv-live-browser-sync.ts` (updating `stock_status: "out_of_stock"` without zeroing reference prices), and wires Admin's `drift_threshold_percent` (`1..100%`) dynamically into `analyzePriceDrift()`.

## 24. Unified 4-Portal Landing Login, Salesperson Email OTP Parity & Role-Specific PWA Reopen (`middleware.ts`, `UnifiedLoginClient.tsx`, `StandaloneRoleRedirector.tsx`, `RolePwaInstallPrompt.tsx`)

1. **4-Portal Landing Discovery (`app/(customer)/layout.tsx`, `SiteFooter.tsx`, `UnifiedLoginClient.tsx`):**
   - Header `Portal` button is visible across all mobile and desktop viewports (`flex` instead of `hidden sm:flex`), and `SiteFooter.tsx` surfaces all 4 portals (`Customer Portal`, `Partner Login`, `Installer Login`, `Staff Portal`).
   - `/login` (`UnifiedLoginClient.tsx`) presents 4 separate role-accurate cards across all 11 Indian languages (`Customer Portal`, `Partner & Associate Portal`, `Installer / Technician Portal`, `Admin & Sales Staff Portal`), eliminating the legacy misrouting of installers to `/admin/login`.
   - `/customer/login`, `/installer/login`, `/partner/login`, and `/admin/login` automatically redirect already-authenticated users to `getDashboardPathForRole(session.role)` (routing `super_admin`/`admin` → `/admin`, `sales_manager` → `/admin/leads`, `sales_staff` → `/salesperson/dashboard`, `dispatch_coordinator` → `/admin/dispatch`, `inventory_admin` → `/admin/inventory`, `internal_accountant` → `/admin/finance`, `external_ca` → `/admin/reports`, `partner` → `/partner/dashboard`, `installer` → `/installer/dashboard`, `customer` → `/customer/dashboard`) and provide `All Portals` (`/login`) back links.
   - `app/api/auth/otp/email/route.ts` checks both `admins` and `salespeople` (`is_active === true`), giving `sales_staff` full Email OTP, WhatsApp OTP, and Google Sign-In parity.
   - **Clean Full-Cycle Logout & Session Revocation:** Customer (`CustomerDashboardClient.tsx` + `POST /api/customer/auth/logout`), Partner (`PartnerSidebar.tsx` + `DELETE /api/partner/auth/session`), Installer (`InstallerSidebar.tsx` + `DELETE /api/installer/auth/session`), Salesperson (`salesperson/Sidebar.tsx`), and Admin (`admin/Sidebar.tsx`) all sign out Firebase client state (`auth.signOut()`), clear their respective session cookies + `cctv_pwa_app` + `cctv_session_id` (revoking in `user_sessions`), clear `team_last_tracking_v1` on explicit customer logout, and hard-navigate cleanly (`window.location.replace`).
2. **Zero-Flash Multi-Role PWA Reopen & Service Worker Cache Hygiene (`public/sw.js`, `middleware.ts`, `StandaloneRoleRedirector.tsx`):**
   - `public/sw.js` (`cctvquotation-v22`) excludes `/` from precache to prevent stale landing-page HTML from masking authenticated sessions.
   - `middleware.ts` checks `cctv_pwa_app=1` on `/` (when `?preview=1` is absent) and redirects `admin_session` -> `/admin` (with `sales_staff` routed onward to `/salesperson/dashboard` in `app/(admin)/admin/page.tsx`), `installer_session` -> `/installer/dashboard`, `partner_session` -> `/partner/dashboard`, and `customer_session` -> `/customer/dashboard`.
   - `StandaloneRoleRedirector.tsx` uses `isStandaloneDisplayMode()` (`standalone`, `minimal-ui`, `fullscreen`, `navigator.standalone`), awaits `auth.authStateReady()` on cold boot, and stores zero-PII booking reference (`team_last_tracking_v1`, 60-day TTL via `saveLastCustomerTrackingId()` / `getLastCustomerTrackingPath()`) so unauthenticated customers who install from `/payment-success` or `/track/[id]` reopen straight to `/track/[id]`.
3. **Single-Prompt Install Timing & Role Placement (`PwaRegistry.tsx`, `RolePwaInstallPrompt.tsx`, `PwaInstallBanner.tsx`):**
   - `PwaRegistry.tsx` captures `beforeinstallprompt` globally (`window.__deferredPwaPrompt`) across route transitions.
   - Dashboards (`admin`, `salesperson`, `partner`, `installer`, `customer`) use one unified post-login `RolePwaInstallPrompt` (`2000ms` delay, installed device count, `Ask Next Time`, `Don't ask again`, floating `Install App` pill), without duplicate `PwaInstallBanner` cards.
   - Customer inline `PwaInstallBanner` appears strictly post-booking (`/payment-success`, `/track/[id]`), and `role="delivery"` appears on permanent `/delivery/route` rather than expiring `/d/[token]` courier magic links.

## 25. Role-Aware Inactivity Lock, Staff PIN / WebAuthn & Vendor Drift Auto-Apply Gate (`lib/auth-lock-policy.ts`, `vendor-cctv-sync`)

1. **Role-Tailored Idle Lock & Multi-Device Revocation (`lib/auth-lock-policy.ts`, `InactivityGuard.tsx`, `ActiveSessionsCard.tsx`):**
   - Enforces role-tiered idle timeouts (`super_admin`/`admin` 20m web / 4h standalone, `internal_accountant` 15m/2h, `external_ca` 15m strict, `dispatch_coordinator`/`inventory_admin` 60m/12h, `sales_staff` 30m/8h; exempting `customer`, `installer`, `partner`, `delivery`), human-readable `formatIdleDuration()`, 4-digit Staff PIN + WebAuthn Quick Unlock (`lib/webauthn-client.ts`), and 14-day rolling PWA cookies (`/api/auth/session`, `/api/installer/auth/session`, `/api/partner/auth/session`).
2. **Strict Vendor Drift Auto-Apply Gate (`vendor-cctv-sync`):**
   - Enforces strict `&&` threshold gating so price changes exceeding `drift_threshold_percent` halt for Admin review instead of auto-applying, alongside signed `+/-` drift indicators and upgraded Run Details modal.

## 26. Smart Specification Badges & System Knowledge Brain (`lib/vendor/spec-brain.ts`, `components/admin/SpecBadgePicker.tsx`, `specification_knowledge`)

1. **Zero-Text-Fragility Specification Badges (`SpecBadgePicker.tsx`):**
   - Replaces brittle comma-separated specification text boxes across both Vendor Import Staging (`VendorImportClient.tsx`) and Product Master (`app/(admin)/admin/products/page.tsx`) with color-coded clickable/removable pills grouped by **Nature** (`transmission`, `imaging`, `body_placement`, `audio`, `storage_power`, `analytics`, `physical`, `other`).
   - Provides a searchable **`+ Add Badge`** dropdown displaying remaining category-relevant badges prioritized before cross-category specs, eliminating typos and duplicate naming (`ColorVu` vs `Color Vu`).
   - Persists staging badge edits in-place via `staged-products` (`action: "update_specs"`) and upgrades Product Master *AI Analytics Features* into interactive clickable pills.

2. **Teachable System Brain & ₹0 Auto-Detection (`lib/vendor/spec-brain.ts`, `/api/admin/vendor/spec-knowledge`):**
   - Extends Firestore `specification_knowledge` from plain `{ spec_name, categories }` strings into structured rules capturing: `nature`, `categories`, canonical `maps_to_feature` (`color`, `mic`, `2-way`, `ptz`, `pt`, `wifi`, `4g`, `poe`, `bullet`, `dome`, `outdoor`, `indoor`, `sd_slot`, `metal_body`, `varifocal`, `siren`, `solar`, `dual_lens`), `where_used` scopes (`auto_detect`, `pricing_engine`, `customer_catalog`, `installer_bom`, `ai_optimizer`), `aliases[]`, `related_categories[]`, `product_impact`, and bilingual customer hints (`customer_tooltip_en` / `customer_tooltip_hi`).
   - Upgrades `mergeSpecKnowledge()`, `guessTechnologies()` (`lib/vendor/ai-parser.ts`), `sync-json`, `rescan`, and `optimize-specs` to run zero-cost alias matching (`auto_detect` scope) at **₹0 LLM cost** while deterministically deriving canonical customer `features[]` + hardware capability hints (`deriveProductCapabilitiesFromSpecs()`).

## 27. Quotation Catalog Return-State Parity & Storage Capacity Accuracy (`ConfiguratorView.tsx`, `DynamicVariantGenerator.tsx`)

1. **Pre-Review Catalog Snapshot & Zero Hybrid Misclassification:**
   - `DynamicVariantGenerator.tsx` sets `hybridWiredTech` and `is_hybrid: true` **strictly** when `activeTech === "hybrid"` (mixed-resolution labels use `is_mixed_resolutions` instead of `is_hybrid`).
   - `ConfiguratorView.tsx` saves `preReviewSelectionRef.current` before `handleSelectPackageAndReview()` mutates package-level store fields, and restores it cleanly inside `onBack()`, guaranteeing returning from quotation review renders the **exact** technology tab, brand filter, storage tier, and prices.
2. **Storage Dropdown Normalization & Dynamic Alert Capacity:**
   - Normalizes `selectedStorageDays` into `[0, 7, 15, 30, 60]` (never leaking calculated backup days like `84` into `recording_days`), scopes `sessionStorage` catalog state by `lead_id`, and passes dynamic `{cap}` (`500GB` / `1TB` / `2TB`) into `dvg_econ_alert_wired` (`en.ts`, `hi.ts`, and runtime fallback).
3. **No-Storage (`0 Days / Live View Only`) & Hybrid Split-Storage Modes (`pricing-engine.ts`, `DynamicVariantGenerator.tsx`, `InstantQuotationReview.tsx`):**
   - Preserves the `500GB / 32GB SD` entry default while adding an explicit `0GB — No Storage (Live View Only)` option + 1-click switcher across **HD, IP, Wireless, and Hybrid**, honoring Wizard Step 3 `recording_days === 0` selections with clear red warning banners and 1-click storage restoration.
   - Supports **Hybrid Split-Storage** (`hybrid_storage_mode`: `"both"` | `"wired_only"` | `"wireless_only"` | `"none"`), enabling customers to keep Wired DVR/NVR HDD recording while running Wi-Fi cameras in Live View Only (`0 SD`), or vice versa.
   - Surfaces **2 Out-of-Choice Budget Comparison Cards** directly inside the catalog when higher storage (`15/30/60 days`) is active: **Variation 1** (`No Storage · Live View Only`) and **Variation 2** (`Minimum Storage`: `500GB HDD` for HD/IP, `32GB SD` for Wireless, `500GB HDD + 32GB SD` for Hybrid), with exact **`< 24 घंटे` (hours) vs `दिन` (days)** backup precision and technology-strict HDD vs SD labels.


## 27. WhatsApp API vs. Non-API Phone Separation & Progressive Fast-Track Flow

1. **Strict Phone Number Role Separation (Zero Trace of Deleted Numbers):**
   - **`+91 99825 49315` (`919982549315`):** Reserved **exclusively** for **WhatsApp API integration** (MSG91 / Meta Cloud API bot, OTP templates, `/wa/[code]` bot redirect, and automated API messaging).
   - **`+91-9772699395` (`+91 97726 99395` / `919772699395`):** Reserved for **all non-API / manual phone & regular WhatsApp support uses** (customer helpline calls, legal/company contact info, manual support links, tracking support, offline fallback, printed QR card footer, and admin fallback alerts).
   - The legacy number `+91 73576 12865` is permanently deleted across the codebase and documentation and must never be reintroduced.
2. **Progressive Fast-Track WhatsApp Quotation Flow (`bot-engine.ts`, `quote-dispatch.ts`, `conversational-i18n.ts`):**
   - After 11-language selection (`SELECT_LANGUAGE` / `GREETING`), the bot asks **3 fast-track inputs** (`ASK_FAST_SETUP_TYPE` → `ASK_FAST_TOTAL_CAMS` → `ASK_FAST_PINCODE`) to immediately present a multi-brand GST-paid estimate (`SHOW_FAST_BALLPARK`) with 3 actions: `[ 📄 Exact Quote ]`, `[ 🌐 View on Web ]` (OTP-preverified `/wizard?phone=...`), and `[ 📞 Free Site Visit ]`.
   - Serverless brand locking persists `selected_brand_quotes` in `whatsapp_sessions` with `lockBrandVariationByKey` fallback; Razorpay checkout links pass explicit `paymentType` (`full_discount` / `advance`) and read `payment_url || short_url`; and transactional WhatsApp alerts in `lib/notification-service.ts` route through MSG91 when `WHATSAPP_PHONE_ID`/`WHATSAPP_TOKEN` are unset.


## 28. Instant PWA Snapshot Cache (SWR), Account Isolation & Offline Write Guard (`lib/client/snapshot-cache.ts`, `hooks/useCachedSnapshot.ts`)

1. **Zero-Dependency L1 + L2 IndexedDB Snapshot Architecture (No PII in `sw.js` or `localStorage`):**
   - Installed PWAs render cached snapshots immediately via `useCachedSnapshot()` (`lib/client/snapshot-cache.ts` + `lib/snapshot-etag.ts` + `SyncStatusPill.tsx`) backed by L1 memory (`0ms` tab switches) and L2 IndexedDB (`team_cctv_snapshots_v1`), revalidating against `ETag` / `If-None-Match` (`304 Not Modified`) endpoints with `Cache-Control: private, no-store`.
   - `public/sw.js` MUST continue bypassing `/admin` HTML and `/api/` routes; never store authenticated PII payloads in the Service Worker cache or synchronous `localStorage`.
2. **Strict Account Isolation & Logout Wipe Invariant:**
   - Every snapshot is keyed `${role}:${uid}::${cacheKey}` with `schemaVersion` and TTL (`24h` admin, `72h` field). `SnapshotScopeGuard` wipes prior snapshots whenever the active user scope changes on a shared device.
   - Every logout handler (`AdminHeader.tsx`, `components/admin/Sidebar.tsx`, `InactivityGuard.tsx`, `InstallerSidebar.tsx`, `PartnerSidebar.tsx`, `components/salesperson/Sidebar.tsx`) and any `401`/`403` response MUST call `clearAllSnapshots()`.
   - Never store auth tokens, OTPs, PINs, PAN/bank details, or secrets inside snapshots.
3. **Read-Only Offline Safety & No List-Render N+1 Synthesis:**
   - High-risk financial mutations (`Settle`, `Approve`, `Reject` in `ActionCenterWidget.tsx`) must remain disabled while offline or before fresh live server confirmation (`!isOffline && hasLiveConfirmation`).
   - List snapshot loaders (`lib/admin/leads-loader.ts`, `lib/partner/dashboard-loader.ts`) must batch document lookups via `adminDb.getAll()` and MUST NEVER invoke write/synthesis helpers like `getOrCreateLeadQuote()` inside a list render.
4. **Auth Verification Speed, Cash API Lockdown & Alert Micro-Cache (Dec 27, 2026):**
   - `lib/auth-server.ts` memoizes `verifySession()` per request via `React.cache()`, validates signed session cookies before querying Firestore, checks revocation in parallel using a bounded `20s` RAM cache for read paths, exposes `{ strictRevocation: true }` for financial/destructive mutations, and clears revoked IDs immediately via `invalidateSessionRevocationCache()` in `DELETE /api/auth/session` and `POST /api/auth/devices`.
   - `GET /api/admin/pending-cash` (`.limit(100)` + `requireAdminApi()`), `POST /api/admin/settle-cash`, and `POST /api/admin/approve-offline` (`requireAdminApi({ strictRevocation: true })`) enforce strict admin auth and immediately call `invalidateAdminAlertCache()` (`lib/admin/alert-cache.ts`).
   - `action-center` and `pending-cash` share a ₹0 `15s` RAM micro-cache with `ETag`/`304`, `?force=1` manual bypass, and `Server-Timing` (`auth`, `db`, `total`) headers (also emitted on all 5 snapshot APIs).
   - `components/admin/Sidebar.tsx` warms only pinned hubs (`<= 5`) after `1.5s` idle mount and uses `prefetch={false}` + `120ms` hover/focus intent debounce on accordion items.

## 29. Permanent Geo, Lead & PINCODE Integrity Guardrails (`lib/geo/geo-guards.ts`, `tests/geo-integrity.test.ts`)

1. **Zero `"Unknown"` `service_areas` Writes:**
   - Every write to `service_areas` (`app/actions/lead.ts`, `app/api/submissions/route.ts`, `app/api/pincode/[pin]/route.ts`) MUST route through `resolveSafeServiceAreaDoc()` (`lib/geo/geo-guards.ts`), which self-heals city/state from 6-digit PINs via `resolvePincodeHierarchy()` and returns `null` (skipping the write) rather than creating `service_areas/unknown` or blank `state`.
2. **Core Launch PIN Protection (`lib/geo/auto-ingest.ts`, `lib/geo/geoHierarchy.ts`):**
   - `CORE_ACTIVE_PINCODES` and `BASELINE_GEO_HIERARCHY` (`defaultStatus: "active"`) must stay in strict 1:1 parity.
   - `senseAndPersistUnloadedPincode()` must NEVER create an `inactive` override for any PIN in `CORE_ACTIVE_PINCODES` and must NEVER store `"Unknown"` as district/state.
3. **Polygon & Map-to-Billing Alignment (`lib/geo/pincodePolygons.ts`, `FieldTerritoryEditor.tsx`):**
   - Every fallback polygon in `KNOWN_PINCODE_POLYGONS` that also exists in `OFFICIAL_PINCODE_POLYGONS` must have centroid drift `<= 1.5 km`.
   - `FieldTerritoryEditor.tsx` draws the visual green Core Free Ring at `freeKm / 1.35` so pins inside the green ring always match `field-dispatch.ts` road-distance billing (`₹0` extra travel fee).
   - Installer/Salesperson `serviceable_pincodes` / `assigned_pincodes` must remain deduplicated (`/^\d{6}$/`) and synced with `territory.allowed_pincodes` and `territory.coverage_type` (`"hybrid"` / `"radius"` / `"pincodes"`).
4. **Automated Pre-Commit Gate (`npm run test:geo`):**
   - `scripts/git-hooks/pre-commit` Step 4/4 executes `tests/geo-integrity.test.ts` on every commit alongside `TEAM-CCTV-CERT-V1` so these regressions can never re-enter the repository.

## 30. Technical Advisories, Recorder-vs-Standalone App Rule & Wireless Baseline Integrity (`lib/quotation/technical-advisories.ts`, `lib/baseline-quote.ts`)

1. **Recorder-vs-Standalone App Rule:**
   - **Wired DVR/NVR setups:** The mobile/desktop app depends strictly on the **recorder (DVR/NVR)**, never individual camera brands. Mixing camera brands on a wired DVR/NVR setup must **never** emit a multiple-apps warning.
   - **Standalone Wi-Fi / 4G / Solar setups (no DVR/NVR):** Each camera connects to its own brand's app, so mixing ≥2 camera brands triggers `mixed_brand_standalone_apps` requiring explicit customer acknowledgment.
2. **Non-Blocking Technical Advisories & Auditable Consent:**
   - Never use blocking popups on quote load. Surface `buildTechnicalAdvisories()` (`out_of_coverage_waitlist`, `wifi_high_density_outdoor`, `mixed_brand_standalone_apps`, `storage_days_shortfall`, `wireless_power_points_required`, `existing_cabling_condition`) as a clean inline banner + single combined consent checkbox before Advance/Smart Pay/EMI checkout (`QuoteReviewClient.tsx`), persist `acknowledged_advisories` via `/api/quote/[quoteId]/billing`, and render the matching disclosure strip in `lib/pdf/quote-pdf.tsx`.
3. **Wireless Baseline & Visit-Fee Waiver Parity:**
   - `lib/baseline-quote.ts` must preserve `"Wireless"` (never coerce Wi-Fi/4G to `"HD"`).
   - Never charge `labor_visit_charge` on pure Wireless quotes or live quotes meeting `min_amount_for_free_survey` (`pricing-engine.ts` gates the waiver on `min_amount_for_free_survey > 0` to keep frozen `TEAM-CCTV-CERT-V1` snapshots drift-free).
   - Never mark `waitlist`, `research`, or pure Wireless leads as `is_hot_lead: true` solely because `cabling_done === true` (`app/api/submissions/route.ts`, `app/actions/lead.ts`).
   - Quote PDF terms must clarify the `₹500` booking token is 100% adjusted in the final bill (never presented as an extra fee).

## 31. Quotation Integrity, Margin Floor Guard, IGST PDF, Zero-Day Storage & `is_demo` Routing Lockdown (Dec 28, 2026)

1. **Hybrid Camera Count & Capacity Guard (`lib/pricing-engine.ts`):**
   - On non-Wireless systems, synchronize `selection.camera_count` to include `wifi_camera_count` so `calculateCabling()` and `calculateAccessories()` never subtract Wi-Fi cameras twice.
   - Compute `isIndustrial` recorder capacity against `wiredCameras` only (excluding standalone Wi-Fi cameras) while keeping certified pure `HD > 16` / `IP > 32` boundaries intact (`TEAM-CCTV-CERT-V1`).
2. **Explicit Zero-Storage (`Live View Only`) Preservation:**
   - Never coerce `0` recording days via falsy `||` (`0 || 7`, `0 || 15`) across `lib/baseline-quote.ts`, `app/api/admin/quotes/complete/route.ts`, or `CompleteQuoteModal.tsx`. Explicit `recording_days: 0`, `storage_days: 0`, or `recording_mode: "live_only"` must skip ALL HDD and MicroSD items.
3. **WhatsApp Parity & Admin Wireless Support:**
   - All 4 dispatch paths in `lib/whatsapp/quote-dispatch.ts` must run `mergeAppSettings()`, forward `geoRules` + `locationParams: { pincode }`, and read `technology_preference` / `4G` / `SOLAR` in `resolveDispatchTech()`.
   - Admin Complete Quote supports `"HD" | "IP" | "Wireless"` (`cablingDone: true` + `wifi_camera_count` for Wireless).
4. **Margin Floor Guard (`lib/quotation/margin-guard.ts`, `lib/server/quote-payment.ts`):**
   - Block stacking Smart Pay `2%` discount whenever net pocket profit (after commission, PG MDR, warranty reserve, and consumables) falls below **`5%` or `₹500`** (when `total_purchase_cost > 0`). Quote Review switches cleanly to `"Best Price Locked"` + `"Pay Full Online"` instead of failing at Razorpay.
5. **Inter-State `IGST @ 18%` Quotation PDF, Lead Context Merge & Indic Table Spacing:**
   - Use zero-dependency `getIndianStateCode()` (`lib/gst-state-codes.ts`, re-exported by `lib/pdf/pdf-helpers.ts`) to print `IGST @ 18%` on inter-state Quotation PDFs (healing legacy stale `"08"` paired with non-Rajasthan states).
   - `app/api/quote/[quoteId]/download/route.ts` must merge `leadData` `service_status`, `is_reference_quote`, `detected_city`, `detected_state`, and `detected_pincode` so waitlisted PDFs always display `out_of_coverage_waitlist`.
   - Maintain padded non-colliding table widths (`48% / 14% / 18% / 20%`, `fontSize: 7.5` for non-English headers) in `lib/pdf/quote-pdf.tsx`.
6. **Additional Advisories, `is_hot_lead` PATCH Guard & `is_demo` Routing Exclusion:**
   - `lib/quotation/technical-advisories.ts` also enforces `wifi_no_broadband_needs_4g` (`critical`), `commercial_project_advisory` (`critical`, 16+ cameras), `brownfield_3plus1_hd_only` (`info`), and outstation `< ₹15k` courier-at-actuals guidance.
   - `app/api/leads/[id]/route.ts` and `app/api/submissions/[id]/route.ts` read existing lead state first and never mark `waitlist`, `research`, or pure-Wireless leads `is_hot_lead: true` solely from `cabling_done`.
   - `lib/territory.ts` permanently skips `(partner as any).is_demo === true` so demo accounts can never intercept live customer leads.
   - Keep `company_gstin: ""` untouched until active GSTIN registration completes (`"GST Registration Under Process"`).
