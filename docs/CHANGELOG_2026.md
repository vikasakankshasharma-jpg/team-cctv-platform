# TEAM CCTV Platform — 2026 Sprint Milestones & Verification Archive

> **Archived from [`STATUS.md`](../STATUS.md)** on December 20, 2026 to keep the master status scorecard lean and fast to read.
> Contains complete verbatim history of October–December 2026 sprint milestones and verification gates.

---

## 2. October 2026 Sprint Milestones (Completed & Live)

### Milestone 1: Mappls (MapmyIndia) Coverage Foundation (Superseded by Milestone 12)
> *Historical Note: The initial v1 4-quadrant prototype described below was superseded in Milestone 12 by the Universal Sub-Post Office Delivery Micro-Hubs & 3-Tier Layered Geography Standard.*
- **Mappls Engine Integration:** Integrated Mappls SDK for hyper-localized Indian address resolution, district boundaries, and sub-post office coordinates with automatic fallback to Google Maps and OSM.
- **Historical Area Partitioning:** Initially prototyped with 4 quadrant zones (North-West, North-East, South-East, South-West) anchored by prominent local landmarks.
- **Interactive Coverage Visualization:**
  - Red circles: Unselected / Uncovered zones.
  - Blue circles: Selected / Covered zones.
  - "Gen All Quadrants" batch tool for instant generation across entire Tehsils.
- **Tri-Factor Matching Engine:** Validates coverage using Quadrant match, circular operating radius, and admin-drawn polygon boundaries.

### Milestone 2: Two-Tier Referral & Affiliate Ecosystem
- **B2B Business Partners:**
  - Admin-invited trade professionals (shopkeepers, contractors, architects).
  - Dynamic QR codes generated for physical store displays.
  - Commercial terms: 2% commission to partner; 3% instant discount to referred customer.
- **B2C Individual Partners ("Refer & Earn"):**
  - Public self-signup with verified mobile number (WhatsApp OTP).
  - Automated referral code generation and live status tracking.
  - Dynamic downloadable festive/occasion EDMs (Diwali, Holi, New Year, National Days) pre-stamped with the partner's referral code for WhatsApp status sharing.
  - Commercial terms: ₹500 payout per completed site; ₹500 discount for referred customer.
- **Financial Dashboard & Payout Control:** Admin interface tracking payout maturity, overdue alerts, and site sign-off verification.

### Milestone 3: Pro Builder (Custom Build) UX Overhaul
- **Early Lead Capture:** Integrated WhatsApp OTP verified lead capture modal at step 1 before custom configuration, ensuring zero drop-off on technical builds.
- **Mobile Slide-Over Cart:** Built responsive slide-out cart drawer (`showMobileCart`) providing seamless BOM inspection on narrow viewports.
- **iOS Safari Auto-Zoom Fix:** Enforced `text-base sm:text-sm` across all input fields, preventing iOS viewport shift on focus.
- **Single-Option Filter Auto-Collapse:** Cleaned up product catalogs by auto-collapsing filters containing only 1 choice (e.g. CAT6-only).

### Milestone 4: Pricing Engine & Hardware Selection Hardening
- **Recorder (DVR/NVR) Resolution Compatibility & Best-Price Tie-Break:**
  - Engineered `parseResolutionMP` and `getRecorderMaxSupportedMP` in `lib/product-resolver.ts` and wired into `lib/pricing-engine.ts`.
  - Recorders are strictly filtered by resolution capability: $\text{recMaxMP} \ge \max(\text{Camera MP})$. 2MP camera setups pair with $\ge 2\text{MP}$ recorders; 4MP/5MP cameras require $\ge 5\text{MP}$ recorders (2MP DVRs strictly disqualified); 8MP cameras require $\ge 8\text{MP}$ recorders; mixed camera setups size to the highest resolution camera.
  - Cost Optimization Rule: If a 5MP recorder is cheaper than a 2MP recorder in the catalog for a 2MP camera setup, the engine selects the cheaper 5MP recorder (since 5MP recorders backward-compatibly run 2MP cameras). When the 2MP recorder is cheaper (e.g. ₹4,255 vs ₹6,613), the engine selects the 2MP recorder.
  - 100% test pass rate across all 238 permutation tests (`scripts/execute-all-238-tests.ts`).
- **Competitive SMPS Rule:** Reverted brittle regex to enforce competitive "Best Price" selection, picking cheaper higher-channel power supplies when beneficial.
- **SMPS Fallback Math:** Hardened fallback quantity to `Math.ceil(camera_count / max_cameras)`.
- **Multi-PoE Gigabit Uplink:** Integrated Desktop Gigabit Switch logic when total IP cameras exceed single PoE switch capacity.
- **Cable Optimization:** Bundling vs. per-meter evaluation, short-run margin slabs, and SKU-level per-meter pricing.
- **Connectors & Junction Boxes:** Exact formulas (`camera_count * 2` + 2 RJ45 uplink; `camera_count * 1` junction boxes).
- **"Match My Brand" Upsell:** Interactive review section allowing one-click brand unification (Mixed vs. CP Plus / Hikvision) with real-time recalculation.

### Milestone 5: Labor, Installation & Quotation Governance
- **No-Cabling Fitting Rates:** ₹200 HD / ₹300 IP per camera + ₹500 visit charge; systems <= 2 cameras priced at flat ₹500/camera.
- **Site Preparation Flags:** Bitmask support for ladder (₹500), marble (₹400), metal (₹200), furnished (₹300), and heavy drilling (₹600) with strictly zero margin markup.
- **Quotation Versioning:** Automated branch creation (`v2`, `v3`) whenever an installer or salesperson updates site conditions post-survey.
- **Quotation Disclaimer:** Added standard physical site variation disclaimer across web and PDF views.

### Milestone 6: Checkout Pathways & Payment Verification
- **Four Checkout Options:** Pay Full (2% discount), ₹500 3-step token, EMI financing, and Free Site Visit calendar booking (future dates only).
- **Fallback Verification API:** Proactive server-side verification attached to payment success screen, preventing missed bookings due to delayed webhooks.

### Milestone 7: High-Fidelity Postal Boundary & Territory Engine (Pan-India)
- **3-Tier Boundary Resolution Architecture:**
  - **Priority 1 (Verified Google Maps Cadastral Polygons):** Hand-curated 100% Google Maps parity for core urban launch PINs (`KNOWN_PINCODE_POLYGONS` in `lib/geo/pincodePolygons.ts`).
  - **Priority 2 (National Open Postal Boundary Layer):** Pre-extracted vector boundaries covering all 31 Jaipur metro PINs (`OFFICIAL_PINCODE_POLYGONS` in `lib/geo/officialBoundaries.ts`).
  - **Priority 3 (Universal Dynamic Convex Hull):** Groups constituent post offices with a calibrated 1.6 km delivery buffer for any unverified PIN code across all 19,300+ PINs in India.
- **302041 Google Maps Alignment:** 34-vertex cadastral perimeter strictly stopping west of Sirsi & Jaton Ki Dhani along Raj Water Park (`lng: 75.684`) with the Bichpari southern notch (`lat: 26.858`).
- **302012 Jhotwara Realignment:** Replaced the rural 15 km Baori balloon with the true urban commercial perimeter of Jhotwara, Khatipura Railway Station, Niwaru Road, and Nangal Jaisabohara.
- **True Geometric Centroid Engine (`getKnownCentroid`):** Overrides corrupted third-party postal coordinates, locking camera zoom (13.2) and pin-drop markers exactly onto central commercial hubs (Jhotwara Circle, Dhankya-Bindayaka).

### Milestone 8: Google Maps Jaipur Parity & Internal Coverage Persistence
- **Official Cadastral District Boundary Integration (`Mappls GeoAnalytics`):** Integrated `window.mappls.GeoAnalytics()` with `layerName: "district"` and filters `district_name='Jaipur' AND state_name='Rajasthan'` to render the authentic government cadastral boundary directly from Mappls vector servers.
- **Accurate 34-Vertex Fallback Boundary (`JAIPUR_METRO_BOUNDARY`):** Built authentic 34-vertex perimeter in `lib/geo/pincodePolygons.ts` conforming strictly to Jaipur's urban bypass (NH-48, NH-52, Amer hills, Agra Road NH-21, Sitapura RIICO, and Sanganer Airport), eliminating rural ballooning into Chomu and Jamwa Ramgarh.
- **Urban Framing Camera Engine:** Initial map camera locked at coordinates `lat: 26.8950, lng: 75.8100` with zoom `11.8`, providing a tight, focused view of the municipal core matching Google Maps search for Jaipur.
- **Self-Contained Coverage Architecture:**
  - All coverage zones stored in Firestore collection `coverage_zones` with custom polygon vertices and operational radii.
  - All pincode coordinates, sub-post offices, and verified delivery micro-hubs cached permanently in `pincode_cache`.
  - Admin Territory Matrix (`/admin/salespersons`) provides an internal, self-sufficient interface to inspect coverage, identify gaps, and assign zones without consulting external tools.

### Milestone 9: Zero Fake Products & Test Teardown Governance
- **Strict Real-Catalog Invariant:** Verified zero dummy/placeholder items in the active product catalog (68/68 genuine SKUs from CP Plus, Hikvision, Dahua). Prohibited seeding artificial products (e.g. `"Test Camera"`) directly into quote/order pipelines.
- **Mandatory Automated Test Teardown (`afterAll`):** Integrated automatic cleanup blocks across all E2E specs (`e2e-financial-contracts.spec.ts`) to immediately delete test quotes, leads, and invoice fixtures upon completion.
- **Admin UI Test Isolation:** Configured `/admin/leads` to automatically hide synthetic test records (`is_test: true`, `QT-E2E-...`, `9999999999`) by default with an on-demand inspection toggle.
- **Dedicated Test Purge API (`/api/admin/cleanup-test-data`):** Implemented an authenticated admin endpoint to purge orphaned test fixtures and maintain Day-0 database cleanliness.
- **PDF Template Resilience:** Hardened `QuotePDFDocument` in `lib/pdf/quote-pdf.tsx` with fallback subtotal derivation, graceful date formatting, and labor line-item deduplication.

### Milestone 10: Administrative Geo Hierarchy Engine (State → District → Tehsil → PINCODE)
- **4-Tier Administrative Structure:** Replaced flat, arbitrary city strings with a structured 4-level Indian administrative model (`State` → `District` → `Tehsil` → `PINCODE (Active vs Inactive)`).
- **Core Active Set & Granular Serviceability:** Locked core urban Jaipur launch PINs (`302001`, `302012`, `302017`, `302029`, etc.) as active, while accurately designating peripheral/rural tehsils (`303702` Chomu, `303901` Chaksu, `303108` Kotputli, `303301` Bassi) and unserved expansion hubs (`342xxx` Jodhpur, `324xxx` Kota, `305xxx` Ajmer, `110041` Nangloi, `422305` Dindori) as inactive.
- **Public API Resolution (`/api/pincode/[pin]`):** Upgraded to check Firestore collection `geo_pincodes` overrides and static baseline hierarchy. Eliminates blind district-wide serviceability assumptions and attaches resolved `tehsil`, `district`, and `state` metadata to all impressions and quotes.
- **Regional Expansion Hub (`/admin/expansion`):** Upgraded `ExpansionClient.tsx` with an interactive 4-tier tree explorer featuring single-PIN active/inactive toggle switches, 1-click bulk Tehsil activation/deactivation, demand density scores, and a "+ Add PIN Code" registration modal.
- **Enriched Waitlist CRM:** Enhanced the unserved waitlist database with dedicated columns for State, District, and Tehsil alongside individual PIN codes.

### Milestone 11: Authoritative 4-Quadrant Micro-Zone Hardening & Database Sanity
- **Eliminated AI Hallucinations in Micro-Zones:** Resolved critical bug where early automated scripts copy-pasted generic central government landmarks (Raj Bhawan, Vidhan Sabha, 22 Godown, Secretariat) across unrelated peripheral PINs (e.g. Jhotwara `302012` showing Raj Bhawan, Bani Park `302016` showing World Trade Park, Mansarovar `302019` showing Sindhi Camp, Vaishali Nagar `302021` showing Collectorate Circle).
- **Master Verified Quadrant Registry (`lib/geo/jaipurQuadrants.ts`):** Engineered authoritative 4-quadrant micro-zone dictionary covering all 38 Jaipur urban and metro PIN codes (`302001` through `302049`) with verified authentic landmarks (e.g. Jhotwara `302012` correctly partitioned into Niwaru Road, Lata Circle, Khatipura Tiraha, and Jhotwara Industrial Area).
- **Purged Corrupted Coordinates from Firestore:** Executed migration script `scripts/reseed-verified-jaipur-quadrants.js` purging invalid out-of-bounds `sub_areas` coordinates (erroneously located in Lucknow, Delhi, Gujarat, and Telangana) and synchronizing Firestore's `pincode_cache` with verified local data.
- **Full Journey Integration:** Injected verified quadrants across `/api/admin/geo`, `/api/pincode/[pin]`, and `SalespersonsClient.tsx`, ensuring both the admin territory editor and customer quote flows reflect 100% accurate local colony data.

### Milestone 12: Universal Sub-Post Office Delivery Micro-Hubs Architecture (All-India Applicability)
- **Eliminated Artificial Compass Quadrant Convention:** Upgraded from rigid, artificial 4-quadrant compass points (`North-West`, `North-East`, `South-West`, `South-East`) to **Authentic Sub-Post Offices (S.O.) and Branch Offices (B.O.) with Local Communicating Names** (e.g., Niwaru Road, Lata Circle, Khatipura, Bandra West, Koramangala, Talwandi Kota).
- **Universal India Post Generator for All 19,000+ PIN Codes:** Upgraded `/api/pincode/[pin]` to dynamically extract and rank official Sub-Post Offices and Branch Offices directly from India Post data, discarding fragile LLM generation and fake quadrant fallbacks.
- **Dynamic Delivery Beat Scaling (1 to 8 Hubs):** Replaced fixed 4-box assumptions with dynamic capacity, cleanly accommodating single-office PINs (e.g. Bandra West 400050, SMS Hospital 302005) and multi-beat tehsils with up to 8 delivery beats.
- **Radial Marker Dispersion & Dynamic Consolidation:** In `SalespersonsClient.tsx`, interactive map markers calculate radial geometric dispersion ($2\pi \cdot i / N$) for any arbitrary number of hubs, while parent PIN consolidation dynamically tracks the total hub count of that PIN.
- **Intelligent Lead Address Matching:** Upgraded `lib/territory.ts` to tokenize local communicating names (e.g. splitting `/`, `&`, `,`), enabling customer street addresses to match technician beats automatically.

### Milestone 13: Map Canvas Visibility Resilience, Halo Visibility Toggle & Auto-Trace Polygon Enclosure
- **Leaflet Modal Lifecycle Hardening:** Solved the blank/gray map canvas glitch inside animated Next.js modals by introducing an automated `ResizeObserver` on the map container and staggered `map.invalidateSize()` calls (0ms, 100ms, 300ms, 700ms) that execute as CSS transitions settle.
- **Google Maps High-Performance Road & Satellite Tile Engine:** Connected the interactive canvas directly to Google Maps via the project's configured `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, completely eliminating CartoDB and purging all "API KEY REQUIRED" watermarks. Integrated a floating basemap switcher on the map canvas allowing admins to seamlessly toggle between **Google Roads**, **Google Satellite (Hybrid)**, and **OpenStreetMap (OSM)**.
- **Global CSS Leaflet Injection:** Ensured `leaflet/dist/leaflet.css` and explicit `.leaflet-container`, `.leaflet-tile-pane`, and `.leaflet-tile-container img` rules are bundled directly in `app/globals.css`.
- **1-Click Micro-Hub Halos Toggle:** Added an interactive `Halos: ON / OFF` toggle in the territory editor toolbar. Admins can suppress the 850m micro-service radii rings at will for a clean, unobstructed view when examining street boundaries or drawing polygon perimeters.
- **1-Click ⚡ Auto-Trace Polygon Territory:** Integrated `handleAutoTracePolygon` (using monotone chain `convexHull` from `lib/geo/pincodePolygons.ts`). Admins can select any combination of delivery hubs and click one button to instantly enclose them in a tight convex polygon (8-14 vertices), eliminating tedious manual perimeter clicking.
- **100% Database Sanitization:** Purged all remaining legacy compass records across Firestore `pincode_cache`, establishing a 0-compass invariant across the entire system.

