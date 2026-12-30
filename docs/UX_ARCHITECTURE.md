# UX & UI Architecture

## 1. Design System Consistency
The `team-cctv-platform` relies on a unified design system powered by **shadcn/ui** (located in `components/ui/`) and **Tailwind CSS**.

### Guidelines for UI Architecture:
1. **No Native Dialogs**: The use of `window.alert()`, `window.confirm()`, and `window.prompt()` is strictly prohibited as they block the main thread and provide a degraded user experience. 
   - *Alternative:* Always use the `Dialog` or `AlertDialog` components from `components/ui`.
2. **Component Reuse**: Do not build custom UI primitives (like buttons, inputs, dropdowns) if a shadcn/ui equivalent exists. 
3. **Theme Variables**: Use semantic CSS variables for colors (e.g., `bg-primary`, `text-muted-foreground`) rather than hardcoded Tailwind colors (like `bg-blue-600`), ensuring seamless light/dark mode support.
4. **Responsive Layouts**: All screens must be mobile-responsive by default. Use `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` patterns. 

## 2. Global Navigation Strategy
- **Role-based Segregation**: Navigation is deeply segregated by Next.js route groups `(admin)`, `(customer)`, `(installer)`, `(partner)`, and `(salesperson)`.
- **Top Nav**: Global context switching (Customer login, cart/quote access).
- **Sidebar**: Detailed hierarchical navigation for staff roles (Admin, Salesperson, Installer).

## 3. Data Mutation Patterns (Server Actions & API)
- **Loading States**: Every button triggering an asynchronous action MUST implement an `isLoading` prop to prevent double-clicks (e.g., `disabled={loading}`).
- **Toast Notifications**: Use `useToast()` from the UI library for success/error feedback instead of custom banners or alerts.
- **Fail-closed**: All forms should fail gracefully and display inline validation errors (using `react-hook-form` and `zod` where possible).

## 4. Current UX Debt & Migration Path
- Phase 0.5 audit reveals that only ~21% of screens (specifically ~20 admin screens) use the standard `components/ui` library. The remaining ~80% across all personas need modernization.
- **Completed Remediations:**
  - Removed remnant native `confirm()` in `app/(admin)/admin/products/page.tsx`. Replaced with in-app confirmation states and direct modal action buttons.
  - Added direct row-level Trash buttons (`Trash2`) in `ProductInventory.tsx` for single-click deletion with confirmation dialogs.
  - Eliminated blocking auto-popups on initial quote landing; dialogs are centered, responsive, and opened strictly on-demand.

## 5. Specialized Interaction Patterns
- **Quotation Wizard (Catalog-First)**: Following OTP verification, users are presented with a full **Catalog Grid** of quotation variants, equipped with filters for Brand, Resolution, and Technology. Users can select a single quote to proceed to Add-ons, or use the `CompareTray` to select 2-3 quotes for a detailed Side-by-Side Comparison (`CompareCards`) before proceeding. The legacy Single Card variation has been deprecated in favor of this e-commerce style browsing experience.
- **Dynamic Inventory-Driven Feature Filtering**: Camera cards dynamically query active stock, displaying only feature tags (`24/7 Color`, `Audio Mic`, `2-Way Talk`, `360° PTZ`) that exist for the chosen brand and technology. Resolution is strictly configured via the `RESOLUTION` dropdown.
- **Non-Intrusive Centered Dialog Architecture**: Modal dialogs (`TagGuideModal`, `SpecificationChecklistModal`) are centered with responsive `max-h-[85vh]` and viewport safety. Zero blocking popups on quotation page load.
- **Authentication & Error Resilience**: Unified server-side WhatsApp & SMS OTP delivery via MSG91 (`Msg91WhatsAppProvider.sendOtpTemplate` with `cleanEnvVar()`/`cleanPhoneEnvVar()` sanitization in `lib/env-utils.ts`), Firebase Auth session upgrade, cross-device `WhatsAppOtpNotice` app launcher (`whatsapp://send?phone=...` native anchor + mobile/desktop fallback), and `extractErrorMessage()` (`lib/utils.ts`) preventing `[object Object]` UI errors.
- **Universal Full Map View & High-Density Territory Workspaces**: For complex spatial tasks (coverage zone creation, postal boundary inspection, and sales beat distribution), maps provide a synchronized **Full Map View** toggle. This expands constrained dialogs or 380px embedded previews into a panoramic, edge-to-edge workspace (`fixed inset-0 z-[9999]`) with Google Maps road/satellite layer controls, micro-hub halo decluttering (`Halos: ON/OFF`), and 1-click `⚡ Auto-Trace Territory` convex hull generation. Escape key listeners and prominent exit buttons guarantee intuitive navigation back to standard dashboard layouts.

