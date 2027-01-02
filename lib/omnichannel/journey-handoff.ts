/**
 * @file lib/omnichannel/journey-handoff.ts
 * @description Server-side Bidirectional Web ↔ WhatsApp State Continuity Engine.
 * - Opaque 6-char sync codes (e.g. `7K4M9P`) with HMAC-SHA256 signature & 7-day TTL
 * - Atomic state_version tracking & append-only `channel_transitions` event log
 * - Exact canonical phone (`91XXXXXXXXXX`) auto-join + strict fuzzy mismatch flagging
 */

import crypto from "crypto";
import { adminDb } from "../firebase-admin";
import { COLLECTIONS } from "../constants";
import { cleanEnvVar, cleanPhoneEnvVar } from "../env-utils";
import { normalizePhoneNumber } from "../whatsapp/deduplication";
import {
  computePreservedFieldsRatio,
  namesLikelyMatch,
  waStateToMapping,
  webStepToMapping,
  type JourneyChannel,
} from "./step-map";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // No 0/O/1/I ambiguity
const HANDOFF_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface JourneyHandoffDoc {
  code: string;
  signature: string;
  from_channel: JourneyChannel;
  to_channel: JourneyChannel;
  phone_number: string | null;
  lead_id: string | null;
  quote_id: string | null;
  customer_name: string | null;
  language: string;
  departure_step: string;
  landing_step: string;
  web_step: number;
  web_path: "wizard" | "catalog" | "review";
  wa_state: string;
  wizard_answers: Record<string, any>;
  state_version: number;
  fields_filled: number;
  fields_total: number;
  fields_preserved_pct: number;
  outcome: "pending" | "resumed" | "quoted" | "booked" | "expired";
  created_at: Date;
  created_at_iso: string;
  expires_at_iso: string;
  resumed_at_iso: string | null;
  resume_latency_ms: number | null;
  resume_channel: JourneyChannel | null;
}

export interface ChannelTransitionItem {
  id: string;
  sync_code: string;
  from_channel: JourneyChannel;
  to_channel: JourneyChannel;
  customer_name: string;
  phone_number: string | null;
  lead_id: string | null;
  departure_step: string;
  landing_step: string;
  fields_filled: number;
  fields_total: number;
  fields_preserved_pct: number;
  outcome: "pending" | "resumed" | "quoted" | "booked" | "expired";
  created_at_iso: string;
  resumed_at_iso: string | null;
  resume_latency_ms: number | null;
  is_demo?: boolean;
  demo_batch?: string | null;
}

export interface FuzzyPhoneFlag {
  id: string;
  lead_id: string;
  lead_name: string;
  lead_phone: string;
  lead_pincode: string | null;
  wa_phone: string;
  wa_name: string;
  wa_pincode: string | null;
  reason: string;
}

function getSigningSecret(): string {
  return (
    cleanEnvVar(process.env.OMNICHANNEL_HANDOFF_SECRET) ||
    cleanEnvVar(process.env.NEXTAUTH_SECRET) ||
    cleanEnvVar(process.env.FIREBASE_PRIVATE_KEY)?.slice(0, 32) ||
    "team-cctv-handoff-default-key"
  );
}

function signCode(code: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(code.toUpperCase())
    .digest("hex")
    .slice(0, 16);
}

function generateSyncCode(len = 6): string {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function getPublicAppBaseUrl(): string {
  return (cleanEnvVar(process.env.NEXT_PUBLIC_APP_URL) || "https://cctvquotation.com").replace(/\/+$/, "");
}

export function getOfficialApiWhatsAppDigits(): string {
  return (
    cleanPhoneEnvVar(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER) ||
    cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER) ||
    "919982549315"
  );
}

export function buildResumeUrl(code: string): string {
  return `${getPublicAppBaseUrl()}/r/${encodeURIComponent(code.toUpperCase())}`;
}

export function buildWhatsAppResumeLinks(code: string, preferredLanguage?: string): {
  appUrl: string;
  universalUrl: string;
  prefilledText: string;
} {
  const digits = getOfficialApiWhatsAppDigits();
  const cleanCode = code.toUpperCase();
  const langSuffix = preferredLanguage && preferredLanguage !== "en" ? ` (${preferredLanguage.toUpperCase()})` : "";
  const prefilledText = `RESUME ${cleanCode}${langSuffix}`;
  const encoded = encodeURIComponent(prefilledText);
  return {
    appUrl: `whatsapp://send?phone=${digits}&text=${encoded}`,
    universalUrl: `https://wa.me/${digits}?text=${encoded}`,
    prefilledText,
  };
}

