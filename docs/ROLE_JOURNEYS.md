# Role Journeys & Personas

The platform serves distinct personas with strict route boundaries, tailored capabilities, and role-isolated security.

---

## 1. The Customer (`/` & `/portal`)
- **Profile:** Homeowner, commercial shopkeeper, or enterprise buyer needing security cameras.
- **Entry Points:** Landing page (`/`), geo-pages (`/[city]`), Header/Footer `Portal` → `/login` → `/customer/login`, or Service Area Pincode Gate.
- **Core Journey:**
  1. **Location & Funnel Choice:** Enters Pincode/Location via Mappls location gate. Selects **Guided Setup** (5-step wizard) or **Custom Build** (Pro Builder).
  2. **Early Lead Gate (Custom Build & Wizard OTP):** Verifies Name and Mobile Number via unified MSG91 WhatsApp OTP (`Msg91WhatsAppProvider.sendOtpTemplate`) before entering hardware customizer or unlocking final quotation options. `WhatsAppOtpNotice` provides a native `whatsapp://send?phone=...` launcher for mobile/desktop WhatsApp apps plus adaptive mobile (`wa.me`) / desktop (`web.whatsapp.com`) fallback, and all form/API errors are unwrapped through `extractErrorMessage()` so `[object Object]` never appears.
  3. **Quotation Review & Brand Unification:** Evaluates generated Bill of Materials; uses **"Match My Brand"** to dynamically unify components under CP Plus or Hikvision if desired.
  4. **Four Checkout Choices:**
     - *Option 1: Pay Full Upfront (Smart Pay):* 2% instant discount applied; generates an official **TAX INVOICE** (not Advance Receipt) with **PAID** watermark, `amountDue: 0`, and discount itemization.
     - *Option 2: 3-Step Milestone Booking:* ₹500 advance booking token (generates Advance Receipt; 90% balance on material delivery, 10% on installation completion).
     - *Option 3: EMI financing:* Low-cost EMI financing plans prominently featured.
     - *Option 4: Free Site Visit Booking:* Date/time slot picker for future dates.
  5. **Payment Confirmation:** Supported by server-side Fallback Verification API to guarantee immediate status update even if webhooks face delays.
  6. **Customer Portal (`/customer/login` → `/customer/dashboard`):** Reviews past quotations, active installation tracking (`/track/[id]`), warranty documents, and PDF downloads via the upgraded `CustomerPortalNav.tsx` (desktop underline nav + 5-tab mobile bottom bar: `Quotes | Docs | AMC | Support | Profile`). Post-booking `PwaInstallBanner` (`/payment-success`, `/track/[id]`) + `RolePwaInstallPrompt` enable 1-tap app install with zero-PII reopening (`team_last_tracking_v1`) and full logout (`auth.signOut()` + `POST /api/customer/auth/logout` clearing `customer_session`, `cctv_pwa_app`, and `cctv_session_id`).
  7. **Field Handover Interaction:** Scans the dynamic UPI QR displayed directly on technician's smartphone screen using Google Pay, Paytm, or PhonePe; payment confirms in 2-3s with instant WhatsApp receipt.
  8. **Seamless Web ↔ WhatsApp Channel Switching:** At any point in `/wizard` (`[WA]` header button) or `/quote/[leadId]` (`ContinuitySyncBar`), customers can switch to WhatsApp using a signed 6-char sync code (`RESUME <CODE>`) or scan the local QR on desktop; `bot-engine.ts` restores their exact step, and tapping **`🌐 Switch Back to Web`** returns a signed `/r/[code]` link that lands directly back at the same step with zero re-typing. All switches log to `channel_transitions` (preserving `origin_channel`, `current_channel`, and `channels_used[]`).

---

## 2. The Delivery Field Agent (`/delivery/[quoteId]`)
- **Profile:** Micro-hub runner or internal delivery agent dropping off equipment at the customer premises.
- **Entry Point:** `/delivery/[quoteId]`
- **Core Journey:**
  1. **Smart Pay Detection:** If the customer paid full upfront with Smart Pay discount, the screen flags `✓ Smart Pay (Fully Paid)` with `Amount Due: ₹0`. The agent only enters the customer delivery OTP.
  2. **On-Screen Dynamic UPI QR:** If balance is due (90% milestone), the agent clicks **"Show On-Screen UPI QR"** to render a live dynamic QR (`DynamicOnScreenQRCodeModal`). The customer scans the phone screen; payment is verified within 2-3 seconds with audio chime.
  3. **Rule 9 Zero-Cash Public Handover (`/d/[token]`):** External delivery personnel have **zero authority to collect cash or UPI directly**. `PublicDeliveryClient.tsx` sends `delivery_token` to `POST /api/delivery/verify-otp`, locks handover (`PAYMENT_REQUIRED` `402`) until the 90% online milestone is cleared, and provides standardized delivery failure reporting.
  4. **OTP Verification:** Once paid, the agent enters the 4-digit WhatsApp OTP from the customer to mark materials delivered and trigger the installer start OTP.