## 6. Mobile-First Interactive Guided Tour Architecture (`components/tour/`)
- **Journey-Wise Step Micro-Tours:** Guidance is triggered contextually per wizard step (`activeStep={step}`) or per page route via `InteractivePageTour.tsx` rather than a blocking upfront walkthrough.
- **Hardware Impact Focus:** Explains the real-world impact of button choices (weatherproof bullets vs indoor domes, HD vs IP, storage duration) on hardware, cabling, and 100% GST-paid pricing.
- **User Agency:** Features explicit `[ Next / Try It ]`, `[ Skip ]` (current step only: `team_tour_page_skip:<pageId>`), and `[ Don't show guides automatically again ]` (`localStorage.setItem('team_tour_skip_all', 'true')`).
- **Header Persistent Trigger:** The `[ 💡 Guide ]` pill is mounted in top headers via `renderTrigger` to eliminate any visual clash with floating WhatsApp widgets or bottom CTA bars.
- **Mobile Viewport Inversion:** Dynamically docks cards above or below the highlighted target based on screen position (`center < viewportHeight / 2 ? 'bottom' : 'top'`), with body scroll locking and iOS safe-area handling (`env(safe-area-inset-bottom)`).
- **Operational & Staff Coverage:** Extends guided tour coverage across all personas:
  - Customer Builder (`cctv-wizard`, `quote-catalog`, `quote-review`)
  - Customer Service & Operations (`track-booking`, `customer-dashboard`)
  - Admin Deal Closer (`admin-deal-tour`: selling price vs taxable base & GST, margin status, profit waterfall, and approval links)
  - Installer On-Site Mobile Card (`installer-job-tour`: job status, barcode device scanning, installation before/after proof photos, secret completion PIN verification)
  - Partner / Promoter Portal (`partner-leads-tour`: pipeline tracking; `partner-commissions-tour`: 194H TDS deduction and net bank payouts)
- **Decoupled Telemetry Layer (`lib/analytics/tour-analytics.ts`):** Emits allow-listed events (`tour_started`, `tour_step_viewed`, `tour_completed`, `tour_skipped`, `tour_skip_all`) via synchronous custom DOM events and lazy-loaded Firebase Analytics. Enforces zero PII leakage (no customer names, phones, emails, order/quote IDs, or secret PINs).
- **Compositor-Friendly Mobile Motion:** Utilizes GPU-accelerated CSS keyframes (`animate-tour-pulse`, `animate-tour-card-enter` with `translate3d`), static `supports-[backdrop-filter]:backdrop-blur-[1px]`, ring-only scaling, and `@media (prefers-reduced-motion: reduce)` safety.
- **Certified Isolation:** Read-only UI overlay; never mutates pricing, GST, or BOM data structures.
- **Tour Funnel & Drop-off Telemetry Dashboard (`lib/analytics/tour-funnel-calculator.ts`, `TourPerformanceWidget.tsx`):** Converts raw allow-listed telemetry events into a structured `TourFunnelDataset` with `starts`, `completions`, `completionRate`, `skipRate`, and per-step `dropOffRate`. Visualized live on `/admin/analytics/funnel` with highest drop-off callout pills and global "Skip All" counts.
- **11-Language Modular Lazy-Loaded Localization (`locales/tours/[locale].json`, `lib/i18n/tour-translations.ts`):** Complete colloquial layman translations across all 11 supported Indian languages (`en`, `hi`, `mr`, `gu`, `ta`, `te`, `kn`, `bn`, `ml`, `pa`, `or`) dynamically loaded on-demand, strictly adhering to layman phrasing (e.g. "तार वाला", "बिना तार", "18% GST पहले से शामिल है", "हमारा बेहतर विकल्प") without bundle bloat.

