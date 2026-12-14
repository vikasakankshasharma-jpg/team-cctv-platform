import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { quoteId, leadId, notes = {} } = body;

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json(
        { success: false, error: "quoteId is required" },
        { status: 400 }
      );
    }

    // Resolve Quote OR Lead directly (needed when customer pays site visit fee before quote exists)
    let quoteRef: any = null;
    let quoteSnap: any = null;
    let quoteData: any = {};

    const directQuoteRef = adminDb.collection("quotes").doc(quoteId);
    const directQuoteSnap = await directQuoteRef.get();
    if (directQuoteSnap.exists) {
      quoteRef = directQuoteRef;
      quoteSnap = directQuoteSnap;
    } else if (leadId) {
      const subQuoteRef = adminDb.collection("leads").doc(leadId).collection("quotes").doc(quoteId);
      const subQuoteSnap = await subQuoteRef.get();
      if (subQuoteSnap.exists) {
        quoteRef = subQuoteRef;
        quoteSnap = subQuoteSnap;
      }
    }

    const effectiveLeadId = leadId || (quoteSnap?.data() as any)?.lead_id || (quoteSnap?.data() as any)?.leadId || quoteId;
    const leadDocSnap = await adminDb.collection("leads").doc(effectiveLeadId).get();
    const leadData = leadDocSnap.exists ? (leadDocSnap.data() as any) : {};

    let paymentType = body.paymentType;
    if (quoteSnap?.exists) {
      quoteData = quoteSnap.data() as any;
    } else if (paymentType === "site_visit_fee" && leadDocSnap.exists) {
      quoteRef = leadDocSnap.ref;
      quoteData = leadData;
    } else {
      return NextResponse.json(
        { success: false, error: "Quote not found" },
        { status: 404 }
      );
    }

    // 2. Prevent Double Payments (but allow BOOKED quotes to pay delivery/installation stages)
    if (quoteData.status === "PAID" || quoteData.payment_status === "captured" || quoteData.payment_status === "paid") {
      return NextResponse.json(
        { success: false, error: "Quote has already been fully paid" },
        { status: 400 }
      );
    }

    // 3. Enforce Quote Expiration (e.g. 7 days)
    if (quoteData.validUntil) {
      const expiry = new Date(quoteData.validUntil).getTime();
      if (!isNaN(expiry) && Date.now() > expiry) {
        return NextResponse.json(
          { success: false, error: "Quote has expired and cannot be paid" },
          { status: 400 }
        );
      }
    }

    // 4. Compute Amount Authoritatively from Quote Snapshot (accounting for any Paid Visit Fee Adjustment)
    const rawServerAmount = Number(
      quoteData.pricingSnapshot?.total_payable ??
      quoteData.total_payable ??
      quoteData.total ??
      0
    );
    const visitCreditApplied = Number(quoteData.visit_fee_credit_applied ?? 0);
    const visitAdjMode = quoteData.visit_fee_adjustment_mode || leadData?.visit_adjustment_mode || "discount_adjustment";
    const serverAmount =
      visitCreditApplied > 0 && visitAdjMode !== "refund_to_source"
        ? Math.max(500, rawServerAmount - visitCreditApplied)
        : rawServerAmount;

    if (!paymentType) {
      if (body.applyUpfrontDiscount === true) {
        paymentType = "full_discount";
      } else if (body.isTokenBooking === true || Number(body.amount) === 500) {
        paymentType = "advance";
      } else {
        paymentType = "full";
      }
    }

    let chargeAmount = serverAmount;
    if (paymentType === "site_visit_fee") {
      chargeAmount = Number(quoteData.visit_charge ?? leadData?.visit_charge ?? 500);
    } else {
      if (isNaN(serverAmount) || serverAmount <= 0) {
        return NextResponse.json(
          { success: false, error: "Invalid commercial total on quote snapshot" },
          { status: 400 }
        );
      }
      if (paymentType === "full_discount" || paymentType === "full_discounted") {
        // 2% discount on full upfront payment
        chargeAmount = Math.round(serverAmount * 0.98);
      } else if (paymentType === "advance" || paymentType === "advance_500" || paymentType === "advance_500_cod") {
        chargeAmount = 500;
      } else if (paymentType === "delivery_90") {
        // 90% of remaining balance after ₹500 booking
        const remaining = Math.max(0, serverAmount - 500);
        chargeAmount = Math.round(remaining * 0.90);
      } else if (paymentType === "installation_final") {
        // Final 10% of remaining balance after ₹500 booking
        const remaining = Math.max(0, serverAmount - 500);
        chargeAmount = Math.round(remaining * 0.10);
      }
    }

    if (isNaN(chargeAmount) || chargeAmount <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid charge amount computed" },
        { status: 400 }
      );
    }

    // 5. Initialize Razorpay Gateway
    const key_id = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
    const key_secret = process.env.RAZORPAY_KEY_SECRET;

    if (!key_id || !key_secret) {
      return NextResponse.json(
        { success: false, error: "Payment gateway credentials not configured" },
        { status: 500 }
      );
    }

    const razorpay = new Razorpay({
      key_id,
      key_secret,
    });

    let customerMobile = notes.customer_phone || quoteData.customer_mobile || quoteData.customer?.phone || "+919876543210";
    const cleanMobile = customerMobile.replace(/[^0-9+]/g, "");
    if (cleanMobile.length === 10) {
      customerMobile = `+91${cleanMobile}`;
    }

    const paymentLinkOptions = {
      amount: Math.round(chargeAmount * 100), // paise
      currency: "INR",
      accept_partial: false,
      description:
        paymentType === "site_visit_fee"
          ? "TEAM CCTV Site Survey & Technician Travel Fee"
          : `Security System Installation (${paymentType === "advance" ? "Advance Booking" : "Full Payment"})`,
      customer: {
        name: quoteData.customer_name || quoteData.customer?.name || "Customer",
        contact: customerMobile,
        email: quoteData.customer_email || quoteData.customer?.email || "customer@example.com"
      },
      notify: {
        sms: true,
        email: true
      },
      reminder_enable: true,
      notes: {
        ...notes,
        quote_id: quoteId,
        payment_type: paymentType,
        lead_id: effectiveLeadId,
      },
      callback_url:
        paymentType === "site_visit_fee"
          ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://cctvquotation.com"}/track/${effectiveLeadId}?visitPaid=1`
          : `${process.env.NEXT_PUBLIC_BASE_URL || "https://cctvquotation.com"}/payment-success?quoteId=${quoteId}`,
      callback_method: "get"
    };

    const paymentLink = await razorpay.paymentLink.create(paymentLinkOptions);

    const updatePayload: any = {
      razorpay_payment_link_id: paymentLink.id,
      razorpay_order_amount: chargeAmount,
      payment_type: paymentType,
      currency: "INR",
      payment_status: "PAYMENT_LINK_CREATED",
      updated_at: serverTimestamp(),
    };

    if (paymentType === "full_discount" || paymentType === "full_discounted") {
      updatePayload.full_payment_discount = serverAmount - chargeAmount;
      updatePayload.total_payable_after_discount = chargeAmount;
    }

    await quoteRef.update(updatePayload);

    return NextResponse.json({
      success: true,
      payment_url: paymentLink.short_url,
      short_url: paymentLink.short_url,
    });
  } catch (error: any) {
    console.error("[Razorpay Order Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create payment order", razorpayError: error },
      { status: 500 }
    );
  }
}

