import { cleanEnvVar, cleanPhoneEnvVar } from "../env-utils";
import { recordServiceUsage, isHardStopActiveForCurrentPeriod } from "../billing/budget-tracker";
import { logWhatsAppChatMessage } from "./chat-logger";

export interface Msg91QuotePayload {
  phone: string;
  customerName: string;
  pdfUrl: string;
  quoteId: string;
  preferredLanguage?: string;
}

export interface Msg91InvoicePayload {
  phone: string;
  customerName: string;
  pdfUrl: string;
  amount: number;
  preferredLanguage?: string;
}


export interface Msg91FollowupPayload {
  phone: string;
  customerName: string;
  amount: string | number;
  preferredLanguage?: string;
}

export interface Msg91SurveyPayload {
  phone: string;
  customerName: string;
  date: string;
  timeSlot: string;
  preferredLanguage?: string;
}

function namedParam(parameter_name: string, text: string | number) {
  return { type: "text", parameter_name, text: String(text ?? "") };
}

export class Msg91WhatsAppProvider {
  async sendNegotiationNudge(payload: Msg91FollowupPayload) {
    console.log(`[MSG91] Routing negotiation nudge via approved cctv_quote_followup for ${payload.phone}`);
    return this.sendQuoteFollowup(payload);
  }

  async sendQuoteFollowup(payload: Msg91FollowupPayload) {
    console.log(`[MSG91] Sending quote followup to ${payload.phone}`);
    
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;

    const msg91Payload = {
      to,
      type: "template",
      template: {
        name: "cctv_quote_followup",
        language: { code: "en", policy: "deterministic" },
        components: [
          {
            type: "body",
            parameters: [
              namedParam("name", payload.customerName || "Customer"),
              namedParam("amount", payload.amount || "your custom price"),
            ]
          }
        ]
      }
    };

    return this.sendMessage(msg91Payload);
  }

  private authKey: string;
  private fromNumber: string;
  private baseUrl = "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/";

