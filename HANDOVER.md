# TEAM CCTV Platform - Master Operational Handover Guide

> **Author:** Antigravity Engineering Pair  
> **Date:** December 20, 2026  
> **Target Environment:** Production (`https://cctvquotation.com`)  
> **Repository:** `team-cctv-platform` (`master` branch)  

This document serves as the master engineering and operational handover for the TEAM CCTV Platform, detailing system architecture, business rules, pricing mechanics, deployment workflows, and troubleshooting runbooks.

---

## 1. System Architecture & Tech Stack

### Frontend & Application Layer
- **Framework:** Next.js 16.2 (React 19, App Router, Server Components & Route Handlers)
- **Styling:** Tailwind CSS 4.0, Lucide Icons, responsive layouts (iPhone SE to 4K displays)
- **State Management:** Zustand stores (`lib/ui-store.ts`, `lib/configurator-store.ts`) for real-time customer state.
- **Language:** TypeScript (`strict: true`) with zero compilation errors (`npx tsc --noEmit`).
- **Admin & Role Shell Architecture (Dec 20, 2026):** 18 unified Admin Hubs across 4 collapsible pillars driven by `lib/admin/admin-nav-config.ts`, URL-synced `HubTabs.tsx` / `RouteTabs.tsx`, cross-component `lib/admin/sync-bus.ts`, and cached `lib/admin/use-admin-badges.ts`. Mobile-first 5-tab bottom navigation bars implemented across Admin, Customer (`CustomerPortalNav.tsx`), Installer (`InstallerSidebar.tsx`), Partner (`PartnerSidebar.tsx`), and Salesperson (`Sidebar.tsx`) portals.
- **Defensive Data Formatters (`lib/utils.ts`):** `extractErrorMessage()`, `formatAddressSafe()`, and `formatPincodeSafe()` prevent `[object Object]` UI errors and React error `#31` when Firestore documents contain nested `{ pincode, city, district, state }` objects instead of flat strings.
- **Decomposed Admin Modules:**
  - `components/admin/SettingsForm.tsx` (`2,615L → 356L`) → per-tab modules in `components/admin/settings/tabs/*.tsx`.
  - `app/(admin)/admin/vendor-import/VendorImportClient.tsx` (`3,798L → 3,053L`) → `components/admin/vendor/{VendorSyncRulesPanel,VendorRunDetailsModal,VendorManagementModal}.tsx`.
  - `app/(admin)/admin/salespersons/SalespersonsClient.tsx` (`2,257L → 1,437L`) → `components/admin/salespersons/{SearchableDropdown,AddAgentModal,EditAgentModal,CoverageZoneModal}.tsx`.
- **Bidirectional Omnichannel Continuity Engine (Dec 20, 2026):**
  - `lib/omnichannel/step-map.ts` (11-stage Web ↔ WhatsApp mapping, `computeChannelPath`, `resolveSingleUrgency`, exact-vs-fuzzy phone matching) & `lib/omnichannel/journey-handoff.ts` (HMAC-SHA256 6-char sync codes in `journey_handoffs`, immutable `channel_transitions` log, `fuzzy_match_dismissals`).
  - Routes: `/r/[code]` (exact-step magic resume redirect), `POST /api/omnichannel/handoff`, `GET/POST /api/admin/omnichannel/handoffs` (`requireAdminApi()`).
  - Customer switch UI: `components/omnichannel/{ContinueOnWhatsAppSheet,ContinuitySyncBar}.tsx` (`qrcode.react` local SVG QR + native `whatsapp://send?phone=...` launcher) integrated into `WizardClientV2.tsx` & `ConfiguratorView.tsx`, paired with `RESUME <CODE>` / `Switch Back to Web` in `lib/whatsapp/bot-engine.ts` and smart 24h nudge suppression in `lib/whatsapp/inbox-service.ts`.
  - Admin hubs: Renamed `Leads & Deals` → `Customer Journeys` (`/admin/leads`, adding `ChannelHandoffsTab.tsx`), `WhatsApp Inbox` → `Omnichannel Inbox` (`/admin/whatsapp`, Quiet Hardware Precision + inline Website Event cards + exact `leadMapByPhone` CRM join), `Deal 360°` (`DualChannelSyncCard.tsx`), `Executive Overview` (`DualChannelFunnelCard.tsx`), and `Quotation Tooling Studio` (`/admin/wizard`, `QuotationToolingTabs.tsx`).
- **Consolidated Runbooks & Repo Hygiene:** Merged duplicate DR/Incident/Audit docs into `docs/runbooks/{disaster-recovery,incident-response}.md` and `docs/ARCHIVE_AUDITS.md`; removed 74 dead junk/log/bak/screenshot files. Verification baseline: `tsc --noEmit` (0 errors), `npm run build` (**238/238 routes**), `cert:manifest:verify` (PASS), `cert:suites` (**213/213 PASS**).

