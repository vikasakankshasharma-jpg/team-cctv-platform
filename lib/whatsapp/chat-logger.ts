/**
 * @file lib/whatsapp/chat-logger.ts
 * @description Shared WhatsApp transcript persistence and unified MSG91/Meta outbound transport.
 * Logs every inbound & outbound message in `whatsapp_sessions/{phone}/messages` so Admin and
 * Salesperson portals can render an authentic Business WhatsApp Web inbox with 24h window tracking.
 */

import { adminDb } from "../firebase-admin";
import { COLLECTIONS } from "../constants";
import { cleanEnvVar, cleanPhoneEnvVar } from "../env-utils";
import { isHardStopActiveForCurrentPeriod, recordServiceUsage } from "../billing/budget-tracker";
import { normalizePhoneNumber } from "./deduplication";

export type WhatsAppSenderType = "customer" | "bot" | "agent" | "template" | "system";

export interface WhatsAppChatLogInput {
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
  lead_id?: string;
  customer_name?: string;
  partner_id?: string;
  language?: string;
}

export interface WhatsAppMessagePayloadLike {
  to: string;
  type: "text" | "interactive" | "document" | string;
  text?: { body?: string };
  interactive?: any;
  document?: { link?: string; caption?: string; filename?: string };
}

export interface OutboundSendMeta {
  senderType?: WhatsAppSenderType;
  senderName?: string;
  senderId?: string;
  stateAtSend?: string;
  leadId?: string;
}

export function extractPayloadPreview(msg: WhatsAppMessagePayloadLike): {
  body: string;
  interactive_options?: string[];
  document_url?: string;
  document_filename?: string;
} {
  if (msg.type === "text") {
    return { body: String(msg.text?.body || "") };
  }
  if (msg.type === "document") {
    return {
      body: String(msg.document?.caption || msg.document?.filename || "Sent PDF document"),
      document_url: msg.document?.link,
      document_filename: msg.document?.filename,
    };
  }
  if (msg.type === "interactive" && msg.interactive) {
    const bodyText = String(msg.interactive?.body?.text || "");
    const btnOptions: string[] = Array.isArray(msg.interactive?.action?.buttons)
      ? msg.interactive.action.buttons.map((b: any) => String(b?.reply?.title || b?.title || "")).filter(Boolean)
      : [];
    const listOptions: string[] = Array.isArray(msg.interactive?.action?.sections)
      ? msg.interactive.action.sections
          .flatMap((s: any) => (Array.isArray(s?.rows) ? s.rows.map((r: any) => String(r?.title || "")) : []))
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const options = btnOptions.length > 0 ? btnOptions : listOptions;
    return {
      body: bodyText || (options.length > 0 ? options.join(" | ") : "Interactive message"),
      ...(options.length > 0 ? { interactive_options: options } : {}),
    };
  }
  return { body: `[${msg.type || "message"}]` };
}

/**
 * Persists a single chat turn into `whatsapp_sessions/{phone}/messages` and updates
 * lightweight preview/window metadata on the parent session doc.
 * Safe no-op on non-fatal Firestore errors so bot latency/resilience is never harmed.
 */