  constructor() {
    this.authKey = cleanEnvVar(process.env.MSG91_AUTH_KEY);
    this.fromNumber = cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);
  }

  private async sendMessage(payload: any, options?: { isAuthOtp?: boolean }): Promise<{ success: boolean; messageId?: string; error?: string; missingCredentials?: boolean }> {
    const authKey = this.authKey || cleanEnvVar(process.env.MSG91_AUTH_KEY);
    const fromNumber = this.fromNumber || cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);

    if (!authKey || !fromNumber) {
      return { success: false, missingCredentials: true, error: "Missing MSG91 credentials" };
    }

    const hardStop = await isHardStopActiveForCurrentPeriod({ isAuthOtp: options?.isAuthOtp });
    if (hardStop.active) {
      return { success: false, error: hardStop.reason || "Monthly hard budget cap reached." };
    }

    try {
      const response = await fetch(this.baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "accept": "application/json",
          "authkey": authKey
        },
        body: JSON.stringify({
          integrated_number: fromNumber,
          content_type: "template",
          payload: payload
        })
      });

      const rawText = await response.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!response.ok || data?.hasError || data?.status === "fail") {
        const errorDetail =
          (typeof data?.errors === "string" && data.errors) ||
          (data?.errors && JSON.stringify(data.errors)) ||
          data?.message ||
          rawText ||
          `HTTP ${response.status}`;
        return { success: false, error: errorDetail };
      }

      await recordServiceUsage("whatsapp_messages", 1);

      const templateName = String(payload?.template?.name || "template");
      const components: any[] = Array.isArray(payload?.template?.components) ? payload.template.components : [];
      const docParam = components
        .filter((c) => c?.type === "header")
        .flatMap((c) => (Array.isArray(c?.parameters) ? c.parameters : []))
        .find((p) => p?.type === "document")?.document;
      const bodyParams = components
        .filter((c) => c?.type === "body")
        .flatMap((c) => (Array.isArray(c?.parameters) ? c.parameters : []))
        .map((p) => String(p?.text || ""))
        .filter(Boolean);
      const previewBody = options?.isAuthOtp
        ? `🔐 Verification OTP dispatched (${templateName}: ****)`
        : `📣 Template [${templateName}]${bodyParams.length ? `: ${bodyParams.join(" • ")}` : ""}`;

      if (payload?.to) {
        await logWhatsAppChatMessage(payload.to, {
          direction: "out",
          sender_type: "template",
          sender_name: templateName,
          type: docParam?.link ? "document" : "template",
          body: previewBody,
          ...(docParam?.link ? { document_url: String(docParam.link) } : {}),
          ...(docParam?.filename ? { document_filename: String(docParam.filename) } : {}),
        });
      }

      return {
        success: true,
        messageId: data?.data?.message_uuid || data?.msgId || data?.message_uuid,
      };
    } catch (error: any) {
      return { success: false, error: error?.message || "Network error" };
    }
  }

  async sendOtpTemplate(phone: string, otp: string) {
    let to = String(phone).replace(/\D/g, "");
    if (to.length === 10) to = `91${to}`;
    if (!to) return { success: false, error: "Missing phone number" };

    return this.sendMessage({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: "cctv_update",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: [{ type: "text", text: otp }]
          }
        ]
      }
    }, { isAuthOtp: true });
  }

  async sendQuote(payload: Msg91QuotePayload) {
    console.log(`[MSG91] Sending quote PDF to ${payload.phone}`);
    
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;

    const msg91Payload = {
      to,
      type: "template",
      template: {
        name: "cctv_quote_pdf",
        language: { code: "en", policy: "deterministic" },
        components: [
          {
            type: "header",
            parameters: [
              {
                type: "document",
                document: {
                  link: payload.pdfUrl,
                  filename: `CCTV-Quote-${payload.quoteId}.pdf`
                }
              }
            ]
          },
          {
            type: "body",
            parameters: [
              namedParam("name", payload.customerName || "Customer")
            ]
          }
        ]
      }
    };

    return this.sendMessage(msg91Payload);
  }

  async sendInvoice(payload: Msg91InvoicePayload) {
    console.log(`[MSG91] Sending invoice PDF to ${payload.phone}`);
    
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;

    const msg91Payload = {
      to,
      type: "template",
      template: {
        name: "cctv_invoice_pdf",
        language: { code: "en", policy: "deterministic" },
        components: [
          {
            type: "header",
            parameters: [
              {
                type: "document",
                document: {
                  link: payload.pdfUrl,
                  filename: `Tax-Invoice.pdf`
                }
              }
            ]
          },
          {
            type: "body",
            parameters: [
              namedParam("name", payload.customerName || "Customer"),
              namedParam("amount", payload.amount)
            ]
          }
        ]
      }
    };

    return this.sendMessage(msg91Payload);
  }

  async sendSurveyConfirm(payload: Msg91SurveyPayload) {
    console.log(`[MSG91] Sending survey confirmation to ${payload.phone}`);
    
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;

    const msg91Payload = {
      to,
      type: "template",
      template: {
        name: "cctv_survey_confirm",
        language: { code: "en", policy: "deterministic" },
        components: [
          {
            type: "body",
            parameters: [
              namedParam("name", payload.customerName || "Customer"),
              namedParam("date", payload.date),
              namedParam("time", payload.timeSlot)
            ]
          }
        ]
      }
    };

    return this.sendMessage(msg91Payload);
  }
  async sendJobAlert(payload: {
    phone: string;
    recipientName: string;      // {{name}} - Installer / Salesperson / Surveyor name
    jobType: string;            // {{jobtype}} - e.g. "CCTV Installation", "Site Survey", "New Sales Lead"
    customer: string;           // {{customer}} - e.g. "Rahul Sharma (+919829012345)"
    customerAddress: string;    // {{address}} - Site address
    scheduledDate: string;      // {{date}} - e.g. "27-Sept-2026 at 11:00 AM"
  }) {
    console.log(`[MSG91] Sending ${payload.jobType} alert to ${payload.phone}`);
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_job_alert", language: { code: "en", policy: "deterministic" },
        components: [{ type: "body", parameters: [
          namedParam("name", payload.recipientName),
          namedParam("jobtype", payload.jobType),
          namedParam("customer", payload.customer),
          namedParam("address", payload.customerAddress),
          namedParam("date", payload.scheduledDate)
        ]}]
      }
    });
  }

  async sendLeadWelcome(payload: { phone: string, customerName: string, configDetails: string, preferredLanguage?: string }) {
    console.log(`[MSG91] Sending lead welcome to ${payload.phone}`);
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_lead_welcome", language: { code: "en", policy: "deterministic" },
        components: [{ type: "body", parameters: [
          namedParam("name", payload.customerName || "Customer"),
          namedParam("project", payload.configDetails)
        ]}]
      }
    });
  }

  async sendRefundInitiated(payload: { phone: string, customerName: string, amount: number, orderId: string }) {
    console.log(`[MSG91] Sending refund alert to ${payload.phone}`);
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_refund_initiated", language: { code: "en", policy: "deterministic" },
        components: [{ type: "body", parameters: [
          namedParam("name", payload.customerName || "Customer"),
          namedParam("amount", payload.amount),
          namedParam("order_id", payload.orderId)
        ]}]
      }
    });
  }

  async sendSalesLeadAlert(payload: { adminPhone: string, adminName: string, customerName: string, customerPhone: string, requirement: string }) {
    console.log(`[MSG91] Sending sales lead alert to ${payload.adminPhone}`);
    let to = payload.adminPhone.replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_sales_lead", language: { code: "en", policy: "deterministic" },
        components: [{ type: "body", parameters: [
          namedParam("name", payload.adminName || "Sales Team"),
          namedParam("customer", payload.customerName),
          namedParam("phone", payload.customerPhone),
          namedParam("requirement", payload.requirement)
        ]}]
      }
    });
  }

  async sendPromoterEarned(payload: { phone: string, promoterName: string, customerName: string, amount: number }) {
    console.log(`[MSG91] Sending promoter earned alert to ${payload.phone}`);
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_promoter_earned", language: { code: "en", policy: "deterministic" },
        components: [{ type: "body", parameters: [
          namedParam("name", payload.promoterName),
          namedParam("customer", payload.customerName),
          namedParam("amount", payload.amount)
        ]}]
      }
    });
  }

  async sendFeedbackRequest(payload: { phone: string, customerName: string, leadId: string }) {
    console.log(`[MSG91] Sending feedback request to ${payload.phone}`);
    if (!payload.phone) return { success: false, error: 'Missing phone number' };
    let to = String(payload.phone).replace(/[^0-9]/g, '');
    if (to.length === 10) to = `91${to}`;
    return this.sendMessage({
      to, type: "template", template: {
        name: "cctv_feedback_request", language: { code: "en", policy: "deterministic" },
        components: [
          {
            type: "body",
            parameters: [
              namedParam("name", payload.customerName || "Customer")
            ]
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [
              { type: "text", text: payload.leadId }
            ]
          }
        ]
      }
    });
  }

  async sendReviewAndReferral(payload: { phone: string, customerName: string, referralCode: string, reviewLink: string, leadId?: string }) {
    console.log(`[MSG91] Routing Review & Referral via approved cctv_feedback_request to ${payload.phone}`);
    return this.sendFeedbackRequest({
      phone: payload.phone,
      customerName: payload.customerName,
      leadId: payload.leadId || payload.referralCode,
    });
  }

}

export const msg91 = new Msg91WhatsAppProvider();

export async function sendWarrantyActiveAlert(phone: string, name: string, years: string, link: string) {
  const provider = new Msg91WhatsAppProvider();
  
  let to = phone.replace(/[^0-9]/g, '');
  if (to.length === 10) to = `91${to}`;

  const msg91Payload = {
    to,
    type: "template",
    template: {
      name: "cctv_warranty_active",
      language: { code: "en", policy: "deterministic" },
      components: [
        {
          type: "body",
          parameters: [
            namedParam("name", name),
            namedParam("years", years),
            namedParam("link", link)
          ]
        }
      ]
    }
  };

  return provider["sendMessage"](msg91Payload);
}