### Backend & Cloud Infrastructure
- **Database & Object Storage:** Firebase Firestore & Firebase Storage with role-based security rules.
- **Authentication:** Firebase Phone Auth / WhatsApp OTP, Google Sign-In, Email OTP (`admins` + `salespeople`), and 4-Portal Hub (`/login` → `/customer/login`, `/partner/login`, `/installer/login`, `/admin/login`) with role-aware inactivity lock (`lib/auth-lock-policy.ts`), sub-role workspace routing (`sales_manager`, `dispatch_coordinator`, `inventory_admin`, `internal_accountant`, `external_ca`), full Firebase + cookie revocation logout, and zero-flash PWA dashboard reopen (`middleware.ts`, `StandaloneRoleRedirector.tsx`, `sw.js` v22).
- **Payment Processing:** Razorpay & Cashfree (server-side payment links, webhooks, and client-side fallback verification API).
- **Mapping & Location Services:** Mappls (MapmyIndia) SDK for address geocoding, boundary polygons, and PINCODE micro-zones, with Google Maps & OpenStreetMap fallbacks.
- **PDF Generation:** React-PDF (`lib/pdf/quote-pdf.tsx`) matching web Bill of Materials hierarchy.

---

## 2. Core Functional Modules

### 2.1 Dual Quotation Funnels
1. **Guided Setup (`/wizard`):** Dynamic multi-brand quotation engine that calculates and presents all valid package variations across brands (CP Plus, Hikvision, Dahua, Budget, etc.), resolutions, and storage options matching customer wizard inputs. Zero artificial tier restrictions.
2. **Custom Build (`/builder` - Pro Builder):** Complete itemized hardware customizer with WhatsApp OTP lead capture at step 1, mobile slide-over cart drawer (`showMobileCart`), and single-filter auto-collapse.
3. **Parity Engine:** Both funnels calculate totals through `lib/pricing-engine.ts` and `app/api/quote/save/route.ts` ensuring 100% mathematical parity.

### 2.2 Pricing & Hardware Mechanics
- **Recorder (DVR/NVR) Resolution Compatibility & Cost Optimization:** Recorders are dynamically sized to ensure maximum supported camera resolution meets or exceeds the highest camera in the configuration: $\text{recMaxMP} \ge \max(\text{Camera MP})$. If a 5MP recorder is priced lower than a 2MP recorder in the catalog, the engine chooses the cheaper 5MP unit for 2MP cameras. For 4MP/5MP/8MP cameras, 2MP recorders are strictly disqualified. Mixed camera installations automatically size to the highest resolution camera.
- **Competitive SMPS Rule:** The engine selects the cheapest compatible power supply, even if it has higher channel capacity (e.g., 8Ch SMPS for 4 cameras), to ensure maximum price competitiveness. Fallback quantity uses `Math.ceil(camera_count / max_cameras)`.
- **Multi-PoE Gigabit Uplink:** Automatically includes an interconnecting Desktop Gigabit Switch when total IP cameras exceed single PoE switch capacity.
- **Connectors & Junction Boxes:** Connectors (`camera_count * 2` + 2 RJ45 for IP uplink), Junction Boxes (`1:1`).
- **Add-ons, Accessories & Full HDMI Range:** Full range of standard HDMI cables (1.5M, 3M, 5M, 10M, 15M, 20M) with smart mutual exclusivity (switching length auto-deselects previously selected length). Dynamically renders genuine active catalog accessories under "Add-ons & Accessories For Your System" (`DISP-19-INCH` @ ₹2,415, `ACC-4G-ROUTER` @ ₹1,885, Racks @ ₹490/₹630, AMC) with 100% price synchronization across UI cards, BOM line items, and server pricing engine.
- **Wireless CCTV Multi-Camera Storage & Safety Caps:** Wi-Fi cameras size dedicated MicroSD cards (1 card per camera). Sized via H.265 bitrate (smart motion 0.40 vs continuous 1.0) and capped by camera hardware support (`max_sd_capacity_gb || 128`).
- **Mandatory Wi-Fi Check & 4G/5G Router Flow (Option B):** Prompting customers on Wi-Fi availability; automatically adds 4G/5G Wi-Fi Router (`ACC-4G-ROUTER`) if Wi-Fi is absent.
- **Bundled Solar Invariant:** Solar CCTV cameras include the solar panel in the box; separate solar panel add-on charges are strictly prohibited.

### 2.3 Installation & Site Survey Rules
- **Zero Margin on Labor:** Labor line items NEVER receive commercial margin markup.
- **Full Installation:** ₹500/IP camera, ₹400/HD camera with 15m free cable pulling per camera (excess cable ₹15/m).
- **Fitting-Only (No Cabling):** ₹200/HD, ₹300/IP + ₹500 visit charge (flat ₹500/camera for systems <= 2 cameras).
- **Wireless Pro Fitting:** ₹349/camera for Wi-Fi/4G cameras with full wall mounting and smartphone app pairing, or ₹0 for DIY delivery.
- **Site Prep Surcharges (Bitmask):** Ladder (₹500), marble (₹400), metal (₹200), furnished (₹300), heavy drilling (₹600).
- **Quotation Versioning:** Changes made by installers or salespeople after a site survey automatically spawn a new version (`v2`, `v3`).
- **Quotation Disclaimer:** Standard notice indicating final quotes may adjust based on actual site conditions.