### Milestone 15: Universal Full Map View Architecture Across Platform
- **Universal Fullscreen Experience:** Implemented synchronized Full Map View toggles across every map interface in the platform (`CoverageAreaMapEditor`, `CoverageMapCanvas`, `SalespersonsClient` Coverage Modal, `TerritoryMatrix`, and `MapplsBoundaryMap`).
- **Coverage Modal Maximization (`SalespersonsClient`):** Added a dedicated modal maximize/restore icon button in the dialog header, expanding the zone creation dialog to `97vw x 96vh` with a `560px` canvas.
- **Coverage Editor Fullscreen Canvas (`CoverageAreaMapEditor`):** 1-click 'Full Map View' button in both the top toolbar and on the map canvas, instantly expanding the editor into a panoramic workspace (`fixed inset-0 z-[9999]`) with an Escape key listener and exit banner.
- **District Boundary Fullscreen View (`TerritoryMatrix` & `MapplsBoundaryMap`):** 1-click full-screen expansion for Mappls choropleth maps, automatically invoking `.resize()` on Mappls/Leaflet instances to fill 100% of the display.
- **Google Maps Infrastructure Standardization:** Upgraded all fallback maps (`LeafletMapFallback.tsx`) to authentic Google Maps tiles using `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.

### Milestone 16: Interactive Delivery Hub Filtering & Footprint Isolation (All / Covered / Uncovered)
- **Eliminated Marker Clutter:** In dense urban districts with 100+ delivery hubs (e.g. 104 hubs in Jaipur, 463 hubs in district searches), intermixed green and red markers created cognitive overload when planning or auditing technician territories.
- **3-State Interactive Hub Filter Control:** Converted static text chips into interactive pill buttons in `CoverageAreaMapEditor.tsx` with identical visual labels matching user workflows:
  - `All ({totalCount})`: Displays entire district delivery hub network.
  - `● {coveredCount} Covered (Green)`: Isolates active, claimed delivery hubs with green pulse indicators; suppresses red uncovered hubs to inspect verified service continuity.
  - `● {uncoveredCount} Uncovered (Red)`: Isolates unassigned colonies and coverage gaps with red indicators; suppresses green hubs so expansion targets and service holes stand out clearly.
- **Synchronized Dual-Layer Filtering (`SalespersonsClient.tsx`):** Filter state is seamlessly synchronized between the Map Canvas and the PINCODE / Hub Matrix below the map:
  - Filtering to `Covered (Green)` filters both map markers and the PIN table to only show covered PINs and delivery beats.
  - Filtering to `Uncovered (Red)` isolates uncovered gaps on the map and shows only unassigned PINs/beats in the list below.
  - Quick filter buttons added directly into the "Available PINCODEs" section header for 1-click filtering anywhere in the modal.
- **Bi-directional Toggle & Instant Reset:** Clicking an active filter tab toggles it back to "All"; an explicit `Reset Filter` link provides 1-click reset; and a floating badge on the map canvas (`Showing X Hubs [✕]`) gives full situational awareness even in fullscreen mode.
- **Seamless Action Synergy:** Works synchronously with `⚡ Auto-Trace Territory` (enclosing covered hubs) and `🛡️ Claim All Uncovered` (batch-claiming the visible uncovered set).

### Milestone 17: 4-Tier Geographic Cascader for Technician Onboarding & Profile Management (State → District → Tehsil → PINCODEs)
- **Eliminated Manual PIN Entry Bottlenecks:** Replaced flat, error-prone manual 6-digit text inputs (`serviceable_pincodes_raw`) with a structured 4-tier geographic cascader component (`TerritoryPincodeSelector.tsx`).
- **Comprehensive Modal Integration:** Embedded into both Modal 1 (Onboard Technician Modal) and Modal 2 (Edit Profile & Territory Modal) in `InstallersClient.tsx`, expanding modal dialogs to `max-w-2xl` for spacious, modern ergonomics.
- **Operational Truth Filtering (Active-Only by Default):**
  - **Single Source of Truth:** Connected directly to the Authoritative Geo Hierarchy Engine (`/api/admin/geo/hierarchy`).
  - **Zero-Clutter Active Flow:** By default, filters out all non-operational states and inactive districts. Shows only States with `active_count > 0` (currently Rajasthan), Districts with active coverage (Jaipur), Tehsils with active PINs (Jaipur Urban, Sanganer, Amer, Jhotwara), and the 20 core urban launch PINCODEs.
  - **Seamless On-Demand Expansion:** When an admin activates a new state, district, or tehsil via `/admin/expansion` (e.g. bulk activating Nashik in Maharashtra or South Delhi), that territory immediately lights up in the installer cascader with 0 code changes.
  - **Expansion / Pre-launch Mode Toggle:** An interactive header pill (`[ShieldCheck: Active Territories Only] <-> [Compass: Showing Expansion Zones]`) enables admins to provision technicians in upcoming expansion hubs ahead of city launches.
  - **Direct Expansion Hub Link:** Integrated quick link `[Expansion Hub ↗]` directly to `/admin/expansion` for 1-click territory activation.
- **Dynamic 4-Tier Administrative Flow:**
  - **Tier 1 (State):** Searchable dropdown loaded from Geo Hierarchy (`/api/admin/geo/hierarchy`), defaulting to Rajasthan with active PIN count badge.
  - **Tier 2 (District):** Searchable dropdown showing active operational districts (Jaipur).
  - **Tier 3 (Tehsil):** Searchable dropdown showing active revenue tehsils with live counts (`Jaipur Urban (17 PINs)`, `Sanganer (1 PIN)`, etc.).
  - **Tier 4 (PINCODEs):** Interactive card grid displaying 6-digit codes enriched with authentic colony anchors from `JAIPUR_VERIFIED_QUADRANTS` and postal office data (e.g., `302012 (Khatipura / Jhotwara)`, `302019 (Mansarovar / VT Road)`, `302020 (Vaishali Nagar / Chitrakoot)`).
- **1-Click Batch Actions & Productivity:**
  - `+ Select All ({count})`: Instantly claims all currently filtered PINs in the tehsil/district.
  - `Deselect in View`: Removes visible PINs from technician territory.
  - `✕ Clear All`: Resets assigned territory with 1 click.
  - Quick Search Filter: Real-time search across PIN codes and colony names.
- **Two-Way Synchronized Manual Paste Fallback:** Collapsible `[Paste PINs / Raw Editor]` allows pasting raw comma, space, or newline-separated PIN lists (e.g. from WhatsApp or spreadsheets) that automatically parses and syncs with the interactive chips in real time.
- **Assigned Pincodes Badge Bar:** Live wrap of assigned PIN badges with 1-click `✕` removal buttons.
 
### Milestone 14: On-Demand State & District Provisioning & Zero Inactive Clutter Baseline
- **Clean Operational Baseline:** Removed mock placeholder states (Delhi, Maharashtra) and unlaunched districts from the default baseline. Only operational launch state (Rajasthan) and active district (Jaipur) appear by default.
- **Top Action Toolbar:** Added `+ Add State`, `+ Add District`, and `+ Add PIN Code` buttons.
- **Contextual State & District Actions:**
  - `+ Add District` directly on any State header card (pre-selects that state in the import modal).
  - Remove State (`Trash2`) for custom imported states.
  - Remove District (`Trash2`) for custom imported districts.
- **Automated 4-Tier Provisioning Modals:**
  - **Add State Modal:** Admin selects from all 36 Indian states & union territories, selects the launch district, and provisions all official PIN codes and AI-classified tehsils with full 4-tier architecture.
  - **Add District Modal:** Admin selects an active state, picks from unadded official districts in that state, and instantly generates the 4-tier tree with 1-click bulk Tehsil activation switches.
- **Installer Territory Cascader Integration:** Any newly provisioned state, district, or PIN automatically becomes available in the installer assignment tool once active.

### Milestone 18: Comprehensive Recorder Resolution & Cost Optimization Engine
- **Technical Resolution Compatibility:** Enforced $\text{recMaxMP} \ge \max(\text{Camera MP})$ invariant across all hardware selection workflows.
  - Camera 2MP $\rightarrow$ Minimum 2MP DVR/NVR (or cheaper 5MP if available).
  - Camera 4MP / 5MP $\rightarrow$ Minimum 5MP DVR/NVR (2MP units strictly disqualified).
  - Camera 8MP (4K) $\rightarrow$ Minimum 8MP DVR/NVR.
  - Mixed setups (e.g., 3x 2MP + 1x 5MP) $\rightarrow$ Minimum 5MP DVR/NVR (sized to the highest camera resolution in the quote).
- **Cost Optimization Tie-Break:** Cheaper higher-spec recorders take precedence (e.g. 5MP DVR chosen over 2MP DVR if priced lower, saving customer cost while running 2MP cameras natively).
- **238 Permutations Pass:** Validated with 238/238 automated matrix tests in `scripts/execute-all-238-tests.ts`.

### Milestone 19: IP Quotation Engine Resilience (4-Channel NVR, PoE Switches & IP Labor)
- **Firestore Soft-Deletion Query Fix:** In `hooks/useRealtimeInventory.ts`, removed `where("is_deleted", "==", false)` from the live Firestore snapshot query. Because Firestore indexes omit documents missing the `is_deleted` property, 4Ch, 8Ch, and 16Ch NVRs and PoE switches were previously invisible to clients. Switched to fetching active items and filtering soft deletions in memory (`.filter(p => p.is_deleted !== true)`). Backfilled `is_deleted: false` to all Firestore catalog products.
- **PoE Switch String Parsing:** In `lib/pricing-engine.ts` and `lib/product-resolver.ts`, fixed PoE keyword detection by concatenating both `technical_name` and `display_name` (`${a.technical_name || ""} ${a.display_name || ""}`). Prevented manufacturer model codes (e.g. `BB-PES4`) from masking PoE keywords and misidentifying PoE switches as Analog SMPS.
- **Standard IP Labor Baseline:** Set baseline IP installation and termination rate to ₹500/camera in `lib/pricing-engine.ts`, correctly billing IP labor instead of defaulting to the HD rate of ₹400/camera.
### Milestone 20: Full Hardware Isolation, Port Sizing & Firestore Normalization
- **Database Attribute Normalization:** Audited and normalized all 65 live Firestore catalog products in `team-cctv-live-8294`. Repaired missing `channels`/`max_cameras` attributes on power devices (`POE-BUD-4CH`, `POE-BUD-8CH`, `POE-DLINK-16CH`, `SMPS-BUD-8CH`, `SMPS-CPP-8CH`) and recorders (`DVR-CPP-4CH-5MP`, `DVR-CPP-8CH-2MP`, `DVR-CPP-16CH-2MP`, `NVR-CPP-32CH`). Normalized `storage_capacity_tb` on HDDs and `form_factor` on dome/bullet cameras. Audit confirmed 0 anomalies remaining.
- **Canonical Channel & Port Capacity (`getProductChannelCapacity`):** Implemented multi-tier capacity detection across `lib/product-resolver.ts`, `lib/pricing-engine.ts`, and `store/configurator.ts`, inspecting `channels`, `max_cameras`, `network_ports`, and regex pattern `(\d+)\s*(?:ch|port|channel|channels|ports)`.
- **Zero-Trust Pinned Hardware Validation:** Hardened `resolveRecorder`, `resolveTransmission`, `resolveHDD`, and `store/configurator.ts` to strictly validate pinned overrides against technology compatibility, channel capacity, resolution limits, and soft-delete exclusion (`is_deleted !== true`). Any cross-technology mismatch (e.g. Analog SMPS pinned for IP cameras) or oversized recorder on small systems is instantly dropped and auto-resolved.
- **PoE Switch Port Tier Sizing:** Enforced strict port-tier ascending sorting for IP PoE switches ($4\text{-port} < 8\text{-port} < 16\text{-port}$) before price, ensuring 4-camera setups resolve to a 4-port PoE switch (₹1,080 / ₹1,350) and never a 16-port switch. HD SMPS units prioritize lowest cost within qualifying capacities.
- **100% Invariant & Matrix Verification:** Validated 238/238 automated matrix test permutations and dedicated resolution invariant test suite covering IP/HD separation, pinned misconfiguration recovery, and recorder resolution sizing.

### Milestone 22: Mixed Camera Count Synchronization, Power Brand Matching & Currency Precision
- **Total Camera Count Truth Invariant:** Fixed critical desynchronization where mixed camera configurations (e.g., 3 Outdoor Bullet + 2 Indoor Dome = 5 cameras) passed initial 2-camera counts into hardware resolvers. Now, total active cameras are automatically calculated and synchronized across `calculateHardware`, `resolveRecorder` (sizing to 8Ch NVR), `resolveHDD` (daily GB for 5 cameras), `resolveTransmission` (sizing to 8-port PoE switch at qty 1), and `InstantQuotationReview` top card and labor badges.
- **Power Device Brand Matching:** Enhanced `resolveTransmission` to evaluate `selection.brand_preference`. Quotes with CP Plus selected now cleanly resolve to CP Plus PoE switches (e.g. CP Plus 8-Port PoE Switch @ ₹2,875) instead of defaulting to Budget Brand.
- **Currency Symbol Encoding:** Eliminated corrupted `?` character in cable remainder line items (`@ ?30/m`), replacing it with standard Indian Rupee symbol `₹` (`@ ₹30/m`).
- **Labor Rate Alignment:** Updated Firestore `settings/app_config` to peg IP installation labor at ₹500/camera and HD labor at ₹400/camera in strict accordance with `BUSINESS_RULES.md`.

### Milestone 23: Complete HDMI Cable Catalog & Multi-Option Expansion
- **Comprehensive HDMI Cable Range:** Expanded the CCTV add-on accessories catalog from a single 3-meter option to the full market range:
  - 1.5 Meter (`HDMI-1.5M`, Compact, ₹84 +GST)
  - 3 Meter (`HDMI-3M`, Essential, ₹168 +GST)
  - 5 Meter (`HDMI-5M`, Extended, ₹252 +GST)
  - 10 Meter (`HDMI-10M`, Long Run, ₹420 +GST)
  - 15 Meter (`HDMI-15M`, Pro Length, ₹630 +GST)
  - 20 Meter (`HDMI-20M`, Max Range, ₹910 +GST)
- **Live Catalog Price Synchronization:** Updated `InstantQuotationReview.tsx` so add-on cards dynamically resolve prices directly from `products` collection (`products.find(p => p.id === acc.id || p.sku === acc.id)?.unit_price || fallbackPrice`). Card prices, BOM line item rates, and gross totals are guaranteed 100% synchronized.
- **Smart Length Switching in Configurator:** Enhanced `toggleAddon` in `store/configurator.ts` to enforce mutual exclusivity across HDMI cable lengths. Selecting an HDMI length automatically switches out any previously selected length, preventing duplicate billing for single-recorder setups.
- **Catalog Add-on Merging & Fallback Defense:** Dynamically merged all active catalog accessories from `products` and `addons` in `InstantQuotationReview.tsx`, and implemented `FALLBACK_CATALOG` in `lib/pricing-engine.ts:calculateAddons` ensuring offline/mock resilience.
### Milestone 25: Wireless CCTV Multi-Camera Storage & Labor Architecture
- **MicroSD Card Multiplication:** Wi-Fi cameras record locally on dedicated MicroSD cards (1 card per camera). The pricing engine enforces `qty = camera_count` for pure wireless setups, and `qty = wifi_camera_count` for hybrid setups.
- **H.265 Bitrate & Mode Estimation:** Storage capacity is dynamically calculated using H.265 baseline daily consumption with intelligent mode multipliers (Smart Motion = `0.40`, Continuous 24×7 = `1.0`).
- **Dedicated Wireless Labor:** Added `labor_wireless_pro_per_camera` pegged at ₹349/camera for professional Wi-Fi camera wall/ceiling mounting and app configuration, with a 100% free DIY Delivery option (`₹0`).
- **Strict Wired Hardware Exclusion:** Pure wireless configurations strictly exclude DVRs, NVRs, SMPS units, PoE switches, BNC/DC/RJ45 connectors, and coaxial/LAN cabling.

### Milestone 26: Mandatory Wi-Fi Connectivity Check & 4G/5G Router Flow (Option B)
- **Wi-Fi Connectivity Invariant:** Wi-Fi cameras require an active broadband Wi-Fi connection to operate.
- **Guided Connectivity Check:** The configurator prompts customers selecting Wireless technology (or adding Wi-Fi cameras in hybrid setups) to verify if a working Wi-Fi connection is available at the installation site.
- **Automated Router Injection:** If the customer does NOT have Wi-Fi, the quotation engine automatically adds a high-speed 4G/5G SIM Wi-Fi Router (`ACC-4G-ROUTER` @ ₹1,885) to the quotation BOM, ensuring a fully operational standalone system out of the box.

### Milestone 27: Solar CCTV Camera Architecture
- **Integrated Unit Invariant:** Standardized rule: Solar CCTV cameras are engineered as complete all-in-one systems with the solar panel and mounting bracket bundled inside the camera box.
- **Zero Separate Solar Panel Charge:** Solar panels are strictly prohibited from being billed or quoted as separate add-on accessories.

### Milestone 28: Mega Compu World CP Plus PTZ & 4G Camera Catalog Expansion
- **6 Top-Selling Models Added to Firestore:** Integrated genuine, high-demand CP Plus cameras from Mega Compu World:
  1. `CAM-CPP-WIFI-E28Q`: CP Plus 2MP Wi-Fi PT Camera with Two Way Talk (CP-E28Q) @ ₹2,429
  2. `CAM-CPP-4G-R33T`: CP Plus 3MP 4G Smart Full Color Bullet Camera with 2-Way Audio (EZ-R33T) @ ₹2,593
  3. `CAM-CPP-WIFI-E31Q`: CP Plus 3MP Wi-Fi PT Camera with Two Way Talk (CP-E31Q) @ ₹2,989
  4. `CAM-CPP-WIFI-E38Q`: CP Plus 3MP Wi-Fi PT Camera with Two Way Audio (CP-E38Q) @ ₹3,104
  5. `CAM-CPP-4G-S35T`: CP Plus 3MP 4G PT Camera Night Color with Two Way Talk (EZ-S35T) @ ₹3,827
  6. `CAM-CPP-WIFI-Z45Q`: CP Plus 4MP Quad HD Wi-Fi PT Camera Night Color with Built-in Siren (CP-Z45Q) @ ₹4,485

### Milestone 29: Inbuilt Speaker Capability & Dynamic MicroSD Capacity Selector (with Safety Caps)
- **Inbuilt Speaker Hardware Option:** Added `Inbuilt Speaker` (`has_speaker`) checkbox in the Admin Product Modal right next to `Audio Mic`. Checking it automatically flags `has_speaker: true` and activates `has_audio: true` for 2-way talk.
- **Dynamic MicroSD Capacity Selector:** Added interactive capacity selector (`[ 128 GB (Default) ]`, `[ 256 GB ]`, `[ 512 GB ]`) when `SD Slot` is checked in the Admin Modal, safely defaulting to **128 GB**.
- **Pricing Engine Hardware Safety Cap:** In `resolveHDD`, candidate MicroSD cards are capped by `cameraProduct?.max_sd_capacity_gb || 128` to guarantee that oversized incompatible cards (e.g., 256GB/512GB) are never quoted for cameras that only support 128GB.
- **Admin Inventory Table Badges:** Displaying `2-Way Talk` (purple) / `Mic` (blue) and `SD: 128GB/256GB` (amber) badges in the product specs column.
- **Firestore Database Synchronization:** Backfilled all existing cameras with SD slots and two-way talk across the database.

### Milestone 30: Form Factor Modernization (PT vs PTZ vs Multi-Lens Multi-Sensor Architecture)
- **Elimination of Ambiguous Form Factor:** Replaced flawed `"Indoor / Outdoor 360° PTZ (Pan/Tilt)"` option with distinct, industry-standard options:
  - `Indoor Ceiling Dome` (`dome`)
  - `Outdoor Bullet (Weatherproof)` (`bullet`)
  - `Indoor Pan & Tilt (PT)` (`indoor_pt`)
  - `Outdoor Pan & Tilt (PT)` (`outdoor_pt`)
  - `Commercial PTZ (Motorized Optical Zoom)` (`ptz`)
  - `Multi-Lens Multi-Sensor (Dual / Triple / Quad)` (`multi_lens`)
  - `Turret / Eyeball` (`turret`)
  - `Wire-Free / Battery Powered` (`wire_free_battery`)
  - `Smart Video Doorbell` (`video_doorbell`)
- **PT vs. PTZ Technical Isolation:**
  - Standard rotating cameras with fixed lenses are classified as **PT (Pan & Tilt)** (`is_pt: true, optical_zoom_x: 0`).
  - Cameras with motorized optical zoom lenses are classified as **PTZ** (`is_pt: true, optical_zoom_x > 1`).
- **Comprehensive Multi-Lens Architecture Sub-Panel:**
  - Added dedicated Multi-Lens configuration UI when `multi_lens` or `is_dual_lens / is_triple_lens / is_quad_lens` is active.
  - Configures **Lens Count** (2 Dual, 3 Triple, 4 Quad), **Archetype** (Fixed + PT, Fixed + Optical PTZ, Panoramic Stitched, Multi-Directional), **Per-Lens Breakdown** (`lens_breakdown`), **NVR Channels Used** (`nvr_channels_consumed`: 1 to 4), and **Recording Streams Multiplier** (`recording_streams_count`: 1 to 4).
- **Engine Sizing & Storage Synchronization:**
  - `lib/configuration-engine.ts` sizes NVR channels based on `nvr_channels_consumed` (e.g. 2 dual-lens IP cameras using 2 channels each size to 4-channel NVR; 3 size up to 8-channel NVR).
  - Multi-stream recording multiplies daily gigabyte rates so MicroSD/HDD storage recommendations are never cut in half.
  - `lib/product-resolver.ts` and `lib/pricing-engine.ts` isolate indoor plastic PT cameras from outdoor weather requirements and cleanly match PT vs PTZ vs Multi-Lens.

### Milestone 32: Hybrid CCTV Systems Architecture (Wired + Wireless in Single Quotation)
- **Guided Setup & Pro Builder Hybrid Integration:**
  - In Guided Setup Wizard (`WizardClientV2.tsx`), Step 0 explicitly highlights `+ Wi-Fi Support` on wired systems, allowing customers to add Wi-Fi cameras in Step 1 alongside indoor and outdoor wired cameras.
  - In Pro Builder (`ProBuilderClient.tsx`), Step 1 features a dual sub-tab switcher: `[Wired {technology} Cameras]` vs `[+ Add Wireless / 4G]` with informative callouts explaining the benefits of wireless cameras for remote gates, terraces, or garden perimeter spots.
- **Sizing NVR/DVR Strictly to Wired Cameras:**
  - Implemented channel capacity checks that evaluate `wiredCamCount` rather than total camera count, recognizing that wireless cameras record to onboard MicroSD cards and stream over the network rather than consuming physical DVR/NVR BNC or PoE channels.
- **Dual-Storage Co-Allocation (Surveillance HDD + Dedicated MicroSDs):**
  - Pro Builder Step 3 features dual-storage guidance and sub-tab filters (`All Storage`, `Surveillance HDDs`, `MicroSD Cards`), allowing simultaneous allocation of a central Surveillance HDD (qty 1) and dedicated MicroSD cards (qty = `wirelessCamCount`).
- **Zero-Transmission for Wireless Hardware:**
  - Connectors (RJ45/BNC), cabling coils, and power devices (PoE/SMPS) size strictly to `wiredCamCount`, preventing unwarranted cabling and power costs for wireless cameras with local wall plug adapters.
- **Independent Installation Labor Billing:**
  - Hybrid quotations separate labor into `PRO_INSTALL_IP`/`PRO_INSTALL_HD` for wired cabling/mounting and `PRO_INSTALL_WIRELESS` (₹349) / `PRO_INSTALL_DIY` (₹0) for wireless fitting.
- **Server Parity & Automated Verification:**
  - Updated `app/api/quote/save/route.ts` to identify wireless cameras via both SKU and `technologies` array.
  - Automated unit test suite (`scripts/test-wireless-storage-multiplication.ts`) verified with 25/25 passing tests (100% pass rate).

### Milestone 33: Competitor Price Match Guarantee, Deal Desk & Self-Healing Baseline Engine (November 2026)
- **Self-Healing Baseline Quotation Engine (`lib/baseline-quote.ts`):**
  - Implemented `getOrCreateLeadQuote(leadOrQuoteId)` to deterministically synthesize server-authoritative quotations with 8 line items from `wizard_answers` if no quote document was created prior to price match upload or checkout.
  - Hardened CRM quote route (`/api/crm/quotes/[quoteId]`), PDF download streaming (`/api/quote/[quoteId]/download`), and PDF URL resolver (`/api/quote/[quoteId]/pdf`).
  - Fixed production lead `TMHfOybvSJ9OGof9xRoE` (Rakesh, 8 cameras) live in production: returned 200 OK, ₹45,286, 8 items, PDF streaming 6,496 bytes.
- **Contextual On-Card Anchoring & Floating Popup Deprecation:**
  - Permanently deleted `components/quotation/PriceMatchPopup.tsx` (the unanchored 45-second floating popup) and removed its references from `ConfiguratorView.tsx`.
  - Replaced with 100% on-card contextual action button `"Lower competitor quote? Match Price"` inside `PriceMatchModal.tsx`, guaranteeing all submissions carry `selected_package_title` and `selected_package_price`.
- **Admin Deal Desk & WhatsApp Counter-Pitch:**
  - Integrated Deal Desk in `/admin/leads/[leadId]` showing side-by-side comparative economics (Catalog vs. Competitor, variance, and counter-strategy options: Match Exact, Beat by ₹500, Custom Counter).
  - Built 1-click WhatsApp counter-pitch generator highlighting 100% Pure Solid Copper Cables and Genuine Surveillance Storage.
  - Enforced strict safety invariant: Zero occurrences of `"2 years onsite warranty"` or `"2 year onsite warranty"` across all customer-facing copy.
- **End-to-End Verification:**
  - Full 7-Phase Customer Cycle Lifecycle Test (`scripts/test-full-customer-lifecycle-e2e.ts`) passed 100%.
  - Playwright UI test (`tests/new-features.spec.ts`) passed 100%.
  - Production deployment `dpl_BwWkqaYJfcCXkb1UoEfgYJA7viJc` active and verified live on `cctvquotation.com`.

---

### Milestone 34: Sales & CRM Lead Urgency & Omnichannel Alignment (November 2026)
- **Omnichannel Site Work Urgency Capture:**
  - **Guided Setup (Step 4):** Embedded dedicated urgency selector card (*When do you want work done on your site?*) with 4 visual choice tiers: `⚡ ASAP (1-2 Days)`, `📅 Within a Week`, `🗓️ This Month (Construction)`, and `🔍 Just Planning`.
  - **Build Your Own Setup (Pro Builder Step 6):** Embedded urgency selector before contact verification to prevent lead prioritization leakage for custom builds.
  - **WhatsApp Omnichannel Bot (`ASK_TIMELINE`):** Added Question 9 of 9 interactive quick-reply button menu before postal code capture, updating Firestore leads with priority eagerly.
  - **Compare Mode & Configurator:** Synchronized `installation_timeline` across state machines, BOM cards, and quote snapshots.
- **Automated CRM SLA Prioritization Engine:**
  - Mapped canonical timelines: `asap` / `immediately` ➔ `HOT` (1-hour SLA, 15m dynamic breach timer); `week` ➔ `HOT` / `WARM` (24-hour SLA, 60m timer); `month` ➔ `WARM`; `research` ➔ `NURTURE` (3-day SLA).
  - Wired auto-queueing into `followup_tasks` collection upon lead creation, alerting sales queue without manual intervention.
- **Admin & Field Workspace Synchronization:**
  - **Admin Table (`/admin/leads`):** High-visibility urgency badges + 1-click WhatsApp chat action button (`💬`) on every row.
  - **Lead 360 Header (`/admin/leads/[leadId]`):** Permanent top-level site work timeline indicator alongside payment and B2B tags.
  - **Kanban Pipeline Board:** Added colored urgency badges to every draggable lead card across all columns.
  - **Lead Details Drawer:** Integrated dedicated site work timeline review block.

---

### Milestone 35: Dual-Entity Beat Planning, Route Optimization & Inactivity Aging (November 2026)
- **Dual-Entity Route Architecture (Customer Leads + B2B Channel Partners):**
  - Integrated B2B Promoters (electricians, interior designers, architects, hardware dealers) into the route planning engine alongside customer site survey leads.
  - Implemented proximity discovery for on-the-way partner check-ins during customer survey trips.
- **Inactivity Aging Engine (`lib/inactivity-tracker.ts`):**
  - Tracks `last_visited_at`, `last_called_at`, `last_whatsapp_at`, and `last_contacted_at` across both `leads` and `promoters`.
  - Visual status badges: `🟢 Active (<7d)`, `🟡 Due Soon (7-14d)`, `🔴 Overdue (>14d)`, and `⚠️ Never Contacted`.
  - Zero-paperwork touchpoint auto-logging: Clicking `💬 WhatsApp` or `📞 Call` automatically posts to `/api/crm/touchpoint`, updating the timestamp and resetting the inactivity clock without manual reporting.
- **Interactive Territory Beat Planner Workspace (`components/crm/BeatPlannerWorkspace.tsx`):**
  - Day schedule broken down into 3 canonical time slots (`Morning 09:30 AM – 01:00 PM`, `Afternoon 01:30 PM – 05:00 PM`, `Evening 05:30 PM – 08:00 PM`).
  - Neglected Accounts Backlog tab highlighting overdue partners and leads with days counter.
  - Dual-entity Google Map with numbered stop markers, polyline route, nearby B2B partner diamonds, and 1-click Google Maps Navigation (`buildGoogleMapsMultiStopUrl`).
  - VRPTW Route Auto-Optimization: Traveling Salesperson Problem heuristic minimizing round-trip drive kilometers.
  - Geofenced Visit Check-In modal (`📍 Check In`) recording meeting notes and timestamps.
- **Admin & Salesperson Integration:**
  - Mounted Admin workspace at `/admin/beat-plans` with sidebar navigation.
  - Mounted Field Sales workspace at `/salesperson/route`.
  - Added inactivity aging badges to Admin Leads table (`/admin/leads`) and Promoters table (`/admin/promoters`).

---

### Milestone 36: Configuration Tool Inventory Grouping, Storage Normalization & Multi-Category Visibility (November 2026)
- **Canonical Storage Type Normalization (`getStorageTypeNormalized`):**
  - Resolved string enum mismatch where Admin Portal (`/admin/products`) saves drives as `Surveillance HDD`, while Configurator expected `Hard Disk`.
  - Dynamically bridges `Surveillance HDD`, `Hard Disk`, and `HDD` into canonical `Hard Disk`, restoring all active Budget Brand drives (500GB, 1TB, 2TB, 4TB) alongside Seagate drives.
  - Normalizes `Micro SD`, `MicroSD`, and `SD Card` into canonical `Micro SD`.
- **Numeric Storage Capacity Sorting (`parseCapacityInGB`):**
  - Replaced alphabetical capacity sorting (`["1TB", "2TB", "4TB", "500GB"]`) with numeric order (`500GB → 1TB → 2TB → 4TB`).
- **Storage Brand & Capacity Filters:**
  - Introduced dedicated `Brand` filter (`Budget Brand`, `Seagate`, etc.) and `Capacity` filter dropdowns under the Storage tab in `FullCustomizerPanel.tsx`.
- **Accessories & Transmission Hardware Sub-Category Grouping (`getAddonGroupLabel`):**
  - Unblocked `network` devices (such as D-Link 4G SIM Wi-Fi Routers) from being filtered out of the Configuration Tool.
  - Structured all accessories and cables into discrete, logical sub-groups:
    - `Cables & Wire` (3+1 Coaxial, CAT6, HDMI)
    - `Connectors` (BNC, DC, RJ45)
    - `Junction Box & Mounts` (PVC Weatherproof Junction Boxes)
    - `Racks & Enclosures` (2U, 4U Wall Mount Racks)
    - `Network & Routers` (4G SIM Wi-Fi Routers, Range Extenders)
    - `Display & Monitors` (LED Surveillance Monitors)
    - `Services & AMC` (Comprehensive Maintenance Contracts)
- **Power Device Compatibility & Zero-Stock Protection:**
  - Removed restrictive single-device channel cutoff in `filteredPower`, allowing multi-unit pairings (e.g. 2x 4-port supplies for 8-camera setups).
  - Preserved active catalog visibility so out-of-stock active products display the designated "Out of Stock" disabled card rather than vanishing.
- **End-to-End Test Suite (`scripts/test-configuration-catalog.ts`):**
  - 24/24 unit and catalog integration tests passing across HD, IP, and Wireless modes.

---

## 3. Comprehensive Verification & Testing Gates

| Verification Layer | Target | Result | Evidence |
|---|---|---|---|
| **Layer 1: Type Safety** | `npx tsc --noEmit` | `PASS` | 0 errors across all routes, components, and lib modules. |
| **Layer 2: Production Build** | `npm run build` | `PASS` | All static and dynamic pages compiled successfully. |
| **Layer 3: Pricing Parity** | Guided vs. Custom Build | `PASS` | Exact mathematical parity verified across HD and IP test matrices. |
| **Layer 4: Payment Webhook Fallback** | Razorpay / Cashfree | `PASS` | Quotes marked BOOKED on success screen even when webhook is bypassed. |
| **Layer 5: Role Boundary Security** | Customer vs. Staff | `PASS` | Staff logins on customer portal restricted to customer privileges. |
| **Layer 6: Mobile Responsiveness** | Small Screens & Safari | `PASS` | Pro Builder drawer and 16px input fields prevent zoom glitch. |
| **Layer 7: Boundary Engine Fidelity** | Google Maps Postal Parity | `PASS` | 100% Google Maps parity for 302041 (Dhankya/Bindayaka/Bichpari, excluding Sirsi) and 302012 (Jhotwara urban core) + true geometric centroid alignment (`getKnownCentroid`). |
| **Layer 8: City Boundary & Framing** | Google Maps Jaipur Parity | `PASS` | Mappls GeoAnalytics official boundary + 34-vertex fallback; camera locked at zoom 11.8 on Jaipur city core; zero rural scatter. |
| **Layer 9: Catalog & Data Hygiene** | Zero Fake Products & Teardown | `PASS` | Genuine products; 0 fake SKUs; test teardown hooks attached; Admin test records hidden by default. |
| **Layer 10: Administrative Geo Hierarchy** | 4-Tier PIN/Tehsil Hierarchy | `PASS` | Granular active vs inactive PIN enforcement; single PIN toggle & bulk Tehsil activation verified; 0 TS errors. |
| **Layer 11: Universal Delivery Micro-Hubs & Halos** | Sub-Post Offices & 3-Tier Geography | `PASS` | Dynamic S.O./B.O. hubs with 850m halos, tokenized address matching, radial dispersion, and 100% India Post coverage. |
| **Layer 12: Production Live Deployment** | https://cctvquotation.com | `PASS` | Live production verified with HTTP 200, fast SSL handshake, and verified delivery micro-hubs. |
| **Layer 13: Map Canvas & Street Tile Rendering** | Google Maps Tiles & Layer Switcher | `PASS` | Zero gray canvas freezes; authentic Google Roads, Satellite, and OSM basemaps with 0 watermarks. |
| **Layer 14: Territory Enclosure Automation** | 1-Click Auto-Trace Polygon & Halos Toggle | `PASS` | Convex hull enclosing covered delivery hubs in 1 click; 850m halos toggleable between ON and OFF. |
| **Layer 15: Universal Full Map View** | Fullscreen Across All Maps | `PASS` | 1-click full screen with Escape key listeners across Coverage Area Editor, Zone Modal, and Territory Boundary Matrix. |
| **Layer 16: Delivery Hub Footprint Isolation** | Interactive Hub Filtering (All/Covered/Uncovered) | `PASS` | Dynamic marker filtering with live count badges, floating map indicators, and 0 canvas latency. |
| **Layer 17: Technician Territory Cascader** | 4-Tier Cascader (State/District/Tehsil/PINs) | `PASS` | Live bidirectional sync between chips, tehsil batch actions, and raw paste fallback; verified with zero TS errors and successful Next.js build. |
| **Layer 18: On-Demand State & District Provisioning** | 4-Tier Expansion Network & Modals | `PASS` | Inactive states/districts removed from baseline; on-demand +Add State and +Add District modals with postal API & AI tehsil auto-generation verified; deployed live to https://cctvquotation.com. |
| **Layer 19: Recorder Resolution & Best-Price Matrix** | 238 Permutations Matrix (`execute-all-238-tests.ts`) | `PASS` | 238/238 passed (100%). Sizing rule $\text{recMaxMP} \ge \text{targetMaxMP}$ + cheaper higher-spec selection verified across 2MP, 4MP, 5MP, 8MP, and mixed cameras. |
| **Layer 20: IP Hardware & Labor Engine Verification** | 2-Cam IP Quotation Simulation | `PASS` | CP Plus 4Ch NVR resolved (₹5,405); PoE Switch resolved (`POE-BUD-4CH` @ ₹1,080); IP Labor billed at ₹500/cam; 0 TS errors; 100% build pass. |
| **Layer 21: Cross-Tech Hardware Isolation & Zero-Trust Pinned Defense** | Invariant Suite (`test-invariants.ts`) & 238 Matrix | `PASS` | 100% invariant pass: IP quotes never receive Analog SMPS, 4-cam quotes never receive 32Ch NVR; mismatched pinned overrides instantly rejected and auto-healed. |
| **Layer 22: Mixed Camera Sizing & Brand Matching Defense** | Live Quote Suite (`verify-quote-fixes.ts`) | `PASS` | 5-cam mixed setup (3 bullet + 2 dome) correctly selects 8Ch NVR, 1x 8-port PoE switch, ₹500 labor/cam, and clean ₹ currency symbol with 100% build pass. |
| **Layer 23: All-Camera-Count Scaling & Industrial Boundary Matrix** | Matrix Suite (`test-all-counts-matrix.ts`) | `PASS` | 432/432 passed (100.0%). Every camera count 1 to 32 across HD, IP, and Wireless cleanly validates channel capacity, port scaling, and dynamic industrial routing with 0 errors. |
| **Layer 24: HDMI Multi-Option & Catalog Pricing Synchronization** | HDMI Suite (`test-hdmi-addons.ts`) & Matrix | `PASS` | 100% pass across all 6 HDMI lengths (1.5m to 20m), mutual length switching in store, dynamic DB price resolution, and 0 TS errors. |
| **Layer 25: Collapsible Category Accordion & Compact HDMI Selector UX** | TypeScript & Build Gates | `PASS` | 70% vertical scroll reduction, active status pills on collapsed rows, compact 6-length pill selector, 100% build pass. |
| **Layer 26: Wireless Storage Multiplication & Labor Suite** | Wireless Suite (`test-wireless-storage-multiplication.ts`) | `PASS` | 22/22 passed (100%). 1 card per camera, motion vs continuous bitrate calculation, Pro fitting ₹349 vs DIY ₹0 verified. |
| **Layer 27: Hardware Safety Cap & Speaker Toggle Verification** | Unit Suite & Type Engine | `PASS` | Strict capping at camera max supported capacity (`max_sd_capacity_gb || 128`), auto-tagging `speaker`/`2-way`/`audio`, 0 TS errors. |
| **Layer 28: Mega Compu World CP Plus Catalog Ingestion** | Database Sync Scripts | `PASS` | All 6 CP Plus cameras verified in Firestore with genuine technical specs, prices, and capabilities. |
| **Layer 29: Pro Builder Wireless Journey & Zero-Trust Pricing** | Pro Builder Suite (`test-pro-builder-wireless-journey.ts`) | `PASS` | 3-card technology selection, dynamic stepper badges, MicroSD storage prioritization, zero-connector/cable/power skip cards, Wireless Pro install (₹349) vs DIY (₹0), 0 TS errors, 100% build pass. |
| **Layer 30: Hybrid CCTV System Architecture & Server-Side Parity** | Hybrid Test Suite (`test-wireless-storage-multiplication.ts`) | `PASS` | 25/25 passed (100%). Sizing NVR/DVR to wiredCamCount, dual storage co-allocation (HDD + MicroSDs), zero transmission/cables/connectors for wireless cams, distinct wired vs wireless labor lines, 0 TS errors, 100% build pass. |
| **Layer 31: Competitor Price Match & Self-Healing Baseline Engine** | 7-Phase Lifecycle Suite (`test-full-customer-lifecycle-e2e.ts`) & Playwright | `PASS` | 7/7 phases passed (100%). Self-healing baseline quote generation (8 BOM items), on-card contextual anchor, Deal Desk counter-strategy, compliant WhatsApp pitch (zero prohibited warranty phrases), live PDF streaming (200 OK). |
| **Layer 32: Sales & CRM Lead Urgency & Omnichannel Alignment** | CRMEngine Unit Suite & Lead Ingestion Gates | `PASS` | 100% test pass on timeline-to-priority mapping (HOT 1h, WARM 24h, NURTURE 3d); 9-question WhatsApp bot state machine verified; Step 4 & Step 6 wizard urgency capture active; 1-click WhatsApp admin action; 0 build errors. |
| **Layer 33: Dual-Entity Beat Planning & Inactivity Tracking** | VRPTW Optimizer & Touchpoint Test Suite | `PASS` | 100% test pass on dual-entity route optimization (7.9km / 19m drive); inactivity aging verification (Active 2d, Due 11d, Overdue 26d, Never); auto-touchpoint logging verified; 0 build errors. |
| **Layer 34: Configuration Tool Catalog Normalization & Grouping** | Catalog Grouping Suite (`scripts/test-configuration-catalog.ts`) | `PASS` | 24/24 passed (100%). Storage type normalization (`Surveillance HDD` ➔ `Hard Disk`), all Budget Brand HDDs restored, numeric capacity ordering, 7 accessory sub-categories, 4G router unblocked, 0 build errors. |
| **Layer 35: Mixed Camera Bucket Customization & Real-Time System Composition** | Per-Bucket Specifications & Engine Isolation | `PASS` | 10/10 E2E customer/admin scenarios passed. Per-bucket independent feature toggling (24/7 Color, Audio Mic, 2-Way Talk, 360° PTZ), elimination of global feature leakage into bucket pricing calculations, real-time System Overview counter bar, immutable standard outdoor IP67 weatherproof & 4G SIM cellular badges. |
| **Layer 36: Educational Feature Guide, Specifications Checklist & Color Harmonization (WCAG 2.1 AA)** | UI/UX & Accessible Color Palette | `PASS` | TagGuideModal with layman real-world examples, SpecificationChecklistModal for customer guidance, unified brand blue pills (`bg-blue-600`), frosted badges, containerized spec chips, muted non-alarming trash buttons, full light & dark mode parity. |
| **Layer 37: Inventory-Driven Catalog Features & Non-Intrusive Modal UX** | Live Inventory Feature Filters & Unblocked UX | `PASS` | 100% build & Playwright pass (232/232 routes). Removed intrusive auto-popup on load; centered modals with zero bottom clipping; removed 5MP from feature checklists (handled exclusively by RESOLUTION selector); dynamic inventory filtering hides unsupported features per technology/brand (e.g., PTZ hidden in HD/IP, 2-Way hidden in IP); connection dropdown inventory gating. |
| **Layer 38: Mega Compu World Wholesale Catalog Ingestion & Real Brand Architecture** | Live Wholesale Inventory Sync & Precision Quotation Engine | `PASS` | Ingested and synchronized all 66 products from Mega Compu World distributor catalog across 6 brands: CP Plus (8 HD + 6 Wireless), Hikvision (15 HD), Prama (3 HD), A+ Products (7 HD Budget), Secureye (5 HD), Trueview (1 HD), and 18 matching DVRs (4/8/16Ch in 2MP & 5MP). Fixed 2-way audio false-positive JSON matching on HD analog cameras; normalized canonical brand keys (`aproducts` -> `A+ Products (Budget)`); verified 100% pass across all pricing permutations and Next.js production build (232/232 routes). |

---

### Milestone 38: Mega Compu World Wholesale Catalog Ingestion & Brand Architecture Alignment
- **Authentic Distributor Catalog Grounding:** Ingested the complete, verified inventory from Mega Compu World Jaipur (`megajaipur.com`), matching 100% of real market models, wholesale purchase costs, and vendor item codes across 6 major Indian CCTV brands:
  1. **CP Plus (8 HD + 6 Wireless):** TC24PL3C (₹1,236), DC24PL3C-L-V2 (₹1,500), TC24PL3C-L-V2 (₹1,620), DA24PL2C-SE (₹1,812), TA24PL2C-SE (₹1,886), DC51PL3C-L (₹1,944), TC51PL3C-L (₹2,014), CP-GPC-DA50PL2C-SE (₹2,222), plus 6 Wi-Fi & 4G PTZ smart cameras.
  2. **Hikvision (15 HD):** Full tiering from Eco 2MP (₹986), Regular with Audio (₹1,193 - ₹1,312), Smart Hybrid Dual Light (₹1,614 - ₹2,285), to ColorVu 3K (₹2,286 - ₹3,125).
  3. **Prama (3 HD):** 2MP Regular Dome (₹1,140), Audio Bullet (₹1,200), and Night Color Dome with Mic (₹1,424).
  4. **A+ Products (7 HD Budget):** Lowest-entry budget brand from ₹892 to ₹1,255, plus genuine 2.4MP AHD PTZ Camera (₹1,980).
  5. **Secureye (5 HD):** Falcon 5MP Regular Dome (₹1,020) and Phoenix 2MP/5MP Dual Light Hybrid cameras with Audio (₹1,114 - ₹1,416).
  6. **Trueview (1 HD):** 2MP Analog HD Mini Pan-Tilt Camera with Night Color & 2-Way Audio (₹1,450).
  7. **Recorders (18 DVRs/XVRs):** 4ch, 8ch, and 16ch DVRs for A+ Products, CP Plus, Hikvision, Prama, and Secureye in both 2MP and 5MP formats.
- **Strict Boolean Property Verification:** Eliminated substring false positives where `has_2way_audio: false` was incorrectly matched by `JSON.stringify().includes("2-way")`. Only genuine hardware capabilities (`has_two_way === true || has_speaker === true`) activate interactive feature pills.
- **Brand Architecture Expansion:** Added canonical mapping for `A+ Products (Budget)` (`aproducts`), allowing customers to explicitly compare entry-level budget quotations against national and international leaders (CP Plus, Hikvision, Prama, Secureye).
- **Resolution Filter Precision:** Guaranteed that HD Analog cameras strictly present `2MP (Full HD)` and `5MP (3K)` based on actual distributor availability, completely eliminating unfulfillable 3MP, 4MP, and 8MP analog options.

---


### Milestone 35: Per-Bucket Camera Customization & Zero Feature Leakage
- **Real-Life Camera Specialization:** In practical installations, customers require mixed capabilities across cameras (e.g. 2 outdoor bullet cameras with Color Night Vision and Audio Mic for street monitoring, 1 camera with 2-way talk and speaker for the front gate, and 1 wireless camera with 4G SIM where no Wi-Fi exists).
- **Per-Bucket Feature Customization:** Each camera bucket card independently manages its own active features (`color`, `mic`, `2-way`, `ptz`).
- **Feature Precedence in Pricing Engine:** `lib/pricing-engine.ts` updated to strictly prioritize per-bucket `req.features` over global selections, completely preventing feature leakage across unrelated camera buckets.
- **Real-Time System Overview:** Live breakdown bar dynamically aggregates hardware composition: Total cameras, Outdoor Weatherproof, Indoor, Color Night, Audio Mic, 2-Way Talk, 360° PTZ, 4G SIM, and Wi-Fi.
- **Immutable Standard Attributes:** IP67 Weatherproofing is permanently marked as standard on all outdoor cameras (`🌧️ IP67 Weatherproof Standard`), and 4G SIM is marked as built-in for 4G cameras (`🛰️ 4G SIM Built-in`).

### Milestone 36: Layman Feature Education & WCAG 2.1 AA Color Harmonization
- **Educational Layman Guide Modal (`TagGuideModal.tsx`):** Provides plain-language explanations, practical Indian daily real-life examples (e.g., cash counter audio proof, gate delivery package talk, intruder shirt color at 2 AM), and recommended installation locations for every feature tag.
- **System Specifications Checklist Modal (`SpecificationChecklistModal.tsx`):** Interactive modal allowing customers to inspect and refine their security checklist with real-time feedback.
- **Accessible & Harmonious Color Palette:**
  - Resolved neon green and saturated indigo contrast clashes by unifying active technology tabs under authoritative brand blue (`bg-blue-600 text-white`) with frosted semi-transparent badges (`bg-white/20 text-white border border-white/25`).
  - Standardized active brand filters with cohesive royal blue (`bg-blue-600 text-white`).
  - Replaced alarming red trash buttons with clean, non-distracting neutral icons (`text-zinc-400 hover:text-red-600`).
  - Containerized bucket specification notes into subtle, high-end specification pills.
  - Achieved full WCAG 2.1 AA contrast compliance across all customer screens in both Light Mode and Dark Mode.

---

### Milestone 37: Inventory-Driven Catalog Features & Non-Intrusive Modal UX
- **Non-Intrusive Customer Landing:** Removed auto-opening modal on quote load (`ConfiguratorView.tsx`). Customer immediately lands on their quotation catalog without blocking modals. Feature checklist is accessible on demand via the `⚙️ Checklist` button.
- **Responsive Centering & Viewport Safety:** Replaced bottom-anchored modal containers with centered, padded modal dialogs (`items-center justify-center max-h-[85vh] rounded-2xl sm:rounded-3xl`) ensuring headers, scrollable bodies, and footer action buttons are 100% visible on all viewports without clipping.
- **Resolution vs Feature Boundary Enforcement:** Removed `5MP (3K) Ultra High Clarity` from feature tags and checklists. Resolution is strictly managed by the `RESOLUTION` dropdown (2MP, 3MP, 4MP, 5MP, 8MP) per camera card. Added a dedicated educational resolution guide to `TagGuideModal.tsx`.
- **Dynamic Inventory-Driven Feature Filtering:**
  - Feature tags on camera cards (`getAvailableFeaturesForBucket`) only display capabilities actively supported in stock for that technology and brand.
  - Automatically hides `360° PTZ` on Standard HD and IP setups (where inventory has 0 PTZ cameras).
  - Automatically hides `2-Way Talk` on IP setups (where inventory has 0 two-way IP cameras).
  - Connection dropdown only offers Wi-Fi or 4G SIM if matching cameras exist in active inventory.
  - Auto-sanitizes bucket selections on technology/brand change, preventing orphaned or invalid feature tags from causing quote calculation failures.
  - `SpecificationChecklistModal` dynamically filters options with `availableFeatureTags`, never asking customers for features out of stock.

---

### Milestone 38: Mega Compu World Jaipur Hardware Catalog Verification
- **Verified 66 SKUs Ingested**: CP Plus (8 HD + 6 Wireless), Hikvision (15 HD), Prama (3 HD), A+ Products (7 HD Budget), Secureye (5 HD), Trueview (1 HD), and 18 matching DVRs (4/8/16ch) synced to Firestore with exact distributor PIDs and Item CDs.
- **Budget Brand Canonical Mapping**: Added `aproducts` canonical mapping to `"A+ Products (Budget)"` in `lib/brand-utils.ts` and `DynamicVariantGenerator.tsx`.
- **False-Positive 2-Way Talk Fix**: Replaced substring check with strict boolean evaluation (`p.has_two_way === true || p.has_speaker === true || p.has_2way_audio === true`), completely eliminating false 2-way talk tags on HD analog cameras.
- **Resolution Boundary Enforcement**: Cleanly constrained analog HD resolution dropdown to 2MP and 5MP (3K).

---

### Milestone 40: Mega Compu World Full Ecosystem Scan, Brand Tune-Up & 99-SKU Inventory Deployment
- **Deep Reference Website Scan (`megajaipur.com`)**: Scanned 740 links across 15 surveillance, storage, networking, cable, and accessory categories.
- **Brand & Vendor Normalization Tune-Up (`lib/brand-utils.ts`)**: Registered canonical mappings, search keys, and name inference for all distributor brands: `Hi-Focus`, `Securelink`, `EVM`, `Toshiba`, `Multybyte`, `Jascom`, `Bungees`, `Ranz`, `Cofe`, and `Comrack`.
- **Dynamic Variant Sequence Integration (`DynamicVariantGenerator.tsx`)**: Added `hifocus` into the standard brand tab order sequence.
- **Full Operational Inventory Seeded (99 Genuine SKUs)**:
  - 45 CCTV Cameras (HD Analog, IP Network, Wi-Fi PT, 4G SIM across CP Plus, Hikvision, Prama, A+ Products, Secureye, Trueview).
  - 21 Recorders (4Ch, 8Ch, 16Ch DVRs supporting 2MP and 5MP 3K).
  - 7 Storage Units (WD Purple 2TB/4TB/6TB, Seagate SkyHawk 1TB, SanDisk High Endurance 64GB/128GB, EVM 256GB).
  - 6 Power & Transmission Devices (CP Plus 8Ch SMPS, Securelink 8Ch SMPS, 16Ch Heavy SMPS, Securelink 4Ch/8Ch PoE Switches, Secureye 16Ch 250W PoE Switch).
  - 4 Cables (CP Plus 90m 3+1 pure copper, Budget 70m 3+1, EVM CAT6 305m pure copper, Prama CAT6 100m pure copper).
  - 3 Connectors (A+ Products BNC copper male, DC power pins, Smart Pro RJ45 modular plugs).
  - 6 HDMI Cables (Bungees/Ranz 1.5M, 3M, 5M, 10M, 15M, 20M with 4K support).
  - 3 Racks & Enclosures (Ranz 2U folding rack, Comrack 4U heavy rack, Securelink PVC rack with PDU).
  - 2 Network Devices (High-speed 4G SIM dual-antenna router, D-Link 5-Port Gigabit desktop switch).
  - 1 Surveillance Display (19-inch LED surveillance monitor).
  - 1 Accessory (Jascom 5x5x2 waterproof PVC junction box with copper thread).
- **Zero Mock Policy**: Every single product reflects genuine dealer wholesale pricing and vendor model codes from Mega Compu World.

---

### Milestone 39: Dual-Collection Product & Addon Deletion Integrity
- **Root Cause Resolution for Undeletable Inventory Items**: Fixed `/api/admin/products` endpoint which previously queried both `products` and `addons` collections for display, but only deleted from `products` during `DELETE`. Items in the `addons` collection (e.g. `ACC-WIFI-EXTENDER`) silently failed to delete while returning a 200 OK.
- **Dual-Collection Cascade Delete**: Updated `DELETE /api/admin/products` to delete from both `adminDb.collection("products")` and `adminDb.collection("addons")` in parallel and in batches.
- **Dual-Collection Update Support**: Updated `PATCH /api/admin/products` to seamlessly update records whether they reside in `products` or `addons`.
- **Row-Level Direct Delete UX (`ProductInventory.tsx`)**: Added a direct Trash icon (`Trash2`) with confirmation dialog in the `ACTIONS` column for every inventory row, eliminating the need to search for the checkbox and bulk header button for single items.
- **Modal-Level Delete UX (`AdminProductsPage`)**: Added a `Delete Product` button directly within the Edit Product modal footer for quick removal during inspection.
- **Orphan Cleaned**: Deleted `ACC-WIFI-EXTENDER` from the live database.

---

### Milestone 41: Multi-Tier Storage Architecture, Physical Law Inverse Scaling & Market Transparency Rules
- **Physical Law Inverse Scaling Parity ($Days \propto \frac{Capacity}{Cameras \times DailyGB}$)**: Centralized DVR/NVR hard drives are shared across all active wired cameras. Sizing correctly yields strictly inverse retention: 4 cameras on 500GB HDD = **~7 Days Backup**, while 8 cameras on 500GB HDD = **~3 Days Backup** (strictly halved, eliminating the ~6 days artifact caused by compound codec discounting). 8 cameras on 1TB HDD yields **~7 Days Backup**.
- **Surveillance Industry Bitrate & Codec Standardization**:
  - HD Analog (DVR): 17.5 GB/day (2MP), 26.0 GB/day (5MP), 45.0 GB/day (8MP).
  - IP Network (NVR): 14.0 GB/day (2MP H.265), 20.0 GB/day (5MP H.265), 35.0 GB/day (8MP H.265+).
  - Smart Wireless IP: 4.5 GB/day (2MP Smart Motion), 10.5 GB/day (2MP Continuous).
- **Smart Wireless Edge Storage Scaling**: Wireless cameras are edge recording devices with dedicated MicroSD card slots. Configurator BOM adds exactly 1 card per camera (`qty = camera_count`). Adding more wireless cameras does not reduce individual retention; UI displays `~X Days Backup per Camera · Dedicated MicroSD`.
- **Quality Tier Separation & Catalog Integrity**:
  - Standard branded packages (CP Plus, Hikvision, Dahua, Trueview) strictly pair **100% Genuine 24×7 Surveillance HDDs (Seagate SkyHawk / WD Purple)** with **3-Year Replacement Warranty** and Green Verification Badges.
  - Economy Match / Budget quotes pair Budget Brand HDDs (`HDD-BUD-500GB`, `HDD-BUD-1TB`, etc.) with transparent pricing.
- **Storage Transparency & Clean Advisory Architecture**: Eliminates visually bloated 10-line red warning blocks on package cards. Uses a clean amber banner under the Recording Retention selector with 1-click 1TB upgrade, a compact 1-line amber pill on cards (`⚠️ Basic 500GB HDD · ~X Days Backup · 1-Yr Local [Advisory ⓘ]`) matching genuine surveillance badge height, and an interactive `StorageAdvisoryModal.tsx` explaining competitor desktop HDD bundling tactics with direct 1-click upgrade.
- **100% Automated Test Suite (`scripts/test-storage-physics-parity.ts`)**: Validates inverse camera scaling, quality tiering, and dedicated MicroSD cards across HD, IP, and Wireless setups.

---



### Milestone 42: Sticky Technology & Brand Filter Bar on Quotation Packages Scroll
- **Direct Child Architecture for Unbounded Stickiness**: Re-architected DOM structure in DynamicVariantGenerator.tsx so the Filter Bar (Technology Switcher + Brand Selector) is an immediate child of the outer master container rather than being constrained within the configuration block.
- **Header Alignment & Z-Index Layering**: Placed at sticky top-14 md:top-20 z-30, aligning precisely beneath the 56px mobile header and 80px desktop header. Content cards scroll cleanly underneath the frosted blur backdrop (g-[#f5f5f7]/95 dark:bg-black/95 backdrop-blur-md).
- **Zero Scroll Friction**: Enables customers comparing 4-8 quotation package cards to switch between HD Analog, IP Network, and Smart Wireless, or filter by specific brands (A+ Products, CP Plus, Hikvision, etc.) directly with a single tap from anywhere on the page without scrolling back up.
- **Mobile Touch Preservation**: Preserved native horizontal touch momentum for brand pills (overflow-x-auto pb-0.5 scrollbar-none) with ultra-compact padding (~75px total height on mobile) ensuring maximum viewport area remains dedicated to quotation packages.

---


### Milestone 43: Bidirectional Dynamic Faceted Filtering & Inventory Search UX (`ProductInventory.tsx`)
- **Bidirectional Dynamic Cascading Dropdowns**:
  - When a Category is selected (e.g., `Storage (HDD & MicroSD)`), the Manufacturer dropdown dynamically filters to ONLY show brands that exist in that segment (`Budget Brand`, `EVM`, `SanDisk`, `Seagate`, `Toshiba`, `WD`), preventing empty dead ends.
  - Vice versa: When a Manufacturer is selected (e.g., `WD`), the Category dropdown dynamically filters to ONLY show segments where that brand has active products (`Storage`). Selecting `Comrack` displays only `Racks`. Selecting `CP Plus` displays `Cameras (11)`, `Recorders (6)`, and `Power Device (3)`.
- **Bidirectional Auto-Reset Safeguard**:
  - Automatically resets incompatible filters to `"all"` without trapping the user in empty "0 products found" views. E.g., switching from `Cameras` (with `Hikvision` selected) to `Storage` immediately resets Manufacturer to `All Manufacturers` since Hikvision does not produce storage.
- **Live Dynamic SKU Count Badges**:
  - Every option displays real-time matching product counts reflecting active cross-filters (e.g. `WD (5)`, `Seagate (6)`, `Storage (20)`).
- **Active Filter Chips Bar & 1-Click Clear**:
  - Visual dismissible chips for active filters (`Search`, `Segment`, `Manufacturer`, `Technology`, `Status`) with direct `✕` dismissal and a `Clear All Filters` button.
- **Smart Section Visibility**:
  - Core CCTV Hardware and Optional Upgrades headers only appear when their respective categories contain matching products, cleanly falling back to a centered empty-state card with a `Reset Filters` action when 0 products match.
- **100% Verification Suite (`scripts/test-dynamic-filter-cascade.ts`)**:
  - Automated tests verify category-to-brand isolation, brand-to-category isolation, technology cross-matching, and auto-reset triggers across all 126 products.

---


### Milestone 44: Interactive Column Header Sorting & High-Contrast Visual Status System (`ProductInventory.tsx`)
- **Resolved Invisible / Bare Status Switch Flaw**:
  - Replaced the unstyled, low-contrast toggle (which lacked Tailwind v4 theme definitions and text labels) with an accessible, high-contrast, dual-element status component.
  - **Active State**: High-contrast emerald green toggle switch (`bg-emerald-500 border-emerald-600` with smooth white knob) paired with an explicit badge: `🟢 Active` (`bg-emerald-50 text-emerald-700 border-emerald-200` with pulsing dot).
  - **Inactive State**: Neutral zinc gray switch (`bg-zinc-200 border-zinc-300`) paired with an explicit badge: `⚪ Inactive` (`bg-zinc-100 text-zinc-500 border-zinc-200`).
  - **Interactive Clarity**: Dynamic hover tooltips clarify action before clicking (`"Active in Store & Quotes (Click to Deactivate)"` vs `"Inactive / Archived (Click to Activate)"`), eliminating guesswork.
- **Interactive Multi-Column Header Sorting**:
  - Clickable sort headers on `SKU / Information`, `Manufacturer`, `Stock`, `Pricing`, and `Status`.
  - Directional icons: Displays active `ArrowUp` (Ascending) / `ArrowDown` (Descending) when active, and subtle `ArrowUpDown` on hover when inactive.
  - Natural cycling: `Default` ➔ `Ascending` ➔ `Descending` ➔ `Default` (3-click cycle).
- **Synchronized Sort By Toolbar Dropdown**:
  - Integrated 6th dropdown in the inventory filters toolbar for rapid global sorting: Default Catalog, Price Low to High, Price High to Low, Name A-Z, Name Z-A, Brand A-Z, Stock Highest First, Status Active First.
  - Two-way sync: Selecting from the toolbar immediately updates table sorting and header arrows; clicking table headers immediately reflects in the toolbar dropdown.
- **Active Filter Sort Chip**:
  - Active sort states render as a dismissible badge in the Active Filters bar with 1-click removal (`✕`) and `Clear All` reset.

---

### Milestone 45: Full Quotation Engine QA & Price Reconciliation Workbook
- **Comprehensive 238-Permutation Test Matrix (100% Pass Rate)**:
  - Validated pricing and bill-of-materials generation across 238 combinations in `scripts/Quotation_Test_Matrix_Executed.csv` and `Quotation_Test_Matrix_Executed.xlsx`.
  - Rigorously tested across HD Analog, IP Network, Smart Wireless, and 4G Cellular setups from 1 to 16 cameras across CP Plus, Hikvision, Dahua, Prama, A+ Products, Trueview, and Budget tiers.
  - Automated verification of recorder channel sizing (4Ch, 8Ch, 16Ch), resolution ceilings ($\text{recMaxMP} \ge \text{targetMaxMP}$), multi-PoE switches with Gigabit uplinks, power supply tie-breaking, and dedicated MicroSD vs centralized HDD allocation.
- **Master Pricing Reconciliation & Audit Workbook**:
  - Generated `Quotation_Engine_QA_and_Price_Reconciliation_Workbook.xlsx` (and CSV companion) compiling full end-to-end pricing and margin analysis.
  - Reconciled wholesale dealer purchase rates from Mega Compu World against active platform seed costs across all 61 standard hardware items.
  - Verified 100% margin alignment for cameras (15-30%), recorders (15%), storage (15%), power supplies (25%), cables (40%), connectors/junction boxes (40%), and racks/accessories.
  - Validated installation and service rates: ₹0 markup labor rules, fitting-only rates, site preparation flags, and AMC maintenance plans.

---

### Milestone 46: Statutory GST-Inclusive Pricing Standard ("GST Paid Master Invariant") & Intrinsic Bullet Weatherproofing
- **GST Paid Master Invariant**:
  - Catalog acquisition costs (`base_cost`) and customer retail unit prices (`unit_price`) are strictly GST-paid (18% GST inclusive) as defined in `BUSINESS_RULES.md` § 3.0.
  - Eliminates tax confusion, prevents double-taxation artifacts, and guarantees 100% statutory transparency across web, PDF quotes, and booking receipts.
  - Standardized reverse-calculation for all quotation line items, tokens, and tax invoices:
    $$\text{Taxable Subtotal} = \frac{\text{Gross Total}}{1 + \text{gst\_rate}}$$
    $$\text{GST Amount} = \text{Gross Total} - \text{Taxable Subtotal}$$
- **HSN & SAC Code Architecture**:
  - Formalized mandatory HSN (Goods) and SAC (Services) codes across all products, addons, quote snapshots, and PDF invoices:
    - CCTV Cameras & Webcams: `8525` (18% GST)
    - DVR & NVR Recorders: `8521` (18% GST)
    - Storage (Surveillance HDDs & MicroSD Cards): `8471` (18% GST)
    - Power Supplies, Adapters & PoE Switches: `8504` (18% GST)
    - 3+1 Coaxial & CAT6 Network Cables: `8544` (18% GST)
    - Connectors, Junction Boxes & Racks: `8536` / `8538` (18% GST)
    - Professional Installation, Fitting & AMC Services: `9987` (18% GST)
- **Admin UI & Bulk Import/Export Tax Integration**:
  - Added editable `HSN Code` and `GST Rate (%)` fields in Admin Product Add/Edit modals (`app/(admin)/admin/products/page.tsx`).
  - Added HSN/SAC and GST Rate fields to Addon Modal (`components/admin/AddonModal.tsx`) and Addons list (`components/admin/AddonsClient.tsx`).
  - Integrated `hsn_code` and `gst_rate` into CSV export, export template, and bulk import parser (`BulkOperationsClient.tsx`, `ReviewImportModal.tsx`, `export/route.ts`).
  - Inventory Dashboard (`app/(admin)/admin/inventory/page.tsx`) displays explicit `[GST Paid]` indicator on stock valuation and unit cost column.
- **Tax Invoice PDF Parity (`lib/pdf/invoice-pdf.tsx`)**:
  - Rendered official GST Tax Invoice with dedicated `HSN/SAC` column, itemized `Taxable Value`, `GST Rate`, and statutory `CGST (9%) + SGST (9%)` / `IGST (18%)` tax schedule.
- **Intrinsic Bullet Weatherproofing Invariant (`lib/product-resolver.ts`)**:
  - Standardized that all bullet form factor cameras (`form === 'bullet'`) are intrinsically outdoor and weatherproofed unless specifically marked indoor, preventing outdoor camera allocation failures.
- **Storage Advisory Modal & Smart Wireless Storage UX (`components/quotation/StorageAdvisoryModal.tsx`)**:
  - Introduced interactive storage advisory dialog clarifying physical law retention duration, continuous vs smart motion recording, and dedicated edge MicroSD cards.

---

### Milestone 47: 15-Day Storage Retention Calibration & Branded Surveillance HDD Inventory Restoration
- **Dual Root Cause Resolution**:
  - **Inventory Restoration**: Reactivated `hdd_1tb_seagate_skyhawk` (which was set to `is_active: false` in Firestore) and verified `hdd_1tb_wd_purple` in active Firestore catalog. Restored 1TB genuine branded surveillance drives so branded packages (Hikvision, CP Plus, Dahua, Prama, Secureye) no longer fall back to 2TB Toshiba S300 drives.
  - **Modern H.265 Bitrate Alignment**: Aligned HD Analog 2MP daily bitrate baseline from legacy 17.5 GB/day to 14.0 GB/day in `lib/pricing-engine.ts`, `lib/configuration-engine.ts`, and `DynamicVariantGenerator.tsx` to match modern DVR compression (Hikvision TurboHD H.265 Pro+, CP Plus Cosmic H.265+).
  - **Target Capacity Mapping & Tolerance**: Implemented explicit `target_storage_tb: 1.0` passing on catalog retention pills (`15 Days (1TB) Rec.`) and a 15% engineering tolerance threshold in `pricing-engine.ts`.
- **Cross-Brand Price Verification (4 Cameras, 15 Days)**:
  - Hikvision 2MP HD Package: ₹23,625 (reduced from ₹34,203) with Seagate SkyHawk 1TB Surveillance HDD.
  - CP Plus 2MP HD Package: ₹22,487 with Seagate SkyHawk 1TB.
  - Dahua 2MP HD Package: ₹18,924 with Seagate SkyHawk 1TB.
  - Prama 2MP HD Package: ₹19,582 with Seagate SkyHawk 1TB.
  - Secureye 2MP HD Package: ₹18,093 with Seagate SkyHawk 1TB.
  - A+ Products (Budget): ₹17,045 with 1TB HDD.
- **Automated Storage Test Suite**:
  - 100% pass rate in `test-storage-physics-parity.ts` across HD, IP, and Wireless configurations.

---

### Milestone 49: Hybrid Camera Breakdown Mathematical Parity Invariant
- **Root Cause & Visual Defect Identified**:
  - In a Hybrid setup (Wired + Wireless), the wizard's Step 4 Security Blueprint badge displayed `📹 74 Cameras (36 Out + 2 In)` when 36 outdoor, 2 indoor, and 36 wireless cameras were selected.
  - The breakdown only evaluated `outdoor_camera_count` and `indoor_camera_count`, leaving 36 wireless cameras omitted from the badge text, resulting in a mathematical contradiction ($36 + 2 = 38 \neq 74$).
- **Universal Dynamic Breakdown Implementation**:
  - **Wizard Blueprint Badge (`WizardClientV2.tsx`)**:
    - Replaced hardcoded `({req.outdoor_camera_count ?? 2} Out + {req.indoor_camera_count ?? 2} In)` with a dynamic evaluator checking `isPureWireless`, `outCount`, `inCount`, and `wifiCount`.
    - Produces `📹 74 Cameras (36 Out + 2 In + 36 Wireless)`, achieving 100% mathematical parity.
    - Preserves standard wired display (`📹 4 Cameras (2 Out + 2 In)`) and pure wireless display (`📹 2 Cameras (2 Wireless)`).
  - **WhatsApp Quote Dispatch (`lib/whatsapp/quote-dispatch.ts`)**:
    - Centralized `formatCameraBreakdown(selection)` helper used in both Price Summary card (line 94) and Brand Variations message (line 226) to include wireless cameras whenever present.
  - **Quotation Specification Checklist Modal (`SpecificationChecklistModal.tsx`)**:
    - Added `wifiCount` prop from `ConfiguratorView.tsx` to display `36 Outdoor + 2 Indoor + 36 Wireless` in the Setup Assistant header.
- **Automated Verification**:
  - Created `scripts/test-camera-breakdown-parity.ts` testing hybrid, pure wired, all-outdoor, all-indoor, and pure wireless configurations (100% pass rate).
  - TypeScript compilation check (`npx tsc --noEmit`) verified clean with 0 errors.

---

### Milestone 48: Multi-Variation Catalog Architecture & Compact Dropdown Filter Toolbar
- **Lowest-Priced Entry Point & Multi-Variation Generation**:
  - Resolved root cause of high initial branded quotes (Hikvision displaying ColorVu at ₹24,451 instead of entry price):
  - Catalog now generates both **Standard IR Night Vision (Lowest Price)** and **24/7 ColorVu (Full Color)** side-by-side for brands that support both sensor types.
  - Standard IR quotes select the cheapest active IR camera (e.g. Hikvision DS-2CE76D0T @ ₹1,193) via `sensor_preference: "standard_ir"`, resulting in a true entry price of **₹18,938** for a complete 4-camera setup with 1TB Seagate SkyHawk HDD.
  - ColorVu quotes select the full-color sensor (e.g. Hikvision DS-2CE70DF0T @ ₹2,286) via `sensor_preference: "colorvu"`, providing clarity in pitch darkness at **₹24,097**.
- **Prominent Key Difference Badging (`key_difference`)**:
  - Every package card features a distinct badge highlighting the exact hardware differentiator that explains the price difference (e.g., `🌙 Standard IR Night Vision · Lowest Entry Price` vs `🌈 24/7 ColorVu Full Color · Daytime Clarity in Darkness`).
- **Compact Dropdown Filter Toolbar**:
  - Replaced legacy scrolling button strips with a clean, responsive 2x2 (mobile) / 4-column (desktop) toolbar:
    1. **Camera Brand:** `All Brands`, `CP Plus`, `Hikvision`, `Dahua`, `Prama`, `Secureye`, `A+ Products (Budget)`.
    2. **Recording Retention:** `15 Days (1TB) Rec.`, `7 Days (500GB Economy)`, `30 Days (2TB Extended)`, `60 Days (4TB Heavy)`.
    3. **Storage Drive Brand:** `All Storage Brands`, `Seagate SkyHawk (3-Yr)`, `WD Purple (3-Yr)`, `Toshiba S300 (3-Yr)`, `Budget Brand (1-Yr Economy)`.
    4. **Night Vision / Sensor:** `All Sensors (IR & Color)`, `🌙 Standard IR (Lowest Price)`, `🌈 24/7 ColorVu (Full Color)`.
  - Added live package count display (`Showing N quotation variations available`) and an instant `[Reset Filters ✕]` button when any non-default filter is applied.
- **Engine Hardening (`pricing-engine.ts`)**:
  - Implemented `sensor_preference` filtering (`"standard_ir"` vs `"colorvu"`) in `resolveCamera`.
  - Implemented `preferred_storage_brand` selection (`"seagate"`, `"wd"`, `"toshiba"`, `"budget"`) in `resolveHDD` with fallback logic and budget drive isolation.
- **Elimination of Inaccurate "Unified Mobile App" Banner**:
  - Completely purged the misleading banner from `DynamicVariantGenerator.tsx` that claimed wired DVR and wireless cameras stream in a single mobile app (Hik-Connect / gCMOB).
  - Aligned catalog messaging with technical reality (e.g. CP Plus uses gCMOB for DVR and EzyKam+ for Wi-Fi; 4G SIM cameras run on cellular cloud endpoints), preventing customer complaints and warranty disputes.
- **Verification**:
  - 100% pass rate in `test-storage-physics-parity.ts`.
  - 100% clean TypeScript build (`npx tsc --noEmit` exited 0).

---

### Milestone 50: WhatsApp Omnichannel Conversational Engine, 11-Language Localization & Resilience Architecture
- **11-Language First-Touch Selection**:
  - Welcomes customer on their very first interaction in both English and Hindi.
  - Numbered selection menu (1 to 11) for all 11 Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`).
  - Strict colloquial laymen terms without jargon or synthetic words (e.g. "घर / फ्लैट", "दुकान / ऑफिस", "तार वाला", "बिना तार").
