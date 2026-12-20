/**
 * @file lib/whatsapp/inbox-service.ts
 * @description Shared Business WhatsApp Web Inbox, Scoped Thread Reader,
 * Agent Reply Dispatcher (24h window & Pause-Bot guard), and Admin Analytics Hub.
 */

import { adminDb } from "../firebase-admin";
import { COLLECTIONS, SUBCOLLECTIONS } from "../constants";
import { cleanEnvVar, cleanPhoneEnvVar } from "../env-utils";
import { getServiceUsageSummary } from "../billing/budget-tracker";
import { languageNames } from "../i18n/mapping";
import { normalizePhoneNumber } from "./deduplication";
import { MessageBuilder } from "./message-builder";
import { Msg91WhatsAppProvider } from "./msg91-provider";
import { getConversationalStrings } from "./conversational-i18n";
import { formatAddressSafe, formatPincodeSafe } from "../utils";
import { computeChannelPath, type ChannelPath } from "../omnichannel/step-map";
import { logWhatsAppChatMessage, sendOutboundWhatsAppPayload, WhatsAppSenderType } from "./chat-logger";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export interface InboxScope {
  isAdmin: boolean;
  salespersonId?: string;
}

export interface InboxConversationItem {
  phone_number: string;
  display_phone: string;
  customer_name: string;
  state: string;
  language: string;
  language_label: string;
  unread_count: number;
  needs_human_attention: boolean;
  is_paused_for_agent: boolean;
  last_message_preview: string;
  last_message_direction: "in" | "out";
  last_message_sender: WhatsAppSenderType;
  last_message_at_iso: string;
  last_customer_message_iso: string | null;
  window_expires_at_iso: string | null;
  window_active: boolean;
  window_remaining_minutes: number;
  lead_id: string | null;
  quote_id: string | null;
  partner_id: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
  lead_status: string | null;
  lead_priority: string | null;
  lead_address: string | null;
  pincode: string | null;
  wizard_summary: string;
  has_media_attachments: boolean;
  assigned_salesperson_id: string | null;
  channel_path?: ChannelPath;
  lead_value_gst_incl?: number;
  last_sync_code?: string | null;
  web_last_active_at_iso?: string | null;
}

export interface InboxWebEvent {
  id: string;
  title: string;
  subtitle: string;
  amount?: number;
  created_at_iso: string;
  href?: string;
}

export interface InboxMessageItem {
  id: string;
  direction: "in" | "out";
  sender_type: WhatsAppSenderType;
  sender_name?: string;
  sender_id?: string;
  type: string;
  body: string;
  media_id?: string;
  document_url?: string;
  document_filename?: string;
  interactive_options?: string[];
  state_at_send?: string;
  created_at_iso: string;
}

export interface InboxQuoteSummary {
  id: string;
  package_title: string;
  total_payable: number;
  status: string;
  created_at_iso: string;
  pdf_url: string;
  portal_url: string;
}

export interface AdminWhatsAppAnalytics {
  summary: {
    totalSessions: number;
    activeWindowCount: number;
    needsAttentionCount: number;
    pausedCount: number;
    quotedCount: number;
    qrLeadCount: number;
    partnerReferralCount: number;
  };
  stateFunnel: { state: string; label: string; count: number }[];
  languageBreakdown: { code: string; name: string; count: number }[];
  campaigns: {
    id: string;
    title: string;
    keyword: string;
    medium: string;
    wa_link: string;
    total_scans: number;
    total_leads: number;
    is_active: boolean;
  }[];
  promoters: {
    id: string;
    name: string;
    referral_code: string;
    total_qr_scans: number;
    total_leads: number;
  }[];
  budgetUsage: {
    period: string;
    whatsapp_messages_mtd: number;
    msg91_spend_inr: number;
    total_cost_inr: number;
    monthly_hard_cap_inr: number;
    utilization_percent: number;
    hard_stop_active: boolean;
    hard_stop_reason: string | null;
    prepaid_balance_inr: number | null;
    plan_status: string | null;
  } | null;
  channelConfig: {
    apiWhatsAppDisplay: string;
    apiWhatsAppDigits: string;
    supportNonApiDisplay: string;
    providerMode: "MSG91" | "Meta Cloud API" | "Simulated (No API Keys)";
    liveDeliveryConfigured: boolean;
    approvedTemplates: { name: string; purpose: string }[];
  };
}

export function getWhatsAppDeliveryStatus(): {
  providerMode: "MSG91" | "Meta Cloud API" | "Simulated (No API Keys)";
  liveDeliveryConfigured: boolean;
} {
  const msg91AuthKey = cleanEnvVar(process.env.MSG91_AUTH_KEY);
  const msg91FromNumber = cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);
  const whatsappPhoneId = cleanPhoneEnvVar(process.env.WHATSAPP_PHONE_ID || process.env.WA_PHONE_NUMBER_ID);
  const whatsappToken = cleanEnvVar(process.env.WHATSAPP_TOKEN || process.env.WA_ACCESS_TOKEN);
  const providerPref = cleanEnvVar(process.env.WHATSAPP_PROVIDER).toLowerCase();

  const useMsg91 = providerPref === "msg91" || (!!msg91AuthKey && providerPref !== "meta");
  if (useMsg91 && msg91AuthKey && msg91FromNumber) {
    return { providerMode: "MSG91", liveDeliveryConfigured: true };
  }
  if (whatsappPhoneId && whatsappToken) {
    return { providerMode: "Meta Cloud API", liveDeliveryConfigured: true };
  }
  return { providerMode: "Simulated (No API Keys)", liveDeliveryConfigured: false };
}

