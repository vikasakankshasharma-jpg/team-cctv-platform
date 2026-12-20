/**
 * @file lib/omnichannel/step-map.ts
 * @description Pure, client- & server-safe 1:1 mapping between Website Wizard steps
 * and WhatsApp 11-Language Bot states, plus channel path classification and
 * strict exact-vs-fuzzy phone identity rules.
 */

export type JourneyChannel = "web" | "whatsapp";

export type ChannelPath =
  | "web"
  | "whatsapp"
  | "web_to_wa"
  | "wa_to_web"
  | "both";

export type CanonicalJourneyStage =
  | "entry_lang"
  | "setup_type"
  | "camera_counts"
  | "storage_backup"
  | "site_conditions"
  | "internet_app"
  | "pincode_contact"
  | "quote_catalog"
  | "quote_review"
  | "survey_booking"
  | "completed";

export interface StepMapping {
  stage: CanonicalJourneyStage;
  webStep: number;
  webPath: "wizard" | "catalog" | "review";
  waState: string;
  label: string;
  shortLabel: string;
}

/**
 * Authoritative 1:1 mapping table between Web Wizard (0..6 + catalog/review)
 * and WhatsApp Bot state machine states.
 */
export const OMNICHANNEL_STEP_MAP: readonly StepMapping[] = [
  {
    stage: "entry_lang",
    webStep: 0,
    webPath: "wizard",
    waState: "GREETING",
    label: "Language & Welcome",
    shortLabel: "Welcome",
  },
  {
    stage: "setup_type",
    webStep: 1,
    webPath: "wizard",
    waState: "ASK_FAST_SETUP_TYPE",
    label: "Step 1 · Installation Type",
    shortLabel: "Setup Type",
  },
  {
    stage: "camera_counts",
    webStep: 2,
    webPath: "wizard",
    waState: "ASK_CAMERA_OUTDOOR",
    label: "Step 2 · Camera Quantities",
    shortLabel: "Cameras",
  },
  {
    stage: "storage_backup",
    webStep: 3,
    webPath: "wizard",
    waState: "ASK_STORAGE_DAYS",
    label: "Step 3 · Storage Backup",
    shortLabel: "Storage",
  },
  {
    stage: "site_conditions",
    webStep: 4,
    webPath: "wizard",
    waState: "ASK_PROP",
    label: "Step 4 · Site Conditions",
    shortLabel: "Site Setup",
  },
  {
    stage: "internet_app",
    webStep: 5,
    webPath: "wizard",
    waState: "ASK_NAME",
    label: "Step 5 · Mobile App & Internet",
    shortLabel: "App & Net",
  },
  {
    stage: "pincode_contact",
    webStep: 6,
    webPath: "wizard",
    waState: "ASK_PINCODE",
    label: "Step 6 · Pincode & Unlock Quote",
    shortLabel: "Pincode",
  },
  {
    stage: "quote_catalog",
    webStep: 6,
    webPath: "catalog",
    waState: "SHOW_PRICE_RANGES",
    label: "Brand & Resolution Catalog",
    shortLabel: "Catalog",
  },
  {
    stage: "quote_review",
    webStep: 6,
    webPath: "review",
    waState: "QUOTE_FROZEN",
    label: "Saved Quote PDF & Review",
    shortLabel: "Quote PDF",
  },
  {
    stage: "survey_booking",
    webStep: 6,
    webPath: "review",
    waState: "BOOKING_SLOT",
    label: "Site Survey / Booking Slot",
    shortLabel: "Booking",
  },
  {
    stage: "completed",
    webStep: 6,
    webPath: "review",
    waState: "COMPLETED",
    label: "Booked (₹500 Token)",
    shortLabel: "Booked",
  },
] as const;

export function webStepToMapping(
  step: number,
  webPath: "wizard" | "catalog" | "review" = "wizard"
): StepMapping {
  if (webPath === "catalog") {
    return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "quote_catalog")!;
  }
  if (webPath === "review") {
    return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "quote_review")!;
  }
  const clamped = Math.max(0, Math.min(6, Math.round(step)));
  return (
    OMNICHANNEL_STEP_MAP.find((m) => m.webPath === "wizard" && m.webStep === clamped) ||
    OMNICHANNEL_STEP_MAP[0]
  );
}