### 2.4 Territory Mapping, Boundaries & Delivery Micro-Hubs
- **Hierarchy:** State → District → Tehsil → PINCODE → Sub-Post Office Delivery Micro-Hubs.
- **3-Tier Layered Geography Standard:**
  - `Tier 1`: City & Zone Solid Polygons (Mappls GeoAnalytics SDK / municipal boundary).
  - `Tier 2`: Cadastral PINCODE Boundary Polygons (`KNOWN_PINCODE_POLYGONS` in `lib/geo/pincodePolygons.ts` for core launch urban centers, `OFFICIAL_PINCODE_POLYGONS`, and dynamic 2D convex hull with 1.6 km delivery buffer covering all other PINs nationwide).
  - `Tier 3`: Sub-Post Office Delivery Hubs & Halos (Official `S.O.` / `B.O.` postal delivery beats mapped to authentic local communicating names e.g. `Niwaru Road`, `Lata Circle`, `Khatipura Tiraha`).
- **Centroid Engine (`getKnownCentroid`):** Camera viewport and pinpoint markers lock onto the true mathematical center of verified polygons, eliminating third-party postal coordinate corruption.
- **Visual Status:** Dynamic 2-letter shortcode badges (`[✓ NR]`, `[✓ LC]`) with 850m translucent coverage halos (`#22c55e` covered, `#ef4444` dashed uncovered). Solid green polygons render active PINCODE coverage.
- **Tri-Factor Boundary:** Matches leads against assigned Delivery Hub (tokenized string matching against customer street/colony addresses), operating radius (e.g. 15km), and polygon boundaries.

### 2.5 Two-Tier Referral & Affiliate System
- **B2B Business Partners:** Admin-invited trade professionals receive branded QR codes. Earn 2% commission; customers receive 3% discount.
- **B2C Individual Partners ("Refer & Earn"):** Public mobile OTP signup. Generates instant referral codes and downloadable festive EDMs for WhatsApp status sharing. Earn ₹500 payout; referred customer receives ₹500 discount.
- **Financial Dashboard:** Admin payout management tracking maturity and overdue days post-installation completion.

### 2.6 Checkout Pathways & Fallback Verification
- **Pay Full Upfront:** 2% instant discount on total quote.
- **3-Step Milestone Booking:** ₹500 advance booking token.
- **EMI Financing:** Featured zero/low-cost EMI financing plans.
- **Free Site Visit Booking:** Date & time slot picker (strictly future dates).
- **Fallback Verification API:** Attached to payment success screen to ensure quotes immediately transition to `PAID` / `BOOKED` even if webhooks fail.


### 2.7 Per-Bucket Camera Customization, Educational Modals & UI Palette
- **Per-Bucket Specification Allocation:** Each bucket card independently manages resolution, quantity, connection type (Wired, Wi-Fi, 4G), and feature tags (`24/7 Color`, `Audio Mic`, `2-Way Talk`, `360° PTZ`).
- **Real-Time System Overview:** Live breakdown bar dynamically aggregates hardware composition: Total cameras, Outdoor Weatherproof, Indoor, Color Night, Audio Mic, 2-Way Talk, 360° PTZ, 4G SIM, and Wi-Fi.
- **Educational Layman Guide Modal (`TagGuideModal.tsx`):** Provides plain-language explanations, practical Indian daily real-life examples (e.g., cash counter verbal negotiations, gate package delivery instructions, identifying intruder shirt color at 2 AM), and recommended installation locations for every feature tag.
- **System Specifications Checklist Modal (`SpecificationChecklistModal.tsx`):** Interactive checklist modal allowing customers to inspect and refine their security checklist with real-time feedback.
- **WCAG 2.1 AA Compliant Color Harmonization:** Unified brand blue active states (`bg-blue-600`), frosted badges within active tabs, containerized specification chips, muted non-distracting delete actions, and high contrast ratios across both Light Mode and Dark Mode.
- **Dynamic Inventory-Driven Feature Tags & Resolution Boundaries:** Feature chips dynamically query active catalog inventory (`products`). Tags lacking stocked hardware (e.g., PTZ on HD, 2-way audio on IP) are automatically hidden. Resolution is managed strictly via the `RESOLUTION` dropdown and excluded from feature tags.
- **Centered Non-Intrusive Modal Dialogs:** Modals do not auto-open on quote load. Dialogs are centered (`max-h-[85vh] items-center justify-center`) with scrollable bodies and fixed headers/footers to eliminate viewport clipping.

### 2.8 Dual-Collection Product & Addon Management
- **Unified Deletion & Update API (`/api/admin/products`):** Operates across both `products` and `addons` collections simultaneously in batch, ensuring accessories like Wi-Fi extenders and routers can be deleted or updated without leaving orphan documents.
- **Row-Level Direct Delete UX (`ProductInventory.tsx`):** Every table row provides an individual Trash icon (`Trash2`) with a confirmation dialog for single-click deletion.
- **Edit Modal Direct Delete:** The Edit Product modal footer includes an immediate "Delete Product" button.
- **Distributor Inventory Integration:** Tools (`scripts/sync-all-megacompu-catalog.js`) map 66 verified SKUs across CP Plus, Hikvision, Prama, A+ Products, Secureye, Trueview, and matching DVRs with genuine dealer wholesale pricing and exact distributor Item IDs.

