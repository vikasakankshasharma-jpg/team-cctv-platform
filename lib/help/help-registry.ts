import type { HelpRole, PageHelpGuide, ButtonHelpItem } from "./help-types";

export const HELP_ROLE_META: Record<
  HelpRole,
  { label: string; badgeClass: string; defaultPageId: string }
> = {
  customer: {
    label: "Customer",
    badgeClass: "bg-blue-50 text-[#0057D9] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900",
    defaultPageId: "cctv-quotation-wizard",
  },
  promoter: {
    label: "Promoter",
    badgeClass: "bg-emerald-50 text-[#0F7B4D] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
    defaultPageId: "partner-leads",
  },
  salesperson: {
    label: "Sales",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
    defaultPageId: "salesperson-leads",
  },
  installer: {
    label: "Installer",
    badgeClass: "bg-amber-50 text-[#B45309] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
    defaultPageId: "installer-job",
  },
  logistics: {
    label: "Logistics",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
    defaultPageId: "delivery-handover",
  },
  accountant: {
    label: "Finance",
    badgeClass: "bg-emerald-50 text-[#0F7B4D] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
    defaultPageId: "admin-finance",
  },
  operations: {
    label: "Ops",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
    defaultPageId: "admin-operations",
  },
  staff: {
    label: "Staff",
    badgeClass: "bg-blue-50 text-[#0057D9] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900",
    defaultPageId: "admin-dashboard",
  },
};

export const ALL_HELP_ROLES: HelpRole[] = [
  "customer",
  "promoter",
  "salesperson",
  "installer",
  "logistics",
  "accountant",
  "operations",
  "staff",
];

const CUSTOMER_DEMO_VIDEO = {
  labelKey: "qg_demo_customer",
  label: "Watch 45s Demo",
  durationSec: 45,
  comingSoonNote: "45s Hindi & English walkthrough video is being finalized. These 3 slides cover everything in 10 seconds.",
};

const PARTNER_DEMO_VIDEO = {
  labelKey: "qg_demo_partner",
  label: "Watch 45s Partner Demo",
  durationSec: 45,
  comingSoonNote: "Short partner onboarding video coming soon. Use the 3 slides or button guide below.",
};

const INSTALLER_DEMO_VIDEO = {
  labelKey: "qg_demo_installer",
  label: "Watch 45s Field Demo",
  durationSec: 45,
  comingSoonNote: "Quick field checklist video coming soon. Use the 3 slides or button guide below.",
};