export function waStateToMapping(rawState: string | null | undefined): StepMapping {
  const s = String(rawState || "IDLE").toUpperCase();
  switch (s) {
    case "IDLE":
    case "GREETING":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "entry_lang")!;
    case "ASK_FAST_SETUP_TYPE":
    case "ASK_INSTALL_TYPE":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "setup_type")!;
    case "ASK_FAST_TOTAL_CAMS":
    case "ASK_CAMERA_OUTDOOR":
    case "ASK_CAMERA_INDOOR":
    case "ASK_CAMERA_WIRELESS":
    case "ASK_CAMERA_EDIT_CHOICE":
    case "CONFIRM_CAMERAS":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "camera_counts")!;
    case "ASK_STORAGE_DAYS":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "storage_backup")!;
    case "ASK_PROP":
    case "ASK_SITE_CONDITIONS":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "site_conditions")!;
    case "ASK_NAME":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "internet_app")!;
    case "ASK_FAST_PINCODE":
    case "ASK_PINCODE":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "pincode_contact")!;
    case "SHOW_FAST_BALLPARK":
    case "SHOW_PRICE_RANGES":
    case "SHOW_BRAND_VARIATIONS":
    case "GENERATING":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "quote_catalog")!;
    case "QUOTE_FROZEN":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "quote_review")!;
    case "BOOKING_SLOT":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "survey_booking")!;
    case "COMPLETED":
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "completed")!;
    default:
      return OMNICHANNEL_STEP_MAP.find((m) => m.stage === "setup_type")!;
  }
}

export function getFriendlyBotStateLabel(rawState: string | null | undefined): string {
  const s = String(rawState || "IDLE").toUpperCase();
  if (s === "PAUSED_FOR_AGENT") return "Human Takeover";
  if (s === "ASK_FAST_PINCODE" || s === "ASK_PINCODE") return "PIN Pending";
  if (s === "ASK_FAST_SETUP_TYPE") return "Setup Step";
  if (s === "ASK_FAST_TOTAL_CAMS") return "Camera Count";
  if (s === "SHOW_FAST_BALLPARK") return "Ballpark Shown";
  return waStateToMapping(s).shortLabel;
}

export function formatFriendlyLeadStatus(status: string | null | undefined, isPaid?: boolean): string {
  if (isPaid) return "Won / Paid";
  const s = String(status || "NEW").toUpperCase();
  switch (s) {
    case "WHATSAPP_IN_PROGRESS":
      return "WA In Progress";
    case "PARTIAL":
      return "Partial Quote";
    case "QUOTED":
    case "GENERATED":
      return "Quoted";
    case "QUOTATION_SENT":
      return "Quote Sent";
    case "SITE_VISIT":
      return "Site Survey";
    case "NEGOTIATION":
      return "Negotiation";
    case "CONTACTED":
      return "Contacted";
    case "FOLLOW_UP":
      return "Follow-up";
    case "WON":
    case "PAID":
    case "BOOKED":
      return "Won / Paid";
    case "LOST":
      return "Lost";
    case "ARCHIVED":
      return "Archived";
    default:
      return "New";
  }
}

/**
 * Determines exact omnichannel path badge without overwriting origin channel.
 */
export function computeChannelPath(params: {
  originChannel?: string | null;
  hasWeb?: boolean;
  hasWhatsApp?: boolean;
  waUnread?: number;
  twoWayCount?: number;
}): ChannelPath {
  const origin = String(params.originChannel || "").toLowerCase();
  const hasWeb = Boolean(params.hasWeb || origin === "web" || origin === "wizard" || origin === "pro_builder");
  const hasWa = Boolean(params.hasWhatsApp || origin.includes("whatsapp") || origin === "wa");

  if (hasWeb && hasWa) {
    if ((params.twoWayCount || 0) >= 2 || (params.waUnread || 0) > 0) {
      return "both";
    }
    return origin.includes("whatsapp") || origin === "wa" ? "wa_to_web" : "web_to_wa";
  }
  if (hasWa) return "whatsapp";
  return "web";
}