## 7. Quiet Hardware Precision Redesign & Layman 11-Language Standards (Dec 2026)
- **Design Token & Responsive Chrome Hygiene:** Adopted **Quiet Hardware Precision** (`#f8fafc` canvas, `#ffffff` cards, `1px` `#e2e8f0` borders, `#2563eb` cobalt primary CTAs, `8px/12px/16px` radius scale) in `app/globals.css`; unlocked pinch-to-zoom (`app/layout.tsx`); compacted header (`56px`/`64px`) with `TrackBookingButton` icon-only below `sm` and `Pan-India Service` pill at `lg+` (`whitespace-nowrap`); eliminated mobile QR overflow (`DualQRShowcase` `hidden md:flex`), mobile desktop-install copy (`PwaInstallBanner`), and catalog sticky traps (`DynamicVariantGenerator`).
- **USP-First Funnel, Paid Ads & City Scorecard:** Reordered `app/(customer)/page.tsx` to place the **3-Tab / 4-Column Competitor Comparison** (`DealerComparisonTable.tsx`: `vs Local Shop`, `vs Call Sites`, `vs Online Box`) directly beneath `HomeVariationEstimator`, consolidated `TrustAssuranceGrid` + `PanIndiaCoverage` (Safe 3-Step Payment bar, 6-digit PIN check, Price Match quote upload), added Paid Ads mode (`?utm_source=ads`), and embedded the **4-Point City Scorecard** in `CityLandingPage.tsx`.
- **11-Language Layman Parity & Native Dialog Removal:** Purged jargon (`"BOM"`, `"Escrow"`, `"Standard 4-Camera Setup"`, `"अनुशंसित"`) and aligned the honest `₹15,000+` free site-visit copy across all 11 `lib/i18n/locales/*.ts` files, localized `WizardClientV2.tsx` & `InstantQuotationReview.tsx`, and replaced the last customer `window.confirm` in `ProBuilderClient.tsx` with inline confirm UI (14 staff/admin `window.confirm` calls remain scoped for internal admin cleanup).

## 8. 18-Hub Admin Rebuild, Role Portals & Runtime Polish (Dec 20, 2026)
- **Unified 18-Hub Admin Console (`lib/admin/admin-nav-config.ts`):** Consolidated 72 scattered routes into 18 lifecycle hubs across 4 collapsible pillars (`Daily Ops`, `Catalog & Pricing`, `Field & Growth`, `Finance & System`), with RBAC/permission-filtered navigation, auto-collapsing tablet icon rail (`< 1024px`), 5-tab mobile bottom bar (`Home | Leads | Dispatch | WhatsApp | More`), cross-component `sync-bus.ts`, and cached `use-admin-badges.ts`.
- **Shared Navigation & Responsive Fixes:** Added `HubTabs.tsx` (URL-synced `?tab=`) and `RouteTabs.tsx` (horizontal scroll arrows preventing desktop tab clipping across Pricing Studio, Catalog Hub, Team, Marketing, and Territories). Updated `PageHeader.tsx` to stack cleanly below `lg:` (eliminating tablet `768×1024` overlap and overflow on `/admin/products`).
- **Role Portal Bottom Bars & Phase D Restyle:** Upgraded `/wizard` (`ProgressBar.tsx`, `OptionCard.tsx`), `/quote/[leadId]`, `/quote/[leadId]/review/[quoteId]`, `/track/[id]`, `/d/[token]`, `/customer/dashboard`, `/installer/dashboard`, `/partner/dashboard`, and `/salesperson/dashboard` to Quiet Hardware Precision (`#F7F8FA`/`#0B0E14`, `#FFFFFF`/`#121721`, `1px #E2E6ED`, `#0057D9`, `#0F7B4D`, `#B45309`, `#B91C1C`, tabular numerals, `8px–12px` radii, `44px+` touch targets, dark-mode skeletons).
- **Safe Rendering Standard:** All address/pincode displays across WhatsApp Inbox, CRM, Dispatch, Bookings, Surveys, Kanban, Installer, Customer, and Delivery use `formatAddressSafe()` / `formatPincodeSafe()` (`lib/utils.ts`) to prevent React error `#31` and `[object Object]`.