---

## 3. The Installer / Field Technician (`/installer`)
- **Profile:** Certified local technician contracted to execute on-site installation, cabling, and handover.
- **Entry Point:** `/installer/dashboard`
- **Core Journey:**
  1. **Territory Dispatch:** Receives assigned job leads routed via Sub-Post Office Delivery Micro-Hub matching.
  2. **Job Card Execution (`/installer/jobs/[id]`):** Reviews equipment BOM, required camera positions, and site preparation conditions.
  3. **Site Survey Adjustments & Quotation Versioning:**
     - Inspects physical site conditions.
     - Toggles verified **Site Preparation Flags**: ladder (₹500), marble (₹400), metal (₹200), furnished (₹300), heavy drilling (₹600) with strictly zero margin markup.
     - Confirms cabling status: Full installation (includes 15m free pulling; excess ₹15/m) vs. Fitting-only (₹200 HD / ₹300 IP + ₹500 visit; <=2 cameras flat ₹500).
     - Any pre-installation survey adjustment automatically creates a **new Quotation Version** (`v2`, `v3`).
  4. **On-Site Extra Materials & Change Orders (GST Section 15 & 34 Invariant):**
     - When extra materials (cabling, conduit, junction boxes, brackets) or custom labor are discovered on site, the installer clicks **"+ Add Site Extra / Change Order"** (`InstallerChangeOrderModal`).
     - Preserves the original settled Tax Invoice (`INV-xxxx`).
     - Issues a **Supplementary Change Order (`CO-xxxx`)** and an official **Supplementary Tax Invoice (`INV-xxxx-S1`)** with deterministic 18% GST.
  5. **On-Screen Dynamic UPI QR Collection:**
     - Installer displays the live Razorpay/UPI QR directly on their phone screen.
     - Customer scans with GPay/Paytm/PhonePe; payment confirms in 2-3s with celebratory chime; receipt sent to customer WhatsApp.
  6. **Admin-Gated Physical Cash Rule:**
     - "Pay Cash to Installer" is locked by default. It is ONLY visible/active if Admin or staff approves cash collection (`cash_collection_approved: true`).
     - Installers can request cash authority in 1-click (`/api/installer/cash-approval/request`).
  7. **Handover & Verification:** Uploads before/after photos, scans hardware serial numbers, and inputs the customer 4-digit completion PIN.
  8. **Ledger & Payouts (`/installer/ledger`):** Tracks completed sites awaiting admin payout release.

---

## 4. The Salesperson / Tele-Consultant (`/admin/login` → `/salesperson/dashboard`)
- **Profile:** In-house sales representative (`sales_staff`) and Sales Managers (`sales_manager`) handling inbound leads, quote adjustments, and phone inquiries.
- **Entry Point:** `/login` → **Admin & Sales Staff Portal** (`/admin/login`, supporting Google Sign-In, WhatsApp OTP, and `salespeople` Email OTP) → routes `sales_staff` directly to `/salesperson/dashboard` and `sales_manager` to `/admin/leads`.
- **Core Journey:**
  1. **Lead Queue:** Filters unbooked leads, dropped carts, and consultation requests.
  2. **Assisted Quote Builder:** Adjusts customer requirements or applies authorized discretionary commercial discounts.
  3. **Quotation Sharing:** Sends direct quote links via WhatsApp or email.
  4. **Site Visit Scheduling:** Coordinates site survey appointments for undecided leads.
  5. **Performance Tracking:** Monitors monthly won/lost ratios and commission ledger (`/staff/commissions`).

---

## 5. B2B Business Partners / Trade Affiliates (`/partner`)
- **Profile:** Electricians, shopkeepers, architects, interior designers, and IT consultants.
- **Onboarding:** By Admin invitation or approved business registration.
- **Entry Point:** `/partner/dashboard`
- **Core Journey:**
  1. **Partner QR Code:** Downloads branded QR code and digital flyers linked to their unique partner referral code.
  2. **Storefront & Client Sharing:** Displays QR code in physical shops or attaches referral code to client project proposals.
  3. **Commercial Economics:** Partner earns a **2% commission** (or configurable `commission_slabs` / promoter override via `resolvePromoterCommission()`) on the total quote value, deducted inside the **Services** bucket of deal profit; the customer receives an instant **3% discount**.
  4. **Lead Pipeline:** Tracks referred client stages (Quotation → Booked → Installed → Paid).

---

