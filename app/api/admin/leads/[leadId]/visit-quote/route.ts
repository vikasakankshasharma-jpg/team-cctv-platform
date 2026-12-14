import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { addLeadActivity } from "@/app/actions/leads";
import { sendCustomerWhatsApp } from "@/lib/notification-service";
import { getWhatsAppUniversalUrl } from "@/lib/whatsapp";
import { resolvePincodeHierarchy } from "@/lib/geo/pincode-resolver";
import {
  buildSiteVisitWhatsAppSummary,
  calculateRemoteSetupBreakdown,
  DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT,
  type SiteVisitAdjustmentMode,
} from "@/lib/geo/site-visit-policy";

type VisitQuoteAction =
  | "approve_free_survey"
  | "quote_custom_visit"
  | "mark_visit_paid"
  | "mark_visit_refunded"
  | "send_reminder";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ leadId: string }> }
) {
  try {
    const session = await requireRoleApi([
      "super_admin",
      "admin",
      "operations_manager",
      "sales_staff",
      "salesperson",
    ]);

    const { leadId } = await params;
    const body = await req.json();
    const action: VisitQuoteAction = body?.action;

    if (!leadId || !action) {
      return NextResponse.json(
        { success: false, error: "leadId and action are required" },
        { status: 400 }
      );
    }

    const isAdminOrOps = ["super_admin", "admin", "operations_manager"].includes(
      String(session.role || "")
    );
    if (action !== "send_reminder" && !isAdminOrOps) {
      return NextResponse.json(
        { success: false, error: "Only Admin or Operations Manager can modify site visit charges." },
        { status: 403 }
      );
    }

    const leadRef = adminDb.collection("leads").doc(leadId);
    const leadSnap = await leadRef.get();
    if (!leadSnap.exists) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    const lead = leadSnap.data() as any;
    const customerName = lead.customer_name || lead.name || "Customer";
    const customerPhone = String(lead.mobile_number || lead.phone || "").replace(/\D/g, "").slice(-10);
    const pincode = String(
      body?.pincode || lead.address?.pincode || lead.pincode || lead.detected_pincode || ""
    ).trim();
    const geo = pincode.length === 6 ? resolvePincodeHierarchy(pincode) : null;
    const locationLabel =
      [
        lead.address?.city || (geo?.isRecognized ? geo.city : ""),
        lead.address?.state || (geo?.isRecognized ? geo.state : ""),
      ]
        .filter(Boolean)
        .join(", ") || "आपकी लोकेशन";

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://cctvquotation.com";
    const trackingUrl = `${baseUrl}/track/${leadId}`;
    const candidateQuoteId = lead.won_quote_id || lead.latest_quote_id || lead.last_quote_id;

    // Resolve latest quote payable if present
    let latestQuoteRef: any = null;
    let latestQuote: any = null;
    if (candidateQuoteId) {
      const rootQ = await adminDb.collection("quotes").doc(candidateQuoteId).get();
      if (rootQ.exists) {
        latestQuoteRef = rootQ.ref;
        latestQuote = rootQ.data();
      } else {
        const subQ = await leadRef.collection("quotes").doc(candidateQuoteId).get();
        if (subQ.exists) {
          latestQuoteRef = subQ.ref;
          latestQuote = subQ.data();
        }
      }
    }

    const baseQuoteTotal = Number(
      body?.quote_total_payable ??
        latestQuote?.pricingSnapshot?.total_payable ??
        latestQuote?.total_payable ??
        lead.total_payable ??
        0
    );

    // Fetch linked surveys & bookings for full sync
    const [surveysSnap, bookingsSnap] = await Promise.all([
      adminDb.collection("site_surveys").where("lead_id", "==", leadId).get().catch(() => null),
      adminDb.collection("site_visit_bookings").where("lead_id", "==", leadId).get().catch(() => null),
    ]);

    const leadPatch: Record<string, any> = { updated_at: serverTimestamp() };
    const surveyPatch: Record<string, any> = { updated_at: serverTimestamp() };
    let generatedPaymentUrl: string | undefined;
    let whatsappMessage = "";

    if (action === "approve_free_survey") {
      leadPatch.visit_charge = 0;
      leadPatch.installer_visit_payout = Number(body?.installer_visit_payout ?? lead.installer_visit_payout ?? 0);
      leadPatch.visit_payment_status = "not_required";
      leadPatch.coverage_status = "approved_free_override";
      leadPatch.nearest_hub_or_tech_summary = body?.nearest_hub_or_tech_summary || lead.nearest_hub_or_tech_summary || null;
      leadPatch.visit_quote_notes = body?.visit_quote_notes || lead.visit_quote_notes || null;

      surveyPatch.visit_charge = 0;
      surveyPatch.installer_visit_payout = leadPatch.installer_visit_payout;
      surveyPatch.coverage_status = "approved_free_override";
      surveyPatch.visit_payment_status = "not_required";
      surveyPatch.status = "pending";

      whatsappMessage = buildSiteVisitWhatsAppSummary({
        customerName,
        locationLabel,
        pincode,
        visitCharge: 0,
        minAmountForFreeSurvey: Number(lead.min_amount_for_free_survey ?? DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT),
        adjustVisitFeeOnOrder: true,
        remoteInstallTravelSurcharge: Number(lead.remote_install_travel_surcharge ?? 0),
        nearestTechSummary: leadPatch.nearest_hub_or_tech_summary || undefined,
        trackingUrl,
      });

      await addLeadActivity(
        leadId,
        session.user?.uid || "admin",
        `Admin approved FREE Site Survey override (PIN ${pincode || "N/A"}).`
      );
    } else if (action === "quote_custom_visit") {
      const visitCharge = Math.max(0, Math.round(Number(body?.visit_charge ?? 500)));
      const installerVisitPayout = Math.max(0, Math.round(Number(body?.installer_visit_payout ?? Math.round(visitCharge * 0.85))));
      const remoteInstallSurcharge = Math.max(0, Math.round(Number(body?.remote_install_travel_surcharge ?? 0)));
      const remoteInstallPayout = Math.max(0, Math.round(Number(body?.remote_install_installer_payout ?? Math.round(remoteInstallSurcharge * 0.85))));
      const minFreeAmount = Math.max(0, Math.round(Number(body?.min_amount_for_free_survey ?? DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT)));
      const adjustOnOrder = body?.adjust_visit_fee_on_order !== false;
      const adjMode: SiteVisitAdjustmentMode =
        body?.visit_adjustment_mode === "refund_to_source" ? "refund_to_source" : "discount_adjustment";

      // Generate Razorpay link if customer needs to pay > ₹0 for remote/paid visit
      if (visitCharge > 0 && customerPhone) {
        const key_id = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
        const key_secret = process.env.RAZORPAY_KEY_SECRET;
        if (key_id && key_secret) {
          try {
            const razorpay = new Razorpay({ key_id, key_secret });
            const pl = await razorpay.paymentLink.create({
              amount: visitCharge * 100,
              currency: "INR",
              accept_partial: false,
              description: `CCTV Site Survey Visit Fee (${pincode || locationLabel})`,
              customer: {
                name: customerName,
                contact: `+91${customerPhone}`,
                email: lead.email || "customer@cctvquotation.com",
              },
              notify: { sms: true, email: false },
              notes: {
                lead_id: leadId,
                quote_id: candidateQuoteId || "",
                payment_type: "site_visit_fee",
              },
              callback_url: `${baseUrl}/track/${leadId}?visitPaid=1`,
              callback_method: "get",
            });
            generatedPaymentUrl = pl.short_url;
          } catch (rzpErr) {
            console.warn("Razorpay visit payment link fallback:", rzpErr);
          }
        }
      }

      const sameDayBonus = Boolean(body?.same_day_install_bonus);
      const validityDays = Math.max(1, Math.round(Number(body?.visit_credit_validity_days ?? 15)));

      leadPatch.visit_charge = visitCharge;
      leadPatch.installer_visit_payout = installerVisitPayout;
      leadPatch.remote_install_travel_surcharge = remoteInstallSurcharge;
      leadPatch.remote_install_installer_payout = remoteInstallPayout;
      leadPatch.min_amount_for_free_survey = minFreeAmount;
      leadPatch.adjust_visit_fee_on_order = adjustOnOrder;
      leadPatch.visit_adjustment_mode = adjMode;
      leadPatch.same_day_install_bonus = sameDayBonus;
      leadPatch.visit_credit_validity_days = validityDays;
      leadPatch.nearest_hub_or_tech_summary = body?.nearest_hub_or_tech_summary || null;
      leadPatch.visit_quote_notes = body?.visit_quote_notes || null;
      leadPatch.visit_payment_status = visitCharge > 0 ? "pending_payment" : "not_required";
      leadPatch.coverage_status = "custom_visit_quoted";
      if (generatedPaymentUrl) leadPatch.visit_payment_link = generatedPaymentUrl;

      Object.assign(surveyPatch, {
        visit_charge: visitCharge,
        installer_visit_payout: installerVisitPayout,
        remote_install_travel_surcharge: remoteInstallSurcharge,
        remote_install_installer_payout: remoteInstallPayout,
        min_amount_for_free_survey: minFreeAmount,
        adjust_visit_fee_on_order: adjustOnOrder,
        visit_adjustment_mode: adjMode,
        same_day_install_bonus: sameDayBonus,
        visit_credit_validity_days: validityDays,
        nearest_hub_or_tech_summary: body?.nearest_hub_or_tech_summary || null,
        visit_quote_notes: body?.visit_quote_notes || null,
        visit_payment_status: visitCharge > 0 ? "pending_payment" : "not_required",
        coverage_status: "custom_visit_quoted",
        status: visitCharge > 0 ? "awaiting_visit_payment" : "pending",
        ...(generatedPaymentUrl ? { visit_payment_link: generatedPaymentUrl } : {}),
      });

      whatsappMessage = buildSiteVisitWhatsAppSummary({
        customerName,
        locationLabel,
        pincode,
        visitCharge,
        minAmountForFreeSurvey: minFreeAmount,
        adjustVisitFeeOnOrder: adjustOnOrder,
        adjustmentMode: adjMode,
        remoteInstallTravelSurcharge: remoteInstallSurcharge,
        sameDayInstallBonus: sameDayBonus,
        validityDays,
        quoteTotalPayable: baseQuoteTotal > 0 ? baseQuoteTotal + (sameDayBonus ? 0 : remoteInstallSurcharge) : undefined,
        nearestTechSummary: body?.nearest_hub_or_tech_summary || undefined,
        paymentUrl: generatedPaymentUrl || trackingUrl,
        trackingUrl,
      });

      await addLeadActivity(
        leadId,
        session.user?.uid || "admin",
        `Custom remote site visit quoted: Visit ₹${visitCharge} (Tech Payout ₹${installerVisitPayout}), Setup Travel Allowance ₹${remoteInstallSurcharge}, Min Free/Adjust ₹${minFreeAmount}.`
      );
    } else if (action === "mark_visit_paid") {
      const paidAmount = Math.max(0, Math.round(Number(body?.visit_amount_paid ?? lead.visit_charge ?? 500)));
      const payRef = body?.visit_payment_id || `MANUAL_VISIT_${Date.now()}`;
      const minFreeAmount = Number(lead.min_amount_for_free_survey ?? DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT);
      const adjMode: SiteVisitAdjustmentMode =
        (body?.visit_adjustment_mode || lead.visit_adjustment_mode) === "refund_to_source"
          ? "refund_to_source"
          : "discount_adjustment";

      const paidAtIso = new Date().toISOString();
      const validityDays = Math.max(1, Math.round(Number(lead.visit_credit_validity_days ?? 15)));
      const expiresAtIso = new Date(Date.now() + validityDays * 86_400_000).toISOString();

      leadPatch.visit_amount_paid = paidAmount;
      leadPatch.visit_payment_status = "paid";
      leadPatch.visit_payment_id = payRef;
      leadPatch.visit_adjustment_mode = adjMode;
      leadPatch.visit_paid_at = paidAtIso;
      leadPatch.visit_credit_validity_days = validityDays;
      leadPatch.visit_credit_expires_at = expiresAtIso;

      Object.assign(surveyPatch, {
        visit_amount_paid: paidAmount,
        visit_payment_status: "paid",
        visit_payment_id: payRef,
        visit_paid_at: paidAtIso,
        visit_credit_expires_at: expiresAtIso,
        status: "pending",
      });

      // Recompute adjustment on active latest quote if present
      if (latestQuoteRef && baseQuoteTotal > 0) {
        const adj = calculateRemoteSetupBreakdown({
          baseQuotePayable: baseQuoteTotal,
          remoteInstallTravelSurcharge: Number(lead.remote_install_travel_surcharge ?? 0),
          remoteInstallInstallerPayout: lead.remote_install_installer_payout,
          paidVisitAmount: paidAmount,
          minAmountForFreeSurvey: minFreeAmount,
          adjustVisitFeeOnOrder: lead.adjust_visit_fee_on_order !== false,
          adjustmentMode: adjMode,
        });
        await latestQuoteRef.update({
          visit_amount_paid: paidAmount,
          visit_fee_adjustment_mode: adjMode,
          visit_fee_credit_applied: adj.adjusted_discount_amount,
          visit_fee_refundable_amount: adj.refundable_visit_amount,
          min_amount_for_free_survey: minFreeAmount,
          net_payable_after_visit_adjustment: adj.net_customer_payable,
          updated_at: serverTimestamp(),
        });
        leadPatch.visit_fee_credit_applied = adj.adjusted_discount_amount;
      }

      whatsappMessage = buildSiteVisitWhatsAppSummary({
        customerName,
        locationLabel,
        pincode,
        visitCharge: paidAmount,
        paidVisitAmount: paidAmount,
        minAmountForFreeSurvey: minFreeAmount,
        adjustVisitFeeOnOrder: lead.adjust_visit_fee_on_order !== false,
        adjustmentMode: adjMode,
        remoteInstallTravelSurcharge: Number(lead.remote_install_travel_surcharge ?? 0),
        quoteTotalPayable: baseQuoteTotal > 0 ? baseQuoteTotal : undefined,
        trackingUrl,
      });

      await addLeadActivity(
        leadId,
        session.user?.uid || "admin",
        `Site visit payment of ₹${paidAmount} recorded (${payRef}).`
      );
    } else if (action === "mark_visit_refunded") {
      const refundedAmt = Math.max(0, Math.round(Number(body?.visit_fee_refunded_amount ?? lead.visit_amount_paid ?? lead.visit_charge ?? 500)));
      leadPatch.visit_payment_status = "refunded";
      leadPatch.visit_fee_refunded_amount = refundedAmt;
      leadPatch.visit_fee_credit_applied = 0;

      Object.assign(surveyPatch, {
        visit_payment_status: "refunded",
        visit_fee_refunded_amount: refundedAmt,
      });

      if (latestQuoteRef) {
        await latestQuoteRef.update({
          visit_fee_credit_applied: 0,
          visit_fee_refundable_amount: 0,
          visit_fee_refunded_amount: refundedAmt,
          updated_at: serverTimestamp(),
        });
      }

      whatsappMessage = `नमस्ते ${customerName} जी! 🙏\nआपकी ₹${refundedAmt.toLocaleString("en-IN")} साइट विज़िट शुल्क की रिफंड प्रक्रिया पूरी कर दी गई है। लाइव स्टेटस देखें: ${trackingUrl}`;
      await addLeadActivity(leadId, session.user?.uid || "admin", `Site visit fee ₹${refundedAmt} marked as refunded.`);
    } else if (action === "send_reminder") {
      const minFreeAmount = Number(lead.min_amount_for_free_survey ?? DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT);
      const visitCharge = Number(lead.visit_charge ?? 0);
      const paidVisit = Number(lead.visit_amount_paid ?? 0);
      const remoteSurcharge = Number(lead.remote_install_travel_surcharge ?? 0);
      const reviewLink = candidateQuoteId ? `${baseUrl}/quote/${leadId}/review/${candidateQuoteId}` : trackingUrl;

      leadPatch.last_visit_reminder_at = new Date().toISOString();
      whatsappMessage = buildSiteVisitWhatsAppSummary({
        customerName,
        locationLabel,
        pincode,
        visitCharge,
        paidVisitAmount: paidVisit,
        minAmountForFreeSurvey: minFreeAmount,
        adjustVisitFeeOnOrder: lead.adjust_visit_fee_on_order !== false,
        adjustmentMode: (lead.visit_adjustment_mode || "discount_adjustment") as SiteVisitAdjustmentMode,
        remoteInstallTravelSurcharge: remoteSurcharge,
        sameDayInstallBonus: Boolean(body?.same_day_install_bonus ?? lead.same_day_install_bonus),
        validityDays: Number(body?.visit_credit_validity_days ?? lead.visit_credit_validity_days ?? 15),
        quoteTotalPayable: baseQuoteTotal > 0 ? baseQuoteTotal : undefined,
        nearestTechSummary: lead.nearest_hub_or_tech_summary || undefined,
        paymentUrl: lead.visit_payment_status === "pending_payment" && lead.visit_payment_link ? lead.visit_payment_link : reviewLink,
        trackingUrl,
      });

      await addLeadActivity(
        leadId,
        session.user?.uid || "staff",
        `Sent transparent Site Visit & Setup Booking reminder via WhatsApp.`
      );
    }

    // Persist updates across leads + linked surveys + bookings
    const writes: Promise<any>[] = [leadRef.update(leadPatch)];
    if (surveysSnap && !surveysSnap.empty) {
      surveysSnap.docs.forEach((doc) => writes.push(doc.ref.set(surveyPatch, { merge: true })));
    }
    if (bookingsSnap && !bookingsSnap.empty) {
      bookingsSnap.docs.forEach((doc) => writes.push(doc.ref.set(surveyPatch, { merge: true })));
    }
    await Promise.all(writes);

    // Send WhatsApp via MSG91/Meta if configured, plus generate direct fallback link
    let whatsappSent = false;
    if (body?.send_whatsapp !== false && customerPhone && whatsappMessage) {
      whatsappSent = await sendCustomerWhatsApp(customerPhone, whatsappMessage);
    }
    const whatsappFallbackUrl = customerPhone
      ? getWhatsAppUniversalUrl(customerPhone, whatsappMessage)
      : null;

    return NextResponse.json({
      success: true,
      action,
      leadPatch,
      paymentUrl: generatedPaymentUrl || leadPatch.visit_payment_link || null,
      whatsappSent,
      whatsappMessage,
      whatsappFallbackUrl,
    });
  } catch (error: any) {
    console.error("Visit Quote API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to update site visit quote" },
      { status: 500 }
    );
  }
}