export const PAGE_HELP_REGISTRY: PageHelpGuide[] = [
  // ─── 1. CUSTOMER JOURNEY ────────────────────────────────────────────────
  {
    pageId: "cctv-quotation-wizard",
    routePatterns: ["/wizard"],
    roles: ["customer"],
    titleKey: "qg_wiz_page_title",
    title: "Build Your CCTV Quote",
    subtitleKey: "qg_wiz_page_sub",
    subtitle: "Pick options in under a minute — 18% GST & fitting included.",
    demoVideo: CUSTOMER_DEMO_VIDEO,
    slides: [
      {
        id: "wiz-setup-types",
        badgeKey: "qg_wiz_s1_badge",
        badge: "Quick Guide · 1 of 3",
        titleKey: "qg_wiz_s1_title",
        title: "Pick the Right CCTV Setup in 10 Seconds",
        subtitleKey: "qg_wiz_s1_sub",
        subtitle: "Match your site first so our estimate stays accurate.",
        layout: "grid-2x2",
        items: [
          {
            icon: "video",
            titleKey: "qg_wiz_s1_i1_t",
            title: "Wired HD / IP",
            hintKey: "qg_wiz_s1_i1_h",
            hint: "Best for 24×7 reliability",
            tone: "blue",
          },
          {
            icon: "wifi",
            titleKey: "qg_wiz_s1_i2_t",
            title: "Smart Wi-Fi",
            hintKey: "qg_wiz_s1_i2_h",
            hint: "Zero video cables",
            tone: "emerald",
          },
          {
            icon: "sun",
            titleKey: "qg_wiz_s1_i3_t",
            title: "4G SIM / Solar",
            hintKey: "qg_wiz_s1_i3_h",
            hint: "No broadband / farm",
            tone: "amber",
          },
          {
            icon: "plus-circle",
            titleKey: "qg_wiz_s1_i4_t",
            title: "Existing Upgrade",
            hintKey: "qg_wiz_s1_i4_h",
            hint: "Add to old DVR / NVR",
            tone: "slate",
          },
        ],
      },
      {
        id: "wiz-cameras-ai",
        badgeKey: "qg_wiz_s2_badge",
        badge: "Quick Guide · 2 of 3",
        titleKey: "qg_wiz_s2_title",
        title: "Cameras & Smart Storage",
        subtitleKey: "qg_wiz_s2_sub",
        subtitle: "Mix outdoor, indoor, and wireless freely in one quote.",
        layout: "steps",
        items: [
          {
            icon: "camera",
            titleKey: "qg_wiz_s2_i1_t",
            title: "Outdoor Bullets vs Indoor Domes",
            hintKey: "qg_wiz_s2_i1_h",
            hint: "Weatherproof IP67 outside; neat ceiling domes inside.",
            tone: "blue",
          },
          {
            icon: "wifi",
            titleKey: "qg_wiz_s2_i2_t",
            title: "Optional Hybrid Wi-Fi / 4G",
            hintKey: "qg_wiz_s2_i2_h",
            hint: "Add wireless cameras for far gates without extra cable runs.",
            tone: "emerald",
          },
          {
            icon: "hard-drive",
            titleKey: "qg_wiz_s2_i3_t",
            title: "Smart AI Motion Recording",
            hintKey: "qg_wiz_s2_i3_h",
            hint: "Live phone view stays 24×7 while AI saves ₹2,000+ on HDD.",
            tone: "amber",
          },
        ],
      },
      {
        id: "wiz-gst-quote",
        badgeKey: "qg_wiz_s3_badge",
        badge: "Quick Guide · 3 of 3",
        titleKey: "qg_wiz_s3_title",
        title: "Transparent 18% GST-Paid Prices",
        subtitleKey: "qg_wiz_s3_sub",
        subtitle: "No hidden tax additions or forced marketing bundles.",
        layout: "checklist",
        items: [
          {
            icon: "indian-rupee",
            titleKey: "qg_wiz_s3_i1_t",
            title: "Tax & Fitting Included",
            hintKey: "qg_wiz_s3_i1_h",
            hint: "Every price shown already includes 18% GST & mounting.",
            tone: "emerald",
          },
          {
            icon: "shield",
            titleKey: "qg_wiz_s3_i2_t",
            title: "Real Brand Matrix",
            hintKey: "qg_wiz_s3_i2_h",
            hint: "Compare CP Plus, Hikvision, Dahua, Trueview & more side-by-side.",
            tone: "blue",
          },
          {
            icon: "message",
            titleKey: "qg_wiz_s3_i3_t",
            title: "Switch to WhatsApp Anytime",
            hintKey: "qg_wiz_s3_i3_h",
            hint: "Tap the green WA chip in the top bar without losing progress.",
            tone: "indigo",
          },
        ],
      },
    ],
    actions: [
      {
        id: "wiz-guided",
        label: "Easy Guided Setup",
        icon: "check",
        whatItDoes: "Walks through 5 short questions and builds a matched hardware quote.",
        nextStep: "Picks compatible DVR/NVR, cable, and surveillance drive automatically.",
        tourTarget: "[data-tour='setup-choice']",
      },
      {
        id: "wiz-custom",
        label: "Custom Build (Pro)",
        icon: "wrench",
        whatItDoes: "Skips recommendations so you choose exact brands & specs yourself.",
        nextStep: "Opens the live open catalog with instant GST-paid pricing.",
        tourTarget: "[data-tour='setup-custom-choice']",
      },
      {
        id: "wiz-wa",
        label: "WA (Continue on WhatsApp)",
        icon: "message",
        whatItDoes: "Moves your exact step & camera counts into our 11-language WhatsApp bot.",
        nextStep: "No need to re-answer completed questions.",
      },
      {
        id: "wiz-unlock",
        label: "Unlock Instant Quote",
        icon: "file-text",
        whatItDoes: "Calculates all matching brand & resolution packages with 18% GST.",
        nextStep: "Opens side-by-side catalog comparison & PDF download.",
        tourTarget: "[data-tour='generate-quote']",
      },
    ],
  },
  {
    pageId: "quote-catalog",
    routePatterns: ["/quote/", "/configurator"],
    roles: ["customer", "salesperson"],
    title: "Compare CCTV Packages",
    subtitle: "Filter by technology, brand, and recording days.",
    demoVideo: CUSTOMER_DEMO_VIDEO,
    slides: [
      {
        id: "cat-1",
        badge: "Quick Guide · 1 of 3",
        title: "Compare Real Hardware, Not Tiers",
        layout: "steps",
        items: [
          { icon: "video", title: "Technology Tabs", hint: "Switch HD, IP PoE, Wi-Fi, or Hybrid from the sticky top bar.", tone: "blue" },
          { icon: "shield", title: "Brand Filter", hint: "Compare CP Plus, Hikvision, Dahua, Prama, Trueview side-by-side.", tone: "emerald" },
          { icon: "camera", title: "Per-Bucket Features", hint: "Toggle Color Night, Audio Mic, or 2-Way Talk per camera group.", tone: "indigo" },
        ],
      },
      {
        id: "cat-2",
        badge: "Quick Guide · 2 of 3",
        title: "Spot Genuine Storage Quickly",
        layout: "checklist",
        items: [
          { icon: "alert", title: "Amber Pill = 500GB Economy HDD", hint: "Tap Advisory ⓘ to see why 1TB WD Purple / SkyHawk lasts longer.", tone: "amber" },
          { icon: "check", title: "Green Badge = 24×7 Surveillance HDD", hint: "Engineered for continuous CCTV write with 3-year brand warranty.", tone: "emerald" },
        ],
      },
      {
        id: "cat-3",
        badge: "Quick Guide · 3 of 3",
        title: "Got a Lower Competitor Quote?",
        layout: "steps",
        items: [
          { icon: "tag", title: "Tap 'Match Price' on Any Card", hint: "Upload or enter the competitor price directly for that package.", tone: "blue" },
          { icon: "file-text", title: "Review Full BOM Next", hint: "Tap 'Select & Proceed' to inspect every cable, box & tax line.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "cat-tech",
        label: "Technology Selector",
        icon: "video",
        whatItDoes: "Switches between HD Analog, IP PoE, Smart Wi-Fi, and Hybrid packages.",
        nextStep: "Automatically swaps DVR/NVR, power supply, and connectors.",
        tourTarget: "[data-tour='catalog-tech-selector']",
      },
      {
        id: "cat-storage",
        label: "Recording Days",
        icon: "hard-drive",
        whatItDoes: "Sizes the HDD or per-camera MicroSD card for your retention days.",
        nextStep: "Updates total price and backup estimate live.",
        tourTarget: "[data-tour='catalog-storage-retention']",
      },
      {
        id: "cat-match",
        label: "Match Price",
        icon: "tag",
        whatItDoes: "Submits a competitor quote anchored to this exact package.",
        nextStep: "Routes to Sales/Manager approval without losing your selection.",
        tourTarget: "[data-tour='catalog-match-price']",
      },
    ],
  },
  {
    pageId: "quote-review",
    routePatterns: ["/review/"],
    roles: ["customer", "salesperson"],
    title: "Review Quote & Book",
    subtitle: "Inspect the itemized BOM, GST breakup, and site survey options.",
    slides: [
      {
        id: "rev-1",
        badge: "Quick Guide · 1 of 3",
        title: "Zero Hidden Charges",
        layout: "checklist",
        items: [
          { icon: "indian-rupee", title: "18% GST Reconciles to ₹0.00", hint: "Taxable Base + 9% CGST + 9% SGST equals the exact total shown.", tone: "emerald" },
          { icon: "file-text", title: "Line-by-Line Hardware BOM", hint: "Check camera models, recorder, HDD, cable & mounting items.", tone: "blue" },
        ],
      },
      {
        id: "rev-2",
        badge: "Quick Guide · 2 of 3",
        title: "Save or Share Before Booking",
        layout: "steps",
        items: [
          { icon: "message", title: "WhatsApp PDF Quote", hint: "Send the formal GST quotation PDF straight to your phone.", tone: "emerald" },
          { icon: "map-pin", title: "Book Site Survey", hint: "Our engineer confirms cable routes & angles before fitting.", tone: "blue" },
        ],
      },
    ],
    actions: [
      {
        id: "rev-gst",
        label: "GST-Inclusive Summary",
        icon: "indian-rupee",
        whatItDoes: "Shows reverse-calculated Taxable Base, 9% CGST, and 9% SGST.",
        nextStep: "No extra tax is added at checkout.",
        tourTarget: "[data-tour='review-gst-summary']",
      },
      {
        id: "rev-bom",
        label: "Hardware BOM",
        icon: "package",
        whatItDoes: "Lists every camera, recorder, HDD, cable, and fitting item.",
        nextStep: "Verify brand and camera counts before confirming.",
        tourTarget: "[data-tour='review-bom-breakdown']",
      },
      {
        id: "rev-wa",
        label: "Send to WhatsApp",
        icon: "message",
        whatItDoes: "Shares the formal quotation PDF link to your WhatsApp.",
        nextStep: "Useful for comparing or forwarding to family/accounts.",
        tourTarget: "[data-tour='review-whatsapp-action']",
      },
      {
        id: "rev-book",
        label: "Book Site Survey",
        icon: "map-pin",
        whatItDoes: "Schedules a verified technician visit at your site.",
        nextStep: "Confirms IST time slot and reserves dispatch priority.",
        tourTarget: "[data-tour='review-book-survey']",
      },
    ],
  },
  {
    pageId: "track-booking",
    routePatterns: ["/track/"],
    roles: ["customer"],
    title: "Track Your Installation",
    subtitle: "Live order progress, technician details & safe OTP handover.",
    slides: [
      {
        id: "trk-1",
        badge: "Quick Guide · 1 of 3",
        title: "Follow 5 Live Milestones",
        layout: "steps",
        items: [
          { icon: "clock", title: "Order → Dispatch → En-Route", hint: "Updates automatically as warehouse and rider complete steps.", tone: "blue" },
          { icon: "phone", title: "Direct Technician Contact", hint: "Call or WhatsApp your verified installer anytime.", tone: "emerald" },
          { icon: "key", title: "4-Digit Completion OTP", hint: "Share OTP only after checking every camera on your phone.", tone: "amber" },
        ],
      },
    ],
    actions: [
      {
        id: "trk-stepper",
        label: "Order Milestones",
        icon: "clock",
        whatItDoes: "Displays real-time status from booking through final testing.",
        nextStep: "Refreshes when rider or technician updates job status.",
        tourTarget: "[data-tour='track-stage-stepper']",
      },
      {
        id: "trk-tech",
        label: "Call / WhatsApp Technician",
        icon: "phone",
        whatItDoes: "Connects directly to your assigned verified installer.",
        nextStep: "Use for gate entry, timing, or directions.",
        tourTarget: "[data-tour='track-technician-contact']",
      },
      {
        id: "trk-otp",
        label: "Completion OTP",
        icon: "key",
        whatItDoes: "Locks job closure until you approve live video & angles.",
        nextStep: "Give OTP only after testing mobile live view.",
        warning: "Never share OTP before work is completely tested.",
        tourTarget: "[data-tour='track-otp-signoff']",
      },
    ],
  },
  {
    pageId: "customer-dashboard",
    routePatterns: ["/customer/dashboard", "/customer"],
    roles: ["customer"],
    title: "My CCTV Dashboard",
    subtitle: "Manage AMC visits, GST tax invoices, warranties & service tickets.",
    slides: [
      {
        id: "cd-1",
        badge: "Quick Guide · 1 of 2",
        title: "Everything After Installation",
        layout: "grid-2x2",
        items: [
          { icon: "shield", title: "AMC & Health", hint: "See active visits & renewals", tone: "emerald" },
          { icon: "file-text", title: "GST Invoices", hint: "Download serials & warranty", tone: "blue" },
          { icon: "wrench", title: "Support Tickets", hint: "Book quick 4h service visit", tone: "amber" },
          { icon: "indian-rupee", title: "Refer & Earn", hint: "Share link for ₹500 reward", tone: "indigo" },
        ],
      },
    ],
    actions: [
      {
        id: "cd-amc",
        label: "AMC Contracts",
        icon: "shield",
        whatItDoes: "Shows active preventive maintenance visits and expiry dates.",
        nextStep: "Tap to renew or schedule upcoming checkup.",
        tourTarget: "[data-tour='cust-amc-contracts']",
      },
      {
        id: "cd-inv",
        label: "Invoices & Warranty",
        icon: "file-text",
        whatItDoes: "Downloads GSTIN tax invoices with serial numbers.",
        nextStep: "Keep for brand warranty claims and accounting.",
        tourTarget: "[data-tour='cust-invoices']",
      },
      {
        id: "cd-tkt",
        label: "Raise Support Ticket",
        icon: "wrench",
        whatItDoes: "Reports offline cameras, night-vision blur, or app issues.",
        nextStep: "Dispatch assigns a nearby technician.",
        tourTarget: "[data-tour='cust-support-tickets']",
      },
    ],
  },

  // ─── 2. PROMOTER / PARTNER PORTAL ───────────────────────────────────────
  {
    pageId: "partner-leads",
    routePatterns: ["/partner/leads", "/partner/dashboard", "/partner/edm", "/partner/profile"],
    roles: ["promoter"],
    title: "Partner Leads & Referrals",
    subtitle: "Submit referrals, share posters, and track every deal live.",
    demoVideo: PARTNER_DEMO_VIDEO,
    slides: [
      {
        id: "prt-1",
        badge: "Quick Guide · 1 of 3",
        title: "Earn ₹500 / Slab Commission in 3 Steps",
        layout: "steps",
        items: [
          { icon: "plus-circle", title: "Submit Customer Lead", hint: "Enter name, mobile & property type — tracking starts instantly.", tone: "blue" },
          { icon: "message", title: "Share Link or EDM Poster", hint: "Send branded posters from EDM Posters tab on WhatsApp.", tone: "emerald" },
          { icon: "indian-rupee", title: "Track Payouts Automatically", hint: "Watch Quoted → Site Visit → Won → Paid status live.", tone: "indigo" },
        ],
      },
      {
        id: "prt-2",
        badge: "Quick Guide · 2 of 3",
        title: "Status Badges Explained",
        layout: "grid-2x2",
        items: [
          { icon: "file-text", title: "Quoted", hint: "Customer got price options", tone: "blue" },
          { icon: "map-pin", title: "Site Visit", hint: "Survey scheduled on site", tone: "indigo" },
          { icon: "check", title: "Won", hint: "Order confirmed & approved", tone: "emerald" },
          { icon: "percent", title: "5% TDS", hint: "Applied above ₹15k/yr (Sec 194H)", tone: "amber" },
        ],
      },
    ],
    actions: [
      {
        id: "prt-submit",
        label: "Submit New Lead",
        icon: "plus-circle",
        whatItDoes: "Registers a referral under your partner ID for automatic credit.",
        nextStep: "Sales & WhatsApp bot follow up and keep status synced here.",
        tourTarget: "[data-tour='partner-submit-lead']",
      },
      {
        id: "prt-list",
        label: "Live Lead Status",
        icon: "users",
        whatItDoes: "Shows every customer's live stage, quote value & booking status.",
        nextStep: "No need to call admin for routine status checks.",
        tourTarget: "[data-tour='partner-lead-list']",
      },
      {
        id: "prt-edm",
        label: "EDM Posters",
        icon: "file-text",
        whatItDoes: "Generates ready-to-share promotional posters with your code.",
        nextStep: "Share directly on WhatsApp Status or customer groups.",
      },
    ],
  },
  {
    pageId: "partner-commissions",
    routePatterns: ["/partner/commissions"],
    roles: ["promoter"],
    title: "Partner Earnings & TDS",
    subtitle: "Track ₹500 B2C rewards, B2B slabs, and statutory Sec. 194H TDS.",
    demoVideo: PARTNER_DEMO_VIDEO,
    slides: [
      {
        id: "pc-1",
        badge: "Quick Guide · 1 of 2",
        title: "Clear Payout & Tax Ledger",
        layout: "steps",
        items: [
          { icon: "indian-rupee", title: "Pending vs Paid Split", hint: "Approved payouts move to Paid after bank settlement.", tone: "emerald" },
          { icon: "percent", title: "Section 194H TDS", hint: "5% TDS above ₹15,000 with valid PAN; 20% penal rate without PAN.", tone: "amber" },
        ],
      },
    ],
    actions: [
      {
        id: "pc-summary",
        label: "Earnings Summary",
        icon: "indian-rupee",
        whatItDoes: "Breaks down total earned, pending payout, and paid balance.",
        nextStep: "Updates automatically when deals complete & settle.",
        tourTarget: "[data-tour='partner-commission-summary']",
      },
      {
        id: "pc-ledger",
        label: "Commission Ledger",
        icon: "file-text",
        whatItDoes: "Lists gross commission, TDS deduction & UTR transfer date per deal.",
        nextStep: "Verify your PAN in Profile to avoid 20% penal TDS.",
        warning: "Missing/invalid PAN triggers 20% Sec. 206AA TDS deduction.",
        tourTarget: "[data-tour='partner-payout-ledger']",
      },
    ],
  },

  // ─── 3. SALESPERSON PORTAL ──────────────────────────────────────────────
  {
    pageId: "salesperson-leads",
    routePatterns: ["/salesperson"],
    roles: ["salesperson"],
    title: "Salesperson Workspace",
    subtitle: "Claim leads, build walk-in quotes, handle price match & visits.",
    slides: [
      {
        id: "sls-1",
        badge: "Quick Guide · 1 of 3",
        title: "Close Deals Faster in 4 Steps",
        layout: "steps",
        items: [
          { icon: "users", title: "Claim & Call Lead", hint: "Dual-pointer sync keeps your list aligned with Admin CRM.", tone: "blue" },
          { icon: "file-text", title: "Send Baseline / Walk-In Quote", hint: "Use Walk-In Quote for on-spot site estimates with 18% GST.", tone: "indigo" },
          { icon: "tag", title: "Escalate Competitor Counter", hint: "Discounts beyond your margin ceiling auto-flag manager sign-off.", tone: "amber" },
        ],
      },
      {
        id: "sls-2",
        badge: "Quick Guide · 2 of 3",
        title: "Daily Shortcuts",
        layout: "grid-2x2",
        items: [
          { icon: "map-pin", title: "Daily Visits", hint: "IST-checked visit schedule", tone: "blue" },
          { icon: "message", title: "WhatsApp Inbox", hint: "Reply in customer's language", tone: "emerald" },
          { icon: "indian-rupee", title: "Commissions", hint: "Track won-deal payouts", tone: "indigo" },
          { icon: "alert", title: "Discount Guard", hint: "Protects net pocket margin", tone: "amber" },
        ],
      },
    ],
    actions: [
      {
        id: "sls-walkin",
        label: "Walk-In Quote",
        icon: "file-text",
        whatItDoes: "Generates a server-calculated 18% GST-paid quote during a visit.",
        nextStep: "Shares instant PDF link on the customer's WhatsApp.",
      },
      {
        id: "sls-escalate",
        label: "Escalate Price Match",
        icon: "alert",
        whatItDoes: "Sends a competitor quote exceeding your discount limit to manager.",
        nextStep: "Sales Manager approves or counters before quote unlocks.",
        warning: "Never promise an off-system discount before approval.",
      },
      {
        id: "sls-visits",
        label: "Daily Visits",
        icon: "map-pin",
        whatItDoes: "Shows today's IST-ordered follow-ups and site appointments.",
        nextStep: "Past dates are blocked to keep beat schedules clean.",
      },
      {
        id: "sls-wa",
        label: "WhatsApp Inbox",
        icon: "message",
        whatItDoes: "Opens omnichannel conversation timeline synced with web wizard.",
        nextStep: "Continue where the bot or customer left off.",
      },
    ],
  },

  // ─── 4. INSTALLER PORTAL ────────────────────────────────────────────────
  {
    pageId: "installer-job",
    routePatterns: ["/installer"],
    roles: ["installer"],
    title: "Field Installer Workflow",
    subtitle: "Scan serials, upload proof photos, and close safely via 4-digit OTP.",
    demoVideo: INSTALLER_DEMO_VIDEO,
    slides: [
      {
        id: "ins-1",
        badge: "Quick Guide · 1 of 3",
        title: "Complete Every Job Cleanly",
        layout: "steps",
        items: [
          { icon: "scan", title: "1. Scan Every Device", hint: "Capture serial & MAC barcode for warranty registration.", tone: "blue" },
          { icon: "camera", title: "2. Upload Proof Photos", hint: "Show camera angles, DVR/NVR rack, and power supply clearly.", tone: "indigo" },
          { icon: "key", title: "3. Verify & Enter Completion OTP", hint: "Show live mobile view first, then take customer's 4-digit PIN.", tone: "emerald" },
        ],
      },
      {
        id: "ins-2",
        badge: "Quick Guide · 2 of 3",
        title: "Field Safety & Zero Confusion",
        layout: "checklist",
        items: [
          { icon: "alert", title: "No Unauthorized Cash", hint: "Confirm payment mode inside the job card before leaving site.", tone: "crimson" },
          { icon: "map-pin", title: "Use Daily Route Plan", hint: "Ordered stops save travel time & fuel across Jaipur beats.", tone: "blue" },
          { icon: "indian-rupee", title: "Check Your Ledger", hint: "Completed jobs reflect payouts minus applicable Sec. 194C TDS.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "ins-scan",
        label: "Scan Barcode",
        icon: "scan",
        whatItDoes: "Captures hardware serial/MAC linked to the customer's warranty.",
        nextStep: "Required before job handover & completion OTP.",
        tourTarget: "[data-tour='job-device-scan']",
      },
      {
        id: "ins-photos",
        label: "Upload Installation Photos",
        icon: "camera",
        whatItDoes: "Stores mounting, rack & wiring proof for QC and warranty claims.",
        nextStep: "Include clear shots of outdoor seals and recorder box.",
        tourTarget: "[data-tour='job-installation-photos']",
      },
      {
        id: "ins-otp",
        label: "Request Signoff / OTP",
        icon: "key",
        whatItDoes: "Marks the job finished after customer enters/shares 4-digit PIN.",
        nextStep: "Unlocks warranty certificate and payout ledger entry.",
        warning: "Always demonstrate live phone view before requesting OTP.",
        tourTarget: "[data-tour='job-completion-pin']",
      },
    ],
  },

  // ─── 5. LOGISTICS / DELIVERY / SUBCONTRACTOR ────────────────────────────
  {
    pageId: "delivery-handover",
    routePatterns: ["/delivery", "/d/", "/admin/dispatch", "/admin/logistics"],
    roles: ["logistics", "operations"],
    title: "Dispatch & Delivery Handover",
    subtitle: "Tokenized magic links, zero-cash lockout, and OTP verification.",
    slides: [
      {
        id: "del-1",
        badge: "Quick Guide · 1 of 3",
        title: "Zero-Cash Safe Delivery Rules",
        layout: "steps",
        items: [
          { icon: "link", title: "Magic Link Pass (/d/[token])", hint: "No login needed for Porter/riders — expires automatically.", tone: "blue" },
          { icon: "alert", title: "Payment Lockout Check", hint: "90% milestone must be paid online before OTP unlocks.", tone: "crimson" },
          { icon: "key", title: "Handover OTP or Issue Report", hint: "Confirm 4-digit OTP on delivery, or log exact failure reason.", tone: "emerald" },
        ],
      },
      {
        id: "del-2",
        badge: "Quick Guide · 2 of 3",
        title: "If Customer Cannot Receive",
        layout: "grid-2x2",
        items: [
          { icon: "phone", title: "Unavailable", hint: "Log after 2 calls", tone: "amber" },
          { icon: "clock", title: "Premises Closed", hint: "Auto-alerts dispatch hub", tone: "slate" },
          { icon: "alert", title: "Refused Delivery", hint: "Do not collect cash", tone: "crimson" },
          { icon: "map-pin", title: "Wrong Address", hint: "Syncs to /track/[id]", tone: "blue" },
        ],
      },
    ],
    actions: [
      {
        id: "del-link",
        label: "Generate Magic Link (/d/[token])",
        icon: "link",
        whatItDoes: "Creates a single-use tokenized handover pass for third-party riders.",
        nextStep: "Share via WhatsApp with the assigned courier or rider.",
        warning: "External riders have zero authority to collect cash.",
      },
      {
        id: "del-otp",
        label: "Verify Handover OTP",
        icon: "key",
        whatItDoes: "Confirms material receipt directly from the customer.",
        nextStep: "Updates live tracking timeline and clears courier milestone.",
        warning: "Blocked until online 90% milestone payment is confirmed.",
      },
      {
        id: "del-fail",
        label: "Report Delivery Failure",
        icon: "alert",
        whatItDoes: "Logs standardized exception reason (closed, unavailable, refused).",
        nextStep: "Instantly alerts Dispatch Hub & updates customer tracking.",
      },
    ],
  },

  // ─── 6. ACCOUNTANT / EXTERNAL CA / DEAL FINANCE ─────────────────────────
  {
    pageId: "admin-finance",
    routePatterns: ["/admin/finance", "/admin/reports", "/admin/commission"],
    roles: ["accountant"],
    title: "Finance, GST & TDS Controls",
    subtitle: "Reverse-GST reconciliation, Sec. 194C/194H TDS & Sec. 34 Credit Notes.",
    slides: [
      {
        id: "fin-1",
        badge: "Quick Guide · 1 of 3",
        title: "GST & Refund Math Always Reconciles",
        layout: "steps",
        items: [
          { icon: "indian-rupee", title: "18% GST Inclusive Standard", hint: "Taxable Base = Gross ÷ 1.18 (9% CGST + 9% SGST = ₹0.00 drift).", tone: "emerald" },
          { icon: "file-text", title: "Section 34 Credit Notes", hint: "Every refund auto-generates a matched GST reversal note.", tone: "blue" },
          { icon: "percent", title: "TDS Withholding Rules", hint: "194C: 1% Ind / 2% Firm. 194H: 5% above ₹15k. No PAN = 20%.", tone: "amber" },
        ],
      },
      {
        id: "fin-2",
        badge: "Quick Guide · 2 of 3",
        title: "True Net Pocket Profit",
        layout: "checklist",
        items: [
          { icon: "database", title: "Actual Razorpay MDR", hint: "Pulled per online payment (₹0 for cash or direct UPI).", tone: "blue" },
          { icon: "shield", title: "CA Read-Only Mode", hint: "External CA accounts can export GSTR-1/3B & 26Q safely with 0 edits.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "fin-credit",
        label: "Issue Sec. 34 Credit Note",
        icon: "file-text",
        whatItDoes: "Reverses 18% GST invoice & posts CGST + SGST credit note.",
        nextStep: "Syncs to GSTR-1 Table 9B & Razorpay idempotent refund ledger.",
        warning: "Irreversible once posted to ledger.",
      },
      {
        id: "fin-tds",
        label: "TDS Schedule (194C / 194H)",
        icon: "percent",
        whatItDoes: "Applies statutory contractor (1%/2%) or promoter (5%) withholding.",
        nextStep: "Feeds directly into Form 26Q export for filing.",
        warning: "Missing PAN triggers 20% penal rate under Sec. 206AA.",
      },
      {
        id: "fin-gstr",
        label: "Export GSTR-1 / 3B",
        icon: "database",
        whatItDoes: "Downloads reconciled monthly/quarterly tax registers.",
        nextStep: "Share directly with statutory CA for portal filing.",
      },
    ],
  },
  {
    pageId: "admin-deal",
    routePatterns: ["/deal"],
    roles: ["accountant", "salesperson", "staff", "operations"],
    title: "Lead Deal & Refunds",
    subtitle: "Inspect profit waterfall, commissions, price match & refund controls.",
    slides: [
      {
        id: "dl-1",
        badge: "Quick Guide · 1 of 2",
        title: "Verify Margin Before Sending Revised Quote",
        layout: "steps",
        items: [
          { icon: "indian-rupee", title: "GST-Paid Selling Price", hint: "Check Taxable Base + 18% GST — never double-add tax.", tone: "blue" },
          { icon: "percent", title: "Services & Commissions", hint: "AMC reserves & referral payouts sit cleanly inside Services.", tone: "indigo" },
          { icon: "check", title: "Net Pocket Profit", hint: "Subtract cost, MDR & overheads to verify healthy floor margin.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "dl-price",
        label: "Selling Price & GST Breakup",
        icon: "indian-rupee",
        whatItDoes: "Shows gross payable price alongside reverse-calculated 18% GST.",
        nextStep: "Verify figures before approving discounts or sharing link.",
        tourTarget: "[data-tour='deal-price-breakup']",
      },
      {
        id: "dl-comm",
        label: "Services & Commissions",
        icon: "percent",
        whatItDoes: "Displays AMC, referral ₹500 payouts, and B2B slab deductions.",
        nextStep: "Manual discounts never create phantom referral commissions.",
        tourTarget: "[data-tour='deal-commission-bucket']",
      },
      {
        id: "dl-waterfall",
        label: "Profit Waterfall",
        icon: "database",
        whatItDoes: "Breaks gross revenue down to real net pocket profit after reserves.",
        nextStep: "Expand section to check hardware, MDR & travel payout impact.",
        tourTarget: "[data-tour='deal-profit-waterfall']",
      },
      {
        id: "dl-refund",
        label: "Issue Sec. 34 Credit Note / Refund",
        icon: "alert",
        whatItDoes: "Runs Stage 1 / 2 / 3 Razorpay refund with matching GST reversal.",
        nextStep: "Uses deterministic idempotency key to prevent double refunds.",
        warning: "Irreversible once posted to ledger.",
      },
      {
        id: "dl-send",
        label: "Send Revised Quote",
        icon: "message",
        whatItDoes: "Shares updated approval link directly with the customer.",
        nextStep: "Wait for customer confirmation before dispatching material.",
        tourTarget: "[data-tour='deal-send-customer']",
      },
    ],
  },

  // ─── 7. OPERATIONS / SURVEYS / BOOKINGS / SUPPORT ───────────────────────
  {
    pageId: "admin-operations",
    routePatterns: ["/operations", "/admin/operations", "/admin/surveys", "/admin/bookings", "/admin/support", "/admin/beat-plans"],
    roles: ["operations", "staff"],
    title: "Operations, Surveys & Support",
    subtitle: "IST-safe scheduling, beat plans, and priority ticket dispatch.",
    slides: [
      {
        id: "ops-1",
        badge: "Quick Guide · 1 of 2",
        title: "Keep Field Schedule Tight & Accurate",
        layout: "steps",
        items: [
          { icon: "clock", title: "Strict IST Calendar", hint: "Past dates and elapsed today-slots are blocked automatically.", tone: "blue" },
          { icon: "map-pin", title: "Assign by Beat / Zone", hint: "Group nearby pincodes so technicians cover more jobs/day.", tone: "emerald" },
          { icon: "wrench", title: "4-Hour Priority Tickets", hint: "Flag offline cameras or app issues straight to field ops.", tone: "amber" },
        ],
      },
    ],
    actions: [
      {
        id: "ops-survey",
        label: "Schedule Site Survey",
        icon: "clock",
        whatItDoes: "Books a technician survey strictly on future IST dates & slots.",
        nextStep: "Sends SMS/WhatsApp confirmation and updates beat plan.",
      },
      {
        id: "ops-dispatch",
        label: "Live Dispatch Map",
        icon: "map-pin",
        whatItDoes: "Tracks active jobs, routes & unassigned bookings across pincodes.",
        nextStep: "Click any pin to assign installer or send delivery link.",
      },
      {
        id: "ops-ticket",
        label: "Assign Support Ticket",
        icon: "wrench",
        whatItDoes: "Routes warranty or service requests to internal or 3rd-party tech.",
        nextStep: "Tech receives job card & logs proof photos + completion OTP.",
      },
    ],
  },

  // ─── 8. ADMIN / INVENTORY / VENDOR / STAFF FALLBACK ─────────────────────
  {
    pageId: "admin-vendor",
    routePatterns: ["/admin/vendor-import", "/admin/products", "/admin/inventory", "/admin/pricing"],
    roles: ["staff", "operations"],
    title: "Catalog, Inventory & Vendor Sync",
    subtitle: "Internal catalog sovereignty, Vendor PID truth & live price checks.",
    slides: [
      {
        id: "vnd-1",
        badge: "Quick Guide · 1 of 2",
        title: "Protect Catalog Pricing Accuracy",
        layout: "checklist",
        items: [
          { icon: "database", title: "Vendor PID Is Primary Key", hint: "Matching always uses vendor_product_id to avoid duplicate SKUs.", tone: "blue" },
          { icon: "refresh", title: "Manual Browser Live Sync", hint: "Cloud auto-sync is disabled so stale caches never overwrite prices.", tone: "amber" },
          { icon: "indian-rupee", title: "18% GST-Inclusive Rates", hint: "Every wholesale & retail rate entered follows GST-paid standard.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "vnd-live",
        label: "Check Live Price ↗",
        icon: "link",
        whatItDoes: "Opens the direct vendor product page with cache-busting timestamp.",
        nextStep: "Confirm real-time cost before approving a staging update.",
      },
      {
        id: "vnd-pref",
        label: "Save Drift Preferences",
        icon: "settings",
        whatItDoes: "Sets drift threshold % (1–100%) and blacklisted vendor PIDs.",
        nextStep: "Applies strictly during next live JSON import.",
      },
    ],
  },
  {
    pageId: "admin-dashboard",
    routePatterns: ["/admin"],
    roles: ["staff", "operations", "accountant", "salesperson", "logistics"],
    title: "TEAM CCTV Control Console",
    subtitle: "Quick shortcuts for leads, dispatch, catalog, finance & staff roles.",
    slides: [
      {
        id: "adm-1",
        badge: "Quick Guide · 1 of 3",
        title: "Move Through Admin Without Multi-Click Hunting",
        layout: "grid-2x2",
        items: [
          { icon: "users", title: "Leads & CRM", hint: "Assign, quote & price match", tone: "blue" },
          { icon: "truck", title: "Dispatch & Ops", hint: "Routes, OTP & magic links", tone: "indigo" },
          { icon: "indian-rupee", title: "Finance & CA", hint: "GST, TDS & Sec. 34 refunds", tone: "emerald" },
          { icon: "database", title: "Catalog & Sync", hint: "PID checks & stock levels", tone: "amber" },
        ],
      },
      {
        id: "adm-2",
        badge: "Quick Guide · 2 of 3",
        title: "Power-User Time Savers",
        layout: "steps",
        items: [
          { icon: "settings", title: "Ctrl + K Quick Search", hint: "Jump to any lead, SKU, hub, or invoice in 1 keystroke.", tone: "blue" },
          { icon: "alert", title: "Hover / Tap ⓘ Icons", hint: "See exact rule or warning before irreversible actions.", tone: "amber" },
          { icon: "check", title: "Synced Across Devices", hint: "Dismissing a guide saves to your account — phone & desktop.", tone: "emerald" },
        ],
      },
    ],
    actions: [
      {
        id: "adm-search",
        label: "Quick Search (Ctrl + K)",
        icon: "settings",
        whatItDoes: "Searches leads, quotes, SKUs, and hubs from anywhere in Admin.",
        nextStep: "Press Enter to open the matching record immediately.",
      },
      {
        id: "adm-bell",
        label: "Action Center Bell",
        icon: "alert",
        whatItDoes: "Groups pending cash approvals, dispatches, low stock & escalations.",
        nextStep: "Tap any row to jump straight to that pending queue.",
      },
      {
        id: "adm-refresh",
        label: "Sync Refresh",
        icon: "refresh",
        whatItDoes: "Reloads server data across active widgets without losing scroll.",
        nextStep: "Use after external Razorpay/WhatsApp updates.",
      },
      {
        id: "adm-lock",
        label: "Lock Screen (Ctrl + Shift + L)",
        icon: "shield",
        whatItDoes: "Locks your active staff session when stepping away from desk.",
        nextStep: "Re-authenticate to resume securely.",
      },
    ],
  },
];

export function resolvePageHelp(pathname: string, role?: HelpRole): PageHelpGuide {
  const path = (pathname || "/").toLowerCase();

  // Prioritize specific routes over the generic "/admin" fallback
  let bestMatch: PageHelpGuide | null = null;
  let bestScore = -1;

  for (const guide of PAGE_HELP_REGISTRY) {
    const isGenericFallback = guide.pageId === "admin-dashboard";
    for (const pattern of guide.routePatterns) {
      const p = pattern.toLowerCase();
      if (path.includes(p)) {
        const score = (isGenericFallback ? 0 : 100) + p.length;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = guide;
        }
      }
    }
  }

  if (bestMatch) return bestMatch;

  if (role) {
    const roleDefaultId = HELP_ROLE_META[role].defaultPageId;
    const byId = PAGE_HELP_REGISTRY.find((g) => g.pageId === roleDefaultId);
    if (byId) return byId;
  }

  return PAGE_HELP_REGISTRY.find((g) => g.pageId === "admin-dashboard") || PAGE_HELP_REGISTRY[0];
}

export function getHelpGuideById(pageId: string): PageHelpGuide | undefined {
  return PAGE_HELP_REGISTRY.find((g) => g.pageId === pageId);
}

export function getButtonHelp(pageId: string, actionId: string): ButtonHelpItem | undefined {
  const guide = getHelpGuideById(pageId);
  return guide?.actions.find((a) => a.id === actionId);
}

export function getGuidesForRole(role: HelpRole): PageHelpGuide[] {
  return PAGE_HELP_REGISTRY.filter((g) => g.roles.includes(role));
}

export function mapSessionRoleToHelpRole(rawRole?: string | null): HelpRole {
  const r = String(rawRole || "").toLowerCase();
  if (r === "customer") return "customer";
  if (r === "partner" || r === "promoter") return "promoter";
  if (r.includes("sales")) return "salesperson";
  if (r === "installer" || r === "technician") return "installer";
  if (r.includes("dispatch") || r.includes("logistic") || r.includes("delivery") || r.includes("rider")) {
    return "logistics";
  }
  if (r.includes("account") || r === "external_ca" || r.includes("finance") || r.includes("auditor")) {
    return "accountant";
  }
  if (r.includes("operat") || r.includes("support") || r.includes("survey")) {
    return "operations";
  }
  return "staff";
}