export function getChannelPathMeta(path: ChannelPath): {
  label: string;
  shortLabel: string;
  className: string;
} {
  switch (path) {
    case "both":
      return {
        label: "Web ↔ WA",
        shortLabel: "Web ↔ WA",
        className:
          "bg-blue-50 text-[#0057D9] border-[#0057D9]/30 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-700/60",
      };
    case "web_to_wa":
      return {
        label: "Web → WA",
        shortLabel: "Web → WA",
        className:
          "bg-sky-50 text-[#0057D9] border-emerald-300/70 dark:bg-sky-950/40 dark:text-sky-300 dark:border-emerald-700/60",
      };
    case "wa_to_web":
      return {
        label: "WA → Web",
        shortLabel: "WA → Web",
        className:
          "bg-emerald-50 text-[#0F7B4D] border-blue-300/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-blue-700/60",
      };
    case "whatsapp":
      return {
        label: "WhatsApp",
        shortLabel: "WA",
        className:
          "bg-emerald-50 text-[#0F7B4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
      };
    default:
      return {
        label: "Web",
        shortLabel: "Web",
        className:
          "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700",
      };
  }
}

/**
 * Counts how many core CCTV requirement fields are populated for % preserved telemetry.
 */
export function computePreservedFieldsRatio(snapshot: Record<string, any> | null | undefined): {
  filled: number;
  total: number;
  percent: number;
} {
  const s = snapshot || {};
  const checks = [
    Boolean(s.property_type || s.q_property_type),
    Boolean(
      Number(s.camera_count || 0) > 0 ||
        Number(s.outdoor_camera_count || 0) > 0 ||
        Number(s.indoor_camera_count || 0) > 0 ||
        Number(s.wifi_camera_count || 0) > 0
    ),
    Boolean(s.technology_preference || s.technology || s.technology_choice || s.install_type),
    Boolean(Number(s.recording_days || s.storage_days || 0) > 0),
    Boolean(String(s.customer_pincode || s.lead_pincode || s.pincode || "").replace(/\D/g, "").length === 6),
    Boolean(s.customer_name && s.customer_name !== "WhatsApp Customer"),
  ];
  const filled = checks.filter(Boolean).length;
  const total = checks.length;
  return {
    filled,
    total,
    percent: Math.round((filled / total) * 100),
  };
}

/**
 * Strict Indian mobile normalizer safe for client & server (no Firebase import).
 */
export function normalizeIndianPhoneClient(raw: string | null | undefined): string {
  let digits = String(raw || "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length > 10) return `91${digits.slice(-10)}`;
  return "";
}

/**
 * Checks whether two names look like the same person (used strictly for MANUAL review flags,
 * never for automatic database merging).
 */
export function namesLikelyMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = String(a || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const nb = String(b || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!na || !nb || na.length < 4 || nb.length < 4) return false;
  if (na === nb) return true;
  if (na.includes("whatsapp") || nb.includes("whatsapp") || na.includes("customer") || nb.includes("customer")) {
    return false;
  }
  const minPrefix = Math.min(5, Math.min(na.length, nb.length));
  if (na.slice(0, minPrefix) === nb.slice(0, minPrefix)) return true;
  return na.includes(nb) || nb.includes(na);
}

/**
 * Single clean urgency classifier — guarantees AT MOST ONE urgency badge per lead row.
 */
export function resolveSingleUrgency(
  timeline: string | null | undefined,
  priority: string | null | undefined
): { label: string; tone: "crimson" | "amber" | "blue" | "neutral" } | null {
  const tl = String(timeline || "").toLowerCase();
  const pr = String(priority || "").toUpperCase();
  if (tl === "asap" || tl.includes("immediately") || tl.includes("1-2") || pr === "HOT") {
    return { label: "ASAP (1-2 Days)", tone: "crimson" };
  }
  if (tl === "week" || tl.includes("week")) {
    return { label: "Within a Week", tone: "amber" };
  }
  if (tl === "month" || tl.includes("month")) {
    return { label: "This Month", tone: "blue" };
  }
  if (tl === "research" || tl.includes("plan")) {
    return { label: "Planning", tone: "neutral" };
  }
  return null;
}

export function formatResumeLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms < 0) return "Pending";
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `0m ${String(totalSec).padStart(2, "0")}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m < 60) return `${m}m ${String(s).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return `${h}h ${rm}m`;
}
