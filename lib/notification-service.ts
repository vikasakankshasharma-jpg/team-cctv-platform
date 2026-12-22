import { cleanEnvVar, cleanPhoneEnvVar } from "@/lib/env-utils";
import { isHardStopActiveForCurrentPeriod, recordServiceUsage } from "@/lib/billing/budget-tracker";
import { logWhatsAppChatMessage } from "@/lib/whatsapp/chat-logger";

async function dispatchWhatsAppText(toPhone: string, message: string, enforceBudgetCap: boolean): Promise<boolean> {
  if (enforceBudgetCap) {
    const hardStop = await isHardStopActiveForCurrentPeriod();
    if (hardStop.active) {
      console.warn(`🛑 [Notification Auto-Stopper] Blocked outbound WhatsApp to ${toPhone}: ${hardStop.reason}`);
      return false;
    }
  }

  const formattedPhone = toPhone.replace(/\D/g, "");
  const finalPhone = formattedPhone.startsWith("91") ? formattedPhone : `91${formattedPhone}`;

  const msg91AuthKey = cleanEnvVar(process.env.MSG91_AUTH_KEY);
  const msg91FromNumber = cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);
  const providerPref = cleanEnvVar(process.env.WHATSAPP_PROVIDER).toLowerCase();
  const whatsappPhoneId = cleanPhoneEnvVar(process.env.WHATSAPP_PHONE_ID);
  const whatsappToken = cleanEnvVar(process.env.WHATSAPP_TOKEN);

  const useMsg91 = providerPref === "msg91" || (!!msg91AuthKey && !!msg91FromNumber && providerPref !== "meta");

  if (useMsg91 && msg91AuthKey && msg91FromNumber) {
    const res = await fetch("https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "authkey": msg91AuthKey,
      },
      body: JSON.stringify({
        integrated_number: msg91FromNumber,
        recipient_number: finalPhone,
        content_type: "text",
        text: message,
        payload: {
          messaging_product: "whatsapp",
          to: finalPhone,
          type: "text",
          text: { body: message },
        },
      }),
    });
    if (res.ok) {
      await recordServiceUsage("whatsapp_messages", 1);
      console.log(`✅ MSG91 WhatsApp sent to ${finalPhone}`);
      return true;
    }
    console.warn(`⚠️ MSG91 WhatsApp failed (${res.status}) for ${finalPhone}`);
    return false;
  }

  if (whatsappPhoneId && whatsappToken) {
    const res = await fetch(`https://graph.facebook.com/v17.0/${whatsappPhoneId}/messages`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${whatsappToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: finalPhone,
        type: "text",
        text: { body: message },
      }),
    });
    if (res.ok) {
      await recordServiceUsage("whatsapp_messages", 1);
      console.log(`✅ Meta WhatsApp sent to ${finalPhone}`);
      return true;
    }
    console.warn(`⚠️ Meta WhatsApp failed (${res.status}) for ${finalPhone}`);
    return false;
  }

  return false;
}

/**
 * Notification Service
 * Used to dispatch critical alerts (e.g., new leads, error thresholds) to admins.
 */
export async function sendAdminNotification(message: string) {
  try {
    const slackWebhookUrl = cleanEnvVar(process.env.SLACK_WEBHOOK_URL);
    const rawAdminPhones = [
      cleanEnvVar(process.env.ADMIN_WHATSAPP_NUMBER),
      cleanEnvVar(process.env.BACKEND_WHATSAPP_NUMBER),
    ]
      .filter(Boolean)
      .join(",");

    const targetPhones = Array.from(
      new Set(
        rawAdminPhones
          .split(/[,\s;]+/)
          .map((p) => cleanPhoneEnvVar(p))
          .filter((p) => p.length >= 10)
      )
    );
    if (targetPhones.length === 0) {
      targetPhones.push("919772699395");
    }

    // 1. WhatsApp Priority (sends to Admin + optional Backend team numbers)
    let anySent = false;
    await Promise.all(
      targetPhones.map(async (phone) => {
        const ok = await dispatchWhatsAppText(phone, message, false);
        if (ok) anySent = true;
      })
    );
    if (anySent) return;

    // 2. Slack Fallback
    if (slackWebhookUrl) {
      await fetch(slackWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message }),
      });
      console.log("✅ Slack Notification dispatched.");
      return;
    }

    // 3. Graceful Simulation
    console.warn("⚠️ [Notification Simulated] API Keys missing. Targets:", targetPhones.join(", "), "Message:", message);

  } catch (error) {
    console.error("🔥 Notification Dispatch Error:", error);
  }
}

export async function sendCustomerWhatsApp(phone: string, message: string) {
  try {
    if (!phone) return false;
    const sent = await dispatchWhatsAppText(phone, message, true);
    if (sent) {
      await logWhatsAppChatMessage(phone, {
        direction: "out",
        sender_type: "system",
        sender_name: "System Notification",
        type: "text",
        body: message,
      });
      return true;
    }
    console.warn("⚠️ [WhatsApp Simulated] Keys missing or blocked. Target:", phone, "Message:", message);
    return false;
  } catch (error) {
    console.error("🔥 Customer WhatsApp Error:", error);
    return false;
  }
}