### 2.9 Multi-Tier Storage Architecture, Physical Law Inverse Scaling & Market Transparency Rules
- **Physical Law Inverse Scaling Parity ($Days \propto \frac{Capacity}{Cameras \times DailyGB}$):** Centralized DVR/NVR hard drives are shared across all active wired cameras. Sizing correctly yields strictly inverse retention: 4 cameras on 500GB HDD = **~7 Days Backup**, while 8 cameras on 500GB HDD = **~3 Days Backup** (strictly halved, eliminating the ~6 days artifact caused by compound codec discounting). 8 cameras on 1TB HDD yields **~7 Days Backup**.
- **Surveillance Industry Bitrate & Codec Standardization:**
  - HD Analog (DVR): 17.5 GB/day (2MP), 26.0 GB/day (5MP), 45.0 GB/day (8MP).
  - IP Network (NVR): 14.0 GB/day (2MP H.265), 20.0 GB/day (5MP H.265), 35.0 GB/day (8MP H.265+).
  - Smart Wireless IP: 4.5 GB/day (2MP Smart Motion), 10.5 GB/day (2MP Continuous).
- **Smart Wireless Edge Storage Scaling:** Wireless cameras are edge recording devices with dedicated MicroSD card slots. Configurator BOM adds exactly 1 card per camera (`qty = camera_count`). Adding more wireless cameras does not reduce individual retention; UI displays `~X Days Backup per Camera · Dedicated MicroSD`.
- **Quality Tier Separation & Catalog Integrity:**
  - Standard branded packages (CP Plus, Hikvision, Dahua, Trueview) strictly pair **100% Genuine 24×7 Surveillance HDDs (Seagate SkyHawk / WD Purple)** with **3-Year Replacement Warranty** and Green Verification Badges.
  - Economy Match / Budget quotes pair Budget Brand HDDs (`HDD-BUD-500GB`, `HDD-BUD-1TB`, etc.) with transparent pricing.
- **Storage Transparency & Clean Advisory Architecture:** Highlights competitor tactics of covertly bundling refurbished desktop HDDs with branded cameras. Replaced cluttered 10-line red alert boxes on cards with a global retention banner under the storage selector (with 1-click 1TB upgrade), a compact 1-line amber pill on cards (`⚠️ Basic 500GB HDD · ~X Days Backup · 1-Yr Local [Advisory ⓘ]`), and an educational `StorageAdvisoryModal.tsx`.

### 2.10 Multi-Variation Catalog Architecture & Compact Dropdown Filter Toolbar
- **Lowest-Priced Entry Point & Side-by-Side Variations:**
  - Standard IR variation: `sensor_preference: "standard_ir"` and `plan_type: "budget"` resolves to the absolute cheapest camera in that brand's pool (e.g. Hikvision `DS-2CE76D0T-ITPFS` @ ₹1,193), delivering true entry pricing (₹18,938 for 4 cameras + 1TB Seagate SkyHawk HDD).
  - ColorVu variation: `sensor_preference: "colorvu"` and `plan_type: "recommended"` resolves to ColorVu / full-color night vision cameras (e.g. Hikvision `DS-2CE70DF0T-PF` @ ₹2,286), delivering ₹24,097.
  - Key Difference Badges: Rendered directly beneath the camera resolution to explain price differences (`🌙 Standard IR Night Vision · Lowest Entry Price` vs `🌈 24/7 ColorVu Full Color · Daytime Clarity in Darkness`).
- **Compact Dropdown Filter Toolbar:**
  - 4 Dropdowns (Camera Brand, Recording Retention, Storage Drive Brand, Night Vision / Sensor) plus live match counter and instant `[Reset Filters ✕]` button.
  - Dedicated storage drive manufacturer selection supports Seagate SkyHawk, WD Purple, Toshiba S300, and Budget Brand with fallback resilience.
- **Prohibition of "Single Mobile App" Claims on Hybrid Systems:** Standalone smart wireless and 4G cameras use independent OEM cloud applications (e.g. `CP PLUS Ezykam+` vs `gCMOB`, `EZVIZ` vs `Hik-Connect`). The false "Unified Mobile App Guarantee" banner has been completely removed to avoid customer complaints on installation day.

### 2.11 Camera Count Breakdown Mathematical Parity Invariant
- **Strict Parity Invariant ($\\text{camera\\_count} = \\text{outdoor} + \\text{indoor} + \\text{wireless}$):** Across all wizard summary badges (`WizardClientV2.tsx`), checklist assistant headers (`SpecificationChecklistModal.tsx`), and WhatsApp dispatch messages (`lib/whatsapp/quote-dispatch.ts`), any breakdown displayed inside parentheses MUST strictly sum up to the total camera count.
- **Hybrid Breakdown Formatting:** In hybrid configurations, the breakdown dynamically interpolates `${wifi} Wireless` (e.g. `📹 74 Cameras (36 Out + 2 In + 36 Wireless)`), eliminating mathematical discrepancies where wireless cameras were previously omitted from parenthetical summaries.

