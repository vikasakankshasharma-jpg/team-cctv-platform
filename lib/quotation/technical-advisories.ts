/**
 * @file lib/quotation/technical-advisories.ts
 * @description Pure deterministic Technical Advisories & Customer Consent engine.
 * Zero Firebase / framework imports — shared across Quote Review UI, PDF exports,
 * Billing Consent persistence, and unit tests.
 *
 * Key Domain Rule (Recorder vs Standalone App):
 * - Wired DVR/NVR setups use the RECORDER's mobile/desktop app regardless of camera brands.
 *   Mixing camera brands on a wired DVR/NVR does NOT require multiple apps.
 * - Standalone Wi-Fi / 4G / Solar cameras WITHOUT a recorder connect directly to each
 *   brand's own app — so mixing camera brands on a standalone Wireless quote requires
 *   multiple separate apps and triggers a clear customer disclosure.
 */

export type AdvisorySeverity = "critical" | "warning" | "info";

export type AdvisoryId =
  | "out_of_coverage_waitlist"
  | "wifi_high_density_outdoor"
  | "mixed_brand_standalone_apps"
  | "storage_days_shortfall"
  | "wireless_power_points_required"
  | "existing_cabling_condition";

export interface TechnicalAdvisory {
  id: AdvisoryId;
  severity: AdvisorySeverity;
  title: string;
  description: string;
  recommendation: string;
  requires_consent: boolean;
}

export interface AdvisoryLineItem {
  id?: string;
  product_id?: string;
  name?: string;
  display_name?: string;
  brand?: string;
  category?: string;
  quantity?: number;
  qty?: number;
  approx_days?: number;
}

export interface TechnicalAdvisoryInput {
  items: AdvisoryLineItem[];
  technologyPreference?: string | null;
  broadbandStatus?: string | null;
  requestedRecordingDays?: number | null;
  deliveredStorageDays?: number | null;
  powerWiringOption?: string | null;
  cablingDone?: boolean;
  serviceStatus?: string | null;
  cityLabel?: string | null;
  pincode?: string | null;
}

function normalizeBrand(raw?: string | null): string {
  const cleaned = String(raw || "").trim().toUpperCase();
  if (!cleaned || cleaned === "BUDGET" || cleaned === "BUDGET BRAND" || cleaned === "TEAM CCTV") {
    return "";
  }
  return cleaned.replace(/[^A-Z0-9]+/g, " ").trim();
}

function isCameraItem(item: AdvisoryLineItem): boolean {
  const cat = String(item.category || "").toLowerCase();
  const id = String(item.product_id || item.id || "").toUpperCase();
  const name = String(item.display_name || item.name || "").toLowerCase();
  if (cat === "camera") return true;
  if (id.startsWith("CAM-")) return true;
  if (cat === "service" || cat === "storage" || cat === "cable" || cat === "accessory" || cat === "recorder") {
    return false;
  }
  return /\bcamera\b/.test(name) && !/\b(mount|mounting|termination|installation|box|card|hdd|dvr|nvr)\b/.test(name);
}

function isWirelessCameraItem(item: AdvisoryLineItem, overallTechUpper: string): boolean {
  const id = String(item.product_id || item.id || "").toUpperCase();
  const name = String(item.display_name || item.name || "").toLowerCase();
  return (
    overallTechUpper === "WIRELESS" ||
    overallTechUpper === "WIFI" ||
    overallTechUpper === "4G" ||
    id.includes("WIFI") ||
    id.includes("4G") ||
    /\b(wi-?fi|wireless|4g|solar)\b/.test(name)
  );
}

function isRecorderItem(item: AdvisoryLineItem): boolean {
  const cat = String(item.category || "").toLowerCase();
  const id = String(item.product_id || item.id || "").toUpperCase();
  const name = String(item.display_name || item.name || "").toLowerCase();
  return (
    cat === "recorder" ||
    cat === "dvr" ||
    cat === "nvr" ||
    id.startsWith("DVR-") ||
    id.startsWith("NVR-") ||
    /\b(dvr|nvr|xvr)\b/.test(name)
  );
}

