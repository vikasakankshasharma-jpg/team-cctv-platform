import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { Msg91WhatsAppProvider } from "@/lib/whatsapp/msg91-provider";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> }
) {
  try {
    const rl = await rateLimit(request, 5, 60_000);
    if (!rl.success) {
      return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
    }

    const { quoteId } = await params;
    const body = await request.json().catch(() => ({}));
    const { testMode } = body || {};

    if (!quoteId || !/^[A-Za-z0-9_-]{4,128}$/.test(quoteId)) {
      return NextResponse.json({ success: false, message: "Invalid quoteId" }, { status: 400 });
    }

    // 1. Fetch Quote Snapshot
    const doc = await adminDb.collection("quotes").doc(quoteId).get();
    if (!doc.exists) {
      return NextResponse.json({ success: false, message: "Quote not found" }, { status: 404 });
    }
    const quote = doc.data() as any;

    // 2. Idempotency Check
    const existingDelivery = await adminDb.collection("quoteDeliveries")
      .where("quoteId", "==", quoteId)
      .where("channel", "==", "whatsapp")
      .where("status", "==", "sent")
      .limit(1)
      .get();

    if (!existingDelivery.empty) {
      return NextResponse.json({ 
        success: true, 
        message: "WhatsApp message already sent previously.",
        idempotent: true
      });
    }

    // 3. Send via WhatsApp Provider
    let deliveryResult: { success: boolean; messageId?: string; error?: string } = { success: false, messageId: "", error: "" };
    
    if (testMode && process.env.NODE_ENV !== "production") {
      deliveryResult = { success: true, messageId: `mock_${Date.now()}`, error: "" };
    } else {
      const waProvider = new Msg91WhatsAppProvider();
      
      let phone = quote.customer_mobile || quote.mobile_number || quote.phone;
      
      // Fallback to lead document if phone is still missing
      if (!phone && quote.lead_id) {
        const leadDoc = await adminDb.collection("leads").doc(quote.lead_id).get();
        if (leadDoc.exists) {
          const leadData = leadDoc.data();
          phone = leadData?.mobile_number || leadData?.customer_mobile || leadData?.phone;
        }
      }

      if (!phone) {
        return NextResponse.json({ success: false, message: "Customer phone number not found in quote or lead" }, { status: 400 });
      }

      const { resolveCustomerLocale } = await import("@/lib/whatsapp/customer-notifications-i18n");
      const custLocale = await resolveCustomerLocale({ quoteData: quote, leadId: quote.lead_id, phone });
      // Strictly construct PDF URL from canonical origin (prevents WhatsApp phishing link relay)
      const canonicalBase = (process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com").replace(/\/+$/, "");
      const localizedPdfUrl = `${canonicalBase}/api/quote/${encodeURIComponent(quoteId)}/download?lang=${encodeURIComponent(custLocale)}`;

      deliveryResult = await waProvider.sendQuote({
        phone,
        customerName: quote.customer_name || 'Customer',
        quoteId,
        pdfUrl: localizedPdfUrl,
        preferredLanguage: custLocale,
      });
    }

    // 4. Save Delivery Record
    const deliveryRecord: any = {
      quoteId,
      channel: "whatsapp",
      status: deliveryResult.success ? "sent" : "failed",
      providerMessageId: deliveryResult.messageId,
      errorDetail: deliveryResult.error,
      sentAt: new Date().toISOString()
    };

    await adminDb.collection("quoteDeliveries").add(deliveryRecord);

    // 5. Update Quote Status
    if (deliveryResult.success) {
      await adminDb.collection("quotes").doc(quoteId).update({
        status: "SENT"
      });
      return NextResponse.json({ success: true, message: "WhatsApp sent successfully" });
    } else {
      await adminDb.collection("quotes").doc(quoteId).update({
        status: "WHATSAPP_FAILED"
      });
      return NextResponse.json({ success: false, message: deliveryResult.error || "WhatsApp delivery failed" }, { status: 500 });
    }

  } catch (error: any) {
    console.error("WhatsApp delivery error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}




