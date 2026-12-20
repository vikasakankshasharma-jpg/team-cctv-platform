# Future Growth & Optimization Backlog

> **Status:** Active Roadmap  
> **Last Updated:** December 15, 2026  
> Items documented here were evaluated and scheduled during planning discussions across sprint reviews.

---

## 1. Geographical Expansion & Geocoding Intelligence
1. **Universal Sub-Post Office Delivery Micro-Hub Engine & Dynamic Postal Caching:**
   - **Completed Phase 1 (Dec 6, 2026):** Statically bundled **1,416 Rajasthan, Delhi & Haryana PIN codes** (`data/rj-dl-hr-pincodes.generated.json`, `lib/geo/regional-pincodes.ts`) for ₹0.00 instant lookup.
   - **Next Phase:** Expand static/cached authentic Sub-Post Offices (`S.O.`) and Branch Offices (`B.O.`) across the remaining pan-India 19,000+ PIN codes across all 28 states and 8 union territories with rate-limiting controls.
2. **Interactive 2D Floor Plan & Blueprint Visualizer:**
   - Property floor plan preset selector with clickable camera placement.
   - Dynamic visualization of covered vs. uncovered visual field-of-view (FOV) cones on map/blueprint layouts.
3. **Cross-Project Geolocation Architecture Sharing:**
   - Reusable location and micro-zoning strategy packaged for sister applications (e.g., "DoDo" project).

---

## 2. Referral & Marketing Automation
1. **Year-Round Festival & Event EDM Engine:**
   - Automated scheduling of occasion-based marketing graphics (Diwali, Holi, New Year, Independence Day, Raksha Bandhan, Eid, Christmas).
   - Instant rendering of partner referral codes and customized discount badges on social-shareable assets.
2. **Direct WhatsApp Conversational Funnel:**
   - Native WhatsApp chatbot dispatch with interactive CTA buttons ("Confirm Site Survey", "Pay Advance Token", "Download Official PDF").

---

## 3. Financial & Operational Automation
1. **Automated Bank Payout Integration:**
   - Direct IMPS/NEFT automated bank transfers for installers, B2B partners, and B2C referrers via Cashfree Payouts API directly from the Admin Financial Dashboard.
2. **B2B White-Label Quotation Engine:**
   - Branded quotation generator allowing independent installers and contractors to quote their own end-clients with TEAM CCTV fulfilling hardware and supply chain logistics.
3. **Digital Hardware Passport & QR Sticker:**
   - Tamper-proof physical QR code sticker placed on NVR/DVR chassis linking directly to `/track/[id]` for equipment warranty tracking, AMC renewals, and one-click technician support requests.

---

## 4. Enterprise SEO & Regional Landing Pages
1. **Pan-India City SEO & USP Scorecards:**
   - **Completed Phase 1 (Dec 15, 2026):** Expanded `cityDatabase` (`lib/city-data.ts`) to **22 pan-India cities** with dynamic `state`-aware JSON-LD `@graph` (`LocalBusinessSchema.tsx`), canonical/robots rules (`app/(customer)/[city]/page.tsx`, `app/robots.ts`), dynamic XML sitemap (`app/sitemap.ts`), Paid Ads focus mode (`/?utm_source=ads`), and the 4-point local dealer USP scorecard in `CityLandingPage.tsx`.
   - **Next Phase:** Programmatic localized landing pages for 500+ Tier-2 & Tier-3 Indian towns and industrial hubs featuring hyper-local CCTV installation pricing, structured `FAQPage` schemas, and verified local case studies.