function isOutdoorCameraItem(item: AdvisoryLineItem): boolean {
  const name = String(item.display_name || item.name || "").toLowerCase();
  return /\b(outdoor|bullet|weatherproof|ip66|ip67|ptz|solar)\b/.test(name);
}

function parseDeliveredDaysFromItems(items: AdvisoryLineItem[], explicitDays?: number | null): number | null {
  if (typeof explicitDays === "number" && Number.isFinite(explicitDays) && explicitDays > 0) {
    return Math.round(explicitDays);
  }
  let maxDays: number | null = null;
  for (const item of items) {
    if (typeof item.approx_days === "number" && Number.isFinite(item.approx_days) && item.approx_days > 0) {
      maxDays = maxDays === null ? Math.round(item.approx_days) : Math.max(maxDays, Math.round(item.approx_days));
      continue;
    }
    const label = String(item.display_name || item.name || "");
    const m = label.match(/~?\s*(\d{1,3})\s*days?\s*backup/i);
    if (m) {
      const parsed = Number(m[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        maxDays = maxDays === null ? parsed : Math.max(maxDays, parsed);
      }
    }
  }
  return maxDays;
}

/**
 * Generates concise, actionable, severity-ranked technical advisories for a quotation.
 * Advisories with severity "critical" or "warning" require explicit customer consent
 * before booking/payment checkout.
 */
export function buildTechnicalAdvisories(input: TechnicalAdvisoryInput): TechnicalAdvisory[] {
  const items = Array.isArray(input.items) ? input.items : [];
  const overallTech = String(input.technologyPreference || "").toUpperCase();
  const advisories: TechnicalAdvisory[] = [];

  const cameraItems = items.filter(isCameraItem);
  const hasRecorder = items.some(isRecorderItem);
  const wifiCamItems = cameraItems.filter((c) => isWirelessCameraItem(c, overallTech));
  const wiredCamCount = Math.max(
    0,
    cameraItems.reduce((s, c) => s + Number(c.qty ?? c.quantity ?? 1), 0) -
      wifiCamItems.reduce((s, c) => s + Number(c.qty ?? c.quantity ?? 1), 0)
  );
  const wifiCamCount = wifiCamItems.reduce((s, c) => s + Number(c.qty ?? c.quantity ?? 1), 0);
  const outdoorWifiCount = wifiCamItems
    .filter(isOutdoorCameraItem)
    .reduce((s, c) => s + Number(c.qty ?? c.quantity ?? 1), 0);

  // 1. Out-of-Coverage / Waitlist
  if (String(input.serviceStatus || "").toLowerCase() === "waitlist") {
    const loc = [input.cityLabel, input.pincode].filter(Boolean).join(" - ") || "your PINCODE";
    advisories.push({
      id: "out_of_coverage_waitlist",
      severity: "critical",
      title: `Waitlist / Remote Location (${loc})`,
      description:
        "We do not currently have an active in-house team stationed at this location. Do not expect a ₹500 local site visit or 24-hour on-site dispatch until our backend confirms a local alliance partner.",
      recommendation:
        "Best options: (a) Hardware-only insured courier delivery for local/DIY setup, or (b) Wait for our backend team to confirm a local partner visit & installation rate on actuals.",
      requires_consent: true,
    });
  }

  // 2. High-density / outdoor Wi-Fi on home router or extender
  const broadband = String(input.broadbandStatus || "").toLowerCase();
  const usingExtender = broadband.includes("extender");
  if (wifiCamCount >= 4 || outdoorWifiCount >= 3) {
    advisories.push({
      id: "wifi_high_density_outdoor",
      severity: usingExtender || wifiCamCount >= 6 ? "critical" : "warning",
      title: `${wifiCamCount} Wi-Fi Cameras (${outdoorWifiCount} Outdoor)${usingExtender ? " on Wi-Fi Extender" : ""}`,
      description:
        "Running many wireless cameras — especially outdoors through walls or a Wi-Fi extender — commonly causes live-view lag, missed motion alerts, and occasional disconnects.",
      recommendation:
        "For rock-solid 24×7 reliability, consider a Wired IP PoE NVR system (1 cable per camera) or a dedicated Mesh Wi-Fi network rated for multi-camera outdoor coverage.",
      requires_consent: true,
    });
  }

  // 3. Mixed camera brands ONLY on standalone recorder-less Wireless/4G setups
  //    (Wired DVR/NVR setups use the recorder's single app regardless of camera brand!)
  if (!hasRecorder && wifiCamCount > 0) {
    const wifiBrands = new Set<string>();
    for (const cam of wifiCamItems) {
      const b = normalizeBrand(cam.brand);
      if (b) wifiBrands.add(b);
    }
    if (wifiBrands.size >= 2) {
      const list = Array.from(wifiBrands).join(" + ");
      advisories.push({
        id: "mixed_brand_standalone_apps",
        severity: "warning",
        title: `Multiple Mobile Apps Required (${list})`,
        description:
          "Because these standalone Wi-Fi/4G cameras do not use a central DVR/NVR recorder, each brand connects to its own mobile/desktop app. You will need to switch between separate apps to view all cameras.",
        recommendation:
          "Select a single brand for all standalone Wi-Fi cameras to view everything inside 1 app (or switch to a DVR/NVR setup where one recorder app manages mixed camera brands).",
        requires_consent: true,
      });
    }
  }

  // 4. Storage backup days shortfall vs requested duration
  const reqDays = Number(input.requestedRecordingDays || 0);
  const deliveredDays = parseDeliveredDaysFromItems(items, input.deliveredStorageDays);
  if (reqDays > 0 && deliveredDays !== null && deliveredDays < Math.floor(reqDays * 0.75)) {
    advisories.push({
      id: "storage_days_shortfall",
      severity: "warning",
      title: `Storage Backup ~${deliveredDays} Days vs ${reqDays} Days Requested`,
      description: `The quoted storage delivers roughly ~${deliveredDays} days of retention (estimated), which is shorter than your requested ${reqDays} days. Actual backup varies with motion activity and bitrate.`,
      recommendation:
        "Upgrade to higher-capacity Endurance MicroSD cards (e.g. 256GB) or choose a central DVR/NVR with a surveillance HDD if you strictly need longer retention.",
      requires_consent: true,
    });
  }

  // 5. Standalone Wi-Fi power sockets / adapter points
  const hasPowerWireItem = items.some((i) => {
    const id = String(i.product_id || i.id || "").toUpperCase();
    const nm = String(i.display_name || i.name || "").toLowerCase();
    return id.includes("CAB-ELEC-2CORE") || nm.includes("2-core") || nm.includes("power cable");
  });
  if (wifiCamCount > 0 && !hasPowerWireItem) {
    advisories.push({
      id: "wireless_power_points_required",
      severity: "info",
      title: `230V Power Sockets Needed for ${wifiCamCount} Wi-Fi Camera(s)`,
      description:
        "No video cabling is required, but each Wi-Fi camera still needs a nearby 230V electrical socket (plus weatherproof adapter boxes for outdoor spots). Electrical socket/conduit work is not priced in this quote.",
      recommendation:
        input.powerWiringOption === "site_survey"
          ? "Confirm socket availability during your WhatsApp video walkthrough / site check so there are no surprise electrical costs."
          : "Keep working power points ready near each mounting spot prior to installation.",
      requires_consent: false,
    });
  }

  // 6. Existing cabling health disclaimer (wired setups only)
  if (wiredCamCount > 0 && input.cablingDone) {
    advisories.push({
      id: "existing_cabling_condition",
      severity: "info",
      title: "Existing Cabling Health Verified on Site",
      description:
        "Fitting-only pricing assumes existing cables are healthy and carry clean signal/power. Damaged cables, moisture, or extra conduits found on site require customer approval before replacement.",
      recommendation: "Keep existing cable ends accessible for quick continuity testing on visit day.",
      requires_consent: false,
    });
  }

  // Order: critical -> warning -> info
  const rank: Record<AdvisorySeverity, number> = { critical: 0, warning: 1, info: 2 };
  return advisories.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function hasConsentRequiredAdvisories(advisories?: TechnicalAdvisory[] | null): boolean {
  return Boolean(Array.isArray(advisories) && advisories.some((a) => a.requires_consent));
}