- **Hybrid Quick-Tap Buttons + Direct Numeric Reply**:
  - For all camera quantity prompts (Outdoor Bullets, Indoor Domes, Wireless Cameras), provides 3 quick-tap buttons (`[ 2 ]`, `[ 4 ]`, `[ 8 ]`) while simultaneously accepting direct typed integers (`1` to `32`).
  - Customer can type "4", "6", or "12" and the bot immediately parses the integer without forcing button clicks.
- **Media & Off-Topic Input Resilience**:
  - When customer sends non-related media (photos, voice notes, stickers, documents) or off-topic text, the engine prevents journey breakdown. It politely acknowledges the media (explaining site survey verification) and re-prompts the pending step.
- **Data Protection & Normalization**:
  - Name protection filter intercepts pricing queries ("rate kya hai", "cctv price") and re-prompts for real customer name.
  - Accidental 10-digit mobile number typed at pincode step is captured and 6-digit pincode re-prompted.
  - Universal phone normalization converts all formats to canonical `91XXXXXXXXXX`.
- **Zero `[object Object]` Invariant**:
  - Sanitized error extraction across all website portals and webhook responses.

---

### Milestone 51: Option A 2-Button Camera Summary & Non-Destructive Quantity Editor (`ASK_CAMERA_EDIT_CHOICE`)
- **Option A (2-Button Checkpoint)**:
  - Replaced legacy `[ ➕ Add Wireless ]` with `[ ✏️ Change Qty ]` (`wf_change_qty`).
  - Meta API compliance: 2 spacious action buttons complying with $\le 3$ button and $\le 20$ character limits:
    - `[ ✅ Done (Proceed) ]` (`wf_done_proceed`)
    - `[ ✏️ Change Qty ]` (`wf_change_qty`)
  - All 11 languages localized for both buttons.