### 2.12 Profit Waterfall, Services Accounting & Operating Overheads Invariant
- **Item Classification (`classifyItem()` in `lib/quotation-profit.ts`):** Evaluates Services (`service`, `amc`, `commission` via word-boundary regex `/\bcommissions?\b/` and `/\bamc\b/` so `"Installation & Commissioning"` stays inside `service`) before Cables (`cab-`, `3+1`, `cable`, `wire`) and Accessories/Junction Boxes before Cameras, preventing cable runs and PVC/junction boxes from inflating camera counts.
- **Services Bucket Allocation:** Paid AMC add-ons (`amc_1yr`, `amc_2yr`, `amc_3yr`), deduplicated `amc_subscriptions`/`amc_contracts`, complimentary `promo_free_amc` PM visit fulfillment reserves (`2 * cost_labor_visit_charge`), and referral/partner/salesperson commissions (`resolvePromoterCommission()` in `lib/commission.ts`) all account inside the **Services** bucket without fabricating commissions on manual admin discounts without a referral code.
- **Operating Overheads & True Net Pocket Profit:** Configurable global reserves (`amc_fulfillment_cost_percent`, `payment_gateway_fee_percent`, `warranty_reserve_percent`, `logistics_consumables_per_job`, `travel_fee_payout_percent` in `lib/cached-settings.ts` & `SettingsForm.tsx`) plus actual Razorpay MDR fees (`payment_history.razorpay_fee`, ₹0 on cash/bank transfer/direct UPI) compute `overheads` (`total_overheads`, `net_profit`, `net_margin_percent`) across CRM deals (`QuotationProfitBreakupCard.tsx`) and `/admin/analytics/profitability` (`ProfitabilityAnalyticsClient.tsx`) without altering customer-facing GST-inclusive `total_payable`.

### 2.13 Global AI Gateway Single-Chokepoint Consolidation
- **Single Chokepoint (`lib/ai/ai-gateway.ts`):** Direct imports of `@google/genai` or `@google-cloud/vertexai` are strictly banned outside the Gateway. All natural language and catalog features execute through `AIGateway.generateResponse()`.
- **Bounded Budgets & Cost Circuit Breakers:** Positive authorization with maximum 1,024 output tokens per turn, SHA-256 catalog hashing, and in-memory cache to prevent redundant API calls.
- **L2 Persistent Observability Ledger:** Token metrics, model execution latency, caller role, and resolution status are asynchronously written to Firestore `ai_usage_ledger` with zero customer latency.

### 2.14 Multi-Stage Customer Refund Protocol & Statutory Reverse-GST Section 34 Credit Notes
- **3-Stage Architecture (`app/api/payment/refund/route.ts`, `components/admin/RefundDialog.tsx`):** Stage 1 (100% advance booking ₹500 refund pre-dispatch), Stage 2 (90% Part-Payment dispatch full cancellation or partial adjustment delta), and Stage 3 (Post-installation settlement or complete contract cancellation upon physical equipment recovery).
- **Statutory Reverse-GST Reconciliation (18% Inclusive Standard):**
  $$\text{Credit Taxable Base} = \frac{\text{Refund Amount}}{1.18}$$
  $$\text{Credit 18% GST} = \text{Refund Amount} - \text{Credit Taxable Base}$$
  Exact ₹0.00 mathematical reconciliation with automated Section 34 Credit Note issuance. Programmatic Razorpay API integration with idempotency keys and admin audit logging.

### 2.15 Third-Party Delivery & Subcontractor Handshake Portal (`/d/[token]`)
- **Tokenized Public Magic Link:** Zero-auth public access for external couriers (Porter, Dunzo, freelance riders) with cryptographic UUID tokens, expiry guards, and strict field projection security.
- **Strict Zero-Cash Authority Invariant:** Automatic payment lockout (`PAYMENT_REQUIRED`) when the 90% milestone payment is unpaid; delivery handover OTP cannot be validated until payment is confirmed online via Razorpay/UPI.
- **Standardized Exception Reporting:** Couriers submit structured delivery failure reports (`CUSTOMER_UNAVAILABLE`, `PREMISES_CLOSED`, `REFUSED_DELIVERY`, `WRONG_ADDRESS`) via `reportPublicDeliveryFailure`, instantly notifying dispatch desks and synchronizing `/track/[id]`.
- **Subcontractor & Promoter TDS Withholding (`TaxationEngine` in `lib/taxation-engine.ts`):** Section 194C (1% individual with PAN, 2% firm with PAN, 20% penal rate without PAN) and Section 194H (5% with PAN, 20% penal rate).

### 2.16 Salesperson CRM & Lead Assignment Dual-Pointer Sync
- **Atomic Dual-Pointer Synchronization:** Both `assigned_to_salesperson_id` and `assigned_salesperson_id` are updated atomically to eliminate stale state in `/salesperson/leads` and `/admin/leads`.
- **Margin-Protected Price Match Approvals:** Salesperson discount authority is bounded by individual commercial margin ceilings; competitor quotes exceeding limits escalate to Sales Manager / Super Admin.