export async function logWhatsAppChatMessage(rawPhone: string, entry: WhatsAppChatLogInput): Promise<string | null> {
  try {
    if (!adminDb || !rawPhone) return null;
    const phone = normalizePhoneNumber(rawPhone);
    if (!phone || phone.length < 10) return null;

    const now = new Date();
    const sessionRef = adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(phone);
    const cleanBody = String(entry.body || "").slice(0, 2000);
    const preview = cleanBody.replace(/\s+/g, " ").trim().slice(0, 140);

    const msgDoc: Record<string, any> = {
      phone_number: phone,
      direction: entry.direction,
      sender_type: entry.sender_type,
      type: entry.type || "text",
      body: cleanBody,
      created_at: now,
      created_at_iso: now.toISOString(),
    };
    if (entry.sender_name) msgDoc.sender_name = entry.sender_name;
    if (entry.sender_id) msgDoc.sender_id = entry.sender_id;
    if (entry.media_id) msgDoc.media_id = entry.media_id;
    if (entry.document_url) msgDoc.document_url = entry.document_url;
    if (entry.document_filename) msgDoc.document_filename = entry.document_filename;
    if (entry.interactive_options?.length) msgDoc.interactive_options = entry.interactive_options;
    if (entry.state_at_send) msgDoc.state_at_send = entry.state_at_send;
    if (entry.lead_id) msgDoc.lead_id = entry.lead_id;

    const addedRef = await sessionRef.collection("messages").add(msgDoc);

    // Update parent session metadata non-destructively (creates doc if missing e.g. outbound template)
    const snap = await sessionRef.get();
    const prevData = snap.exists ? (snap.data() as Record<string, any>) : {};
    const prevUnread = Number(prevData?.unread_count || 0);

    const sessionUpdate: Record<string, any> = {
      phone_number: phone,
      last_message_preview: preview || `[${entry.type}]`,
      last_message_direction: entry.direction,
      last_message_sender: entry.sender_type,
      last_message_at: now,
      last_message_at_iso: now.toISOString(),
    };

    if (!snap.exists) {
      sessionUpdate.state = entry.state_at_send || "IDLE";
      sessionUpdate.wizard_answers = {};
      sessionUpdate.created_at = now;
    }
    if (entry.customer_name && entry.customer_name !== "WhatsApp Customer") {
      sessionUpdate.customer_name = entry.customer_name;
    }
    if (entry.lead_id && !prevData?.lead_id) {
      sessionUpdate.lead_id = entry.lead_id;
    }
    if (entry.partner_id && !prevData?.partner_id) {
      sessionUpdate.partner_id = entry.partner_id;
    }
    if (entry.language && !prevData?.language) {
      sessionUpdate.language = entry.language;
    }

    if (entry.direction === "in") {
      sessionUpdate.last_customer_message_at = now;
      sessionUpdate.last_customer_message_iso = now.toISOString();
      sessionUpdate.unread_count = prevUnread + 1;
      sessionUpdate.expiring_nudge_sent = false;
      if (prevData?.state === "PAUSED_FOR_AGENT") {
        sessionUpdate.needs_human_attention = true;
      }
    } else if (entry.sender_type === "agent") {
      sessionUpdate.unread_count = 0;
      sessionUpdate.needs_human_attention = false;
      sessionUpdate.last_agent_reply_at = now;
      sessionUpdate.last_agent_name = entry.sender_name || "Staff";
    }

    await sessionRef.set(sessionUpdate, { merge: true });
    return addedRef.id;
  } catch (err) {
    console.warn("[chat-logger] Failed to log WhatsApp message:", err);
    return null;
  }
}

/**
 * Unified outbound transport via MSG91 or Meta Cloud API with ₹1,000 hard-stop check,
 * usage telemetry, and automatic chat transcript logging.
 */