- **Non-Destructive Quantity Modifier (`ASK_CAMERA_EDIT_CHOICE`)**:
  - Tapping `[ ✏️ Change Qty ]` opens an interactive camera editor without wiping customer session data (Language, Property Type, Pincode preserved).
  - Wired/hybrid systems present a 3-button breakdown showing existing counts (`🌧️ Outdoor Bullets`, `🏠 Indoor Domes`, `📶 Wireless Cams`).
  - Pure wireless systems jump straight to the wireless model count prompt.
  - Updates counts dynamically and returns seamlessly to confirmation.
- **Production Verification**:
  - 12/12 automated resilience tests passed (`scripts/test-whatsapp-resilience.ts`).
  - Live deployment verified on `https://cctvquotation.com` via Vercel.

---

### Milestone 52: Cross-Flow Error Sanitization, MSG91 OTP Pipeline Hardening & Cross-Device WhatsApp App Launcher
- **Date:** November 11, 2026 | **Status:** `VERIFIED & DEPLOYED`
- **Client & Server Error Sanitization (`[object Object]` Elimination):**
  - Standardized UI error extraction through `extractErrorMessage()` (`lib/utils.ts`) across Customer Wizard (`WizardClientV2.tsx`), Pro Builder (`ProBuilderClient.tsx`), Configurator (`ConfiguratorView.tsx`), Customer Portal/Login (`CustomerLoginClient.tsx`, `TrackBookingModal.tsx`, `SupportPanel.tsx`), Early OTP Gate (`PhoneCaptureModal.tsx`), Checkout/Survey (`SiteVisitBookingModal.tsx`, `PaymentSuccessClient.tsx`, `PaymentStagesWidget.tsx`, `BookSurveyClient.tsx`), Refer & Earn (`ReferAndEarnClient.tsx`), Pincode Gate (`PincodeWidget.tsx`), Installer/Partner logins (`InstallerLoginClient.tsx`, `PartnerLoginClient.tsx`), and Operations (`SiteSurveyRevisionModal.tsx`).