### 2.17 Interactive Guided Micro-Tours & 11-Language Localization
- **Journey-Wise Step Micro-Tours (`components/tour/`):** Contextual step-by-step guidance across 5 personas highlighting layman hardware impacts on cabling, equipment, and 100% GST-paid pricing.
- **Mobile Compositor Motion:** Viewport-inverted card docking, body scroll locking, GPU `translate3d` CSS keyframes, and safe-area margins.
- **Decoupled Telemetry & Funnel Widget:** Privacy-safe custom events (`tour_started`, `tour_step_viewed`, `tour_completed`, `tour_skipped`, `tour_skip_all`) with live drop-off funnel analytics widget (`TourPerformanceWidget.tsx`) at `/admin/analytics/funnel`.
- **11-Language Localization:** Colloquial layman terms across all 11 Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`) dynamically loaded on demand.

### 2.18 Automated CCTV Vendor Ingestion Pipeline & Price Drift Governance
- **Anti-Staleness Browser Crawler (`scripts/cctv-live-browser-sync.ts`):** Automated Playwright crawler fetching live distributor catalog pages with cache-busting headers (`Cache-Control: no-cache, no-store`), avoiding stale CDN caching.
- **Price Drift Slicing:** Evaluates price drift between live vendor retail and active database (`pricing-engine.ts`). Safe drift ($\le \pm 5\%$) auto-applies if enabled; high drift ($> 5\%$) stages for 1-click admin sign-off in `/admin/vendor-import`.
- **Statutory 18% Reverse-GST Standard:**
  $$\text{Taxable Base} = \frac{\text{Gross Selling Price}}{1.18}$$
  $$\text{18% GST} = \text{Gross Selling Price} - \text{Taxable Base}$$
  $$\text{Wholesale Base Cost} = \text{round}(\text{Taxable Base} \times 0.82)$$
  Maintains exact ₹0.00 accounting reconciliation and 18% distributor margin.

### 2.19 Catalog Sovereignty Whitelist Invariant & CCTV Domain Filtering
- **Internal Catalog Supreme Authority:** All active, admin-approved inventory items (`products`, `mega-products.generated.json`) are permanently whitelisted and immune to rejection (e.g. `HDMI-10M`, `HDMI-15M`, `HDMI-20M`, `ACC-WIFI-EXTENDER`, racks, display monitors).
- **Strict Non-CCTV Clutter Rejection:** Only new, unlisted items undergo heuristic checks. Consumer TVs, unmanaged non-PoE desktop switches, consumer PC SSDs, home Wi-Fi mesh, PC peripherals, and fiber cables > 10m are permanently rejected.

### 2.20 Scheduled Sync Governance, Admin Controls & Recommendation Blacklist
- **Configurable Schedule (`settings/vendor_sync`):** Admin can toggle status (`Active` / `Paused`), set frequency (`Daily` or `Weekly`), customize execution time (`03:00` AM IST), adjust drift threshold, and execute manual on-demand syncs.
- **Permanent Recommendation Blacklist (`dismissed_vendor_pids`):** Clicking **[Dismiss & Never Show]** blacklists vendor PIDs, permanently suppressing unwanted items from future auto-sync runs, with an unblock/restore manager in the dashboard.
- **Zero Recurring SaaS Costs:** Operates at ₹0.00/month using deterministic regex classification (0 LLM tokens) and lightweight Firestore execution within free tiers.

### 2.21 Dual Retail & Dealer 18% GST-Paid Admin Parity & Session Guard
- **Complete GST Comparison UI (`VendorImportClient.tsx`, `ProductInventory.tsx`, `PricingBoard.tsx`):** Every admin pricing surface now displays both Ex-GST and `18%` GST-Paid values for **Dealer Cost** and **Retail Selling Price**, plus a dynamic **`Live Match (...)`** pill matching active Auto-Sync settings, inline **Margin %** synchronization, 1-click **`Copy PID`** beside `Live PID ↗`, and Staging quick-filter pills (`Margin < 20%`, `Price Drift`, `Missing Brand`) so `Approve & Import` persists accurate margin, cost, and retail numbers together.
- **Sync Mode vs Browser Session Guard:** Alerts admins in Staging when `price_source_mode` is `dealer_b2b` vs `retail_public`, since unauthenticated `Live PID ↗` tabs display public Retail GST-Paid on `megajaipur.com`.
- **CSV Round-Trip Parity:** `/api/admin/products/export` outputs computed `dealer_cost_gst_paid` and `retail_selling_gst_paid` columns for GST audits, while `/api/admin/products/import` strips them cleanly before Firestore merge writes.

### 2.22 Real-Time Cloud Cost Observatory & ₹1,000 Monthly Hard Auto-Stopper
- **Live Spend & Quota Monitor (`/admin/finance`, `BillingDashboardClient.tsx`):** Displays real-time GCP Monitoring metrics (Firestore reads/writes, Cloud Functions MTD), MSG91 prepaid wallet balance, Maps/Resend usage, and per-factor INR spend estimates (`lib/billing/live-telemetry.ts`, `lib/billing/budget-tracker.ts`).
- **6h Billing Safety Guard & Hard Cap (`/api/cron/billing-guard`):** Enforces configurable monthly spend limits (default `₹1,000`) with 80% early-warning alerts, admin inline budget editing (`/api/admin/finance/billing`), auto-locking of non-essential outbound spend above cap, and guaranteed Customer Auth OTP exemption.

### 2.23 Zero-Cost Regional Pincode Bundle (RJ, DL & HR — 1,416 PINs)
- **Instant Local Lookup (`lib/geo/regional-pincodes.ts`, `data/rj-dl-hr-pincodes.generated.json`):** Pre-fetched `1,416` open-data Rajasthan, Delhi, and Haryana pincodes resolve in memory inside `app/api/pincode/[pin]/route.ts` with ₹0.00 external API usage.

### 2.24 Smart Specification Badges & Teachable System Brain (`lib/vendor/spec-brain.ts`, `SpecBadgePicker.tsx`)
- **Zero-Typos Badge UI (`VendorImportClient.tsx`, `admin/products/page.tsx`):** Replaced comma-separated spec text boxes with color-coded clickable/removable pills grouped by Nature, a category-scoped **`+ Add Badge`** dropdown of remaining specs, and instant staging persistence (`update_specs`).
- **System Knowledge Brain (`specification_knowledge`, `/api/admin/vendor/spec-knowledge`):** Lets admins teach new badges with structured Nature, canonical Customer Filter mapping (`maps_to_feature`), Usage Scopes (`auto_detect`, `pricing_engine`, `customer_catalog`, `installer_bom`, `ai_optimizer`), ₹0 detection aliases, hardware topology impact (`product_impact`), and EN/HI tooltips.
- **₹0 Pipeline Sync (`ai-parser.ts`, `staged-products`, `sync-json`, `rescan`, `optimize-specs`):** Matches learned aliases automatically without LLM cost and derives canonical `features[]` + hardware capability hints on approval.

### 2.25 Quotation Catalog Return-State Parity, No-Storage (`Live View Only`) & Hybrid Split-Storage
- **Exact Pre-Review Snapshot Restore (`ConfiguratorView.tsx`, `DynamicVariantGenerator.tsx`):** Preserves `preReviewSelectionRef` before inspecting any single quotation, stops attaching `hybridWiredTech` / `is_hybrid` on standard HD/IP cards, normalizes `selectedStorageDays` into `[0, 7, 15, 30, 60]`, scopes `sessionStorage` state by `lead_id`, and renders dynamic `{cap}` (`500GB` / `1TB` / `2TB`) inside `dvg_econ_alert_wired`.
- **No-Storage (`0GB / Live View Only`) & Hybrid Split-Storage (`lib/pricing-engine.ts`, `InstantQuotationReview.tsx`):** Retains `500GB / 32GB` entry defaults while adding `0GB — Live View Only` across HD, IP, Wireless, and Hybrid with explicit red warning banners, plus `hybrid_storage_mode` (`both`, `wired_only`, `wireless_only`, `none`) so Wired DVR HDD can pair with 0-SD Wi-Fi Live View cameras (`tests/no-storage-hybrid.test.ts`). When higher storage tiers (`15/30/60` days) are active, surfaces both Variation 1 (`Live View Only`) and Variation 2 (`Minimum Storage`) with `< 24h` hours-vs-days precision and technology-strict HDD vs SD labels.

---

## 3. Operational & Deployment Guide

### Environment Variables (Vercel)
The following keys must be set in Vercel Project Settings:
- `NEXT_PUBLIC_FIREBASE_*`: Firebase Client Configuration
- `FIREBASE_ADMIN_*`: Firebase Service Account Credentials
- `NEXT_PUBLIC_MAPPLS_API_KEY`: Mappls Web SDK Key
- `MAPPLS_CLIENT_ID` & `MAPPLS_CLIENT_SECRET`: Mappls REST API Credentials
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Razorpay Credentials
- `RAZORPAY_WEBHOOK_SECRET`: Webhook Signature Verification Secret
- `NEXT_PUBLIC_APP_URL`: Canonical Application URL (`https://cctvquotation.com`)
- `MSG91_AUTH_KEY`, `MSG91_WHATSAPP_NUMBER`, `WHATSAPP_PROVIDER`: MSG91 WhatsApp OTP & SMS template dispatch (`cleanEnvVar()` / `cleanPhoneEnvVar()` sanitized at runtime via `lib/env-utils.ts`)
- `NEXT_PUBLIC_WHATSAPP_NUMBER`: Normalized business support/sender number (`919982549315`) used by `lib/whatsapp.ts` and `WhatsAppOtpNotice.tsx`
- `RESEND_API_KEY`, `GEMINI_API_KEY`, `NEXT_PUBLIC_META_PIXEL_ID`: Email OTP, AI helpers, and analytics pixels (all sanitized via `cleanEnvVar()`)