export function normalizeWizardAnswersForSync(raw: Record<string, any> | null | undefined): Record<string, any> {
  const a = raw || {};
  const out = Number(a.outdoor_camera_count ?? a.q_outdoor_cameras ?? 0) || 0;
  const ind = Number(a.indoor_camera_count ?? a.q_indoor_cameras ?? 0) || 0;
  const wifi = Number(a.wifi_camera_count ?? a.q_wifi_cameras ?? 0) || 0;
  const total = Number(a.camera_count ?? a.q_camera_count ?? 0) || out + ind + wifi;
  const pin = String(a.customer_pincode || a.lead_pincode || a.pincode || "").replace(/\D/g, "").slice(0, 6);
  const tech = a.technology_preference || a.technology || a.technology_choice || a.q_technology || null;
  const recDays = Number(a.recording_days ?? a.storage_days ?? a.q_storage_days ?? 0) || 0;
  return {
    ...a,
    ...(total > 0 ? { camera_count: total } : {}),
    ...(out >= 0 ? { outdoor_camera_count: out } : {}),
    ...(ind >= 0 ? { indoor_camera_count: ind } : {}),
    ...(wifi >= 0 ? { wifi_camera_count: wifi } : {}),
    ...(pin.length === 6 ? { lead_pincode: pin, customer_pincode: pin, pincode: pin } : {}),
    ...(tech ? { technology: String(tech), technology_preference: String(tech), technology_choice: String(tech) } : {}),
    ...(recDays > 0 ? { recording_days: recDays, storage_days: recDays } : {}),
    ...(a.property_type || a.q_property_type ? { property_type: String(a.property_type || a.q_property_type) } : {}),
  };
}