## 9. Dual-Channel Omnichannel Portal & Web ↔ WhatsApp Transfer UX (Dec 20, 2026)
- **Sidebar Renaming & Pairing (`lib/admin/admin-nav-config.ts`):** `DAILY OPS` houses `Customer Journeys` (`/admin/leads`) and `Omnichannel Inbox` (`/admin/whatsapp`); `QUOTATION TOOLS` pairs `Web Wizard Builder` (`/admin/wizard`) and `WhatsApp Bot & Flows` (`/admin/wizard?tab=whatsapp-bot`) inside `QuotationToolingTabs.tsx`.
- **Quiet Hardware Precision Inbox (`WhatsAppAdminHub.tsx`, `BusinessWhatsAppWebView.tsx`):** Retired legacy loud `#00a884` banner/pills in favor of cobalt `#0057D9` underline tabs, restrained emerald `#0F7B4D` strictly for WhatsApp indicators & genuine badges, `?phone=91...` deep-link selection, `Web + WA` filter, inline cobalt **Website Event** cards inside the timeline, full-width Bot Step display, and `Copy Web Resume Link`.
- **Customer Channel-Switch Controls:** Compact `[WA]` header trigger + `ContinueOnWhatsAppSheet.tsx` (sync code `#XXXX`, `100% Preserved` snapshot, 11-language selector, native `whatsapp://send?phone=...` launcher, local `QRCodeSVG`) in `WizardClientV2.tsx`, plus sticky `ContinuitySyncBar.tsx` on `/quote/[leadId]`.
- **Handoff & Reconciliation Views:** `ChannelHandoffsTab.tsx` (`/admin/leads?tab=handoffs`), `DualChannelSyncCard.tsx` (`/admin/leads/[leadId]`), and `DualChannelFunnelCard.tsx` (`/admin`). Resolved duplicate urgency pill collision in `LeadPipelineTableClient.tsx` via `resolveSingleUrgency()`.