function toIsoStringSafe(value: any): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  if (typeof value?.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value?._seconds === "number") {
    return new Date(value._seconds * 1000).toISOString();
  }
  return null;
}

function formatDisplayPhone(canonicalPhone: string): string {
  const digits = String(canonicalPhone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function buildWizardSummary(
  answers: Record<string, any> | null | undefined,
  leadData?: Record<string, any> | null
): string {
  const a = answers || {};
  const parts: string[] = [];
  const cams = Number(a.camera_count || 0);
  const out = Number(a.outdoor_camera_count || 0);
  const ind = Number(a.indoor_camera_count || 0);
  const wifi = Number(a.wifi_camera_count || 0);
  const camTotal = cams || out + ind + wifi;
  if (camTotal > 0) parts.push(`${camTotal} Cams`);
  const tech = a.technology_choice || a.technology || leadData?.technology_choice;
  if (tech) parts.push(String(tech));
  if (a.property_type) parts.push(String(a.property_type));
  const pin = formatPincodeSafe(a.lead_pincode || a.pincode);
  if (pin) parts.push(pin);
  return parts.join(" • ") || "New Enquiry";
}

function computeCustomerWindow(
  session: Record<string, any>,
  nowMs: number
): {
  lastCustomerIso: string | null;
  windowExpiresIso: string | null;
  windowActive: boolean;
  windowRemainingMinutes: number;
} {
  const lastCustomerIso =
    session.last_customer_message_iso ||
    toIsoStringSafe(session.last_customer_message_at) ||
    (session.last_message_direction === "in"
      ? session.last_message_at_iso || toIsoStringSafe(session.last_message_at)
      : session.last_inbound_text
        ? toIsoStringSafe(session.last_message_at)
        : null);

  if (!lastCustomerIso) {
    return {
      lastCustomerIso: null,
      windowExpiresIso: null,
      windowActive: false,
      windowRemainingMinutes: 0,
    };
  }
  const expiresMs = Date.parse(lastCustomerIso) + TWENTY_FOUR_HOURS_MS;
  const remainingMs = Math.max(0, expiresMs - nowMs);
  return {
    lastCustomerIso,
    windowExpiresIso: new Date(expiresMs).toISOString(),
    windowActive: remainingMs > 0,
    windowRemainingMinutes: Math.ceil(remainingMs / 60000),
  };
}

function canSalespersonAccessLead(leadData: Record<string, any> | undefined | null, salespersonId?: string): boolean {
  if (!salespersonId || !leadData) return false;
  if (leadData.assigned_to_salesperson_id === salespersonId) return true;
  if (leadData.assigned_salesperson_id === salespersonId) return true;
  if (Array.isArray(leadData.broadcasted_to_salesperson_ids) && leadData.broadcasted_to_salesperson_ids.includes(salespersonId)) {
    return true;
  }
  return false;
}

const STATE_LABELS: Record<string, string> = {
  IDLE: "Started / Idle",
  GREETING: "Language Menu",
  ASK_FAST_SETUP_TYPE: "Fast-Track Step 1 (Setup)",
  ASK_FAST_TOTAL_CAMS: "Fast-Track Step 2 (Cams)",
  ASK_FAST_PINCODE: "Fast-Track Step 3 (Pincode)",
  SHOW_FAST_BALLPARK: "Fast Ballpark Shown",
  ASK_PROP: "Property Type",
  ASK_INSTALL_TYPE: "Install Architecture",
  ASK_CAMERA_OUTDOOR: "Outdoor Cams",
  ASK_CAMERA_INDOOR: "Indoor Cams",
  ASK_STORAGE_DAYS: "Storage Days",
  ASK_PINCODE: "Pincode",
  ASK_NAME: "Name Capture",
  SHOW_PRICE_RANGES: "All-Brand Price Menu",
  SHOW_BRAND_VARIATIONS: "Brand Variants",
  QUOTE_FROZEN: "PDF Quote Dispatched",
  BOOKING_SLOT: "Survey / Slot Booking",
  PAUSED_FOR_AGENT: "Human Agent Takeover",
  COMPLETED: "Booked / Completed",
};

const APPROVED_TEMPLATES = [
  { name: "cctv_quote_pdf", purpose: "Send official PDF quotation (UTILITY • Approved)" },
  { name: "cctv_invoice_pdf", purpose: "GST tax invoice PDF delivery (UTILITY • Approved)" },
  { name: "cctv_survey_confirm", purpose: "Free site survey confirmation (UTILITY • Approved)" },
  { name: "cctv_update", purpose: "Verification OTP delivery (UTILITY • Approved)" },
  { name: "cctv_quote_followup", purpose: "Quote & negotiation follow-up (MARKETING • Approved)" },
  { name: "cctv_lead_welcome", purpose: "Enterprise / new lead acknowledgment (UTILITY • Approved)" },
  { name: "cctv_sales_lead", purpose: "Internal salesperson lead alert (UTILITY • Approved)" },
  { name: "cctv_job_alert", purpose: "Technician / surveyor job alert (UTILITY • Approved)" },
  { name: "cctv_refund_initiated", purpose: "Section 34 refund confirmation (UTILITY • Approved)" },
  { name: "cctv_promoter_earned", purpose: "Partner commission credit alert (UTILITY • Approved)" },
  { name: "cctv_feedback_request", purpose: "Post-installation rating & review ask (UTILITY • Approved)" },
  { name: "cctv_warranty_active", purpose: "Warranty activation confirmation (UTILITY • Approved)" },
];

export async function listWhatsAppInbox(
  scope: InboxScope,
  options?: { lite?: boolean }
): Promise<{
  conversations: InboxConversationItem[];
  analytics?: AdminWhatsAppAnalytics;
  liveDeliveryConfigured: boolean;
}> {
  const isLite = Boolean(options?.lite);
  const deliveryStatus = getWhatsAppDeliveryStatus();
  const nowMs = Date.now();

  if (!scope.isAdmin && !scope.salespersonId) {
    return { conversations: [], liveDeliveryConfigured: deliveryStatus.liveDeliveryConfigured };
  }

  const leadMap = new Map<string, { id: string; data: Record<string, any> }>();
  const leadMapByPhone = new Map<string, { id: string; data: Record<string, any> }>();
  const allowedPhones = new Set<string>();

  if (scope.isAdmin && !isLite) {
    const leadsSnap = await adminDb.collection(COLLECTIONS.LEADS).limit(400).get();
    for (const doc of leadsSnap.docs) {
      const d = doc.data() as Record<string, any>;
      leadMap.set(doc.id, { id: doc.id, data: d });
      const rawMobile = d.mobile_number || d.customer_mobile || "";
      const norm = rawMobile ? normalizePhoneNumber(String(rawMobile)) : "";
      if (norm.length === 12 && norm.startsWith("91") && !leadMapByPhone.has(norm)) {
        leadMapByPhone.set(norm, { id: doc.id, data: d });
      }
    }
  } else if (scope.salespersonId) {
    const [q1, q2, q3] = await Promise.all([
      adminDb.collection(COLLECTIONS.LEADS).where("assigned_to_salesperson_id", "==", scope.salespersonId).get(),
      adminDb.collection(COLLECTIONS.LEADS).where("assigned_salesperson_id", "==", scope.salespersonId).get(),
      adminDb
        .collection(COLLECTIONS.LEADS)
        .where("broadcasted_to_salesperson_ids", "array-contains", scope.salespersonId)
        .get(),
    ]);
    for (const snap of [q1, q2, q3]) {
      for (const doc of snap.docs) {
        const d = doc.data() as Record<string, any>;
        leadMap.set(doc.id, { id: doc.id, data: d });
        const rawMobile = d.mobile_number || d.customer_mobile || "";
        if (rawMobile) {
          const norm = normalizePhoneNumber(String(rawMobile));
          allowedPhones.add(norm);
          if (norm.length === 12 && norm.startsWith("91") && !leadMapByPhone.has(norm)) {
            leadMapByPhone.set(norm, { id: doc.id, data: d });
          }
        }
      }
    }
  }

  // Query recent WhatsApp sessions ordered by latest activity (bounded reads for near-zero Firestore cost)
  const sessionsSnap = await adminDb
    .collection(COLLECTIONS.WHATSAPP_SESSIONS)
    .orderBy("last_message_at", "desc")
    .limit(isLite ? 60 : 250)
    .get();
  const conversations: InboxConversationItem[] = [];

  const stateCounts = new Map<string, number>();
  const langCounts = new Map<string, number>();
  let activeWindowCount = 0;
  let needsAttentionCount = 0;
  let pausedCount = 0;
  let quotedCount = 0;
  let qrLeadCount = 0;
  let partnerReferralCount = 0;

  for (const doc of sessionsSnap.docs) {
    const s = doc.data() as Record<string, any>;
    const canonicalPhone = normalizePhoneNumber(s.phone_number || doc.id);
    // Strict exact canonical 91XXXXXXXXXX phone lookup fallback (never fuzzy!)
    const linkedLead =
      (s.lead_id ? leadMap.get(String(s.lead_id)) : undefined) ||
      (canonicalPhone.length === 12 ? leadMapByPhone.get(canonicalPhone) : undefined);

    if (!scope.isAdmin) {
      const hasLeadAccess = linkedLead
        ? canSalespersonAccessLead(linkedLead.data, scope.salespersonId)
        : allowedPhones.has(canonicalPhone);
      if (!hasLeadAccess) continue;
    }

    const leadData = linkedLead?.data;
    const langCode = String(s.language || leadData?.preferred_language || "en");
    const lastIso =
      s.last_message_at_iso ||
      toIsoStringSafe(s.last_message_at) ||
      toIsoStringSafe(s.created_at) ||
      new Date(0).toISOString();

    const win = computeCustomerWindow(s, nowMs);
    const state = String(s.state || "IDLE");
    const needsHuman = Boolean(s.needs_human_attention) || state === "PAUSED_FOR_AGENT";
    const customerName =
      (s.customer_name && s.customer_name !== "WhatsApp Customer" ? s.customer_name : null) ||
      (leadData?.customer_name && leadData.customer_name !== "WhatsApp Customer" ? leadData.customer_name : null) ||
      formatDisplayPhone(canonicalPhone);

    const preview =
      String(s.last_message_preview || "").trim() ||
      (s.last_inbound_text ? String(s.last_inbound_text).slice(0, 100) : STATE_LABELS[state] || state);

    const mergedAnswers = {
      ...(leadData?.wizard_answers || {}),
      ...(s.wizard_answers || {}),
    };
    const leadValue = Number(
      leadData?.total_payable ||
        leadData?.latest_quote_total ||
        leadData?.estimated_value ||
        s.latest_quote_total ||
        0
    );
    const originCh = String(leadData?.origin_channel || leadData?.channel || (linkedLead ? "web" : "whatsapp"));
    const usedChannels = Array.isArray(leadData?.channels_used) ? leadData.channels_used : [];
    const hasWebSignal =
      Boolean(linkedLead) &&
      (originCh === "web" ||
        originCh === "wizard" ||
        usedChannels.includes("web") ||
        leadData?.source === "wizard" ||
        Boolean(leadData?.last_quote_id || leadData?.latest_quote_id));
    const channelPath = computeChannelPath({
      originChannel: originCh,
      hasWeb: hasWebSignal,
      hasWhatsApp: true,
      waUnread: Number(s.unread_count || 0),
      twoWayCount: usedChannels.length,
    });

    const item: InboxConversationItem = {
      phone_number: canonicalPhone,
      display_phone: formatDisplayPhone(canonicalPhone),
      customer_name: customerName,
      state,
      language: langCode,
      language_label: (languageNames as Record<string, string>)[langCode] || langCode.toUpperCase(),
      unread_count: Number(s.unread_count || 0),
      needs_human_attention: needsHuman,
      is_paused_for_agent: state === "PAUSED_FOR_AGENT",
      last_message_preview: preview,
      last_message_direction: s.last_message_direction === "out" ? "out" : "in",
      last_message_sender: (s.last_message_sender as WhatsAppSenderType) || "customer",
      last_message_at_iso: lastIso,
      last_customer_message_iso: win.lastCustomerIso,
      window_expires_at_iso: win.windowExpiresIso,
      window_active: win.windowActive,
      window_remaining_minutes: win.windowRemainingMinutes,
      lead_id: linkedLead?.id || s.lead_id || null,
      quote_id: s.quote_id || leadData?.latest_quote_id || leadData?.last_quote_id || null,
      partner_id: s.partner_id || leadData?.partner_id || null,
      utm_source: s.utm_source || leadData?.utm_source || null,
      utm_campaign: s.utm_campaign || leadData?.utm_campaign || null,
      lead_status: leadData?.status || null,
      lead_priority: leadData?.priority || null,
      lead_address: formatAddressSafe(leadData?.address) || null,
      pincode: formatPincodeSafe(mergedAnswers.lead_pincode || mergedAnswers.pincode || leadData?.address) || null,
      wizard_summary: buildWizardSummary(mergedAnswers, leadData),
      has_media_attachments: Boolean(leadData?.has_media_attachments || leadData?.competitor_quote_received),
      assigned_salesperson_id:
        leadData?.assigned_to_salesperson_id || leadData?.assigned_salesperson_id || null,
      channel_path: channelPath,
      lead_value_gst_incl: leadValue,
      last_sync_code: s.last_sync_code || leadData?.last_sync_code || null,
      web_last_active_at_iso: leadData?.web_last_active_at || null,
    };

    conversations.push(item);

    if (scope.isAdmin) {
      stateCounts.set(state, (stateCounts.get(state) || 0) + 1);
      langCounts.set(langCode, (langCounts.get(langCode) || 0) + 1);
      if (win.windowActive) activeWindowCount++;
      if (needsHuman || item.unread_count > 0) needsAttentionCount++;
      if (item.is_paused_for_agent) pausedCount++;
      if (["QUOTE_FROZEN", "BOOKING_SLOT", "COMPLETED", "SHOW_BRAND_VARIATIONS", "SHOW_PRICE_RANGES"].includes(state) || Boolean(s.quote_id)) {
        quotedCount++;
      }
      if (item.utm_source === "marketing_qr" || item.utm_campaign) qrLeadCount++;
      if (item.partner_id || item.utm_source === "partner_referral") partnerReferralCount++;
    }
  }

  conversations.sort((a, b) => {
    if (a.needs_human_attention !== b.needs_human_attention) {
      return a.needs_human_attention ? -1 : 1;
    }
    return Date.parse(b.last_message_at_iso) - Date.parse(a.last_message_at_iso);
  });

  if (!scope.isAdmin || isLite) {
    return { conversations, liveDeliveryConfigured: deliveryStatus.liveDeliveryConfigured };
  }

  const [campSnap, promoSnap, usageSummary] = await Promise.all([
    adminDb.collection(COLLECTIONS.MARKETING_CAMPAIGNS).limit(50).get(),
    adminDb.collection(COLLECTIONS.PROMOTERS).limit(50).get(),
    getServiceUsageSummary().catch(() => null),
  ]);

  const campaigns = campSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, any>;
      return {
        id: d.id,
        title: String(data.title || data.keyword || "Campaign"),
        keyword: String(data.keyword || ""),
        medium: String(data.medium || "QR"),
        wa_link: String(data.wa_link || ""),
        total_scans: Number(data.total_scans || 0),
        total_leads: Number(data.total_leads || 0),
        is_active: data.is_active !== false,
      };
    })
    .sort((a, b) => b.total_scans - a.total_scans);

  const promoters = promoSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, any>;
      return {
        id: d.id,
        name: String(data.name || data.business_name || "Partner"),
        referral_code: String(data.referral_code || d.id),
        total_qr_scans: Number(data.total_qr_scans || 0),
        total_leads: Number(data.total_leads || 0),
      };
    })
    .filter((p) => p.referral_code)
    .sort((a, b) => b.total_qr_scans - a.total_qr_scans)
    .slice(0, 20);

  const funnelOrder = [
    "IDLE",
    "GREETING",
    "ASK_FAST_SETUP_TYPE",
    "ASK_FAST_TOTAL_CAMS",
    "ASK_FAST_PINCODE",
    "SHOW_FAST_BALLPARK",
    "ASK_PROP",
    "ASK_CAMERA_OUTDOOR",
    "SHOW_PRICE_RANGES",
    "SHOW_BRAND_VARIATIONS",
    "QUOTE_FROZEN",
    "BOOKING_SLOT",
    "PAUSED_FOR_AGENT",
    "COMPLETED",
  ];
  const orderedStates = new Set<string>(funnelOrder);
  for (const key of stateCounts.keys()) orderedStates.add(key);

  const stateFunnel = Array.from(orderedStates)
    .map((st) => ({
      state: st,
      label: STATE_LABELS[st] || st,
      count: stateCounts.get(st) || 0,
    }))
    .filter((row) => row.count > 0);

  const languageBreakdown = Array.from(langCounts.entries())
    .map(([code, count]) => ({
      code,
      name: (languageNames as Record<string, string>)[code] || code.toUpperCase(),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const analytics: AdminWhatsAppAnalytics = {
    summary: {
      totalSessions: conversations.length,
      activeWindowCount,
      needsAttentionCount,
      pausedCount,
      quotedCount,
      qrLeadCount,
      partnerReferralCount,
    },
    stateFunnel,
    languageBreakdown,
    campaigns,
    promoters,
    budgetUsage: usageSummary
      ? {
          period: usageSummary.period,
          whatsapp_messages_mtd: usageSummary.services.msg91_sms.messages_sent_mtd,
          msg91_spend_inr: usageSummary.cost_breakdown.msg91_whatsapp_inr,
          total_cost_inr: usageSummary.cost_breakdown.total_cloud_and_api_inr,
          monthly_hard_cap_inr: usageSummary.cost_breakdown.monthly_hard_cap_inr,
          utilization_percent: usageSummary.cost_breakdown.utilization_percent,
          hard_stop_active: usageSummary.cost_breakdown.hard_stop_active,
          hard_stop_reason: usageSummary.cost_breakdown.hard_stop_reason,
          prepaid_balance_inr: usageSummary.live_msg91?.prepaid_balance_inr ?? null,
          plan_status: usageSummary.live_msg91?.plan_status ?? null,
        }
      : null,
    channelConfig: {
      apiWhatsAppDisplay: "+91 99825 49315",
      apiWhatsAppDigits: "919982549315",
      supportNonApiDisplay: "+91-9772699395",
      providerMode: deliveryStatus.providerMode,
      liveDeliveryConfigured: deliveryStatus.liveDeliveryConfigured,
      approvedTemplates: APPROVED_TEMPLATES,
    },
  };

  return {
    conversations,
    analytics,
    liveDeliveryConfigured: deliveryStatus.liveDeliveryConfigured,
  };
}

async function resolveSessionAndAuthorizedLead(
  rawPhone: string,
  scope: InboxScope
): Promise<{
  errorStatus?: number;
  errorMessage?: string;
  phone: string;
  sessionData: Record<string, any> | null;
  leadId: string | null;
  leadData: Record<string, any> | null;
}> {
  const phone = normalizePhoneNumber(rawPhone);
  const sessionDoc = await adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(phone).get();
  const sessionData = sessionDoc.exists ? (sessionDoc.data() as Record<string, any>) : null;

  let leadId: string | null = sessionData?.lead_id || null;
  let leadData: Record<string, any> | null = null;

  if (leadId) {
    const leadDoc = await adminDb.collection(COLLECTIONS.LEADS).doc(leadId).get();
    if (leadDoc.exists) leadData = leadDoc.data() as Record<string, any>;
  }

  if (!leadData) {
    const last10 = phone.replace(/\D/g, "").slice(-10);
    if (last10.length === 10) {
      const leadSnap = await adminDb
        .collection(COLLECTIONS.LEADS)
        .where("mobile_number", "in", [last10, `91${last10}`, `+91${last10}`])
        .limit(1)
        .get();
      if (!leadSnap.empty) {
        leadId = leadSnap.docs[0].id;
        leadData = leadSnap.docs[0].data() as Record<string, any>;
      }
    }
  }

  if (!scope.isAdmin) {
    if (!canSalespersonAccessLead(leadData, scope.salespersonId)) {
      return {
        errorStatus: 403,
        errorMessage: "Forbidden: This WhatsApp conversation is not assigned to your account.",
        phone,
        sessionData,
        leadId,
        leadData,
      };
    }
  }

  return { phone, sessionData, leadId, leadData };
}

export async function getWhatsAppThread(rawPhone: string, scope: InboxScope) {
  const resolved = await resolveSessionAndAuthorizedLead(rawPhone, scope);
  if (resolved.errorStatus) {
    return { errorStatus: resolved.errorStatus, error: resolved.errorMessage };
  }

  const { phone, sessionData, leadId, leadData } = resolved;
  if (!sessionData && !leadData) {
    return { errorStatus: 404, error: "WhatsApp session not found." };
  }

  const sessionRef = adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(phone);
  const msgSnap = await sessionRef
    .collection("messages")
    .orderBy("created_at", "desc")
    .limit(120)
    .get();

  const messages: InboxMessageItem[] = msgSnap.docs
    .map((d) => {
      const m = d.data() as Record<string, any>;
      return {
        id: d.id,
        direction: (m.direction === "out" ? "out" : "in") as "in" | "out",
        sender_type: (m.sender_type || (m.direction === "out" ? "bot" : "customer")) as WhatsAppSenderType,
        ...(m.sender_name ? { sender_name: String(m.sender_name) } : {}),
        ...(m.sender_id ? { sender_id: String(m.sender_id) } : {}),
        type: String(m.type || "text"),
        body: String(m.body || ""),
        ...(m.media_id ? { media_id: String(m.media_id) } : {}),
        ...(m.document_url ? { document_url: String(m.document_url) } : {}),
        ...(m.document_filename ? { document_filename: String(m.document_filename) } : {}),
        ...(Array.isArray(m.interactive_options) ? { interactive_options: m.interactive_options.map(String) } : {}),
        ...(m.state_at_send ? { state_at_send: String(m.state_at_send) } : {}),
        created_at_iso:
          m.created_at_iso || toIsoStringSafe(m.created_at) || new Date(0).toISOString(),
      };
    })
    .reverse();

  // Clear unread counter on view while keeping needs_human_attention until handled or resumed
  if (sessionData && Number(sessionData.unread_count || 0) > 0) {
    await sessionRef.set({ unread_count: 0 }, { merge: true }).catch(() => {});
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
  const lang = String(sessionData?.language || leadData?.preferred_language || "en");

  let quotes: InboxQuoteSummary[] = [];
  if (leadId) {
    const quotesSnap = await adminDb
      .collection(COLLECTIONS.LEADS)
      .doc(leadId)
      .collection(SUBCOLLECTIONS.QUOTES)
      .orderBy("created_at", "desc")
      .limit(5)
      .get();

    quotes = quotesSnap.docs.map((d) => {
      const q = d.data() as Record<string, any>;
      return {
        id: d.id,
        package_title: String(q.package_title || q.brand || "CCTV Quotation"),
        total_payable: Number(q.total_payable || 0),
        status: String(q.status || "DRAFT"),
        created_at_iso: toIsoStringSafe(q.created_at) || new Date().toISOString(),
        pdf_url: `${baseUrl}/api/v1/leads/${leadId}/quotes/${d.id}/pdf?lang=${encodeURIComponent(lang)}`,
        portal_url: `${baseUrl}/quote/${leadId}?quoteId=${d.id}&lang=${encodeURIComponent(lang)}`,
      };
    });
  }

  const nowMs = Date.now();
  const win = computeCustomerWindow(sessionData || {}, nowMs);
  const deliveryStatus = getWhatsAppDeliveryStatus();

  const customerName =
    (sessionData?.customer_name && sessionData.customer_name !== "WhatsApp Customer"
      ? sessionData.customer_name
      : null) ||
    (leadData?.customer_name && leadData.customer_name !== "WhatsApp Customer"
      ? leadData.customer_name
      : null) ||
    formatDisplayPhone(phone);

  const mergedAnswers = {
    ...(leadData?.wizard_answers || {}),
    ...(sessionData?.wizard_answers || {}),
  };

  // Build chronological inline Website Events for the Unified Omnichannel Timeline
  const webEvents: InboxWebEvent[] = [];
  if (leadId && leadData) {
    const leadCreatedIso = toIsoStringSafe(leadData.created_at || leadData.createdAt);
    const originCh = String(leadData.origin_channel || leadData.channel || "web").toLowerCase();
    if (leadCreatedIso && originCh !== "whatsapp") {
      webEvents.push({
        id: `web_start_${leadId}`,
        title: "Website Wizard Session Started",
        subtitle: buildWizardSummary(leadData.wizard_answers, leadData),
        created_at_iso: leadCreatedIso,
        href: `/admin/leads/${leadId}`,
      });
    }
    for (const q of quotes) {
      webEvents.push({
        id: `web_quote_${q.id}`,
        title: `Saved Quote: ${q.package_title}`,
        subtitle: `${q.status} · 18% GST Incl.`,
        amount: q.total_payable,
        created_at_iso: q.created_at_iso,
        href: q.portal_url,
      });
    }
    const visitIso = toIsoStringSafe(leadData.site_visit_date);
    if (visitIso) {
      webEvents.push({
        id: `web_visit_${leadId}`,
        title: "Site Survey Scheduled",
        subtitle: String(leadData.site_visit_slot || "Engineer visit planned"),
        created_at_iso: visitIso,
        href: `/admin/leads/${leadId}`,
      });
    }
  }

  return {
    phone_number: phone,
    display_phone: formatDisplayPhone(phone),
    customer_name: customerName,
    state: String(sessionData?.state || "IDLE"),
    is_paused_for_agent: sessionData?.state === "PAUSED_FOR_AGENT",
    needs_human_attention: Boolean(sessionData?.needs_human_attention) || sessionData?.state === "PAUSED_FOR_AGENT",
    language: lang,
    language_label: (languageNames as Record<string, string>)[lang] || lang.toUpperCase(),
    wizard_answers: mergedAnswers,
    wizard_summary: buildWizardSummary(mergedAnswers, leadData),
    window_active: win.windowActive,
    window_expires_at_iso: win.windowExpiresIso,
    window_remaining_minutes: win.windowRemainingMinutes,
    last_customer_message_iso: win.lastCustomerIso,
    lead: leadId
      ? {
          id: leadId,
          status: leadData?.status || null,
          priority: leadData?.priority || null,
          address: formatAddressSafe(leadData?.address) || null,
          partner_id: sessionData?.partner_id || leadData?.partner_id || null,
          utm_source: sessionData?.utm_source || leadData?.utm_source || null,
          utm_campaign: sessionData?.utm_campaign || leadData?.utm_campaign || null,
          has_media_attachments: Boolean(leadData?.has_media_attachments || leadData?.competitor_quote_received),
          competitor_quote_media_id: leadData?.competitor_quote_media_id || null,
          total_payable: Number(leadData?.total_payable || leadData?.latest_quote_total || quotes[0]?.total_payable || 0),
          origin_channel: String(leadData?.origin_channel || leadData?.channel || "web"),
          last_sync_code: sessionData?.last_sync_code || leadData?.last_sync_code || null,
        }
      : null,
    quotes,
    web_events: webEvents.sort((a, b) => Date.parse(a.created_at_iso) - Date.parse(b.created_at_iso)),
    messages,
    providerMode: deliveryStatus.providerMode,
    liveDeliveryConfigured: deliveryStatus.liveDeliveryConfigured,
  };
}

export async function sendAgentWhatsAppReply(
  rawPhone: string,
  params: {
    text?: string;
    quoteId?: string;
    sendQuotePdf?: boolean;
    pauseBot?: boolean;
    senderName: string;
    senderId?: string;
  },
  scope: InboxScope
): Promise<{
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
  simulated?: boolean;
}> {
  const resolved = await resolveSessionAndAuthorizedLead(rawPhone, scope);
  if (resolved.errorStatus) {
    return { ok: false, status: resolved.errorStatus, error: resolved.errorMessage };
  }

  const { phone, sessionData, leadId, leadData } = resolved;
  const nowMs = Date.now();
  const win = computeCustomerWindow(sessionData || {}, nowMs);
  const deliveryStatus = getWhatsAppDeliveryStatus();
  const textBody = String(params.text || "").trim();

  if (!textBody && !params.sendQuotePdf) {
    return { ok: false, status: 400, error: "Message text or Quote PDF selection is required." };
  }

  // Enforce Meta 24-hour free customer window for freeform text messages
  if (!win.windowActive && textBody && !params.sendQuotePdf) {
    return {
      ok: false,
      status: 409,
      code: "WINDOW_EXPIRED",
      error:
        "24-hour customer reply window has expired. Send an official Quote PDF template or call customer via +91-9772699395.",
    };
  }

  const sessionRef = adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(phone);
  const currentState = String(sessionData?.state || "IDLE");
  let nextState = currentState;

  if (params.pauseBot && currentState !== "PAUSED_FOR_AGENT") {
    nextState = "PAUSED_FOR_AGENT";
    await sessionRef.set(
      {
        _prev_state_before_pause: currentState,
        state: "PAUSED_FOR_AGENT",
        needs_human_attention: false,
        updated_at: new Date(),
      },
      { merge: true }
    );
    await logWhatsAppChatMessage(phone, {
      direction: "out",
      sender_type: "system",
      sender_name: "Bot Control",
      type: "system",
      body: `⏸️ Automated bot paused — ${params.senderName} took over conversation`,
      state_at_send: "PAUSED_FOR_AGENT",
      lead_id: leadId || undefined,
    });
  }

  if (params.sendQuotePdf && leadId) {
    const quotesCol = adminDb.collection(COLLECTIONS.LEADS).doc(leadId).collection(SUBCOLLECTIONS.QUOTES);
    const quoteDoc = params.quoteId
      ? await quotesCol.doc(params.quoteId).get()
      : (await quotesCol.orderBy("created_at", "desc").limit(1).get()).docs[0];

    if (!quoteDoc || !quoteDoc.exists) {
      return { ok: false, status: 404, error: "No saved quotation PDF found for this lead." };
    }
    const qData = quoteDoc.data() as Record<string, any>;
    const lang = String(sessionData?.language || leadData?.preferred_language || "en");
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
    const pdfUrl = `${baseUrl}/api/v1/leads/${leadId}/quotes/${quoteDoc.id}/pdf?lang=${encodeURIComponent(lang)}`;
    const customerName = String(sessionData?.customer_name || leadData?.customer_name || "Customer");
    const totalPayable = Number(qData.total_payable || 0);

    if (win.windowActive) {
      const res = await sendOutboundWhatsAppPayload(
        MessageBuilder.document(
          phone,
          pdfUrl,
          `📄 ${qData.package_title || "TEAM CCTV Quotation"} — ₹${totalPayable.toLocaleString("en-IN")} (18% GST Paid)`,
          `TEAM_CCTV_Quotation_${quoteDoc.id}.pdf`
        ),
        {
          senderType: "agent",
          senderName: params.senderName,
          senderId: params.senderId,
          stateAtSend: nextState,
          leadId,
        }
      );
      if (!res.success) {
        return { ok: false, status: res.blockedByCap ? 429 : 502, error: res.error || "Failed to send Quote PDF." };
      }
    } else {
      const provider = new Msg91WhatsAppProvider();
      const tplRes = await provider.sendQuote({
        phone,
        customerName,
        pdfUrl,
        quoteId: quoteDoc.id,
        preferredLanguage: lang,
      });
      if (!tplRes.success) {
        return { ok: false, status: 502, error: tplRes.error || "Failed to send Quote PDF template." };
      }
    }
  }

  if (textBody) {
    const res = await sendOutboundWhatsAppPayload(MessageBuilder.text(phone, textBody), {
      senderType: "agent",
      senderName: params.senderName,
      senderId: params.senderId,
      stateAtSend: nextState,
      leadId: leadId || undefined,
    });
    if (!res.success) {
      return {
        ok: false,
        status: res.blockedByCap ? 429 : 502,
        error: res.error || "Failed to send WhatsApp reply.",
      };
    }
  }

  if (leadId) {
    await adminDb
      .collection(COLLECTIONS.LEADS)
      .doc(leadId)
      .update({
        last_whatsapp_at: new Date(),
        last_contacted_at: new Date(),
        updated_at: new Date(),
      })
      .catch(() => {});
  }

  return { ok: true, simulated: !deliveryStatus.liveDeliveryConfigured };
}

export async function toggleSessionBotPause(
  rawPhone: string,
  action: "pause_bot" | "resume_bot" | "mark_handled",
  actorName: string,
  scope: InboxScope
): Promise<{ ok: boolean; status?: number; error?: string; state?: string }> {
  const resolved = await resolveSessionAndAuthorizedLead(rawPhone, scope);
  if (resolved.errorStatus) {
    return { ok: false, status: resolved.errorStatus, error: resolved.errorMessage };
  }
  const { phone, sessionData, leadId } = resolved;
  const sessionRef = adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(phone);
  const currentState = String(sessionData?.state || "IDLE");

  if (action === "mark_handled") {
    await sessionRef.set({ unread_count: 0, needs_human_attention: false }, { merge: true });
    return { ok: true, state: currentState };
  }

  if (action === "pause_bot") {
    const prev = currentState !== "PAUSED_FOR_AGENT" ? currentState : (sessionData?._prev_state_before_pause || "GREETING");
    await sessionRef.set(
      {
        _prev_state_before_pause: prev,
        state: "PAUSED_FOR_AGENT",
        needs_human_attention: false,
        updated_at: new Date(),
      },
      { merge: true }
    );
    await logWhatsAppChatMessage(phone, {
      direction: "out",
      sender_type: "system",
      sender_name: "Bot Control",
      type: "system",
      body: `⏸️ Bot paused by ${actorName} (Human handover active)`,
      state_at_send: "PAUSED_FOR_AGENT",
      lead_id: leadId || undefined,
    });
    return { ok: true, state: "PAUSED_FOR_AGENT" };
  }

  // resume_bot
  const restored = String(sessionData?._prev_state_before_pause || "GREETING");
  const safeRestored = restored === "PAUSED_FOR_AGENT" ? "GREETING" : restored;
  await sessionRef.set(
    {
      state: safeRestored,
      needs_human_attention: false,
      updated_at: new Date(),
    },
    { merge: true }
  );
  await logWhatsAppChatMessage(phone, {
    direction: "out",
    sender_type: "system",
    sender_name: "Bot Control",
    type: "system",
    body: `▶️ Automated bot resumed by ${actorName} (State: ${safeRestored})`,
    state_at_send: safeRestored,
    lead_id: leadId || undefined,
  });
  return { ok: true, state: safeRestored };
}

/**
 * Zero-cost 24h Free Window Optimizer:
 * Sends 1 polite, interactive reminder to active sessions with 30–180 minutes left
 * in Meta's 24h free customer service window, saving paid template charges.
 */
export async function nudgeExpiringFreeWindows(
  nowMs: number = Date.now()
): Promise<{ checked: number; nudged: number }> {
  const snap = await adminDb
    .collection(COLLECTIONS.WHATSAPP_SESSIONS)
    .orderBy("last_message_at", "desc")
    .limit(80)
    .get();

  let checked = 0;
  let nudged = 0;

  for (const doc of snap.docs) {
    if (nudged >= 20) break;
    checked++;

    const s = doc.data() as Record<string, any>;
    const state = String(s.state || "IDLE");
    if (["IDLE", "COMPLETED", "PAUSED_FOR_AGENT"].includes(state)) continue;
    if (s.expiring_nudge_sent === true) continue;

    const win = computeCustomerWindow(s, nowMs);
    if (!win.windowActive || win.windowRemainingMinutes < 30 || win.windowRemainingMinutes > 180) {
      continue;
    }

    // Smart bot suppression: if customer moved back to Website more recently, skip stale WA nudge
    if (s.lead_id) {
      try {
        const lDoc = await adminDb.collection(COLLECTIONS.LEADS).doc(String(s.lead_id)).get();
        if (lDoc.exists) {
          const ld = lDoc.data() || {};
          const webAt = Date.parse(String(ld.web_last_active_at || ""));
          const waAt = Date.parse(String(win.lastCustomerIso || ""));
          if (!Number.isNaN(webAt) && !Number.isNaN(waAt) && webAt > waAt) {
            continue;
          }
        }
      } catch {}
    }

    const phone = normalizePhoneNumber(s.phone_number || doc.id);
    const lang = String(s.language || "en");
    const conv = getConversationalStrings(lang);
    const name =
      s.customer_name && s.customer_name !== "WhatsApp Customer" ? s.customer_name : "";

    const bodyText =
      lang === "hi"
        ? `नमस्ते${name ? ` ${name} जी` : ""}! 😊 क्या आपको अपने CCTV कोटेशन या कैमरा सेटअप में कोई और मदद चाहिए? आप चाहें तो अभी फ्री साइट विज़िट बुक कर सकते हैं या वेबसाइट पर सभी ब्रांड देख सकते हैं।`
        : `Hi${name ? ` ${name}` : ""}! 😊 Would you like any help finalizing your CCTV setup? You can book a free site visit or view all brand options anytime:`;

    const res = await sendOutboundWhatsAppPayload(
      MessageBuilder.buttons(phone, bodyText, [
        { id: "action_book_survey", title: (conv.btnFreeVisit || "📞 Free Site Visit").slice(0, 20) },
        { id: "open_web_studio", title: (conv.btnOpenStudio || "🌐 View on Web").slice(0, 20) },
      ]),
      {
        senderType: "bot",
        stateAtSend: state,
        leadId: s.lead_id || undefined,
      }
    );

    if (res.success) {
      nudged++;
      await doc.ref
        .set(
          {
            expiring_nudge_sent: true,
            expiring_nudge_at_iso: new Date(nowMs).toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }
  }

  return { checked, nudged };
}