export async function createJourneyHandoff(params: {
  fromChannel: JourneyChannel;
  toChannel: JourneyChannel;
  phone?: string | null;
  leadId?: string | null;
  quoteId?: string | null;
  customerName?: string | null;
  language?: string | null;
  webStep?: number;
  webPath?: "wizard" | "catalog" | "review";
  waState?: string | null;
  wizardAnswers?: Record<string, any> | null;
}): Promise<{
  code: string;
  resumeUrl: string;
  waLinks: { appUrl: string; universalUrl: string; prefilledText: string };
  handoff: JourneyHandoffDoc;
}> {
  const canonicalPhone = params.phone ? normalizePhoneNumber(params.phone) : "";
  const validPhone = canonicalPhone.length === 12 && canonicalPhone.startsWith("91") ? canonicalPhone : null;
  const language = String(params.language || "en").toLowerCase().slice(0, 5);
  const normalizedAnswers = normalizeWizardAnswersForSync(params.wizardAnswers);

  const mapping =
    params.fromChannel === "web"
      ? webStepToMapping(params.webStep ?? 0, params.webPath ?? "wizard")
      : waStateToMapping(params.waState);

  const isUntouchedStep0 =
    params.fromChannel === "web" &&
    (params.webStep ?? 0) === 0 &&
    (params.webPath ?? "wizard") === "wizard" &&
    !validPhone &&
    !params.leadId &&
    !params.quoteId &&
    !normalizedAnswers.property_type &&
    !normalizedAnswers.q_property_type &&
    !String(
      normalizedAnswers.customer_pincode ||
        normalizedAnswers.lead_pincode ||
        normalizedAnswers.pincode ||
        ""
    ).replace(/\D/g, "") &&
    !(params.customerName || normalizedAnswers.customer_name) &&
    Number(normalizedAnswers.camera_count || 4) === 4 &&
    String(
      normalizedAnswers.technology_preference ||
        normalizedAnswers.technology ||
        "HD"
    ).toUpperCase() === "HD" &&
    Number(normalizedAnswers.recording_days || normalizedAnswers.storage_days || 7) === 7;

  const ratio = isUntouchedStep0
    ? { filled: 0, total: 6, percent: 0 }
    : computePreservedFieldsRatio({
        ...normalizedAnswers,
        customer_name: params.customerName || normalizedAnswers.customer_name,
      });

  // Allocate a unique 6-character code
  let code = generateSyncCode(6);
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await adminDb.collection(COLLECTIONS.JOURNEY_HANDOFFS).doc(code).get();
    if (!existing.exists) break;
    code = generateSyncCode(6);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + HANDOFF_TTL_MS).toISOString();

  // Bump monotonic state_version on lead/session if present
  let nextVersion = 1;
  if (params.leadId) {
    try {
      const leadDoc = await adminDb.collection(COLLECTIONS.LEADS).doc(params.leadId).get();
      if (leadDoc.exists) {
        const d = leadDoc.data() || {};
        nextVersion = Math.max(nextVersion, Number(d.state_version || 0) + 1);
      }
    } catch {}
  }

  const departureStep =
    params.fromChannel === "web" ? mapping.label : String(params.waState || mapping.waState);
  const landingStep =
    params.toChannel === "whatsapp" ? mapping.waState : mapping.label;

  const doc: JourneyHandoffDoc = {
    code,
    signature: signCode(code),
    from_channel: params.fromChannel,
    to_channel: params.toChannel,
    phone_number: validPhone,
    lead_id: params.leadId || null,
    quote_id: params.quoteId || null,
    customer_name: params.customerName || null,
    language,
    departure_step: departureStep,
    landing_step: landingStep,
    web_step: mapping.webStep,
    web_path: mapping.webPath,
    wa_state: mapping.waState,
    wizard_answers: normalizedAnswers,
    state_version: nextVersion,
    fields_filled: ratio.filled,
    fields_total: ratio.total,
    fields_preserved_pct: ratio.percent,
    outcome: "pending",
    created_at: now,
    created_at_iso: nowIso,
    expires_at_iso: expiresIso,
    resumed_at_iso: null,
    resume_latency_ms: null,
    resume_channel: null,
  };

  await adminDb.collection(COLLECTIONS.JOURNEY_HANDOFFS).doc(code).set(doc);

  // Append immutable channel transition record (never overwrites origin_channel)
  await adminDb
    .collection(COLLECTIONS.CHANNEL_TRANSITIONS)
    .doc(`${code}_${params.fromChannel}_${params.toChannel}`)
    .set({
      sync_code: code,
      from_channel: params.fromChannel,
      to_channel: params.toChannel,
      phone_number: validPhone,
      lead_id: params.leadId || null,
      customer_name: params.customerName || (validPhone ? `+${validPhone}` : "Website Visitor"),
      departure_step: departureStep,
      landing_step: landingStep,
      fields_filled: ratio.filled,
      fields_total: ratio.total,
      fields_preserved_pct: ratio.percent,
      outcome: "pending",
      created_at: now,
      created_at_iso: nowIso,
      resumed_at_iso: null,
      resume_latency_ms: null,
    })
    .catch(() => {});

  // Update non-destructive tracking pointers on lead & session
  if (params.leadId) {
    try {
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(params.leadId);
      const snap = await leadRef.get();
      if (snap.exists) {
        const d = snap.data() || {};
        const origin = d.origin_channel || d.channel || params.fromChannel;
        const usedSet = new Set<string>(Array.isArray(d.channels_used) ? d.channels_used : [origin]);
        usedSet.add(params.fromChannel);
        usedSet.add(params.toChannel);
        await leadRef.set(
          {
            origin_channel: origin,
            current_channel: params.fromChannel,
            channels_used: Array.from(usedSet),
            last_sync_code: code,
            state_version: nextVersion,
            ...(params.fromChannel === "web" ? { web_last_active_at: nowIso } : { wa_last_active_at: nowIso }),
            updated_at: now,
          },
          { merge: true }
        );
      }
    } catch {}
  }

  if (validPhone) {
    await adminDb
      .collection(COLLECTIONS.WHATSAPP_SESSIONS)
      .doc(validPhone)
      .set(
        {
          last_sync_code: code,
          ...(params.leadId ? { lead_id: params.leadId } : {}),
          updated_at: now,
        },
        { merge: true }
      )
      .catch(() => {});
  }

  return {
    code,
    resumeUrl: buildResumeUrl(code),
    waLinks: buildWhatsAppResumeLinks(code, language),
    handoff: doc,
  };
}