## 10. Instant PWA Snapshot Cache (SWR) & Offline Read UX (Dec 23, 2026)
- **Instant Open Without Skeleton Flashes:** Installed PWAs (Admin Overview `/admin`, Customer Journeys `/admin/leads`, Site Visits & Dispatch `/admin/dispatch`, Installer `/installer/dashboard`, Partner `/partner/dashboard`, plus sidebar queue badges `useAdminBadges()` and `ActionCenterWidget`) render the last-known snapshot immediately from L1 memory (`0ms` tab switch) or L2 IndexedDB (`team_cctv_snapshots_v1`, cold launch), while silently revalidating via `ETag`/`If-None-Match` (`304 Not Modified`).
- **Calm Non-Blocking Sync Indicator (`components/shared/SyncStatusPill.tsx`):** Shows `Showing X ago · Syncing…`, `Offline · Saved X ago · Retry`, `X updates ready · Apply`, `Cached fallback`, or `Synced X ago`.
- **Smart Update (Anti-Jump Protection):** On list views (`LeadsSnapshotShell.tsx`), incoming updates arriving while the user is scrolled or searching buffer inside `pendingUpdate` behind the clickable `X updates ready · Apply` pill so rows never jump under the cursor.
- **Security & Financial Write Safety:** Snapshots are strictly scoped by `${role}:${uid}` via `SnapshotScopeGuard.tsx`, wiped on account switch, logout across all portal sidebars & `InactivityGuard.tsx`, and `401`/`403` responses. `public/sw.js` continues bypassing `/admin` HTML and `/api/`. High-risk financial actions (`Settle`, `Approve`, `Reject` in `ActionCenterWidget.tsx`) stay disabled while offline or awaiting live server verification.
- **Dec 27, 2026 Speed & Security Layer (₹0 Cost):** Added `React.cache()` + signature-first cookie verification + `20s` revocation cache in `lib/auth-server.ts`, locked down `/api/admin/pending-cash`, `/api/admin/settle-cash`, and `/api/admin/approve-offline` with `requireAdminApi()`, added `15s` RAM micro-cache (`lib/admin/alert-cache.ts`) + `Server-Timing` headers on alert and snapshot APIs, and switched `components/admin/Sidebar.tsx` to idle prefetch for pinned hubs (`<= 5`) plus `120ms` hover-intent prefetch on accordion links.
- **Phase 2 Admin Hub Snapshot Coverage (Dec 27, 2026):** Extended L1+L2 IndexedDB SWR + `SyncStatusPill` to `/admin/products`, `/admin/whatsapp`, `/admin/finance` (with `canExportTax` strictly server-verified), and `/admin/support` via `ETag`/`304` + `Server-Timing` endpoints.
- **Phase 3 Admin Hub Snapshot Coverage & Region Audit (Dec 27, 2026):** Extended L1+L2 IndexedDB SWR + `SyncStatusPill` to `/admin/inventory`, `/admin/installers`, `/admin/promoters`, and `/admin/reports` (eliminating 30-query N+1 waterfall). Live `x-vercel-id: bom1::iad1::` confirmed Vercel functions currently run in US-East (`iad1`), explaining `~514ms+` uncached round trips from India pending Firestore DB region check.
- **Mumbai `bom1` Colocation & Salesperson Portal (Dec 27, 2026):** Confirmed Firestore `team-cctv-prod` lives in `asia-south1` (Mumbai) via `gcloud` CLI; pinned Vercel Functions to `"regions": ["bom1"]` in `vercel.json` (`a78f86aa`, ₹0 cost) and extended L1+L2 IndexedDB SWR (`72h` field TTL) to `/salesperson/dashboard`.

## 11. Pan-India Unlimited Cursor Pagination & Multi-Role `geo_scope` UX (Dec 30, 2026)
- **Zero-Hard-Cap Browsing (`CursorHistoryDrawer.tsx`, `IndustrialLeadsTab.tsx`):** Every major admin hub (Leads/Industrial B2B, Dispatch, Finance, Inventory/Products, Promoters, Installers) provides on-demand `startAfter` cursor pagination (`25/page`, `Load More`, state/search filters) backed by `/api/admin/leads/page` and `/api/admin/records/page`, keeping initial snapshot loads instant with zero extra DB reads until opened.
- **Role & Territory Scoping UI (`StaffManagementClient.tsx`):** Replaced legacy 2-city (`hub_delhi`/`hub_mumbai`) presets with full Pan-India `geo_scope` modes (`All-India`, `States`, `Hubs`, `6-Digit PINs`, `Own Records Only`), fixed invite-email lock bug, and logged every change to `audit_logs` (`ROLE_CHANGE`).
- **Accurate Workspace Telemetry Labels:** `SiteVisitControlPanel.tsx` displays amber unpaid preview copy instead of claiming `"previously paid ₹500"` when `visit_amount_paid === 0`; `QuotationProfitBreakupCard.tsx` distinguishes `Gross Deal (Incl. GST)` and `Units`; `DualChannelSyncCard.tsx` uses plain `"Matched phone:"`; `CustomerJourneyBlueprint.tsx` splits multi-model camera counts (`4× Bullet + 3× Dome`) matching Quotation PDFs 1:1.