> **Vercel CLI Env Hygiene Warning:** When updating secrets via PowerShell/`vercel env add`, never pipe strings containing `\r\n` or trailing newlines—use raw stdin without newlines, and rely on `cleanEnvVar()` / `cleanPhoneEnvVar()` (`lib/env-utils.ts`) at every callsite.

### Standard Verification Commands
```bash
# Phase 7 Commercial Lifecycle Certification Suite (109 tests across 8 personas)
npx tsx --test tests/certification/commercial/*.test.ts

# Customer Journey Blueprint & Behavioral Intelligence Suite (7 tests)
npx tsx --test tests/unit-customer-journey-blueprint.test.ts

# CCTV Vendor Batch Ingestion & Reconciliation Audit (Dry Run)
npx tsx scripts/cctv-vendor-batch-ingest.ts --dry-run

# Certification Regression Suite (7 gates + manifest integrity)
npm run cert:regression

# Type Safety Verification (must exit 0)
npx tsc --noEmit

# Production Build Verification (must exit 0)
npm run build

# Active Playwright E2E Suite (CI Quality Gates)
npx playwright test "tests/e2e/"

# Unit & Policy Verification Suites (38 tests)
node --import ./tests/certification/production/esm-loader/register.mjs --test tests/site-visit-policy.test.ts tests/no-storage-hybrid.test.ts tests/pack-pricing-and-rj45.test.ts tests/vendor-pid-matcher.test.ts tests/vendor-spec-brain.test.ts tests/vendor-sync-schedule.test.ts

# HDMI Add-ons Verification Suite (12 active catalog SKUs)
npx tsx scripts/test-hdmi-addons.ts

# Multi-Camera Count Matrix (1-32 cameras across HD, IP, Wireless - 432 permutations)
npx tsx scripts/test-all-counts-matrix.ts

# Storage Physics Parity & Multi-Tier Verification Suite
npx tsx scripts/test-storage-physics-parity.ts

# Profit Waterfall, Services Accounting & Commission Verification Suite
npx tsx scripts/verify-profit-waterfall.ts

# 238-Test Matrix Runner
npx tsx scripts/execute-all-238-tests.ts

# Database Verification Script
npx tsx scratch/verify_db.ts
```