## 6. B2C Individual Referral Partners ("Refer & Earn")
- **Profile:** Everyday consumers, existing satisfied customers, and social media referrers.
- **Onboarding:** Open self-signup via mobile number verified through unified MSG91 WhatsApp OTP (`Msg91WhatsAppProvider.sendOtpTemplate` + `WhatsAppOtpNotice` cross-device app launcher and `extractErrorMessage()` sanitized feedback).
- **Core Journey:**
  1. **Instant Code Generation:** Receives unique personal referral code upon mobile verification.
  2. **Dynamic Festive & Occasion EDMs:** Downloads festive graphics (Diwali, Holi, New Year, National Days, Home Security alerts) pre-embedded with their referral code and discount badge.
  3. **Social Sharing:** Posts EDMs to WhatsApp Status, Facebook, Instagram, and local community groups.
  4. **Commercial Economics:** Referrer earns **₹500 flat incentive** per completed installation (deducted inside the **Services** bucket); the referee receives an instant **₹500 discount**.
  5. **Status Tracking:** Tracks referred friends and earned rewards.

---

## 7. The Operations & System Admin (`/admin/login` → Role Workspaces)
- **Profile:** Super Admin / Admin (`/admin`), Sales Manager (`/admin/leads`), Dispatch Coordinator (`/admin/dispatch`), Inventory Admin (`/admin/inventory`), Internal Accountant (`/admin/finance`), and External CA (`/admin/reports`).
- **Entry Point:** `/login` → **Admin & Sales Staff Portal** (`/admin/login`) with role-aware inactivity lock, Staff PIN / WebAuthn unlock, multi-device session revocation (`/admin/settings`), and zero-flash PWA reopen (`middleware.ts` + `sw.js` v22).
- **Core Journey:**
  1. **Global Control & Analytics (`/admin/analytics/profitability`, `/admin/leads/[leadId]/deal`):** Monitors real-time revenue, active bookings, conversion rates, geographic demand heatmaps, and True Net Pocket Profit (Products vs Services including Paid/Promo AMC & referral commissions, minus PG MDR, warranty reserve, consumables & local ops overheads).
  2. **Catalog & Margin Engine (`/admin/catalog-manager`, `/admin/settings`):** Configures dynamic category margins (`margin_hdd`, `margin_cctv_camera`, etc.) and overhead reserves (`amc_fulfillment_cost_percent`, `payment_gateway_fee_percent`, `warranty_reserve_percent`, `logistics_consumables_per_job`, `travel_fee_payout_percent`), adds/duplicates products, and manages inventory status.
  3. **Cash Collection Authority (`/admin/leads`):** Reviews and approves/rejects field cash collection requests (`/api/admin/leads/[leadId]/approve-cash`) to safeguard field cash transactions.
  4. **Geographic Coverage & Delivery Micro-Hubs Management (`/admin/coverage`):**
     - Manages State → District → Tehsil → PINCODE hierarchy.
     - Maps official Sub-Post Offices (`S.O.`) and Branch Offices (`B.O.`) to local communicating names.
     - Inspects active coverage with 2-letter shortcode badges (`[✓ NR]`, `[✓ LC]`), 850m halos, and cadastral PIN polygons.
  5. **Dispatch Management (`/admin/dispatch`):** Oversees technician territory assignments and escalated job issues.
  6. **Financial Dashboard & Payout Approval (`/admin/finance`):**
     - Reviews and authorizes payouts for Installers, B2B Partners, and B2C Referrers based on verified site completion with zero open punch-list items.
     - Tracks maturity days and overdue payout alerts.
  7. **Vendor Catalog Synchronization & Live Companion Governance (`/admin/vendor-import`):**
     - Uses **Live Browser Companion Sync** (`Full 15-Cat Discovery` / `Known PIDs Only` / `.json` upload) and HTML upload (cloud auto-sync permanently removed due to Cloudflare). Configures source price interpretation (`retail_public` vs `dealer_b2b`, `pre_gst` vs `gst_paid`), dynamic price drift tolerance (`1..100%` strict `&&` auto-apply gate), per-SKU auto-sync locks, reviews staged updates side-by-side with **Dealer Ex-GST + Dealer 18% GST-Paid**, inline synced **Margin %**, and **Retail Ex-GST + Retail 18% GST-Paid** next to `Live PID ↗` links, and permanently blacklists unwanted recommendation cards (`dismissed_vendor_pids`) with 1-click restore management.
  8. **Cloud Costs, Real-Time Quota Monitor & ₹1,000 Auto-Stopper (`/admin/finance`):**
     - Monitors live GCP Monitoring telemetry, MSG91 wallet balance, Resend & Maps usage, adjusts monthly INR spend caps inline (`BillingDashboardClient.tsx`), and relies on automated 6h Billing Safety Guard + `₹1,000` hard auto-stopper protection while keeping customer login OTPs uninterrupted.

---

## 8. Security Isolation Principle
- **Strict Role Boundaries:** Each portal is guarded by server-side session checks (`verifySession`).
- **Zero Administrative Escalation on Public Portal:** If an Admin, Salesperson, or Installer logs into the public Customer Portal (`/portal`), the application treats them strictly as a standard customer with zero administrative access.