- **MSG91 WhatsApp OTP Dispatch & Vercel Env Hygiene:**
  - Created `lib/env-utils.ts` (`cleanEnvVar()`, `cleanPhoneEnvVar()`) to strip trailing `\r`/`\n`/whitespace and non-digit characters across server and client boundaries.
  - Cleaned 7 CRLF-corrupted Vercel Production environment variables (`MSG91_WHATSAPP_NUMBER`, `WHATSAPP_PROVIDER`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_META_PIXEL_ID`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `GEMINI_API_KEY`).
  - Unified OTP dispatch via `Msg91WhatsAppProvider.sendOtpTemplate()` (`lib/whatsapp/msg91-provider.ts`) with non-JSON-safe `response.text()` parsing across `/api/auth/otp/whatsapp`, `/api/auth/otp/sms`, and `/api/refer-and-earn/otp/send`, plus uniform env sanitization in `bot-engine.ts`, `quote-dispatch.ts`, `app/wa/[code]/route.ts`, `notification-service.ts`, Razorpay webhook, email OTP routes, `budget-tracker.ts`, and `admin/geo/tehsils/route.ts`.
- **Cross-Device `"Open WhatsApp App"` Deep-Link Fix:**
  - Updated `lib/whatsapp.ts` and `components/shared/WhatsAppOtpNotice.tsx` to replace bare `whatsapp://` and browser-blocked hidden `<iframe>` launches with a native synchronous `<a href="whatsapp://send?phone=...">` anchor (without `target="_blank"`), added iPadOS touch detection (`MacIntel` with `maxTouchPoints > 1`), and rendered device-adaptive fallback links (`https://wa.me/...` on mobile, `https://web.whatsapp.com` on desktop post-mount) with a non-blocking hint after `1600ms`.

### Milestone 53: Deal Profitability Waterfall Audit, Services Accounting & Operating Overheads
- **Root-Cause Classification Fix (`lib/quotation-profit.ts`):** Reordered `classifyItem()` precedence so explicit/canonical Services (`service`, `amc_*`, `promo_free_amc`, word-boundary `/\bcommissions?\b/` and `/\bamc\b/`) evaluate before Cables (`cab-`, `3+1`, `cable`, `wire`) and Accessories/Junction Boxes (`/\b(junction|pvc|weatherproof)\s*box\b/`, `mount`) before Cameras, preventing cable runs and PVC junction boxes from inflating camera counts and protecting `"Installation & Commissioning"` inside Services.
- **Services Bucket Commission & AMC Accounting (`lib/commission.ts`, `lib/quotation-profit.ts`, `lib/profit-context.ts`):** Added `resolvePromoterCommission()` (with positive-value guard on promoter incentive overrides before `commission_slabs` / tier / global fallback) and wired B2B promoter commissions, B2C ₹500 referrals, salesperson commissions, Paid AMC plans + deduplicated `amc_subscriptions`/`amc_contracts`, and complimentary Promo Free AMC PM visit reserves (`2 * cost_labor_visit_charge`) directly into the **Services** bucket—without manufacturing phantom commissions on manual admin discounts lacking a referral code.
- **Operating Overheads & True Net Pocket Profit (`lib/cached-settings.ts`, `lib/pricing-engine.ts`, `QuotationProfitBreakupCard.tsx`, `ProfitabilityAnalyticsClient.tsx`):** Added configurable reserves (`amc_fulfillment_cost_percent`, `payment_gateway_fee_percent`, `warranty_reserve_percent`, `logistics_consumables_per_job`, `travel_fee_payout_percent`), actual Razorpay MDR fees (`payment_history.razorpay_fee`, ₹0 on cash/bank transfer/direct UPI), fixed zeroed `labor_cost_margin_percent` fallback, and surfaced the **True Net Pocket Profit** waterfall across CRM Lead Deals and `/admin/analytics/profitability` without changing customer-facing GST-inclusive totals.
- **Verified Checks:** `npm run build` (exit 0; 226 routes), `npx tsx scripts/verify-profit-waterfall.ts` (6/6 assertions PASS), and Playwright `tests/unit-commission-engine.spec.ts` + `tests/unit-profitability-engine.spec.ts` (11/11 PASS, 0 skipped/failed).

---

### Milestone 54: Interactive Page-by-Page Guided Micro-Tours, Mobile Compositor Motion & 11-Language Localization
- **Date:** November 15, 2026 | **Status:** `VERIFIED & DEPLOYED`
- **Journey-Wise Step Micro-Tours (`components/tour/`):** Contextually spotlighted elements per page route and wizard step (`InteractivePageTour.tsx`) focusing strictly on layman hardware impacts (e.g. weatherproof bullets vs indoor domes, HD vs IP, storage retention days) on cabling, hardware, and 100% GST-paid pricing.
- **User Agency Controls:** Explicit `[ Next / Try It ]`, `[ Skip ]` (current step only: `team_tour_page_skip:<pageId>`), `[ Don't show guides automatically again ]` (`localStorage.setItem('team_tour_skip_all', 'true')`), and compact header persistent `[ 💡 Guide ]` pill via `renderTrigger` eliminating layout overlap with WhatsApp floating widgets and sticky CTA bars.
- **Mobile Compositor Motion & Viewport Inversion:** GPU-accelerated CSS keyframes (`translate3d`, `animate-tour-pulse`, `animate-tour-card-enter`), static `supports-[backdrop-filter]:backdrop-blur-[1px]`, dynamic viewport docking above/below targets, body scroll lock (`overflow: hidden`), and `@media (prefers-reduced-motion: reduce)` safety.
- **Persona Coverage:** Customer Builder (`cctv-wizard`, `quote-catalog`, `quote-review`), Operations (`track-booking`, `customer-dashboard`), Admin Deal Closer (`admin-deal-tour`), Installer Job Card (`installer-job-tour`), and Partner Portal (`partner-leads-tour`, `partner-commissions-tour`).
- **Decoupled Telemetry & Funnel Widget:** Privacy-safe custom events (`tour_started`, `tour_step_viewed`, `tour_completed`, `tour_skipped`, `tour_skip_all`) with zero PII. Funnel analytics widget (`TourPerformanceWidget.tsx`) live at `/admin/analytics/funnel` tracking per-screen starts, completions, and step-by-step drop-offs.
- **11-Language Lazy-Loaded Dictionary:** Colloquial layman phrasing across all 11 Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`) dynamically loaded without mobile bundle penalties.

---

### Milestone 55: Global AI Gateway Consolidation, Zero-Cost Circuit Breakers & L2 Persistent Observability Ledger
- **Date:** November 15, 2026 | **Status:** `VERIFIED & TESTED`
- **Single-Chokepoint Consolidation (`lib/ai/ai-gateway.ts`):** Unified all AI/LLM operations under a central gateway; eliminated direct imports of `@google/genai` or `@google-cloud/vertexai` across application routes.
- **Positive Authorization & Bounded Token Allocations:** Enforces purpose-based access control with hard bounded token ceilings (maximum 1,024 output tokens per turn).
- **In-Memory Catalog Cache & SHA-256 Fingerprinting:** SHA-256 catalog hashing and in-memory response caching prevent redundant model calls for identical catalog state queries.
- **L2 Persistent Observability Ledger (`ai_usage_ledger`):** Asynchronously records all token usage, prompt latency, caller roles, and completion statuses to Firestore without adding customer latency.
- **Zero-Cost Circuit Breakers:** Graceful degradation to deterministic rule-based fallback responses upon quota or rate limit thresholds.

---

### Milestone 56: Multi-Stage Customer Refund Protocol & Statutory Section 34 Credit Notes
- **Date:** November 15-16, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **3-Stage Refund Architecture (`app/api/payment/refund/route.ts`, `components/admin/RefundDialog.tsx`):**
  - *Stage 1 (Advance Booking Refund):* Cancellation before dispatch; 100% refund of ₹500 booking token.
  - *Stage 2 (Part-Payment Dispatch Cancellation):* Stage 2A full return (refunds booking fee + 90% payment) or Stage 2B partial adjustment (hardware downgrade with job remaining active).
  - *Stage 3 (Post-Installation Settlement / Goodwill Refund):* Stage 3A final payment adjustment or Stage 3B full contract return upon equipment recovery.
- **Reverse-GST 18% Mathematical Reconciliation:**
  $$\text{Credit Taxable Base} = \frac{\text{Refund Amount}}{1.18}$$
  $$\text{Credit 18% GST} = \text{Refund Amount} - \text{Credit Taxable Base}$$
  Guaranteed ₹0.00 mathematical drift with automated Section 34 Credit Note issuance.
- **Razorpay API Integration:** Programmatic refund dispatch with deterministic idempotency keys and audit logging.

---

### Milestone 57: Third-Party Delivery & Subcontractor Handshake Portal (`/d/[token]`) & Statutory TDS Withholding
- **Date:** November 16, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Zero-Auth Public Magic Link (`/d/[token]`):** Tokenized access for third-party couriers (Porter, Dunzo, freelance riders) with cryptographic UUID tokens, expiry guards, and strict field projection security.
- **Strict Zero-Cash Authority Invariant:** Automatic payment lockout (`PAYMENT_REQUIRED`) when the 90% milestone payment is unpaid; delivery handover OTP cannot be verified until payment is completed online.
- **Standardized Field Exception Reporting:** Couriers can submit delivery failure reasons (`CUSTOMER_UNAVAILABLE`, `PREMISES_CLOSED`, `REFUSED_DELIVERY`, `WRONG_ADDRESS`) via `reportPublicDeliveryFailure`, instantly notifying the central dispatch desk and synchronizing `/track/[id]`.
- **Subcontractor Section 194C TDS Calculation (`TaxationEngine` in `lib/taxation-engine.ts`):** 1% TDS for individual contractors with valid PAN; 2% TDS for registered subcontractor firms; 20% penal rate without PAN.
- **Promoter Section 194H TDS Calculation:** 5% TDS for partner/broker referral payouts with valid PAN; 20% penal rate without PAN.

---

### Milestone 58: Phase 7 Commercial Lifecycle Certification Suite (109 Tests Passing)
- **Date:** November 16, 2026 | **Status:** `VERIFIED & PASSING (109/109)`
- **Comprehensive Lifecycle Test Suites (`tests/certification/commercial/`):**
  - `Phase 7.2`: Commercial Transaction, Payment & GST Invoicing (12 tests)
  - `Phase 7.3`: Multi-Stage Customer Refund Security & Lifecycle (6 tests)
  - `Phase 7.4`: Salesperson Full Cycle & Admin Sync (7 tests)
  - `Phase 7.5`: Promoter Full Cycle & Admin Sync (8 tests)
  - `Phase 7.6`: Customer Full Cycle & Admin Sync (8 tests)
  - `Phase 7.7`: Installer Full Cycle & Admin Sync (6 tests)
  - `Phase 7.8`: Third-Party Installer Full Cycle & Admin Sync (8 tests)
  - `Phase 7.9`: Delivery Person Full Cycle & Admin Sync (8 tests)
  - `Phase 7.10`: Third-Party Delivery Person Full Cycle & Admin Sync (8 tests)
  - `Phase 7.11`: Admin Staff Roles Full Cycle & Permission Matrix (8 tests)
  - `Phase 7.12`: Chartered Accountant (CA) Full Cycle & Admin Sync (8 tests)
  - `Phase 7.13`: All Users Cross-Synchronization & Omnichannel Orchestration (8 tests)
- **Production Verification:** Full TypeScript typecheck verification (`tsc --noEmit`: 0 errors) and Next.js Turbopack production build verification (`npm run build`: 229 routes compiled cleanly in 106s).

---

### Milestone 59: Internal Catalog Price Sovereignty & Zero External Speculation Invariant (Rule 11)
- **Date:** November 18, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Internal Database Ground Truth:** Certified that `data/mega-products.generated.json`, active inventory, and Firestore `products` are the immutable, single source of truth for component pricing and margins.
- **Strict Ban on External Speculative Audits:** Disallowed second-guessing or overriding catalog item prices against external assumptions. Verified that genuine surveillance-grade products (e.g. Toshiba S300 2TB @ ₹12,065) are fully competitive against Indian e-commerce benchmarks (Amazon India listing @ ₹14,999+).

---

### Milestone 60: Universal CAT6 Dual-Compatibility Standard for HD Analog & IP (Rule 12)
- **Date:** November 18, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Universal Multi-Core Cabling Topology:** Formalized field practice where CAT6 Pure Copper UTP cables natively carry Turbo HD/Analog signals (via twisted pairs for video and 12V DC power) using standard BNC connectors and DC power pins.
- **Future-Proof Cabling Certification:** CAT6 paired with BNC/DC pins is certified as an authorized, superior configuration that guarantees customers a seamless future path to IP without breaking walls.

---

### Milestone 61: Strict Hardware Topology Alignment, Cabling Optimization & Brownfield Decision Matrix (Rule 13/14)
- **Date:** November 20, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Strict Hardware Topology Alignment:** Enforced strict separation in `pricing-engine.ts`: HD Analog cameras must always pair with an HD DVR, 12V Central SMPS, and BNC/DC pins (never NVR or PoE); IP cameras must pair with an NVR, PoE switch, and RJ45 connectors.
- **New HD Setup Cable Optimization:** In `resolveCable`, unpinned HD setups evaluate both 3+1 Coaxial and CAT6 Pure Copper cables and automatically select the cheaper option for the customer.
- **Brownfield Cabling Compatibility Matrix:**
  - Existing 3+1 cabling strictly limits quotes to HD Analog CCTV cameras (IP disqualified as physically incompatible).
  - Existing CAT6 cabling actively provides both HD Analog and IP camera quotations.
  - Faulty camera swaps on existing 3+1 setups quote HD Analog cameras with 0m cable and fitting-only labor.
  - Camera expansion on HD setups compares 3+1 vs. CAT6 for new runs.
- **Reverse-GST Reconciliation in Quotation Documents:** Updated `calculateGstBreakup` in `pdf-helpers.ts` to compute exact 9% CGST and 9% SGST from 18% GST-inclusive totals, guaranteeing ₹0.00 mathematical reconciliation across all quotes and invoices.

---

### Milestone 62: Automated CCTV Vendor Sync, Catalog Sovereignty & Price Drift Governance (Rule 15)
- **Date:** November 23, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Catalog Sovereignty & Permanent Whitelist:** The system inventory (`products` / `mega-products.generated.json`) is certified as the supreme ground truth. All approved products (including long HDMI cables, specialized extenders, and mounts) are immune to heuristic rejection. Rejection gates apply strictly to unlisted incoming items.
- **Strict Non-CCTV Clutter Rejection Gate:** Built deterministic CCTV domain classifier (`cctv-domain-filter.ts`) with evaluation precedence rejecting consumer electronics (TVs, unmanaged switches, SSDs, repeaters, PC peripherals) with 100% precision.
- **Statutory 18% GST-Paid Standard:** Reverse GST formula ($\text{Taxable Base} = \text{Gross} / 1.18$) calibrated with wholesale margin percentage, ensuring exact ₹0.00 accounting reconciliation.
- **Automated Scheduling & Admin Governance:** Added `/api/cron/vendor-cctv-sync` (daily Vercel cron), `/api/admin/vendor/sync-settings`, and `/api/admin/vendor/sync-runs`. Admin dashboard features the "Auto Sync & Schedule" panel with status toggle, frequency (Daily/Weekly), time picker, drift threshold (±5%), and manual on-demand execution.
- **Recommendation Dismissal Blacklist:** Admin 1-click "Dismiss & Never Show Again" adds vendor PIDs to `dismissed_vendor_pids`, permanently preventing rejected products from reappearing, with an unblock/restore option.
- **Zero-Cost Architecture:** Pure functional regex evaluation (0 LLM tokens) and minimal Firestore footprint ensure ₹0.00/month operational cost with Cloudflare residential fallback.

---

### Milestone 63: Vendor-PID-Only Truth, Price Freshness & Cache-Busted `vendor_product_url` Monitoring
- **Date:** December 5, 2026 | **Status:** `VERIFIED & CERTIFIED`
- **Vendor PID Single Source of Truth (`lib/vendor/pid-matcher.ts`):** When a vendor feed item carries `vendor_product_id`, matching resolves strictly by normalized Vendor PID (no title or `internal_sku` fallback).
- **Direct Vendor URL & Cache-Busted Live Price Links (`lib/vendor/vendor-url.ts`):** Added `vendor_product_url` across `Product` / `StagedProduct` types, Product Master (`PRICING GST PAID` column & Pricing modal tab directly beside Cost/Customer Price), Vendor Import staging (`Base Cost` row), `scripts/cctv-live-browser-sync.ts`, `/api/cron/vendor-cctv-sync` backfill/staging, staged-product approval, and Product Master CSV export (`Check Live Price ↗` / `Live PID Check ↗` with per-click `_cb=<timestamp>`).
- **Product Master Price Freshness & Brand Selector:** Added IST `Price Updated` freshness column (`price_updated_at` + `price_update_source`) and registered brand dropdown + inline brand creation (`BrandSelector`).
- **Auto-Sync Source Price Interpretation & Per-SKU Lock:** Added `price_source_mode` (`retail_public` / `dealer_b2b`), `source_gst_mode` (`pre_gst` / `gst_paid`), and `source_price_role` (`customer_selling` / `purchase_cost`) with live math preview in **Auto Sync & Schedule**, plus an interactive `Auto-Synchronized` / `🔒 Excluded from Auto-Sync` toggle (`include_in_auto_sync`) in **Edit Product → Pricing** and `🔒 Manual` badge in Product Master.
- **Vendor-Missing Auto-Deactivation (Stock-in-Hand Protected):** Full catalog syncs evaluate active vendor-linked, unlocked SKUs missing from the vendor feed: SKUs with `stock_in_hand > 0` remain Active (`📦 Stock-Only`), while 0-stock SKUs missing across 2 consecutive full syncs are auto-deactivated (`Vendor Delisted`).
- **Zero-Duplicate `staged_products` & Universal PID Uniqueness:** Enforced normalized PID truth across `vendor-cctv-sync`, `sync-json`, `staged-products` GET/approve, and `POST /api/admin/products` (`409` on duplicate active PID), with in-place price refresh (`pid_<PID>` deterministic docs) and cleanup of 250 legacy duplicate staged items (`300 → 50`).
- **History Retention, Delta Logs & Portal Query Optimization:** Added configurable `history_retention_days` (`30`/`60`/`90` days) with `expireAt` TTL and delta-only `vendor_sync_runs` (omitting `unchanged_items` bloat), `?limit=` pagination + **Export CSV** in Execution History, and bounded `.limit(100)` + batched `adminDb.getAll` lookups in Partner & Customer portal APIs.

---

### Milestone 64: Cloud Cost Observatory, Billing Safety Guard & ₹1,000 Hard Auto-Stopper
- **Date:** December 6, 2026 | **Status:** `VERIFIED & LIVE`
- **Live Cloud & Wallet Telemetry (`lib/billing/live-telemetry.ts`, `app/api/admin/finance/billing/route.ts`):** Real-time GCP Monitoring integration (`Firestore` daily reads/writes, Cloud Functions MTD, welcome credit burn), live MSG91 WhatsApp wallet feed, Resend usage, Maps calls, and Local Brain zero-cost counters displayed in `/admin/finance` (`BillingDashboardClient.tsx`).
- **6-Hour Automated Billing Safety Guard (`/api/cron/billing-guard`, `lib/automation/cron-registry.ts`):** Evaluates free-tier saturation (`80%` early-warning alerts) and persists atomic monthly usage counters via `recordServiceUsage()`.
- **₹1,000 Monthly Hard Auto-Stopper & Admin Inline Editor (`lib/billing/budget-tracker.ts`):** Tracks per-factor INR spend against configurable monthly limits (default `₹1,000`), automatically blocks discretionary paid crons/messages above cap, lets Admin edit cost limits inline, and explicitly exempts critical Customer Login / Auth OTPs so user access never locks out.

---

### Milestone 65: Zero-Cost Rajasthan, Delhi & Haryana Static Pincode Bundle (1,416 PINs)
- **Date:** December 6, 2026 | **Status:** `VERIFIED & LIVE`
- **Regional Static Lookup (`lib/geo/regional-pincodes.ts`, `data/rj-dl-hr-pincodes.generated.json`):** Bundled `1,416` open-data postal codes covering Rajasthan, Delhi, and Haryana directly in the runtime bundle.
- **Zero External Billing Fallback (`app/api/pincode/[pin]/route.ts`):** Resolves RJ/DL/HR PINs deterministically in memory in $<5\text{ ms}$ with `₹0.00` external API cost before falling back to external lookup for other states.

---

### Milestone 66: Dual Retail & Dealer 18% GST-Paid Parity, Inline Margin Editor & CSV Audit Parity
- **Date:** December 6–7, 2026 | **Status:** `VERIFIED & LIVE`
- **Vendor Staging & Execution History (`VendorImportClient.tsx`, `app/api/cron/vendor-cctv-sync/route.ts`, `types/index.ts`):**
  - Displays editable **Dealer (Ex-GST)**, editable **Margin %**, and editable **Retail (Ex-GST)** side by side with high-contrast **18% Dealer GST-Paid** and **18% Retail GST-Paid** badges plus a dynamic **`Live Match (...)`** pill matching the active Auto-Sync source mode/GST setting, a 1-click **`Copy PID`** button beside `Live PID ↗`, and Staging quick-filter pills (`All`, `Margin < 20%`, `Price Drift`, `Missing Brand`) (matching `megajaipur.com` public prices like `A3643`: `₹700` Ex-GST Dealer / `₹826` GST-Paid Dealer / `₹840` Ex-GST Retail / `₹991` GST-Paid Retail).
  - Keeps `base_cost`, `margin_percentage`, and `unit_price` synchronized before `Approve & Import`.
  - Adds a contextual **Sync Mode vs Browser Session Guard** banner warning when `dealer_b2b` mode is active (`Live PID ↗` in an unauthenticated browser shows public Retail pricing rather than Dealer B2B).
  - Extends `VendorSyncRunRecord` (`price_source_mode`, `source_gst_mode`, `old_gst_paid`, `new_gst_paid`, `new_base_cost`, `new_base_cost_gst_paid`, `recommended_items` Dealer/Retail Ex-GST & GST-Paid breakdown) and Execution History CSV export columns.
- **Product Master & Live Pricing Board (`ProductInventory.tsx`, `PricingBoard.tsx`):**
  - Surfaces **`Dealer Cost (Ex-GST)`** + **`GST Paid (18%)`** right beside **`Retail GST Paid`**, `Pre-GST`, and `Check Live Price ↗` / `Live PID Check ↗`.
  - Shows live-recalculating `18% GST Paid` sub-labels underneath both Dealer Cost and Retail Selling inputs in `PricingBoard.tsx`.
- **CSV Export / Import Parity (`app/api/admin/products/export/route.ts`, `app/api/admin/products/import/route.ts`):**
  - Appends `dealer_cost_gst_paid` and `retail_selling_gst_paid` to Product Master CSV exports while stripping computed helper fields during CSV re-import.

---

### Milestone 67: Unified Ex-GST -> GST-Paid Wizard Parity, Stale-Snapshot Shield & Live Browser Companion Sync
- **Date:** December 7, 2026 | **Status:** `VERIFIED & LIVE`
- **Wizard vs. Pro Builder vs. Admin 100% Parity (`lib/pricing-engine.ts`, `types/index.ts`):**
  - Stamped `price_storage_basis: "ex_gst"` across `113` Ex-GST catalog items and all sync/staging/admin write routes (`vendor-cctv-sync`, `sync-json`, `staged-products`, `admin/products`, `actions/pricing`).
  - Added idempotent `normalizeExGstItemToGstPaid` inside `calculatePricing()` and `generatePricingSnapshot()` so Guided Setup Wizard quotes exact `18%` GST-paid retail totals matching Pro Builder (`subtotal * 1.18`), Product Master (`Pre-GST * 1.18 GST Paid`), and MegaCompuWorld (`₹0.00` discrepancy) while leaving frozen `TEAM-CCTV-CERT-V1` certification fixtures unchanged.
- **HTML Upload Double-GST Fix & Instant Catalog Cache Purge (`sync-json/route.ts`, `vendor-cctv-sync/route.ts`):**
  - Fixed `sync-json` to honor `settings/vendor_sync` (`source_gst_mode: "gst_paid"` default) via `resolveVendorSyncPricing()`, eliminating double-18% GST on manual HTML uploads.
  - Added `revalidateTag("catalog")` & `revalidateTag("products")` across all vendor/product write endpoints for zero-delay quotation updates.
- **Stale Snapshot Shield & Core SKU Restoration:**
  - Restricted `auto_deactivate_missing_zero_stock` strictly to verified `live_browser` full crawls and reactivated all `22` core SKUs (`mount_pvc_junction_box_4x4`, `mount_pvc_junction_box_ip_475`, Wi-Fi PT cameras, ColorVu cameras, 4TB/10TB HDDs, PoE switches, NVRs) previously deactivated by the Dec 6 static-snapshot run.
- **Cloudflare-Safe Live Browser Companion Sync (`VendorImportClient.tsx`, `scripts/cctv-live-browser-sync.ts`):**
  - Added `LIVE` vs `CACHED` run badges and 1-click **Live Browser Companion Sync** (`1. Copy Extractor Script` + `2. Paste from Clipboard & Sync`) inside `/admin/vendor-import` for `₹0.00/month`, Cloudflare-safe real-time updates across all catalog PIDs.

---

### Milestone 68: 2-Tab Companion Discovery Consolidation, Out-of-Stock Parity, Dealer Login Guard & Staging Brand/Stock Filters
- **Date:** December 7, 2026 | **Status:** `VERIFIED & LIVE`
- **Clean 2-Tab Vendor Import Architecture (`VendorImportClient.tsx`):**
  - Eliminated the misleading `Auto Sync & Schedule` tab, schedule KPI cards, `Auto-Sync Status (ON/OFF)`, `Frequency & Timing`, and `Run Live Sync Now` fallback to stale snapshots; merged **Live Browser Companion Sync**, **Sync Rules & Source Price Interpretation**, **Upload Vendor Data (HTML)**, **Execution History & Audit Trail**, and **Dismissed Recommendation Blacklist** cleanly into Tab 1 (`Live Sync & HTML Import`), alongside Tab 2 (`Staging Area`).
- **Full 15-Category Discovery, Floating Widget & Dealer B2B Login Guard:**
  - Added `Full 15-Cat Discovery (~25s)` (scans Page 1–5 across all 15 CCTV categories + remaining catalog/staging PIDs, staging up to `100` new items/run with automatic `guessBrand()`) alongside `Known PIDs Only (~8s)`.
  - Upgraded extractor with 4-worker concurrency, floating on-page `Copy Live Items` + `Download JSON` pill (solving DevTools Console focus errors), Admin `.json` file upload, and `vendor_logged_in` session detection (`credentials: 'same-origin'`) so Dealer B2B login pricing syncs safely without storing vendor passwords and warns if `dealer_b2b` / `purchase_cost` mode is active while logged out.
- **Out-of-Stock (`INQUIRE`) Handling, Dynamic Drift Tolerance & Staging Filters (`cctv-domain-filter.ts`, `vendor-cctv-sync`, `sync-json`, `sync-settings`):**
  - Wired Admin's `drift_threshold_percent` (`1..100%`) into `analyzePriceDrift()`, defaulted `source_gst_mode` to `"gst_paid"` consistently, and added `Out of Stock (INQUIRE)` handling across extractor, `vendor-cctv-sync`, `sync-json`, and `cctv-live-browser-sync.ts` (`stock_status: "out_of_stock"` / `in_stock: false` without zeroing reference prices).
  - Replaced misleading `"Live Match"` pill on cached Staging cards with `Live Verified` vs `Vendor Price`, and added **Brand Dropdown**, **Stock Filter** (`All Stock / In Stock / Out of Stock`), and **`🆕 New Discoveries`** quick-filter pills in Staging Area.

---

### Milestone 69: Role-Aware Inactivity Lock, Vendor Drift Auto-Apply Gate & Multi-Device PWA Manifests
- **Date:** December 10, 2026 | **Status:** `VERIFIED & LIVE` (`27538419`, `3a0bb9b9`, `bd6db542`)
- **Role-Tailored Inactivity Lock & Quick Unlock (`lib/auth-lock-policy.ts`, `InactivityGuard.tsx`, `lib/webauthn-client.ts`):**
  - Implemented role-tiered idle lock thresholds (`20m`–`12h`), human-readable `formatIdleDuration()`, manual Lock button, 4-digit Staff PIN, and Windows Hello / WebAuthn biometric Quick Unlock while exempting field/customer roles (`customer`, `installer`, `partner`, `delivery`).
- **Role-Specific PWA Manifests & Installed Device Tracking (`public/manifest-*.json`, `RolePwaInstallPrompt.tsx`):**
  - Added distinct app manifests (`admin`, `salesperson`, `partner`, `installer`, `delivery`, default `/`) and `RolePwaInstallPrompt` displaying active PWA device counts, `Ask Next Time`, and `Don't ask again`.
- **Vendor Sync Strict Drift Gate (`vendor-cctv-sync`):**
  - Fixed boolean auto-apply check (`&&` instead of `||`) so price changes exceeding `drift_threshold_percent` queue for Admin review, added signed `+/-` drift badges, margin analytics, and upgraded Run Details modal.

---

### Milestone 70: Unified 4-Portal Login Flows, Zero-Flash Role Reopen & Smart Post-Booking Install Timing
- **Date:** December 10, 2026 | **Status:** `VERIFIED & LIVE` (`a0d0b870`, `35ff7f4c`)
- **4-Portal Landing Discovery & Salesperson Email OTP (`layout.tsx`, `SiteFooter.tsx`, `UnifiedLoginClient.tsx`, `app/api/auth/otp/email/route.ts`):**
  - Unhid header `Portal` button on mobile viewports, added `Installer Login` and `Staff Portal` to `SiteFooter.tsx`, separated `/login` into 4 clear cards (`Customer`, `Partner`, `Installer / Technician`, `Admin & Sales Staff`) across all 11 Indian languages, added already-logged-in redirects on all 4 login pages, and added `salespeople` Email OTP lookup.
- **Zero-Flash Reopen Dashboard Routing (`public/sw.js` v22, `middleware.ts`, `StandaloneRoleRedirector.tsx`, `admin/page.tsx`):**
  - Removed `/` from Service Worker precache (`cctvquotation-v22`), added server-side `/` -> role dashboard redirects in `middleware.ts` for `admin_session` (plus `sales_staff` -> `/salesperson/dashboard` guard), `installer_session`, `partner_session`, and `customer_session`, awaited `auth.authStateReady()` on cold boot, and added zero-PII `team_last_tracking_v1` (60-day TTL) so unauthenticated post-booking customers reopen straight to `/track/[id]`.
- **Unified Single-Prompt Install Timing (`PwaRegistry.tsx`, `RolePwaInstallPrompt.tsx`, `PwaInstallBanner.tsx`):**
  - Added global `window.__deferredPwaPrompt` capture, removed duplicate `PwaInstallBanner` from Admin/Sales/Partner/Installer dashboards (keeping unified `RolePwaInstallPrompt` at `2000ms`), moved customer `PwaInstallBanner` to post-booking `/payment-success` & `/track/[id]`, and moved delivery `PwaInstallBanner` from expiring `/d/[token]` links to `/delivery/route`.

---

### Milestone 71: Complete Removal of Legacy Vendor Auto-Sync Provision & Misleading Toast
- **Date:** December 10, 2026 | **Status:** `VERIFIED & LIVE`
- **Root-Cause Purge (`app/(admin)/api/admin/vendor/sync-settings/route.ts`, `VendorImportClient.tsx`):**
  - Eliminated the legacy `"Automated vendor sync is ACTIVE (DAILY at 03:00 IST)"` toast that fired on `[ Save Preferences ]` due to leftover `enabled: true` flags in `settings/vendor_sync`. `GET` and `POST` now enforce `enabled: false, frequency: "manual"` and return `"Sync rules & source price preferences saved."`
  - Scrubbed remaining "automated sync runs" / "schedule edits" copy from `VendorImportClient.tsx` in favor of Live Browser Companion Sync & HTML import wording.
- **Cloud Cron & Registry Removal (`vercel.json`, `lib/automation/cron-registry.ts`, `lib/automation/schedules-store.ts`, `.md` docs):**
  - Removed the dead `/api/cron/vendor-cctv-sync` (`30 21 * * *`) cron from `vercel.json`, removed `vendor_cctv_sync` from the central Automation Control Plane registry (`AUTOMATION_JOBS` = 8 active jobs), and purged outdated cloud auto-sync rules from `AGENTS.md` and `quotation-display-strategy.md`.

---

### Milestone 72: Full Role Journey Cycle Verification, Logout Cookie Fix & Sub-Role Workspace Routing
- **Date:** December 10, 2026 | **Status:** `VERIFIED & LIVE`
- **Critical Customer Logout Fix (`app/api/customer/auth/logout/route.ts`, `CustomerDashboardClient.tsx`):**
  - Fixed bug where `/api/customer/auth/logout` erroneously deleted `admin_session` instead of `customer_session` (leaving customers silently logged back in via `middleware.ts` / `StandaloneRoleRedirector.tsx`). Now signs out Firebase Client SDK (`auth.signOut()`), revokes `cctv_session_id` in `user_sessions`, clears `customer_session`, `cctv_pwa_app`, and `team_last_tracking_v1`, and redirects cleanly (`window.location.replace("/?preview=1")`).
- **Full-Cycle Logout Parity Across All Staff/Partner/Installer Portals (`InstallerSidebar.tsx`, `PartnerSidebar.tsx`, `salesperson/Sidebar.tsx`, `admin/Sidebar.tsx`, session `DELETE` routes):**
  - Unified `cctv_pwa_app` and `cctv_session_id` cookie cleanup in `/api/installer/auth/session` and `/api/partner/auth/session` `DELETE` handlers and replaced SPA `router.push` logouts with clean `window.location.replace`.
- **Granular Sub-Role Workspace Routing & Sales Layout Access (`lib/auth-lock-policy.ts`, `LoginForm.tsx`, `admin/page.tsx`, `salesperson/layout.tsx`, `sales/layout.tsx`):**
  - Extended `getDashboardPathForRole()` to route `sales_manager` → `/admin/leads`, `dispatch_coordinator` → `/admin/dispatch`, `inventory_admin` → `/admin/inventory`, `internal_accountant` → `/admin/finance`, and `external_ca` → `/admin/reports`, and allowed `admin` / `sales_manager` cleanly inside `/salesperson` and `/sales` layouts.
  - Updated `docs/ROLE_JOURNEYS.md` to reflect all current portal entry points, logout guarantees, and Live Browser Companion vendor sync.

---

### Milestone 73: Permanent Elimination of GitHub `03:38 AM` Auto-Sync Cron, `static_snapshot` Overwrites & Legacy Zombie Audit
- **Date:** December 11, 2026 | **Status:** `VERIFIED & LIVE`
- **Stopped Daily 03:38 AM IST Auto-Sync & Stale Snapshot Overwrites (`.github/workflows/vendor-live-sync.yml`, `app/api/cron/vendor-cctv-sync/route.ts`, `VendorImportClient.tsx`):**
  - Removed the `cron: "30 21 * * *"` GitHub Actions daily schedule from `.github/workflows/vendor-live-sync.yml` (the root cause of the `03:38 AM IST Cron Daily CACHED WARNING` executions).
  - Hardened `/api/cron/vendor-cctv-sync` so non-`?list_pids=1` `GET` calls and payload-free `static_snapshot` fallbacks immediately return `{ status: "disabled" }` without modifying catalog prices or writing `vendor_sync_runs` rows.
  - Updated Execution History subtitle in `VendorImportClient.tsx` to reference Live Browser Sync and HTML imports.
- **Cross-Project Zombie Legacy Strategy & IST Date Drift Fixes (`ConfiguratorView.tsx`, `lib/date-utils.ts`, crons & planners):**
  - Removed residual legacy `[pricing_results.budget, pricing_results.recommended, pricing_results.premium]` Price Match fallback in `ConfiguratorView.tsx` to enforce pure Brand & Resolution catalog variations.
  - Added `formatDateIST()` in `lib/date-utils.ts` and replaced remaining UTC `toISOString().split("T")[0]` date calculations with `getTodayIST()` / `formatDateIST()` across `auto-chaser`, `delivery/route`, `installer/route`, `salesperson/route`, `dispatch-map` (also adding `admin` & `dispatch_coordinator` access), `BookSurveyClient`, and mobile route planners (`DeliveryRoutePlannerClient`, `RoutePlannerClient`, `SalesRoutePlannerClient`).

---

### Milestone 74: Smart Specification Badges & Teachable System Brain (`specification_knowledge`)
- **Date:** December 11, 2026 | **Status:** `VERIFIED & LIVE`
- **Canonical Spec Knowledge Registry (`lib/vendor/spec-brain.ts`):**
  - Built structured Brain dictionary (`BUILTIN_SPEC_BRAIN`) + helpers (`mergeSpecKnowledge`, `getRemainingSpecsByNature`, `deriveProductCapabilitiesFromSpecs`, `formatSpecKnowledgeForPrompt`) mapping vendor specs across 8 Natures (`transmission`, `imaging`, `body_placement`, `audio`, `storage_power`, `analytics`, `physical`, `other`), usage scopes, ₹0 aliases, canonical customer `features[]`, hardware topology impacts, and bilingual EN/HI tooltips while backwards-compatibly upgrading legacy `{ spec_name, categories }` Firestore documents.
- **Admin Spec Knowledge Brain API (`app/(admin)/api/admin/vendor/spec-knowledge/route.ts`):**
  - Added `requireAdminApi()`-protected `GET` / `POST` / `DELETE` endpoints persisting rich specification rules directly to `specification_knowledge`.
- **Smart Badge Picker & "Teach System Brain" Modal (`components/admin/SpecBadgePicker.tsx`, `VendorImportClient.tsx`, `admin/products/page.tsx`):**
  - Replaced comma-separated specification inputs in Vendor Import Staging (persisted immediately via `staged-products` `action: "update_specs"`) and Product Master Technical Specs (plus clickable AI Analytics pills) with color-coded badges, a category-smart **`+ Add Badge`** dropdown of remaining specs, and a centered portal modal to inspect or teach new badges with full Nature, Customer Filter Mapping, Usage Scope, Keyword Aliases, Related Hardware Impact, and EN/HI customer hints.
- **Zero-Cost Pipeline Wiring (`lib/vendor/ai-parser.ts`, `sync-json`, `rescan`, `staged-products`, `optimize-specs`, `tests/vendor-spec-brain.test.ts`):**
  - Wired dynamic Brain aliases into `guessTechnologies()` and vendor routes at ₹0 LLM cost and automatically derived `features[]` + hardware hints on staging/approval (`npx tsc --noEmit`, `npm run build`, and `18/18` unit tests verified).

---

### Milestone 75: Quotation Catalog Return-State Parity & Storage Capacity Accuracy
- **Date:** December 14, 2026 | **Status:** `VERIFIED & LIVE`
- **Eliminated Hybrid & Storage Drift on Catalog Return (`ConfiguratorView.tsx`, `DynamicVariantGenerator.tsx`):**
  - Fixed `DynamicVariantGenerator.tsx` attaching `hybridWiredTech` and mixed-resolution `is_hybrid` on non-Hybrid (`HD` / `IP`) packages, which previously caused `handleSelectPackageAndReview` to hijack the catalog into Hybrid mode upon returning.
  - Added `preReviewSelectionRef` snapshot preservation in `ConfiguratorView.tsx` (restored on `onBack()`), normalized `selectedStorageDays` to `[7, 15, 30, 60]` (preventing calculated backup days like `84` from falling back to `1TB` / `500GB + 32GB SD`), and scoped `sessionStorage` filter persistence by `lead_id`.
- **Dynamic Storage Alert Capacity (`dvg_econ_alert_wired` in `en.ts`, `hi.ts`, `DynamicVariantGenerator.tsx`):**
  - Replaced hardcoded `500GB` text in the refurbished/local HDD alert pill with dynamic `{cap}` (`500GB` / `1TB` / `2TB`) matching the actual drive quoted on the card (`npx tsc --noEmit` & `npm run build` verified).

---

### Milestone 76: No-Storage (`Live View Only`) Variant & Hybrid Split-Storage Controls
- **Date:** December 14, 2026 | **Status:** `VERIFIED & LIVE`
- **No-Storage (`0 Days / Live View Only`) Support Across All 4 Technologies (`DynamicVariantGenerator.tsx`, `InstantQuotationReview.tsx`, `ConfiguratorView.tsx`):**
  - Preserved the locked `500GB / 32GB` cheapest-recording baseline as default while adding `0GB — No Storage (Live View Only)` to the retention dropdown, a 1-click switcher strip, per-card & global red warning banners, and Review-screen `0d` parity with 1-click storage restoration.
- **Hybrid Split-Storage Engine (`lib/pricing-engine.ts`, `types/index.ts`):**
  - Added `hybrid_storage_mode` (`"both"` | `"wired_only"` | `"wireless_only"` | `"none"`) so Hybrid setups can keep Wired DVR/NVR HDD recording while running Wi-Fi cameras on Live View (`0 SD`) or vice versa, verified by `tests/no-storage-hybrid.test.ts`.

---

### Milestone 77: Dual Out-of-Choice Variations (Live View + Minimum Storage), `< 24h` Hours Precision & Strict HDD/SD Copy
- **Date:** December 14, 2026 | **Status:** `VERIFIED & LIVE`
- **Variation 1 (Live View) + Variation 2 (Minimum Storage) (`DynamicVariantGenerator.tsx`, `InstantQuotationReview.tsx`):**
  - When customers select `15/30/60` days (`1TB/2TB/4TB` or `64/128/256GB SD`), the catalog now surfaces both **Variation 1** (`🚫 बिना स्टोरेज · Live View`) and **Variation 2** (`⚠️ न्यूनतम स्टोरेज विकल्प`: strictly `500GB HDD` for HD/IP, `32GB SD` for Wireless, and `500GB HDD + 32GB SD` for Hybrid) right alongside the requested storage cards.
  - Added `formatBackupDuration()` displaying exact **`~X घंटे`** whenever backup drops below `24 hours` (e.g., high camera counts on `500GB HDD`) instead of rounding up to `1 दिन`, and enforced strict technology-scoped HDD vs SD Card copy across banners and CTAs.
- **Site Visit, Coverage Area & Paid Service Call Policy (Verified):**
  - Implemented `lib/geo/site-visit-policy.ts` + `/api/public/site-visit-policy` with `min_amount_for_free_survey = ₹15,000` and `visit_charge / paid_service_visit_charge = ₹500`.
  - Extended `GeoRulesClient.tsx` and `SettingsForm.tsx` for PINCODE / City / State / Coverage-Area site visit plans, updated `BookSurveyClient.tsx`, `SiteVisitBookingModal.tsx`, `/api/public/book-survey`, `SupportPanel.tsx`, `/api/customer/tickets`, and separated `Site Visit & Travel Fee` from `Equipment & Hardware` in `InstantQuotationReview.tsx`.
  - Added Paid Visit Adjustment (`discount_adjustment` / `refund_to_source`) for `₹15,000+` orders, Admin custom remote visit quote & technician travel payout controls (`/api/admin/leads/[leadId]/visit-quote`, `SiteVisitControlPanel.tsx`, `BookingsClient.tsx`), Razorpay `site_visit_fee` payment flow, Customer `/track/[id]` & Sales `/sales/lead/[id]` sync, WhatsApp reminders, and Installer remote travel payout visibility.
  - Added 15-day visit credit validity window, Same-Day 1-Trip Survey + Install savings bonus (`same_day_install_bonus`), and Installer On-Site Technical Survey Report checklist (`/api/installer/survey-report`, `InstallerJobDetailClient.tsx`) synced into Admin/Sales `Revise Quote v2` modals and `/track/[id]`.
  - Added variation-level site visit policy pills across `DynamicVariantGenerator.tsx` & `InstantQuotationReview.tsx` Hero, `admin_settings_v3` legacy `300 → 500` upgrade in `lib/cached-settings.ts`, and immediate `revalidateTag("settings", "max")` in `/api/admin/settings` (verified live on `https://cctvquotation.com`).

---

### Milestone 78: Universal `mergeAppSettings`, `₹0.00` Card-to-Review Parity, Non-Blocking Site Visit Opt-In & Green CI Quality Gates
- **Date:** December 14, 2026 | **Status:** `VERIFIED & LIVE`
- **Universal `mergeAppSettings()` Normalization:** Wrapped raw Firestore `settings/app_config` reads in `app/(customer)/quote/[leadId]/page.tsx`, `lib/queries.ts`, `app/(admin)/admin/settings/page.tsx`, and `app/api/admin/settings/route.ts` with `mergeAppSettings()`, permanently eliminating legacy `visit_charge: 300` leaks on live quotation pages.
- **Exact Catalog-Card to Quotation-Review Price Parity (`DynamicVariantGenerator.tsx`, `ConfiguratorView.tsx`):** Passed `geoRules` and `locationParams` into all 4 `calculatePricing()` calls in `DynamicVariantGenerator.tsx` and attached `_source_selection` per card; `ConfiguratorView.tsx` restores `_source_selection` inside `handleSelectPackageAndReview()`, eliminating the `₹64` card-vs-review drift (`₹0.00` difference).
- **Non-Blocking Site Visit Opt-In Banner, Checkbox & Rules Modal (`SiteVisitPolicyModal.tsx`, `types/index.ts`, `DynamicVariantGenerator.tsx`, `InstantQuotationReview.tsx`):**
  - Added `include_site_visit?: boolean` (default `false` so `< ₹15,000` setups show the lowest base price with free WhatsApp photo/video guidance `₹0`).
  - Added an interactive non-blocking banner + checkbox (`इंजीनियर की साइट विज़िट जोड़ें (+₹500)`) and centered on-demand `SiteVisitPolicyModal` (`[फ्री/पेड नियम देखें]`) synced across catalog and review screens.
- **CI Quality Gates 100% Green (`ci.yml`, `playwright.config.ts`, `ProBuilderClient.tsx`, `tests/e2e/`):**
  - Removed duplicate `useMemo` inside `handleCheckout` in `components/builder/ProBuilderClient.tsx` (`npm run lint` 0 errors).
  - Scoped `playwright.config.ts` (`testMatch: /.*\.spec\.ts/`) and `.github/workflows/ci.yml` (`npx playwright test "tests/e2e/"` + 6 Node unit/policy suites `38/38`), and updated `customer-tour-journey.spec.ts`, `emi-affordability.spec.ts`, and `ai-chat.spec.ts`.
  - Verified `TEAM CCTV Platform Quality Gates` (Run `49289369100`, `4m 43s`), `TEAM-CCTV-CERT-V1` (`213/213`), and live production deployment on `https://cctvquotation.com`.

---



---

### Milestone 78: Instant PWA Snapshot Cache (SWR), ETag/304 Delta Revalidation & N+1 Query Elimination
- **Date:** December 23, 2026 | **Status:** `VERIFIED LOCALLY (PENDING COMMIT, PUSH & VERCEL DEPLOY)`
- **Problem Observed:** Opening the installed `CCTVQuotation Admin` PWA (and field PWAs) displayed full blank gray `loading.tsx` skeletons until `force-dynamic` SSR Firestore queries completed (`41/68` admin, `7/7` installer, `6/6` partner, `6/6` salesperson, `2/2` delivery pages). On `/admin/leads`, the `50` sidebar badge loaded via client fetch before the table because `LeadsPage` blocked on an N+1 loop of up to 50 subcollection quote reads plus `getOrCreateLeadQuote()` synthesis inside the list render.
- **Core SWR Snapshot Engine (Zero New Dependencies):**
  - `lib/snapshot-etag.ts` — Universal weak ETag generator (`computeSnapshotEtag()`), `etagMatches()`, and Firestore-safe `toPlainJson()` serializer.
  - `lib/client/snapshot-cache.ts` — L1 in-memory `Map` (0ms tab switches) + L2 IndexedDB (`team_cctv_snapshots_v1`, instant cold PWA launch), scoped strictly by `${role}:${uid}`, with `schemaVersion`, TTL (`24h` admin / `72h` field), cross-tab `BroadcastChannel` (`team_cctv_snapshot_sync`), automatic wipe on user switch, and `clearAllSnapshots()`.
  - `hooks/useCachedSnapshot.ts` — Stale-While-Revalidate hook supporting `If-None-Match` (`304 Not Modified`), `401`/`403` immediate cache wipe, `online`/`visibilitychange`/Admin `sync-bus` revalidation, and Smart Update buffering (`pendingUpdate`) so tables never jump under the cursor while interacting.
  - `components/shared/SnapshotScopeGuard.tsx` & `components/shared/SyncStatusPill.tsx` — Mounted scope guards across Admin, Installer, Partner, and Salesperson layouts; added calm status pill (`Showing X ago · Syncing…`, `Offline · Saved X ago`, `X updates ready · Apply`, `Synced X ago`).
- **Optimized Server Loaders, Conditional APIs & Instant Shells:**
  - **Customer Journeys:** `lib/admin/leads-loader.ts` (replaced N+1 subcollection quote reads with single `adminDb.getAll()`, removed `getOrCreateLeadQuote()` side-effects from list render), `app/api/admin/leads/route.ts`, `components/admin/leads/LeadsSnapshotShell.tsx`, `app/(admin)/admin/leads/page.tsx`.
  - **Executive Overview & Action Center:** `lib/admin/overview-loader.ts`, `app/api/admin/overview/route.ts`, `components/admin/OverviewSnapshotShell.tsx`, `app/(admin)/admin/page.tsx`, upgraded `components/admin/ActionCenterWidget.tsx` (IndexedDB hydration + disables Settle/Approve/Reject while offline or prior to live server confirmation).
  - **Site Visits & Dispatch:** `lib/admin/dispatch-loader.ts`, `app/api/admin/dispatch/snapshot/route.ts`, `components/admin/dispatch/DispatchSnapshotShell.tsx`, `app/(admin)/admin/dispatch/page.tsx`.
  - **Admin Queue Badges:** `lib/admin/use-admin-badges.ts` upgraded with IndexedDB persistence so sidebar badges hydrate immediately on cold launch.
  - **Field PWAs (Installer & Partner):** `lib/installer/dashboard-loader.ts`, `app/api/installer/dashboard/route.ts`, `components/installer/InstallerDashboardSnapshotShell.tsx`, `app/(installer)/installer/dashboard/page.tsx` (`72h` TTL for zero-signal basements); `lib/partner/dashboard-loader.ts` (batched `adminDb.getAll()` eliminating N+1 lead-name reads), `app/api/partner/dashboard/route.ts`, `components/partner/PartnerDashboardSnapshotShell.tsx`, `app/(partner)/partner/dashboard/page.tsx`.
- **Security & Logout Wipes:** Kept `public/sw.js` bypassing `/admin` HTML and `/api/`; wired `clearAllSnapshots()` into `AdminHeader.tsx`, `components/admin/Sidebar.tsx`, `InactivityGuard.tsx`, `InstallerSidebar.tsx`, `PartnerSidebar.tsx`, and `components/salesperson/Sidebar.tsx`.
- **Verification Gates (Dec 23, 2026):**
  - `npx tsc --noEmit`: **0 errors**
  - `npx eslint` (22 new/modified snapshot files): **0 errors**
  - `lib/snapshot-etag.ts` assertions: **PASS**
  - `npm run cert:manifest:verify`: **PASS** (`TEAM-CCTV-CERT-V1` untouched)
  - `npm run cert:suites`: **213/213 PASS**
  - `npm run build`: **243/243 routes compiled cleanly (`BUILD_EXIT=0`)**
- **Deployment Status:** Live site (`https://cctvquotation.com`) is still serving `origin/master` commit `92be4292` until these local changes are committed, pushed, and deployed via Vercel.

- **Approved `BUSINESS_RULES.md` Update & `TEAM-CCTV-CERT-V1` Hash Re-Seal (Dec 23, 2026):**
  - Appended Sections **15–22** to `BUSINESS_RULES.md` so the canonical rules document matches all shipped features through Dec 23, 2026 without modifying historical Sections 1–14.
  - Updated strictly `artifacts.business_rules.sha256` (`8f57765092d7b6f1...` → `8aecb0235ed7e99a...`) and recomputed `integrity.manifest_sha256` (`c0cd0fed842614dd...` → `eef018b4e9898255...`) inside `tests/certification/manifest/TEAM-CCTV-CERT-V1.json`; frozen `certification_snapshot_bundle`, `canonical_schema`, `oracle`, and baseline git provenance remained untouched.
  - `npm run cert:manifest:verify`: **PASS** (all 5 SHA-256 checks matched).


---

### Milestone 79: Auth Speedup (`React.cache`), Critical Cash API Lockdown, Alert Micro-Cache, `Server-Timing` & Intent Prefetch
- **Date:** December 27, 2026 | **Status:** `VERIFIED LOCALLY (₹0 COST — PENDING SELECTIVE COMMIT, PUSH & DEPLOY)`
- **Auth Verification Speedup (`lib/auth-server.ts`, `app/api/auth/session/route.ts`, `app/api/auth/devices/route.ts`):**
  - Wrapped `verifySession()` in per-request `React.cache()` (eliminates duplicate `AdminLayout` + `page.tsx` checks in the same RSC pass).
  - Verified signed cookies **before** touching Firestore (rejects forged/missing cookies locally); ran cookie crypto check and `user_sessions` revocation check in parallel.
  - Added bounded `20s` in-process revocation cache (max 500 entries) for read paths, with `{ strictRevocation: true }` bypass for financial/destructive mutations and immediate `invalidateSessionRevocationCache(sessionId)` on logout and remote device revocation.
- **Critical Security Lockdown & Query Bounding:**
  - Added missing `requireAdminApi()` + `.limit(100)` bounds on `app/api/admin/pending-cash/route.ts` (previously unauthenticated and unbounded!).
  - Added missing `requireAdminApi({ strictRevocation: true })` + strict input validation + cache invalidation on `app/api/admin/settle-cash/route.ts` and `app/api/admin/approve-offline/route.ts`.
- **₹0 Alert Micro-Cache & `Server-Timing` Telemetry:**
  - Created `lib/admin/alert-cache.ts` (`15s` TTL RAM cache, cleared immediately on cash/offline mutations, bypassed on `?force=1` manual refresh from `use-admin-badges.ts` and `ActionCenterWidget.tsx`).
  - Added `ETag`/`304`, `Cache-Control: private, no-store`, and `Server-Timing` (`auth`, `db`, `total`) headers across `action-center`, `pending-cash`, `/api/admin/leads`, `/api/admin/overview`, `/api/admin/dispatch/snapshot`, `/api/installer/dashboard`, and `/api/partner/dashboard`.
- **Intent-Based Sidebar Prefetch (`components/admin/Sidebar.tsx`):**
  - Warmed only the top pinned shortcuts (`<= 5`) after `1.5s` idle mount; disabled eager auto-prefetch (`prefetch={false}`) on all accordion items in favor of a `120ms` hover/focus intent debounce (zero wasted server/Firestore hits).
- **Verification Gates (Dec 27, 2026):**
  - `npx tsc --noEmit`: **0 errors**
  - `npx eslint` (16 touched files): **0 errors**
  - `lib/admin/alert-cache.ts` unit assertions: **PASS**
  - `npm run cert:manifest:verify`: **PASS** (all 5 hashes intact)
  - `npm run cert:suites`: **213/213 PASS**
  - `npm run build`: **243/243 routes compiled cleanly (`BUILD_EXIT=0`)**
- **Deployment Note:** Live `https://cctvquotation.com` is still on `origin/master` (`8dc1d611`). Commit & push selectively (without mixing unrelated local WIP files like `lib/emi.ts`, Razorpay, or vendor-sync) to ship both Dec 23 SWR snapshots and Dec 27 security/speed fixes live.


---

### Milestone 80: Phase 2 Instant PWA Snapshots — Catalog Products, Omnichannel Inbox, Finance & Support
- **Date:** December 27, 2026 | **Status:** `VERIFIED & PUSHING (₹0 COST)`
- **4 Additional High-Traffic Admin Hubs Upgraded:**
  - **Catalog Products (`/admin/products`):** Hydrates `products`, `featureTags`, `registeredBrands`, and `specKnowledge` immediately from IndexedDB (`admin:products:catalog`) with `SyncStatusPill`, saves back on `fetchData()` / `fetchProducts()`, listens to `CLEAR_ALL`, and wipes cache on `401`/`403`.
  - **Omnichannel Inbox (`/admin/whatsapp`):** Added `/api/admin/whatsapp/inbox-snapshot` (`requireAdminApi()`, `ETag`/`304`, `Server-Timing`), `components/whatsapp-hub/WhatsAppSnapshotShell.tsx`, and instant auth-gated `app/(admin)/admin/whatsapp/page.tsx`.
  - **Finance & Payouts (`/admin/finance`):** Added `lib/admin/finance-loader.ts` (fixed server import from `@/lib/firebase-client` to `@/lib/constants`), `/api/admin/finance/snapshot`, `components/admin/finance/FinanceSnapshotShell.tsx`, and instant auth-gated `app/(admin)/admin/finance/page.tsx` keeping `canExportTax` strictly server-computed.
  - **Support, Warranty & AMC (`/admin/support`):** Added `lib/admin/support-loader.ts`, `/api/admin/support/snapshot`, `components/admin/support/SupportSnapshotShell.tsx`, and instant auth-gated `app/(admin)/admin/support/page.tsx`.
- **Verification Gates (Dec 27, 2026):** `npx tsc --noEmit` (**0 errors**), `npx eslint` (**0 errors on 12 files**), `npm run build` (**BUILD_EXIT=0**), plus pre-commit gates on commit.


---

### Milestone 81: Phase 3 Instant PWA Snapshots — Inventory, Installers, Promoters & Reports N+1 Elimination + Live Region Audit
- **Date:** December 27, 2026 | **Status:** `VERIFIED & PUSHING (₹0 COST)`
- **Live Phase 2 Verification (`8f7c5a0e`):** Confirmed `prod-20261227-8f7c5a0` live on `https://cctvquotation.com/api/release`; all 3 Phase 2 snapshot APIs return `HTTP 401` unauthenticated.
- **Smoking-Gun Latency Discovery (`x-vercel-id`):** Live requests show `x-vercel-id: bom1::iad1::` (India Mumbai edge forwarding every dynamic call to US-East `iad1`!). Even a zero-DB `401` takes `514–533ms` warm / `1,365–2,404ms` cold. Before pinning `"regions": ["bom1"]` in `vercel.json`, confirm Firestore database location in Firebase Console so compute stays colocated with Firestore.
- **4 Additional Hubs Upgraded (11 Total Now on Instant SWR):**
  - **Inventory (`/admin/inventory`):** `lib/admin/inventory-loader.ts`, `/api/admin/inventory/snapshot`, `components/admin/inventory/InventorySnapshotShell.tsx`, `app/(admin)/admin/inventory/page.tsx`.
  - **Installers (`/admin/installers`):** `lib/admin/installers-loader.ts` (parallelized `installers` + `installer_applications` with limits), `/api/admin/installers/snapshot`, `components/admin/InstallersSnapshotShell.tsx`, `app/(admin)/admin/installers/page.tsx`.
  - **Promoters (`/admin/promoters`):** `lib/admin/promoters-loader.ts` (parallelized `promoters` + `comparison_card_layouts` with limits), `/api/admin/promoters/snapshot`, `components/admin/PromotersSnapshotShell.tsx`, `app/(admin)/admin/promoters/page.tsx`.
  - **Reports (`/admin/reports`):** `lib/admin/reports-loader.ts` (replaced 3 sequential queries + up to **30** N+1 subcollection quote reads with parallel `Promise.all` + single `adminDb.getAll()` batch), `/api/admin/reports/snapshot`, `components/admin/ReportsSnapshotShell.tsx`, `app/(admin)/admin/reports/page.tsx`.
- **Verification Gates (Dec 27, 2026):** `npx tsc --noEmit` (**0 errors**), `npx eslint` (**0 errors on 16 files**), `npm run build` (**BUILD_EXIT=0**), plus pre-commit gates on commit.


---

### Milestone 82: Mumbai `bom1` Region Alignment (`asia-south1` Colocation) & Salesperson Dashboard SWR
- **Date:** December 27, 2026 | **Status:** `DEPLOYING (a78f86aa) + PUSHING (₹0 COST)`
- **Confirmed Database Location (`gcloud firestore databases list`):** `projects/team-cctv-prod/databases/(default)` is in **`asia-south1` (Mumbai, India)**.
- **Pre-Fix Live Benchmark (`x-vercel-id: bom1::iad1::`):** Even a zero-DB `HTTP 401` on `/api/admin/leads` took `246ms` warm (`495ms` cold) crossing Mumbai → US-East (`iad1`) → Mumbai. Every uncached Firestore hop also crossed ~13,000 km twice.
- **₹0 Region Colocation Fix (`vercel.json`, commit `a78f86aa`):** Added `"regions": ["bom1"]` (keeping all 8 crons intact) so Vercel Serverless Functions run in Mumbai right beside Firestore `asia-south1` and Indian customers. *(Note: `firebase.json` still lists a legacy `us-central1` Cloud Run rewrite, unused because Vercel serves `cctvquotation.com`.)*
- **Salesperson Dashboard SWR (`/salesperson/dashboard`):** Added `lib/salesperson/dashboard-loader.ts` (`.limit(150)`/`.limit(100)` bounds, `Promise.all`, `toPlainJson`), `/api/salesperson/dashboard` (`verifySession()` role guard, `ETag`/`304`, `Server-Timing`), `components/salesperson/SalespersonDashboardSnapshotShell.tsx` (`72h` field TTL + `SyncStatusPill`), and thin instant `app/(salesperson)/salesperson/dashboard/page.tsx`.
- **Verification:** `a78f86aa` passed all 5 pre-commit quality gates (`cert:manifest:verify`, `cert:regression`, `cert:suites 213/213`, `test:geo 13/13`, `test:copy 6/6`); Salesperson files verified via `tsc --noEmit` (`0` errors) and `eslint`.


---

### Milestone 83: 3-Tier Member-First Coverage, Dynamic Effort Capacity, Backup Bench & Acceptance SLA
- **Date:** December 23, 2026 | **Status:** `LIVE (92be4292)`
- **Architecture (`lib/geo/field-dispatch.ts`, `lib/territory.ts`, `FieldTerritoryEditor.tsx`, `TeamCoverageOverviewMap.tsx`):**
  - Enforced **in-house-only salespersons** (`ownership_type: "in_house"`) and **3-tier service teams** (`owned > alliance > freelancer`), separated from `entity_type` (Sec 194C TDS).
  - Implemented 2-ring travel surcharge (`free_radius_km` / `max_radius_km`, 85% tech payout), live shift GPS override (≤ 30 min), optimal paired Stock Hub, and IST daytime working hours (`09:30–18:30 IST`, weekly offs, next-day spillover unless overtime accepted).
  - Replaced fixed `crew × 2` daily job caps with dynamic **`estimateJobEffort()`** + crew person-minutes budget (`team_size × remainingDaytimeMinutes`), keeping `daily_capacity` as an optional blank-for-Auto hard cap.
- **Backup Bench & Mandatory Acceptance Handshake:**
  - `/api/admin/dispatch/recommend` hydrates `jobId` scope (`site_survey` cable/ladder) and returns the complete distance-ranked `backup_bench` excluding the assigned primary.
  - `DispatchClient.tsx` shows live acceptance pills (`Pending · HH:MM IST`, `Accepted`, `Declined`, `Expired`) and 1-click **Reassign** from Backup Bench; `SiteVisitControlPanel.tsx` expands past Top 3.
  - `app/actions/dispatch.ts`, `app/api/installer/route/route.ts`, `InstallerDashboardClient.tsx`, `app/api/cron/sla-escalation/route.ts`, `app/api/admin/action-center/route.ts`, `ActionCenterWidget.tsx`, and `lib/notification-service.ts` implement the `20m/30m/60m` acceptance SLA handshake, decline/timeout escalation, and multi-recipient WhatsApp alerts (`ADMIN_WHATSAPP_NUMBER` + `BACKEND_WHATSAPP_NUMBER`).
- **Verification:** `25/25` unit tests, `eslint` (`0` errors), `tsc --noEmit` (`0` errors), `npm run build` (`243/243` pages), `TEAM-CCTV-CERT-V1` manifest + `213/213` cert tests, live Vercel `prod-20261222-92be429` (`401` guard verified on `/api/admin/dispatch/recommend`).


---

### Milestone 84: Wireless Baseline Fix, ₹15k+ Visit-Fee Waiver & Technical Advisories Consent System
- **Date:** December 28, 2026 | **Status:** `LIVE (1dbd8eeb)`
- **Root-Cause Audit (`1zVEUhTIGVI0fYAbnL2D`, Pune `412101` Waitlist):**
  - `lib/baseline-quote.ts` coerced `"Wireless"` → `"HD"`, causing the pricing engine to inject a phantom `₹11,429` 2TB SATA HDD (with zero DVR/NVR alongside 8× 128GB MicroSD cards), wrong `₹200` HD fitting labor, and a spurious `₹500` `labor_visit_charge` on a `₹61,620` quote.
  - Fixed `lib/baseline-quote.ts` to preserve `"Wireless"` (for Wi-Fi/4G/Solar/pure-wireless counts) and forward `installation_preference` / power-wiring flags.
  - Waived `labor_visit_charge` in `lib/pricing-engine.ts` (gated on `min_amount_for_free_survey > 0` for zero `TEAM-CCTV-CERT-V1` drift) and `app/api/quote/save/route.ts` when pure Wireless or pre-visit total meets `min_amount_for_free_survey`.
  - Fixed `is_hot_lead` & wired `site_survey` defaults in `app/api/submissions/route.ts` and `app/actions/lead.ts` for `waitlist`, `research`, and pure-Wireless leads.
  - Clarified `₹500` booking token wording (`en`/`hi`) in `lib/pdf/pdf-i18n.ts` as **100% adjusted in final bill (not an extra fee)**.
- **Technical Advisories & Informed Consent (`lib/quotation/technical-advisories.ts`):**
  - Pure module enforcing **Recorder-vs-Standalone App Rule** (wired DVR/NVR mixed brands = 1 recorder app, never flagged; standalone Wi-Fi/4G without recorder + mixed brands = consent-required warning).
  - Covers `out_of_coverage_waitlist`, `wifi_high_density_outdoor`, `mixed_brand_standalone_apps`, `storage_days_shortfall`, `wireless_power_points_required`, and `existing_cabling_condition`.
  - Rendered as a **non-blocking inline banner** + single combined consent checkbox before Advance/Smart Pay/EMI checkout in `QuoteReviewClient.tsx` (persisted via `/api/quote/[quoteId]/billing` as `acknowledged_advisories`), honest waitlist copy replacing `"100% Free Physical Site Survey"`, and a matching compact disclosure strip in `lib/pdf/quote-pdf.tsx`.
- **Verification:** `33/33` unit tests (`technical-advisories`, `field-dispatch`, `site-visit-policy`), `eslint` (`0` errors), `tsc --noEmit` (`0` errors), `npm run cert:regression` (**PASS**, 7/7 gates: `27/27`, `25/25`, `50/50`, `pricing:0 gst:0 bom:0 line_item:0`, manifest SHA-256 match).


---

### Milestone 85: 20-Scenario Live Catalog Audit Fixes, Margin Floor Guard, IGST PDF & Demo Routing Lockdown
- **Date:** December 28, 2026 | **Status:** `LIVE (11dbad4e / 7c790301)`
- **Batch 1 (P0 Quotation Fixes — `11dbad4e`):**
  - `lib/pricing-engine.ts`: Fixed Hybrid double-subtraction (`S10` restored `+₹782` missing cable/BNC/DC/junction boxes), Hybrid recorder-capacity `isIndustrial` check (counts wired cameras only), and explicit zero-storage (`storage_days: 0` / `recording_days: 0` / `recording_mode: "live_only"`) skipping HDD/SD (`S12`/`S21`).
  - `lib/quotation/variant-generator.ts` & `lib/whatsapp/quote-dispatch.ts`: Added `geoRules`/`locationParams` forwarding, `mergeAppSettings()` across all 4 WhatsApp dispatch paths, and `technology_preference` + `4G`/`SOLAR` fallback in `resolveDispatchTech()`.
  - `app/api/admin/quotes/complete/route.ts` & `components/admin/leads/CompleteQuoteModal.tsx`: Added `"Wireless"` support (`cablingDone: true`, `wifi_camera_count`) alongside `"HD"` and `"IP"`.
  - `lib/gst-state-codes.ts`, `lib/pdf/pdf-helpers.ts`, `lib/pdf/quote-pdf.tsx`, `app/(customer)/quote/[leadId]/review/[quoteId]/page.tsx`: Inter-state **`IGST @ 18%`** Quotation PDF + dynamic buyer state-code resolution (replacing hardcoded `"08"` fallback and healing stale `"08"` paired with non-Rajasthan states).
- **Batch 2 (P1 Loss-Prevention, Advisories & Routing Hygiene):**
  - `lib/quotation/margin-guard.ts`, `lib/server/quote-payment.ts`, `QuoteReviewClient.tsx`: Blocks stacking Smart Pay `2%` discount when net pocket profit falls below **`5%` or `₹500`** (UI shows `"Best Price Locked"` + `"Pay Full Online"`).
  - `lib/quotation/technical-advisories.ts`: Added `wifi_no_broadband_needs_4g` (`critical`, consent), `commercial_project_advisory` (`critical`, consent, 16+ cameras), `brownfield_3plus1_hd_only` (`info`), and outstation courier-at-actuals note (`< ₹15k`).
  - `app/api/leads/[id]/route.ts` & `app/api/submissions/[id]/route.ts`: Stopped false `is_hot_lead: true` on `waitlist`/`research`/pure-Wireless partial-lead completions.
  - `lib/territory.ts`: Added permanent `(partner as any).is_demo === true` exclusion so demo records can never intercept real customer leads.
- **Live Firestore Cleanup (Dec 28, 2026):**
  - `settings/app_config`: Aligned `visit_charge: 500`, `min_amount_for_free_survey: 15000`, `paid_service_visit_charge: 500`, `paid_service_min_free_amount: 15000`, surcharge flags `true`; left `company_gstin: ""` untouched while GST registration is under process.
  - `installers`: Soft-deactivated 4 active `[DEMO]` docs (preserving linked demo history), deleted orphan `test_installer_123`; verified only real `Vikas Kumar Sharma` (`1viB2o5ejTETUwIkTbM1`, 18 Jaipur PINs) remains active.
  - `salespeople`: Soft-deactivated `DEMO_SP_NORTH` (`Priya Sharma [DEMO]` was outranking real Jaipur salesperson `105 > 95`!) & `DEMO_SP_SOUTH`; verified only real `Vikas Kumar Sharma` (`i8YdrIHWwmFKqO2vximn`) routes live Jaipur `302012` leads.
  - `products/CAM-PRA-IP-4MP-143D3-WNM-2.8`: Confirmed accurately tagged (`form_factor: "dome"`, `ip_rating: "IP67"`, `0/76` camera mismatches).


---

### Milestone 86: Zero-Day Storage Preservation, Waitlist PDF Context & Indic PDF Header Spacing
- **Date:** December 28, 2026 | **Status:** `LIVE (7184ba37 / prod-20261228-7184ba3)`
- **Forensic Lead Audit (`pc21rkxrKAbThCtymhcV` — `791 Sahaptheen.s`, Kovilpatti/Thoothukudi `628501`, Tamil `ta`):**
  - **Zero-day storage fix (`lib/baseline-quote.ts`, `app/api/admin/quotes/complete/route.ts`, `components/admin/leads/CompleteQuoteModal.tsx`):** Eliminated falsy `||` coercion (`0 || 7`, `0 || 15`) so explicit `recording_days: 0` ("No Recording / Live View Only") stays `0`, forwards `recording_mode: "live_only"`, and skips HDD/SD items (prevents `₹11,429` HDD over-quote on Live-Only selections). Added `0 (Live)` selector in Admin Complete Quote modal.
  - **PDF download context merge (`app/api/quote/[quoteId]/download/route.ts`, `lib/pdf/quote-pdf.tsx`):** Merged `leadData` `service_status`, `is_reference_quote`, `detected_city`, `detected_state`, and `detected_pincode` into `QuotePDFDocument` so waitlisted out-of-coverage leads always display the critical `Waitlist / Remote Location` advisory alongside `IGST @ 18%`.
  - **Indic table header layout (`lib/pdf/quote-pdf.tsx`):** Rebalanced columns (`48% / 14% / 18% / 20%`) with cell padding and `fontSize: 7.5` for non-English headers to eliminate Tamil `"எண்ணிக்கைஒன்றின் விலை"` collision.
- **Verification:** Live `prod-20261228-7184ba3` Tamil PDF confirmed `STATUS 200`, `HAS_WAITLIST: true`, `HAS_THOOTHUKUDI: true`, `HAS_IGST: true`, `HAS_EXISTING_CAB: true`; `13/13` unit tests, `eslint` (`0` errors), all 5 pre-commit gates (`cert:manifest:verify`, `cert:regression` 7/7, `cert:suites` 213/213, `test:geo` 13/13, `test:copy` 6/6).
- **Open Optional Follow-Ups:** Saved quote doc `quotes/pc21rkxrKAbThCtymhcV` kept at original `₹25,411` pending founder confirmation to regenerate Live-Only (`₹14,482`); PDF advisory box copy is currently English-only inside Indic PDFs; real installer `1viB2o5ejTETUwIkTbM1` `team_type` unset (defaults to `"freelancer"` until set to `"owned"` in Admin); `company_gstin` remains `""` until active GST certificate is issued.

---

### Milestone 87: Pan-India Expansion Foundation, Statutory Payment Ledger, TTL, Cursor APIs & 106-Lead Audit
- **Date:** December 29–30, 2026 | **Status:** `LIVE (9cce9ea1 · 70eba7a0 · 6a1417e0 · dc4a5392 + UI polish)`
- **Orphan Revised Quotes & Location Fix (`9cce9ea1`):** Created `lib/admin/lead-quote-join.ts` + updated `lib/admin/leads-loader.ts` to batch-hydrate parent leads via `adminDb.getAll(...)` for newer/revised quotes falling outside top-50 leads; added `wizard_answers.customer_pincode` & `quoteData.wizard_answers.lead_pincode` in `lib/geo/pincode-resolver.ts`; cleaned `LeadsSnapshotShell.tsx` jargon; reconciled `oNA7vtShcfsQJ1ILdWWZ.amount_due` (`₹28,306 → ₹28,274`).
- **Storage Retention, Native TTL, Idempotent Ledger & Role History (`70eba7a0`):** Added `lib/storage/retention-policy.ts`, `lib/finance/payment-ledger.ts` (deterministic `pay_*`/`refund_*`/`manual_*` IDs + ₹0.00 reverse-GST), wired all 5 payment routes (`verify`, `webhooks/razorpay`, `manual-payment`, `refund`, `admin/payments/verify`), backfilled 10 real `pay_*` entries (`pay_demo_*`/`pay_TEST_*` excluded), deployed 6 ephemeral Firestore TTL `fieldOverrides` (zero TTL on 8-yr statutory vaults), upgraded `reports-loader`/`dispatch-loader`/`finance-loader` to eliminate silent truncation, created `lib/audit/role-history.ts`, and added **Step 6 `npm run test:storage`** pre-commit gate.
- **Pan-India Backfill, KPI Rollups, Cursor APIs & Staff `geo_scope` (`6a1417e0`, `dc4a5392`):** Added `lib/scale/pan-india-schema.ts`, `lib/scale/kpi-rollups.ts`, `lib/auth/geo-scope.ts`, `scripts/pan-india-phase-a-backfill.ts` (normalized `106` leads, `2,004` quotes `Timestamp`, `146` `industrial_leads`, `11,791` `expires_at` TTL stamps, `34` `kpi_rollups` docs on `team-cctv-prod`), deployed composite indexes, shipped `/api/admin/leads/page`, `/api/admin/records/page`, `IndustrialLeadsTab.tsx`, `CursorHistoryDrawer.tsx` across 5 admin hubs, `overview-loader.ts` O(1) `kpi_rollups` reads, and `geo_scope` selector + editable-email invite fix in `StaffManagementClient.tsx` (`ROLE_CHANGE` audited).
- **106-Lead Audit & Ranjith Workspace Fixes:** Audited all `106` live leads (`scripts/audit-all-leads.ts`: `89` real, `12` demo, `5` test, `0` orphan quotes, `0` string timestamps, `0` missing payment ledger entries, `0` zero-GST quotes) and fixed 5 UI issues spotted on Ranjith (`bZW1BvyH3GWrJgcxkTbV`): false `"previously paid ₹500"` banner (`SiteVisitControlPanel.tsx`), `"Net Taxable"` label on gross GST-inclusive card & `"Items"` → `"Units"` (`QuotationProfitBreakupCard.tsx`), `"Canonical key:"` → `"Matched phone:"` (`DualChannelSyncCard.tsx`), and multi-model camera line (`CustomerJourneyBlueprint.tsx`).

---

### Milestone 88: Catalog Logical Audit, Ex-GST Cable Parity & Immutable v+1 Lead Quote Revisions
- **Date:** December 30, 2026 | **Status:** `VERIFIED (LIVE)`
- **Engine, Versioning & Schema Fixes:**
  - `lib/quotation/versioning.ts`: Fixed `DUE_DRIFT` root cause — `createQuoteVersion()` now recalculates `lead.amount_due = Math.max(0, Math.round(newTotal - existingPaid))` whenever `amount_paid > 0`, carries PDF advisory/locale fields (`service_status`, `is_reference_quote`, `detected_city`, `detected_state`, `detected_pincode`, `locale`, `preferred_language`) into `v+1` quotes so regional PDFs stay identical in language and warnings, and syncs `lead.technology_choice`.
  - `app/api/admin/quotes/revise/route.ts`: Returns and audits `cleanPricing.total_payable` (matching saved total after remote travel / visit-credit adjustments) instead of raw pre-adjustment `pricing.total_payable`.
  - `lib/pricing-engine.ts` & `lib/quotation-price-drift.ts`: Added `cost_per_meter` and `per_piece_price` scaling to `normalizeExGstItemToGstPaid()` / `normalizeExGstToGstPaid()`, plus `loose_margin_percentage` honor in `solveCableKnapsack()`. Intentionally retained certified `cable_length_m` check inside `solveCableKnapsack()` because reading unverified `length_meters` allowed `CABLE-SEC-31-90Y` (`90 yards ≈ 82.3m` mislabeled `length_meters: 90`) to override genuine `90m` `Multybyte 3+1` copper coils and break `TEAM-CCTV-CERT-V1` (`Diff 25: 25/25 → 20/25`).
  - `lib/vendor/loose-rate-sync.ts` & `lib/quotation-price-drift.ts`: Added `length_meters` support for loose-rate sync & price-drift normalization.
  - `tests/storage-integrity.test.ts`: Locked `amount_due` recalculation, PDF metadata preservation, and `ex_gst` cable/pack scaling parity.
- **Live Firestore Audit & Immutable Revisions (`scripts/audit-catalog-and-engine.ts`, `scripts/recalculate-lead-quotes-v2.ts`):**
  - Patched **7 live product docs** (`4` A+ cameras missing `technology`/`form_factor`/`features`: `FkXVTgbq3JQdH6LkXUbc`, `GnZhFlETwnldoLKparnV`, `W1avWkqIEikSCk9YFqFT`, `kGJ5q0g7NG0uKT8mk3X6`; `3` true-meter bundle cables missing loose rates: `CABLE-PRA-CAT6-100M`, `cable_3plus1_multybyte_90m`, `cable_cat6_securelink_100m`). Held back `CABLE-SEC-31-90Y` (`90y`) pending vendor/admin length verification.
  - Recalculated all **94 non-demo leads with quotes**: **34 already exact** (including Tamil lead Ranjith `bZW1BvyH3GWrJgcxkTbV` at `₹30,020`), **60 revised immutably via `createQuoteVersion()`** (`0` errors, every original `v1` PDF preserved intact). Key fixes: `samar` (`JQstWiBtjTxzPCh6pfxz`: `₹99,276.5 → ₹14,005`), `HPSEBL` (`0PF0aPObHaUeHcbspHHJ`: `₹53,618 → ₹51,318`, removed duplicate HD install labor on pure Wireless + `DUE_SYNC`), `Vikas Kumar Sharma` (`oNA7vtShcfsQJ1ILdWWZ`: `₹28,774 → ₹14,005`), `Aryan Sharma` (`mOdYWZFRdxFYAhgOfOTR`: `₹22,445 → ₹34,770`), `Ankush` (`u5oxtPih9nIH3qrVcEQM`: `₹18,511 → ₹28,982`), `Logananthan` (`ryKCu9ETsuDny0zjq8ab`: `₹32,311 → ₹52,794`, corrected `1TB → 6TB` HDD for 12 cameras @ 30d), `Vikas Sharma` (`5tsUcjHKsseL2JqpL1zA`: `₹13,668 → ₹45,378`, Wireless → 6c IP).
  - Post-revision logical audit dropped from **22 flagged leads → 4 legitimate edge cases** (hybrid camera count, wireless + 2-core power wire, stale `lead.cabling_done`), with `0` `DUE_DRIFT`, `0` `STALE_TECH_HD_ON_IP_BOM`, `0` `EXCESS_LABOR_MULT_BUG`, `0` `USES_INACTIVE_SKU`, `0` `ZERO_GST`, `0` `LOW_MARGIN`.
- **Verification:** `10/10` live dual old-vs-new PDFs verified `HTTP 200 %PDF-` (`60KB–85KB`) on `https://cctvquotation.com/api/quote/{id}/download`; `cert:regression` PASS (`Prod TS: 0`, `Cert TS: 0`, `Phase 1: 27/27`, `Diff 25: 25/25`, `Diff 50: 48/50`, triage `0/0/0/0`, manifest SHA-256 match); `test:storage` `6/6`, `test:copy` `6/6`, `test:geo` `14/14`.
- **Follow-Up (90-Yard Coil Conversion, Deferred HSN & Paid-Order Guard — Dec 30, 2026):**
  - Confirmed `90y = 90 yards` (`82.296m → 82m` conservative floor). Added `parseCableLengthMeters()` in `lib/vendor/loose-rate-sync.ts` (reused in `lib/quotation-price-drift.ts`) so `y/yd/yds/yard/yards` coils never get over-counted as meters. Patched `products/CABLE-SEC-31-90Y` (`length_yards: 90, length_meters: 82, cable_length_m: 82, cost_per_meter: 10.18, per_meter_price: 12`), leaving `TEAM-CCTV-CERT-V1` untouched (`25/25`, `0/0/0/0`).
  - Kept HSN codes empty per founder directive (`"populated at vendor purchase time"`) and moved `MISSING_HSN` in `scripts/audit-catalog-and-engine.ts` to informational `deferredHsnNote` + added `CABLE_YARD_LENGTH_MISMATCH` guard.
  - Added ≥10-character Credit Note / Addendum reason guard in `app/api/admin/quotes/revise/route.ts` for `converted`/`paid`/`completed`/`installed`/`won` or fully-paid orders.
  - Re-synced the `75` HD quotes affected by `CABLE-SEC-31-90Y` (`82m`) via immutable `v+1` revisions (`-₹120` on 60m, `-₹124` on 90m, `-₹154` on 105m Ranjith `₹30,020 → ₹29,866`), keeping every previous PDF immutable and achieving **`0` live drift** against the pricing engine.

---

### Milestone 89: Smart Lead Deduplication, Returning Customer Picker, Copy-for-New-Site & Reversible Admin Merge
- **Date:** December 30, 2026 | **Status:** `VERIFIED (LIVE)`
- **Stitch Mockups (`projects/3066552289958805283`):** Mobile Returning Customer Quote Selector (`ba4cd6e8a6e24e1a83302aa1c86cd79d`) & Desktop Admin Lead Management + Merge Modal (`476698a01bbe457fbb6d50bb3b9d07db`).
- **Backend Dedup & All 4 Creation Paths (`lib/leads/lead-dedup.ts`):**
  - Canonical `91XXXXXXXXXX` phone lookup (`queryLeadsByPhone`), exact-intent 5-min fingerprint (`phone + pincode + cams + tech + rec_days + cabling + property + site_label`), and `idempotency_key` absorb accidental double-clicks ONLY — intentional spec comparisons (`Wireless → IP`, `4c → 8c`, new pincode) are never blocked.
  - Wired into `app/actions/lead.ts` (including explicit `target_lead_id` immutable `v+1` versioned updates preserving original `created_at` timeline + `copied_from_lead_id`/`site_label`), `app/api/submissions/route.ts`, `app/api/public/book-survey/route.ts` (fixed `phone` vs `mobile_number` silent duplicate bug), and `app/api/bookings/route.ts` (`HOMEPAGE_`/`DIRECT_`).
- **OTP-Gated Customer Quotes Picker & Template Copy:**
  - `GET /api/customer/existing-quotes` strictly requires verified `customer` session cookie OR Firebase ID token (`adminAuth.verifyIdToken`, zero PII leak before OTP).
  - `components/wizard/ExistingQuotesPicker.tsx` + `WizardClientV2.tsx` + `CustomerDashboardClient.tsx`: **Update Quote (`v+1`)** for open quotes, locked **Request Change** for paid/converted orders, **Copy for New Site** template copy (independent lead linked via `copied_from_lead_id`), and **Start New Requirement / Different Site**.
- **Admin `/admin/leads` Badges, Filter & Reversible Merge:**
  - `POST /api/admin/leads/merge` (`requireAdminApi({ strictRevocation: true })`): copies duplicate quotes into primary as sequential immutable versions (preserving every PDF URL), re-links bookings/surveys/tasks/WhatsApp sessions, soft-marks duplicate `status: "merged"` + `merged_into: primaryLeadId` (never deleted), logs `LEAD_MERGE`.
  - `lib/admin/leads-loader.ts`, `LeadPipelineTableClient.tsx`, `MergeLeadModal.tsx`: hides merged rows, shows `v{n}`, `Same phone ({count})`, `Copied · #{id6}`, `Returning` badges, `Same Phone` filter pill, and 1-click **Merge**.
- **Cleanup & 1-Screen Quick Site Cable Adjust (`QuickSiteAdjustModal.tsx` — Dec 30, 2026):**
  - Added `cable_meters` to `buildLeadIntentFingerprint()` (`lib/leads/lead-dedup.ts`, `actions/lead.ts`, `submissions/route.ts`) so `60m` vs `120m` copies on the same hardware never collide as accidental double-clicks.
  - Forwarded `total_cable_length_meters`, `cable_length_meters`, `total_power_cable_meters`, `power_wiring_option`, `wiring_type`, and `cabling_mode` in `GET /api/customer/existing-quotes` `template_answers`.
  - Built `components/wizard/QuickSiteAdjustModal.tsx` and wired into `WizardClientV2.tsx` (from both `ExistingQuotesPicker` and `/wizard?mode=copy&fromLeadId=...`): 1-screen editor for Site Label, new 6-digit Pincode, Wired cable slider/presets (`45m–180m`, New vs Pre-wired `0m`, live delta vs old quote) or Wireless `2-Core Power Wire` (`0m–90m`), 1-click **Generate Quote for This Site**, or **Edit full setup →**.
  - Applied **5 safe reversible double-click merges** (`scripts/cleanup-duplicate-leads.ts --apply-dups`: `kjt6ZU → 1wYeMW`, `TU4ZQt & v2lv39 → 6fEsOu`, `ZJOMXn → vvh42C`, `VYp86w → gx35LJ`) and purged **202 orphaned unpaid `"CRM Tester"` (`99999xxxxx`) quotes**.
- **Group by Customer View, Cascading `State → District → City` Filters & Universal Search (`lib/admin/lead-search.ts`, `LeadPipelineTableClient.tsx` — Dec 30, 2026):**
  - Replaced loud amber row `Merge` buttons with calm cobalt **`{n} Quotes · {v}v`** badges and shipped default **`By Customer` | `All Rows`** grouping toggle (`groupLeadsByCustomer()`): each repeat phone shows **1 expandable row** with total quotes, total versions, price band (`₹42,661 – ₹50,883`), `Best` stage, and subtle secondary `Merge?` strictly inside the group header.
  - Added `district`, `technology`, `camera_count`, and `same_phone_total_versions` in `lib/admin/leads-loader.ts` (included in ETag fingerprint).
  - Added **3 cascading location filters** (`State → District → City`, each working alone or chained) and universal `matchesLeadSearchQuery()` supporting spaced/+91 phone, state/district/city/area/PIN, hub/outstation, site label, sync code, tech, camera count, status, exact amounts (`₹42,661`), and range queries (`>25k`, `<15000`, `20k-50k`).
- **Map Basemap Fix (`API KEY REQUIRED` / `418 Access Blocked`) & Dispatch Cascade Filters (Dec 31, 2026):**
  - Replaced CARTO Voyager (`basemaps.cartocdn.com`, now returning `"API KEY REQUIRED"` watermark tiles) and `tile.openstreetmap.org` (HTTP `418 Access blocked`) across all 3 Leaflet map components (`CoverageMapCanvas.tsx`, `LeafletMapFallback.tsx`, `UnifiedMap.tsx`) with **₹0 zero-key Esri `World_Street_Map`** (`maxNativeZoom: 17`), **Esri `World_Topo_Map`** (`maxNativeZoom: 17`, `"Topo"` toggle), and **Esri `World_Imagery`** (`maxNativeZoom: 19`, `maxZoom: 20`). Added permanent anti-regression guard in `tests/geo-integrity.test.ts`.
  - Enriched `jobs` and `bookings` server-side in `lib/admin/dispatch-loader.ts` via `extractLeadLocation()` (`geo_state_name`, `geo_district`, `geo_city`, `geo_pincode`, included in ETag fingerprint) and added cascading **`State → District → City`** dropdown filters to both `DispatchClient.tsx` and `BookingsClient.tsx`.
- **Clean Collapsed Customer Groups & Smart Duplicate Detection (Dec 31, 2026):**
  - Removed the `Merge?` button from collapsed customer group headers in `LeadPipelineTableClient.tsx` so repeat price checks never feel like accidental duplicates.
  - Added `findSuspectedDuplicatePair()` in `lib/admin/lead-search.ts` (flags only unpaid, non-copied quotes sharing exact 6-digit PIN + camera count + technology) and tucked `Combine same deal` / `Combine duplicate deal` strictly into the expanded group footer (`tests/storage-integrity.test.ts` updated).
- **Stitch Redesign of `/admin/leads` (`431e61130a1140f696f7d0e9c3f01795` — Dec 31, 2026):**
  - Collapsed the 7-row header/filter stack into 3 crisp rows: compact `PageHeader` with inline `Web ↔ WA Synced` & `Fuzzy Flags (N) →` pills (removed redundant identity banner row), tight `HubTabs` + `By Customer` / `All Rows` toolbar, and a single-line smart search (`/` shortcut) + `All States → All Districts → All Cities` + `Filters (N)` toggle opening a structured 4-column tray (`RECORD SEGMENT`, `DATE & WINDOW`, `CHANNEL & PRIORITY`, `SERVICE AREA & RESET`).
  - Replaced stacked group/single row boxes with a unified 6-column grid-aligned `By Customer` desktop table (`CUSTOMER`, `LOCATION & HUB`, `SETUP & VERSIONS`, `VALUE (GST INCL.)`, `STAGE`, `ACTIONS`) with indented expandable quote sub-rows, `whitespace-nowrap` badges, and clean mobile cards.
- **Accurate Overview Lead Count & On-Demand `Load Older Leads` (Dec 31, 2026):**
  - Updated `lib/admin/overview-loader.ts` & `OverviewSnapshotShell.tsx` to subtract `merged`, `lost`, and `archived` counts (via O(1) `.count()` RPCs) from `Active Pipeline Leads` (`108 → 102`, displaying `Excl. 5 merged · 1 lost`).
  - Added `startAfter(cursorSnap)` pagination (`cursorId`) to `lib/admin/leads-loader.ts` & `GET /api/admin/leads`, showing `{loaded} / {activeTotalLeads} loaded` and a **`Load Older Leads`** button in `LeadPipelineTableClient.tsx` so initial load stays fast at `50+50` while older leads remain 1 click away.
- **Exact `102 === 102` Parity, Industrial Test Spam Purge & Sidebar Tooltip (Dec 31, 2026):**
  - Subtracted `lost` alongside `merged` and `archived` in `lib/admin/leads-loader.ts` (`activeTotalLeads = 102`) and aligned `LeadsSnapshotShell.tsx` badge (`loadedActiveCount / activeTotalLeads`) with Executive Overview (`102 === 102`).
  - Added tooltip on pinned Sidebar alert badge (`components/admin/Sidebar.tsx`: clarifies `Customer Journeys [26]` is pending follow-up alerts, not total records).
  - Purged all **`146 / 146` fake `9876543210` test spam docs** from Firestore `industrial_leads` (`0` real docs existed, `0` remaining) and reset `industrial_leads_total: 0` on `kpi_rollups/global__2026-10`, `global__2026-11`, and `global__all_time`.
- **Pre-Launch Real-World Demo Marking, Legacy Tagging & Dec 2026 Scenario Pack (Dec 31, 2026):**
  - Added shared `lib/demo/demo-flags.ts` and `components/admin/shared/DemoBadge.tsx` (`DEMO` violet badge, `LEGACY DEMO` slate badge, and `All | Real | Demo` toggle) across `/admin/leads`, `IndustrialLeadsTab`, `/admin/dispatch`, `/admin/dispatch?tab=bookings`, and Executive Overview (`Real: X · Demo: Y` count readout).
  - Upgraded `scripts/purge-demo-scenarios.ts` with `industrial_leads`, `--batch=scenario|legacy|all`, dynamic `firebase-admin` import, and `kpi_rollups` industrial counter reset.
  - Added `scripts/sync-legacy-demo-tag.ts` and reversibly tagged existing pre-launch trial records (`96` leads, `1` booking, `22` jobs) with `is_demo: true, demo_batch: "legacy_trial_tag_v1"` plus backfilled `geo_state`/`geo_district`/`geo_city`/`search_tokens` (leaving `DEMO_` docs and real Vikas records untouched).
  - Added & seeded `scripts/seed-demo-dec2026-scenarios.ts` (`demo_batch: "scenario_pack_dec2026"`, `25` cross-synced docs, `900000105x`/`106x`): calm `By Customer` repeat explorer (`IP` vs `Wireless`), suspected duplicate unpaid pair (`302017 · 4c HD`), `Copy for New Site` (`60m` vs `120m`), Chennai `IGST` v2, Thoothukudi `Waitlist` + `coverage_review_pending`, Delhi B2B `₹500` paid visit adjustment (`₹46,500 → ₹46,000`), Jaipur Live-Only `0d`, and `3` realistic `DEMO_` `industrial_leads`.
- **Stitch Redesign of `QuotationProfitBreakupCard.tsx` (`9a0e5fb6159b40e9899700028bf79327` — Dec 31, 2026):**
  - Replaced stacked boxes with a 100% proportional **Profit Waterfall Bar** (`Direct Cost`, `Overheads`, `Referral`, `In-Hand Net Pocket Profit`), a 2-column **`Overheads & Reserves` | `Referral & Partner Commission`** strip, a slim 1-line collapsible **Price-Drift Bar**, clean underline tabs (adding **`Referral & Payout Sim`** with read-only `None / B2C ₹500 / B2B 5% / Sales 3% / Custom ₹` + **Sec 194H TDS** PAN/No-PAN preview), and a `Category Margins` table with micro-bars, explicit `Referral & Partner Commission` row, and `Gross → Net` footer total.
- **Industrial / B2B 6-Column Upgrade & Leads Badge/Version Parity (Dec 31, 2026):**
  - Upgraded `IndustrialLeadsTab.tsx` to match `Pipeline & Deals`'s crisp 6-column executive table (`Company & Contact`, `Location & Site`, `Project Specs`, `Inquiry Type`, `Stage`, `Actions`: Call, WhatsApp, Details / Create Quote) with instant `/` search, `All | Real | Demo` toggle, status pills, and responsive mobile cards.
  - Aligned `Pipeline & Deals` tab badge with `loadedActiveCount` (`85 === 85`) in `LeadsSnapshotShell.tsx`, added `data.version_count || data.quote_version` fallback in `lib/admin/leads-loader.ts`, and synced demo `version_count` (`Rajeshwar Traders` `4 Vers`, `Karthik Hardware` `v2`) + `DEMO_IND_*` city/state/pincode metadata.
- **Stitch Redesign of Dispatch God-View Map (`0ac049683d07421c9c0f224b0428b8a8` — Dec 31, 2026):**
  - Enriched `lib/admin/dispatch-loader.ts` with `geo_lat`/`geo_lng`/`geo_coord_source` across `jobs`, `bookings`, `surveys`, `hubs` (with Jaipur hub fallback coordinates), and `installers` using zero-cost `getPincodeCoordinates()` (zero extra Firestore reads).
  - Rewrote `components/admin/DispatchMapWidget.tsx` as a 30/70 split-view over zero-key Esri `<UnifiedMap preferGoogle={false} />` (`Street | Topo | Satellite`), lazy-loading `/data/pincode-boundaries/centroids.json` (19,312 Indian PINs) for exact centroids, deterministic spiral jitter for stacked same-PIN pins, hub 10km free-zone circles, interactive layer pills (`Installations`, `Surveys`, `Visit Bookings`, `Hubs`, `Technicians`, `Coverage Review`), `All Active | Today | Next 7D` (IST), cascading `State → District → City`, `All | Real | Demo`, `Fit Pins`, `Pan-India outside Jaipur → Fit All` corner pill, clickable left queue panel, and floating pin popover (`Call`, `WhatsApp`, `Open Deal →`).
  - Fixed lowercase/uppercase KPI counting (`pending_dispatch`, `en_route`, `in_transit`, `arrived`, `pending_customer_approval`) in `components/admin/DispatchClient.tsx` and made all 4 KPI cards clickable filters synced to both table and map; added optional `fitBoundsKey` prop to `components/maps/UnifiedMap.tsx`.
- **Admin PWA Session Deduplication, Expiry Guard & Install Modal Clarity (Dec 31, 2026):**
  - Eliminated the 4-second Google Sign-In double-session race (`__teamGoogleAuthBusy` in `lib/auth/google-client.ts` + `LoginForm.tsx` `onAuthStateChanged` guard verifying `GET /api/auth/session` first).
  - Upgraded `app/api/auth/session/route.ts` with persistent `cctv_device_id` cookie (1-year HttpOnly), 15-second concurrent-login reuse, same-device supersede (`revoked_reason: "replaced_by_same_device"`), and automatic stale TTL revocation (`14d` PWA / `5d` browser).
  - Updated `app/api/auth/devices/route.ts` to filter expired sessions and deduplicate legacy repeated logins per device profile; cleaned stale/duplicate rows in live Firestore `user_sessions`.
  - Updated `components/shared/RolePwaInstallPrompt.tsx` to display browser + last-seen date on each chip and show honest guidance when the browser suppresses 1-click install (`already installed`); refined `public/manifest-admin.json` (`short_name: "CCTV Admin"`, split `"any"` / `"maskable"` icon purposes).
  - Replaced the dead primary `Install App on This Device` button with `Got it, Close` whenever `beforeinstallprompt` is unavailable (`!hasNativePrompt`), added `try/catch` around `promptEvent.prompt()`, and showed role-specific `meta.appName` + `edge://apps` / `chrome://apps` guidance automatically (Jan 1, 2027).
- **Channel Handoffs & Sync Audit Fix, Layman Copy & Schema Alignment (Jan 2, 2027):**
  - Updated `lib/omnichannel/journey-handoff.ts` to hydrate `customer_name` / `is_demo` from linked leads, read legacy `latency_ms` / `resumed` / `converted` fields, enforce direction-aware step fallbacks (fixing reversed `WA → Web` showing `Wizard → WhatsApp`), and auto-expire pending links older than 7 days (`HANDOFF_TTL_MS`).
  - Rebuilt `components/admin/leads/ChannelHandoffsTab.tsx` with `DEMO` badges, `All | Real | Demo` filter recomputing KPIs & flow counts live, `Created (IST)` column, scope clarifier (`43` matched leads vs `5` switch links passed from `LeadsSnapshotShell.tsx`), honest non-contradictory KPI colors, and clean layman phrasing (removed raw backticks, `GREETING`, `HMAC-SHA256`, `/r/[code]`).
  - Updated `scripts/seed-demo-scenarios.ts` and patched live Firestore `DEMO_CT_01_W2WA` & `DEMO_CT_02_WA2W` to canonical schema (`D04W2A` / `D01WA2`, real names, `100%` saved, `4.2s` / `2.8s` reopen time, `resumed` / `booked`).
  - Converted `components/omnichannel/ContinueOnWhatsAppSheet.tsx` to lazy on-action handoff creation (zero Firestore writes from merely opening/closing the modal, preserving synchronous `<a href="whatsapp://send?...">` launch once created), stopped Step 0 untouched defaults from reporting `50% (3/6)` in `lib/omnichannel/journey-handoff.ts`, and removed the 3 expired anonymous Dec 20 test clicks (`7CAMCA`, `BP4AXJ`, `67L45Y`).
- **Price Match Queue Comparison, Validation & Demo Schema Fix (Jan 2, 2027):**
  - Enriched `GET /api/admin/price-match` with a single batched `adminDb.getAll()` for parent `leads` and `salespeople` docs (`our_package_price`, `our_package_title`, `customer_name`, `customer_city`, `customer_pincode`, `customer_mobile`, `uploaded_by` role, `competitor_total || competitor_price`, `is_demo`).
  - Hardened `POST /api/admin/price-match/[requestId]` with strict numeric bounds and real `counter_offer_amount` calculation from percent or flat discounts (preventing `10%` from saving as `₹10`).
  - Upgraded `app/(admin)/admin/price-match/PriceMatchHubClient.tsx` with 3-column `Our Quote vs Competitor vs Gap` cards, `Already cheaper` alert banner (catching real `BP Technology`: our `₹13,885` vs `₹18,000`!), `DEMO` badges + `All | Real | Demo` filter, accurate `Customer:` vs `Salesperson:` label, full clickable Lead ID links, Call/WhatsApp/Open Deal shortcuts, live final-price preview, age badges (`62d ago`), and smart search; added pending badge count to `Price Match Queue` tab in `LeadsHubClient.tsx` & `LeadsSnapshotShell.tsx`.
  - Updated `scripts/seed-demo-scenarios.ts` and patched live Firestore `DEMO_PM_02` (`Local Vaishali Nagar Dealer`, `₹41,500`, `Ankit Pareek [DEMO]`).