### Reference Documentation
- [`BUSINESS_RULES.md`](./BUSINESS_RULES.md): Master business, pricing, and labor rules.
- [`STATUS.md`](./STATUS.md): Current sprint log and test verification matrix.
- [`docs/CANONICAL_FLOW.md`](./docs/CANONICAL_FLOW.md): End-to-end system wiring map.
- [`docs/ROLE_JOURNEYS.md`](./docs/ROLE_JOURNEYS.md): Persona journeys (Customer, Salesperson, Installer, Partner, Admin).
- [`docs/devops/disaster-recovery.md`](./docs/devops/disaster-recovery.md): Firestore backup and recovery protocol.
- [`docs/devops/incident-response.md`](./docs/devops/incident-response.md): Production incident response procedures.

### Site Visit & Paid Service Call Policy (`lib/geo/site-visit-policy.ts`)
- **Free Site Survey Threshold:** `₹15,000` (`min_amount_for_free_survey`) inside coverage area; below `₹15,000` routes to free Phone/WhatsApp site photo-video assessment or `₹500` Paid Site Visit (adjustable on `₹15,000+` orders).
- **Paid Service Call Charge:** `₹500` (`paid_service_visit_charge`) in `SupportPanel.tsx` & `/api/customer/tickets` (₹0 when active AMC visits remain or `₹15,000+` setup in coverage).
- **Out-of-Coverage & Geo Rules:** `BookSurveyClient.tsx` & `/api/public/book-survey` flag out-of-coverage requests as `coverage_review_pending` for backend verification; Admin manages PINCODE / City / State / Coverage-Area rules in `GeoRulesClient.tsx` and global defaults in `SettingsForm.tsx`.
- **Paid Visit Adjustment, Remote Technician Travel & Cross-Role Sync:** Admin consults nearest technician via `SiteVisitControlPanel.tsx` (`/api/admin/leads/[leadId]/visit-quote`) to quote custom `visit_charge`, `installer_visit_payout`, and `remote_install_travel_surcharge`. When finalized order >= `₹15,000`, previously paid visit charges auto-adjust (`visit_fee_credit_applied`, 15-day validity) or refund cleanly across `QuoteReviewClient.tsx`, `PaymentStagesWidget.tsx`, Razorpay links/orders, Customer `/track/[id]`, Sales `/sales/lead/[id]`, and Installer `/installer/jobs/[id]`, with Same-Day 1-Trip double-travel waiver and Installer `/api/installer/survey-report` feeding 1-click Quote v2 revisions.
- **Variation Pills, Opt-In Checkbox & Settings Cache Invalidation:** `DynamicVariantGenerator.tsx` & `InstantQuotationReview.tsx` Hero display live `₹15,000+` Free Visit vs `< ₹15,000` WhatsApp/₹500 Paid Visit badges + non-blocking `include_site_visit` (`+₹500`) opt-in checkbox + `SiteVisitPolicyModal` (`[फ्री/पेड नियम देखें]`), with `_source_selection` + `geoRules` guaranteeing `₹0.00` card-to-review price parity. `lib/cached-settings.ts` (`admin_settings_v3`) + `mergeAppSettings()` across `quote/[leadId]/page.tsx`, `lib/queries.ts`, and `admin/settings` upgrade legacy `300` defaults to `500`, and `/api/admin/settings` calls `revalidateTag("settings", "max")`.