export async function sendOutboundWhatsAppPayload(
  msg: WhatsAppMessagePayloadLike,
  meta: OutboundSendMeta = {}
): Promise<{ success: boolean; error?: string; blockedByCap?: boolean }> {
  const hardStop = await isHardStopActiveForCurrentPeriod();
  if (hardStop.active) {
    console.warn(`🛑 [Auto-Stopper] Blocked outbound WhatsApp message: ${hardStop.reason}`);
    return { success: false, blockedByCap: true, error: hardStop.reason };
  }

  const whatsappPhoneId = cleanPhoneEnvVar(process.env.WHATSAPP_PHONE_ID || process.env.WA_PHONE_NUMBER_ID);
  const whatsappToken = cleanEnvVar(process.env.WHATSAPP_TOKEN || process.env.WA_ACCESS_TOKEN);
  const msg91AuthKey = cleanEnvVar(process.env.MSG91_AUTH_KEY);
  const msg91FromNumber = cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);
  const providerPref = cleanEnvVar(process.env.WHATSAPP_PROVIDER).toLowerCase();

  const useMsg91 = providerPref === "msg91" || (!!msg91AuthKey && providerPref !== "meta");
  const extracted = extractPayloadPreview(msg);

  if (useMsg91 && msg91AuthKey && msg91FromNumber) {
    try {
      const msg91Payload: any = {
        integrated_number: msg91FromNumber,
        recipient_number: msg.to,
        content_type: msg.type || "text",
        payload: msg,
      };

      if (msg.type === "text" && msg.text?.body) {
        msg91Payload.text = msg.text.body;
      } else if (msg.type === "interactive" && msg.interactive) {
        msg91Payload.interactive = msg.interactive;
      } else if (msg.type === "document" && msg.document) {
        msg91Payload.document = msg.document;
      }

      const res = await fetch("https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "authkey": msg91AuthKey,
        },
        body: JSON.stringify(msg91Payload),
      });
      const resText = await res.text();
      console.log(`[MSG91 Outbound Response]: HTTP ${res.status}`, resText);
      if (res.ok) {
        await recordServiceUsage("whatsapp_messages", 1);
        await logWhatsAppChatMessage(msg.to, {
          direction: "out",
          sender_type: meta.senderType || "bot",
          sender_name: meta.senderName,
          sender_id: meta.senderId,
          type: msg.type || "text",
          body: extracted.body,
          document_url: extracted.document_url,
          document_filename: extracted.document_filename,
          interactive_options: extracted.interactive_options,
          state_at_send: meta.stateAtSend,
          lead_id: meta.leadId,
        });
        return { success: true };
      }
      return { success: false, error: `MSG91 HTTP ${res.status}: ${resText.slice(0, 160)}` };
    } catch (e: any) {
      console.error("🔥 Failed to send WhatsApp message via MSG91:", e);
      return { success: false, error: e?.message || "MSG91 network error" };
    }
  }

  if (whatsappPhoneId && whatsappToken) {
    try {
      const res = await fetch(`https://graph.facebook.com/v20.0/${whatsappPhoneId}/messages`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${whatsappToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(msg),
      });
      if (res.ok) {
        await recordServiceUsage("whatsapp_messages", 1);
        await logWhatsAppChatMessage(msg.to, {
          direction: "out",
          sender_type: meta.senderType || "bot",
          sender_name: meta.senderName,
          sender_id: meta.senderId,
          type: msg.type || "text",
          body: extracted.body,
          document_url: extracted.document_url,
          document_filename: extracted.document_filename,
          interactive_options: extracted.interactive_options,
          state_at_send: meta.stateAtSend,
          lead_id: meta.leadId,
        });
        return { success: true };
      }
      const errText = await res.text().catch(() => "");
      return { success: false, error: `Meta HTTP ${res.status}: ${errText.slice(0, 160)}` };
    } catch (e: any) {
      console.error("🔥 Failed to send WhatsApp message via Meta Cloud API:", e);
      return { success: false, error: e?.message || "Meta API network error" };
    }
  }

  console.warn("⚠️ [WhatsApp Simulated] Neither Meta Cloud API nor MSG91 credentials found. Payload:", JSON.stringify(msg, null, 2));
  await logWhatsAppChatMessage(msg.to, {
    direction: "out",
    sender_type: meta.senderType || "bot",
    sender_name: meta.senderName,
    sender_id: meta.senderId,
    type: msg.type || "text",
    body: `[SIMULATED] ${extracted.body}`,
    document_url: extracted.document_url,
    document_filename: extracted.document_filename,
    interactive_options: extracted.interactive_options,
    state_at_send: meta.stateAtSend,
    lead_id: meta.leadId,
  });
  return { success: true };
}
