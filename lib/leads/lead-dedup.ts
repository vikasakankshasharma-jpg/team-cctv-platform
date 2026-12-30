import crypto from "node:crypto";

export const EXACT_DUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes — absorbs accidental double-clicks only

const PROTECTED_ORDER_STATUSES = new Set([
  "converted",
  "paid",
  "completed",
  "installed",
  "won",
]);

export function toMobile10(raw: unknown): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length > 10) {
    const tail = digits.slice(-10);
    if (/^[6-9]/.test(tail)) return tail;
  }
  return "";
}

export function toCanonicalPhone12(raw: unknown): string {
  const m10 = toMobile10(raw);
  return m10 ? `91${m10}` : "";
}

export function normalizeTechForFingerprint(raw: unknown): string {
  const up = String(raw || "HD").trim().toUpperCase();
  if (["WIRELESS", "WIFI", "WI-FI", "4G", "SOLAR", "4G_SOLAR"].includes(up)) return "WIRELESS";
  if (up === "IP") return "IP";
  if (up === "HYBRID") return "HYBRID";
  return "HD";
}

export function buildLeadIntentFingerprint(input: {
  mobile?: unknown;
  pincode?: unknown;
  camera_count?: unknown;
  technology?: unknown;
  recording_days?: unknown;
  cabling_done?: unknown;
  cable_meters?: unknown;
  property_type?: unknown;
  site_label?: unknown;
}): string {
  const phone12 = toCanonicalPhone12(input.mobile);
  const pin = String(input.pincode || "").replace(/\D/g, "").slice(0, 6);
  const cams = Math.max(0, Number(input.camera_count || 0) || 0);
  const tech = normalizeTechForFingerprint(input.technology);
  const rec =
    input.recording_days !== undefined && input.recording_days !== null && input.recording_days !== ""
      ? Number(input.recording_days)
      : 7;
  const recSafe = Number.isFinite(rec) && rec >= 0 ? Math.round(rec) : 7;
  const cab = input.cabling_done ? "1" : "0";
  const rawMeters = Number(input.cable_meters ?? 0);
  const metersSafe = !input.cabling_done && Number.isFinite(rawMeters) && rawMeters > 0 ? Math.round(rawMeters) : 0;
  const prop = String(input.property_type || "home").trim().toLowerCase();
  const label = String(input.site_label || "").trim().toLowerCase();

  const rawKey = `${phone12}|${pin}|${cams}|${tech}|${recSafe}|${cab}|${metersSafe}|${prop}|${label}`;
  return crypto.createHash("sha256").update(rawKey).digest("hex").slice(0, 24);
}

export function isProtectedPaidLead(lead: Record<string, any> | null | undefined): boolean {
  if (!lead) return false;
  const status = String(lead.status || lead.leadStatus || "").trim().toLowerCase();
  if (PROTECTED_ORDER_STATUSES.has(status)) return true;
  const paid = Number(lead.amount_paid ?? lead.paid_amount ?? 0);
  const total = Number(lead.total_payable ?? 0);
  if (total > 0 && paid >= total) return true;
  if (paid > 0 && Boolean(lead.isPaid)) return true;
  return false;
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof (val as any)?.toDate === "function") return (val as any).toDate().getTime();
  if (typeof (val as any)?._seconds === "number") return (val as any)._seconds * 1000;
  const t = new Date(String(val)).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function isActiveUnmergedLead(lead: Record<string, any>): boolean {
  if (!lead) return false;
  if (lead.is_deleted === true) return false;
  if (lead.merged_into) return false;
  if (String(lead.status || "").toLowerCase() === "merged") return false;
  return true;
}

/**
 * Finds an accidental duplicate (explicit idempotency_key OR exact same intent fingerprint
 * within EXACT_DUP_WINDOW_MS). NEVER matches when customer changes any hardware spec or pincode.
 */
export function findExactDuplicateLead<T extends { id: string } & Record<string, any>>(
  candidates: T[],
  params: {
    idempotencyKey?: string | null;
    fingerprint: string;
    nowMs?: number;
    windowMs?: number;
  }
): T | null {
  const nowMs = params.nowMs ?? Date.now();
  const windowMs = params.windowMs ?? EXACT_DUP_WINDOW_MS;
  const active = candidates.filter(isActiveUnmergedLead);

  if (params.idempotencyKey) {
    const keyMatch = active.find((c) => c.idempotency_key === params.idempotencyKey);
    if (keyMatch) return keyMatch;
  }

  let best: T | null = null;
  let bestTs = 0;
  for (const c of active) {
    if (!c.submission_fingerprint || c.submission_fingerprint !== params.fingerprint) continue;
    const ts = Math.max(toMs(c.updated_at), toMs(c.created_at));
    if (ts > 0 && nowMs - ts <= windowMs && ts >= bestTs) {
      best = c;
      bestTs = ts;
    }
  }
  return best;
}

export function countPriorCustomerLeads(
  candidates: Array<{ id: string } & Record<string, any>>,
  excludeLeadId?: string
): number {
  return candidates.filter((c) => {
    if (!isActiveUnmergedLead(c)) return false;
    if (excludeLeadId && c.id === excludeLeadId) return false;
    if (String(c.status || "").toLowerCase() === "partial") return false;
    return true;
  }).length;
}

export function isConfiguredInternalTestPhone(
  rawPhone: unknown,
  extraPhones?: unknown
): boolean {
  const m10 = toMobile10(rawPhone);
  if (!m10) return false;
  if (
    m10 === "9999999999" ||
    m10.startsWith("999999999") ||
    m10 === "7777777777" ||
    m10 === "0000000000" ||
    m10 === "1234567890"
  ) {
    return true;
  }
  if (Array.isArray(extraPhones)) {
    return extraPhones.some((p) => toMobile10(p) === m10);
  }
  if (typeof extraPhones === "string" && extraPhones.trim()) {
    return extraPhones
      .split(/[\s,;]+/)
      .some((p) => toMobile10(p) === m10);
  }
  return false;
}

/**
 * Fetches all non-deleted leads matching a phone number across legacy (`mobile_number`, `phone`)
 * and canonical (`canonical_phone`) schemas without requiring composite indexes.
 */
export async function queryLeadsByPhone(
  adminDb: FirebaseFirestore.Firestore,
  rawPhone: unknown
): Promise<Array<{ id: string } & Record<string, any>>> {
  const m10 = toMobile10(rawPhone);
  const p12 = toCanonicalPhone12(rawPhone);
  if (!m10 || !p12) return [];

  const [byCanonical, byMobile10, byMobile12, byLegacyPhone] = await Promise.all([
    adminDb.collection("leads").where("canonical_phone", "==", p12).limit(25).get().catch(() => null),
    adminDb.collection("leads").where("mobile_number", "==", m10).limit(25).get().catch(() => null),
    adminDb.collection("leads").where("mobile_number", "==", p12).limit(25).get().catch(() => null),
    adminDb.collection("leads").where("phone", "==", m10).limit(25).get().catch(() => null),
  ]);

  const map = new Map<string, { id: string } & Record<string, any>>();
  for (const snap of [byCanonical, byMobile10, byMobile12, byLegacyPhone]) {
    snap?.docs.forEach((d) => {
      if (!map.has(d.id)) {
        map.set(d.id, { id: d.id, ...(d.data() as Record<string, any>) });
      }
    });
  }
  return [...map.values()].filter(isActiveUnmergedLead);
}