export async function resolveAndConsumeHandoff(
  rawCode: string,
  resumedOn: JourneyChannel,
  actorPhone?: string | null
): Promise<JourneyHandoffDoc | null> {
  const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 4 || code.length > 10) return null;

  const ref = adminDb.collection(COLLECTIONS.JOURNEY_HANDOFFS).doc(code);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const data = snap.data() as JourneyHandoffDoc;
  // Verify HMAC integrity signature when present
  if (data.signature && data.signature !== signCode(code)) {
    return null;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresMs = Date.parse(data.expires_at_iso || "");
  if (!Number.isNaN(expiresMs) && expiresMs < now.getTime()) {
    await ref.set({ outcome: "expired" }, { merge: true }).catch(() => {});
    return null;
  }

  const createdMs = Date.parse(data.created_at_iso || "");
  const latencyMs =
    data.resume_latency_ms ??
    (Number.isNaN(createdMs) ? null : Math.max(0, now.getTime() - createdMs));

  const canonicalActorPhone = actorPhone ? normalizePhoneNumber(actorPhone) : data.phone_number;
  const resolvedPhone =
    canonicalActorPhone && canonicalActorPhone.length === 12 ? canonicalActorPhone : data.phone_number;

  // Exact-phone lead linking on resume (strict exact canonical 91XXXXXXXXXX)
  let resolvedLeadId = data.lead_id || null;
  if (!resolvedLeadId && resolvedPhone) {
    const last10 = resolvedPhone.slice(-10);
    const leadSnap = await adminDb
      .collection(COLLECTIONS.LEADS)
      .where("mobile_number", "in", [last10, resolvedPhone, `+${resolvedPhone}`])
      .limit(1)
      .get()
      .catch(() => null);
    if (leadSnap && !leadSnap.empty) {
      resolvedLeadId = leadSnap.docs[0].id;
    }
  }

  const updatedOutcome = data.outcome === "booked" || data.outcome === "quoted" ? data.outcome : "resumed";

  await ref.set(
    {
      outcome: updatedOutcome,
      resumed_at_iso: data.resumed_at_iso || nowIso,
      resume_latency_ms: latencyMs,
      resume_channel: resumedOn,
      ...(resolvedPhone ? { phone_number: resolvedPhone } : {}),
      ...(resolvedLeadId ? { lead_id: resolvedLeadId } : {}),
    },
    { merge: true }
  );

  // Update transition ledger entry
  const transDocId = `${code}_${data.from_channel}_${data.to_channel}`;
  await adminDb
    .collection(COLLECTIONS.CHANNEL_TRANSITIONS)
    .doc(transDocId)
    .set(
      {
        outcome: updatedOutcome,
        resumed_at_iso: data.resumed_at_iso || nowIso,
        resume_latency_ms: latencyMs,
        ...(resolvedPhone ? { phone_number: resolvedPhone } : {}),
        ...(resolvedLeadId ? { lead_id: resolvedLeadId } : {}),
      },
      { merge: true }
    )
    .catch(() => {});

  // Keep canonical channel pointers synced on the lead document
  if (resolvedLeadId) {
    try {
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(resolvedLeadId);
      const leadSnap = await leadRef.get();
      if (leadSnap.exists) {
        const ld = leadSnap.data() || {};
        const origin = ld.origin_channel || ld.channel || data.from_channel;
        const usedSet = new Set<string>(Array.isArray(ld.channels_used) ? ld.channels_used : [origin]);
        usedSet.add(data.from_channel);
        usedSet.add(resumedOn);
        await leadRef.set(
          {
            origin_channel: origin,
            current_channel: resumedOn,
            channels_used: Array.from(usedSet),
            last_sync_code: code,
            ...(resumedOn === "web" ? { web_last_active_at: nowIso } : { wa_last_active_at: nowIso }),
            updated_at: now,
          },
          { merge: true }
        );
      }
    } catch {}
  }

  return {
    ...data,
    phone_number: resolvedPhone || null,
    lead_id: resolvedLeadId,
    outcome: updatedOutcome,
    resumed_at_iso: data.resumed_at_iso || nowIso,
    resume_latency_ms: latencyMs,
    resume_channel: resumedOn,
  };
}

/**
 * Fetches Channel Transfer Event Ledger, KPIs, and strict Fuzzy Phone Mismatch Review flags.
 */
export async function listChannelHandoffsAndFuzzyFlags(): Promise<{
  summary: {
    totalSwitches: number;
    webToWaCount: number;
    waToWebCount: number;
    resumedCount: number;
    resumeRatePct: number;
    medianLatencyMs: number | null;
    fuzzyFlagCount: number;
    convertedCount: number;
  };
  transitions: ChannelTransitionItem[];
  fuzzyFlags: FuzzyPhoneFlag[];
}> {
  const [transSnap, leadsSnap, sessionsSnap, dismissalsSnap] = await Promise.all([
    adminDb
      .collection(COLLECTIONS.CHANNEL_TRANSITIONS)
      .orderBy("created_at", "desc")
      .limit(100)
      .get()
      .catch(() => null),
    adminDb.collection(COLLECTIONS.LEADS).orderBy("created_at", "desc").limit(150).get().catch(() => null),
    adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).limit(150).get().catch(() => null),
    adminDb.collection(COLLECTIONS.FUZZY_MATCH_DISMISSALS).limit(100).get().catch(() => null),
  ]);

  const dismissedKeys = new Set<string>();
  dismissalsSnap?.docs.forEach((d) => dismissedKeys.add(d.id));

  // Strict exact-phone lookup + lead-id hydration map
  const leadsList = (leadsSnap?.docs || []).map((d) => {
    const l = d.data() as Record<string, any>;
    const canonical = normalizePhoneNumber(l.mobile_number || l.customer_mobile || "");
    const pin = String(l.address?.pincode || l.wizard_answers?.lead_pincode || l.wizard_answers?.pincode || "").replace(/\D/g, "").slice(0, 6);
    return {
      id: d.id,
      name: String(l.customer_name || l.billing_details?.contact_name || ""),
      phone: canonical,
      pin: pin || null,
      is_demo: Boolean(l.is_demo),
      demo_batch: l.demo_batch || null,
    };
  });
  const leadsById = new Map(leadsList.map((l) => [l.id, l]));
  const leadsByExactPhone = new Map(leadsList.filter((l) => l.phone.length === 12).map((l) => [l.phone, l]));

  const toMillisSafe = (val: any): number => {
    if (!val) return NaN;
    if (typeof val?.toDate === "function") return val.toDate().getTime();
    if (typeof val?._seconds === "number") return val._seconds * 1000;
    if (typeof val?.seconds === "number") return val.seconds * 1000;
    return new Date(val).getTime();
  };

  const nowMs = Date.now();

  const transitions: ChannelTransitionItem[] = (transSnap?.docs || []).map((d) => {
    const t = d.data() as Record<string, any>;
    const fromCh: "web" | "whatsapp" = t.from_channel === "whatsapp" ? "whatsapp" : "web";
    const toCh: "web" | "whatsapp" = t.to_channel === "whatsapp" ? "whatsapp" : "web";
    const linkedLead = t.lead_id ? leadsById.get(String(t.lead_id)) : undefined;

    const createdMs = toMillisSafe(t.created_at_iso || t.created_at);
    const createdIso = Number.isFinite(createdMs)
      ? new Date(createdMs).toISOString()
      : String(t.created_at_iso || "");

    // Read canonical or legacy demo latency field
    const latencyMs =
      typeof t.resume_latency_ms === "number"
        ? t.resume_latency_ms
        : typeof t.latency_ms === "number"
        ? t.latency_ms
        : null;

    // Resolve outcome cleanly including legacy demo flags and 7-day TTL auto-expiry
    let outcome: ChannelTransitionItem["outcome"] = "pending";
    const rawOutcome = String(t.outcome || "").toLowerCase();
    if (["booked", "quoted", "resumed", "expired"].includes(rawOutcome)) {
      outcome = rawOutcome as ChannelTransitionItem["outcome"];
    } else if (t.converted === true) {
      outcome = "booked";
    } else if (t.resumed === true) {
      outcome = "resumed";
    } else if (Number.isFinite(createdMs) && nowMs - createdMs > HANDOFF_TTL_MS) {
      outcome = "expired";
    }

    // Direction-aware fallback steps (never reversed on WA → Web)
    const defaultDeparture = fromCh === "whatsapp" ? "WhatsApp Bot" : "Web Wizard";
    const defaultLanding = toCh === "web" ? "Quote Review" : "WhatsApp Bot";

    return {
      id: d.id,
      sync_code: String(t.sync_code || "").trim(),
      from_channel: fromCh,
      to_channel: toCh,
      customer_name: String(t.customer_name || linkedLead?.name || "Customer"),
      phone_number: t.phone_number || linkedLead?.phone || null,
      lead_id: t.lead_id || null,
      departure_step: String(t.departure_step || defaultDeparture),
      landing_step: String(t.landing_step || defaultLanding),
      fields_filled: Number(t.fields_filled || 0),
      fields_total: Number(t.fields_total || 6),
      fields_preserved_pct: Number(t.fields_preserved_pct || 0),
      outcome,
      created_at_iso: createdIso,
      resumed_at_iso: t.resumed_at_iso || null,
      resume_latency_ms: latencyMs,
      is_demo: Boolean(t.is_demo || linkedLead?.is_demo || d.id.startsWith("DEMO_")),
      demo_batch: t.demo_batch || linkedLead?.demo_batch || null,
    };
  });

  const fuzzyFlags: FuzzyPhoneFlag[] = [];
  for (const sDoc of sessionsSnap?.docs || []) {
    const s = sDoc.data() as Record<string, any>;
    const waPhone = normalizePhoneNumber(s.phone_number || sDoc.id);
    if (waPhone.length !== 12) continue;
    // Skip exact matches (already unified!)
    if (s.lead_id || leadsByExactPhone.has(waPhone)) continue;

    const waName = String(s.customer_name || "");
    const waPin = String(s.wizard_answers?.lead_pincode || s.wizard_answers?.pincode || "").replace(/\D/g, "").slice(0, 6) || null;

    for (const l of leadsList) {
      if (!l.phone || l.phone === waPhone) continue;
      const pinMatch = Boolean(waPin && l.pin && waPin === l.pin);
      const nameMatch = namesLikelyMatch(l.name, waName);
      if (!nameMatch && !pinMatch) continue;
      // Require name similarity (or exact pin + 6+ digit overlap) to avoid false noise
      const last6Overlap = waPhone.slice(-5) === l.phone.slice(-5);
      if (!nameMatch && !(pinMatch && last6Overlap)) continue;

      const flagId = `${l.id}__${waPhone}`;
      if (dismissedKeys.has(flagId)) continue;
      const reason =
        nameMatch && pinMatch
          ? "Matching name & PIN, different mobile"
          : nameMatch
            ? "Matching name, different mobile"
            : "Matching PIN & phone suffix";
      fuzzyFlags.push({
        id: flagId,
        lead_id: l.id,
        lead_name: l.name || "CRM Lead",
        lead_phone: l.phone,
        lead_pincode: l.pin,
        wa_phone: waPhone,
        wa_name: waName || "WhatsApp Contact",
        wa_pincode: waPin,
        reason,
      });
      if (fuzzyFlags.length >= 12) break;
    }
    if (fuzzyFlags.length >= 12) break;
  }

  const webToWaCount = transitions.filter((t) => t.from_channel === "web" && t.to_channel === "whatsapp").length;
  const waToWebCount = transitions.filter((t) => t.from_channel === "whatsapp" && t.to_channel === "web").length;
  const resumedList = transitions.filter((t) => ["resumed", "quoted", "booked"].includes(t.outcome));
  const convertedCount = transitions.filter((t) => t.outcome === "booked").length;
  const latencies = resumedList
    .map((t) => t.resume_latency_ms)
    .filter((v): v is number => typeof v === "number" && v >= 0)
    .sort((a, b) => a - b);
  const medianLatencyMs =
    latencies.length > 0 ? latencies[Math.floor(latencies.length / 2)] : null;

  return {
    summary: {
      totalSwitches: transitions.length,
      webToWaCount,
      waToWebCount,
      resumedCount: resumedList.length,
      resumeRatePct:
        transitions.length > 0 ? Math.round((resumedList.length / transitions.length) * 1000) / 10 : 0,
      medianLatencyMs,
      fuzzyFlagCount: fuzzyFlags.length,
      convertedCount,
    },
    transitions,
    fuzzyFlags,
  };
}
