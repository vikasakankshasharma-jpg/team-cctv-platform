import { NextResponse } from "next/server";
import crypto from "crypto";
import { adminDb, serverTimestamp, arrayUnion } from "@/lib/firebase-admin";
import { InventoryEngine } from "@/lib/inventory-engine";
import { sendCustomerWhatsApp, sendAdminNotification } from "@/lib/notification-service";
import { cleanEnvVar } from "@/lib/env-utils";
import { resolveQuoteDocument, computeAuthoritativeQuoteTotals } from "@/lib/server/quote-payment";
import { recordPaymentLedgerEntry, type PaymentLedgerStage } from "@/lib/finance/payment-ledger";


// ── Payment History Logger ──
// Appends a structured payment record to the quote's payment_history array
// This eliminates the need to open Razorpay Dashboard for payment tracking
function buildPaymentRecord(paymentEntity: any, stage: string) {
  const emiMeta = paymentEntity.emi || null;
  const noteTenure = Number(paymentEntity.notes?.emi_tenure_months);
  return {
    payment_id: paymentEntity.id,
    order_id: paymentEntity.order_id || null,
    amount: paymentEntity.amount / 100,
    currency: paymentEntity.currency || "INR",
    method: paymentEntity.method || "unknown",       // card, upi, netbanking, wallet, emi
    bank: paymentEntity.bank || emiMeta?.issuer || null,
    wallet: paymentEntity.wallet || null,
    vpa: paymentEntity.vpa || null,                   // UPI VPA (e.g., user@paytm)
    email: paymentEntity.email || null,
    contact: paymentEntity.contact || null,
    card_last4: paymentEntity.card?.last4 || null,
    card_network: paymentEntity.card?.network || null, // Visa, Mastercard, etc.
    emi_tenure_months:
      Number(emiMeta?.duration) || (Number.isFinite(noteTenure) && noteTenure > 0 ? noteTenure : null),
    emi_issuer: emiMeta?.issuer || null,
    emi_rate: typeof emiMeta?.rate === "number" ? emiMeta.rate : null,
    emi_type: emiMeta?.type || null,
    stage,  // "booking" | "delivery_90" | "installation_final" | "full" | "emi" | "emi_remaining"
    status: "captured",
    razorpay_fee: paymentEntity.fee ? paymentEntity.fee / 100 : null,
    razorpay_tax: paymentEntity.tax ? paymentEntity.tax / 100 : null,
    captured_at: new Date().toISOString(),
  };
}

export async function POST(req: Request) {
  try {
    const bodyText = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    // 1. Fail Closed: Webhook Secret MUST be set in environment
    const secret = cleanEnvVar(process.env.RAZORPAY_WEBHOOK_SECRET);

    if (!secret) {
      console.error("[Razorpay Webhook Error]: RAZORPAY_WEBHOOK_SECRET is not configured on server.");
      return NextResponse.json(
        { error: "Webhook configuration error" },
        { status: 500 }
      );
    }

    if (!signature) {
      return NextResponse.json({ error: "Missing signature header" }, { status: 400 });
    }

    // 2. Strict Constant-Time HMAC SHA-256 Signature Verification
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(bodyText)
      .digest("hex");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      console.error("[Razorpay Webhook Error]: Invalid signature verification failed.");
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }

    const payload = JSON.parse(bodyText);

    // 3. Process Captured / Paid Events
    if (payload.event === "payment.captured" || payload.event === "order.paid") {
      const paymentEntity = payload.payload?.payment?.entity;
      if (!paymentEntity) {
        return NextResponse.json({ error: "Missing payment entity in payload" }, { status: 400 });
      }

      const orderId = paymentEntity.order_id;
      const paymentId = paymentEntity.id;
      const quoteId = paymentEntity.notes?.quote_id || paymentEntity.receipt;

      if (!quoteId) {
        console.error("[Razorpay Webhook Error]: No quote_id found in payment notes or receipt.");
        return NextResponse.json({ error: "Unbound payment: missing quote_id" }, { status: 400 });
      }

      // ── Route by payment_type ──
      const paymentType = paymentEntity.notes?.payment_type;
      const hintLeadId = paymentEntity.notes?.lead_id || null;

      if (paymentType === "delivery_90") {
        // ──────────────────────────────────────────────────────
        // STAGE 2: 90% Delivery Payment
        // ──────────────────────────────────────────────────────
        const resolvedDQuote = await resolveQuoteDocument(quoteId, hintLeadId);
        if (!resolvedDQuote) {
          return NextResponse.json({ error: `Quote ${quoteId} not found` }, { status: 404 });
        }
        const dQuoteRef = resolvedDQuote.ref;
        const dQuoteDoc = resolvedDQuote.snap;

        const dQuoteData = dQuoteDoc.data() as any;

        // IDEMPOTENCY CHECK: Ensure we haven't already processed this exact payment
        const hasProcessed = dQuoteData.payment_history?.some((p: any) => p.payment_id === paymentId);
        if (hasProcessed) {
          console.log(`[Razorpay Webhook]: Idempotency caught duplicate delivery webhook for ${paymentId}`);
          return NextResponse.json({ success: true, note: "Already processed" });
        }

        const paidAmount = paymentEntity.amount / 100;
        const prevPaid = dQuoteData.amount_paid || 0;
        const newPaidTotal = prevPaid + paidAmount;
        const fullOrderTotal = Number(
          dQuoteData.total_payable_after_discount ??
          dQuoteData.negotiated_final_price ??
          dQuoteData.pricingSnapshot?.total_payable ??
          dQuoteData.total_payable ??
          dQuoteData.total ??
          0
        );
        const newDueTotal = fullOrderTotal > 0 ? Math.max(0, Math.round(fullOrderTotal - newPaidTotal)) : 0;

        await dQuoteRef.update({
          payment_status: "delivery_paid",
          amount_paid: newPaidTotal,
          amount_due: newDueTotal,
          delivery_amount: paidAmount,
          delivery_payment_id: paymentEntity.id,
          payment_history: arrayUnion(buildPaymentRecord(paymentEntity, "delivery_90")),
          updated_at: serverTimestamp(),
        });

        try {
          await adminDb.collection("invoices").doc(quoteId).set({
            payment_status: "delivery_paid",
            amount_paid: newPaidTotal,
            amount_due: newDueTotal,
            delivery_amount: paidAmount,
            updated_at: serverTimestamp(),
          }, { merge: true });
        } catch {
          // Non-fatal if invoice record was created manually
        }

        const dLeadId = dQuoteData.lead_id || dQuoteData.leadId;
        await recordPaymentLedgerEntry({
          paymentId: paymentEntity.id,
          quoteId,
          leadId: dLeadId || null,
          orderId: paymentEntity.order_id || null,
          amountRupees: paidAmount,
          stage: "delivery_90",
          status: "captured",
          method: paymentEntity.method || "online",
          source: "razorpay_webhook",
          razorpayFee: paymentEntity.fee ? paymentEntity.fee / 100 : null,
          razorpayTax: paymentEntity.tax ? paymentEntity.tax / 100 : null,
        });
        if (dLeadId) {
          await adminDb.collection("leads").doc(dLeadId).update({
            payment_status: "delivery_paid",
            amount_paid: prevPaid + paidAmount,
            updated_at: serverTimestamp(),
          });
        }

        // Send Delivery OTP to customer now that 90% is paid
        const deliveryOtp = dQuoteData.delivery_otp;
        if (deliveryOtp && dQuoteData.customer_mobile) {
          const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
          const custLocale = await resolveCustomerLocale({ quoteData: dQuoteData, leadId: dLeadId, phone: dQuoteData.customer_mobile });
          const notif = getCustomerNotifications(custLocale);
          await sendCustomerWhatsApp(
            dQuoteData.customer_mobile,
            notif.deliveryPaidOtp({ amount: paidAmount.toLocaleString("en-IN"), otp: String(deliveryOtp) })
          );
        }

        await sendAdminNotification(`📦 Delivery Payment ₹${paidAmount} received for Quote ${quoteId}`);
        console.log(`[Razorpay Webhook]: Delivery payment ₹${paidAmount} received for Quote ${quoteId}.`);
        return NextResponse.json({ success: true });

      } else if (paymentType === "installation_final") {
        // ──────────────────────────────────────────────────────
        // STAGE 3: Final 10% Installation Payment
        // ──────────────────────────────────────────────────────
        const resolvedIQuote = await resolveQuoteDocument(quoteId, hintLeadId);
        if (!resolvedIQuote) {
          return NextResponse.json({ error: `Quote ${quoteId} not found` }, { status: 404 });
        }
        const iQuoteRef = resolvedIQuote.ref;
        const iQuoteDoc = resolvedIQuote.snap;

        const iQuoteData = iQuoteDoc.data() as any;

        // IDEMPOTENCY CHECK: Ensure we haven't already processed this exact payment
        const hasProcessed = iQuoteData.payment_history?.some((p: any) => p.payment_id === paymentId);
        if (hasProcessed) {
          console.log(`[Razorpay Webhook]: Idempotency caught duplicate installation webhook for ${paymentId}`);
          return NextResponse.json({ success: true, note: "Already processed" });
        }

        const iPaidAmount = paymentEntity.amount / 100;
        const iPrevPaid = iQuoteData.amount_paid || 0;

        await iQuoteRef.update({
          status: "COMPLETED",
          payment_status: "paid",
          amount_paid: iPrevPaid + iPaidAmount,
          amount_due: 0,
          installation_amount: iPaidAmount,
          installation_payment_id: paymentEntity.id,
          payment_history: arrayUnion(buildPaymentRecord(paymentEntity, "installation_final")),
          completed_at: new Date().toISOString(),
          updated_at: serverTimestamp(),
        });

        try {
          await adminDb.collection("invoices").doc(quoteId).set({
            status: "PAID",
            payment_status: "paid",
            amount_paid: iPrevPaid + iPaidAmount,
            amount_due: 0,
            updated_at: serverTimestamp(),
          }, { merge: true });
        } catch {
          // Non-fatal
        }

        const iLeadId = iQuoteData.lead_id || iQuoteData.leadId;
        await recordPaymentLedgerEntry({
          paymentId: paymentEntity.id,
          quoteId,
          leadId: iLeadId || null,
          orderId: paymentEntity.order_id || null,
          amountRupees: iPaidAmount,
          stage: "installation_final",
          status: "captured",
          method: paymentEntity.method || "online",
          source: "razorpay_webhook",
          razorpayFee: paymentEntity.fee ? paymentEntity.fee / 100 : null,
          razorpayTax: paymentEntity.tax ? paymentEntity.tax / 100 : null,
        });
        if (iLeadId) {
          await adminDb.collection("leads").doc(iLeadId).update({
            payment_status: "paid",
            amount_paid: iPrevPaid + iPaidAmount,
            updated_at: serverTimestamp(),
          });
        }

        const iJobId = iQuoteData.job_id;
        if (iJobId) {
          await adminDb.collection("jobs").doc(iJobId).update({
            status: "COMPLETED",
            completed_at: new Date().toISOString(),
            updated_at: serverTimestamp(),
          });
        }

        if (iQuoteData.customer_mobile) {
          const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
          const custLocale = await resolveCustomerLocale({ quoteData: iQuoteData, leadId: iLeadId, phone: iQuoteData.customer_mobile });
          const notif = getCustomerNotifications(custLocale);
          await sendCustomerWhatsApp(
            iQuoteData.customer_mobile,
            notif.finalPaidCompleted({ amount: iPaidAmount.toLocaleString("en-IN") })
          );
        }

        await sendAdminNotification(`🎉 Installation Complete! Final ₹${iPaidAmount} received for Quote ${quoteId}`);
        console.log(`[Razorpay Webhook]: Installation final payment ₹${iPaidAmount} for Quote ${quoteId}. Status: COMPLETED.`);
        return NextResponse.json({ success: true });
      }

      // ──────────────────────────────────────────────────────
      // STAGE 1: Initial Booking (advance_500_cod, full, emi) OR Remaining Balance Settlement (emi_remaining / full on BOOKED)
      // ──────────────────────────────────────────────────────
      const resolvedStage1Quote = await resolveQuoteDocument(quoteId, hintLeadId);
      if (!resolvedStage1Quote) {
        throw new Error(`Quote ${quoteId} not found in database`);
      }

      // 4. Run Transaction: Strict Binding Checks & Idempotent State Transition
      const txResult = await adminDb.runTransaction(async (transaction) => {
        const quoteRef = resolvedStage1Quote.ref;
        const quoteDoc = await transaction.get(quoteRef);

        if (!quoteDoc.exists) {
          throw new Error(`Quote ${quoteId} not found in database`);
        }

        const quoteData = quoteDoc.data() as any;
        const pType = String(paymentEntity.notes?.payment_type || quoteData.payment_type || "").toLowerCase();
        const isEmiPayment = pType === "emi" || pType === "emi_remaining" || paymentEntity.method === "emi";
        const isBalanceSettlement =
          (pType === "emi_remaining" || pType === "emi" || pType === "full" || pType === "full_discount") &&
          (quoteData.status === "BOOKED" || quoteData.payment_status === "advance_paid") &&
          Number(quoteData.amount_due || 0) > 0;

        // Idempotency check on exact payment ID (always skip exact duplicate webhooks)
        const alreadyRecorded = Array.isArray(quoteData.payment_history) &&
          quoteData.payment_history.some((p: any) => p.payment_id === paymentId);
        if (alreadyRecorded) {
          console.log(`[Razorpay Webhook]: Duplicate payment ${paymentId} for Quote ${quoteId}. Skipping.`);
          return { status: "already_paid" };
        }

        // Skip if fully paid, or if BOOKED and NOT a remaining-balance settlement
        if (
          quoteData.status === "PAID" ||
          quoteData.status === "COMPLETED" ||
          quoteData.payment_status === "captured" ||
          quoteData.payment_status === "paid" ||
          (!isBalanceSettlement && (quoteData.status === "BOOKED" || quoteData.payment_status === "advance_paid"))
        ) {
          console.log(`[Razorpay Webhook]: Quote ${quoteId} is already processed. Skipping duplicate event.`);
          return { status: "already_paid" };
        }

        // Binding Cross-Check 1: Currency must be INR
        if (paymentEntity.currency !== "INR") {
          throw new Error(`Currency mismatch: expected INR, got ${paymentEntity.currency}`);
        }

        // Binding Cross-Check 2: Order ID binding (if recorded on quote)
        if (quoteData.razorpay_order_id && orderId && quoteData.razorpay_order_id !== orderId) {
          throw new Error(`Order ID mismatch: quote expects ${quoteData.razorpay_order_id}, got ${orderId}`);
        }

        // Authoritative totals (respects negotiated_final_price, visit_fee_credit_applied, and full_discount)
        const totals = computeAuthoritativeQuoteTotals(quoteData, null);
        const discountedTotal =
          pType === "full_discount" && Number(quoteData.total_payable_after_discount || 0) > 0
            ? Math.round(Number(quoteData.total_payable_after_discount))
            : null;
        const effectiveOrderTotal = discountedTotal ?? totals.serverAmount;

        // Binding Cross-Check 3: Amount match (within 1 rupee tolerance for rounding)
        const expectedRupees = Number(
          quoteData.razorpay_order_amount ??
          (isBalanceSettlement ? totals.remainingDue : effectiveOrderTotal)
        );
        const paidPaise = Number(paymentEntity.amount);
        const expectedPaise = Math.round(expectedRupees * 100);

        if (Math.abs(paidPaise - expectedPaise) > 100) {
          throw new Error(
            `Payment amount mismatch! Expected ₹${expectedRupees} (${expectedPaise} paise), but received ${paidPaise} paise.`
          );
        }

        // Handle Remaining-Balance Settlement (e.g., paid ₹500 token earlier, now cleared remaining via EMI/Full)
        if (isBalanceSettlement) {
          const paidNow = Math.round(paidPaise / 100);
          const newTotalPaid = totals.amountPaid + paidNow;
          const newDue = Math.max(0, effectiveOrderTotal - newTotalPaid);
          const fullyCleared = newDue <= 1;
          const stageLabel = isEmiPayment ? "emi_remaining" : "full";

          transaction.update(quoteRef, {
            status: fullyCleared ? "PAID" : quoteData.status,
            payment_status: fullyCleared ? "paid" : "PARTIAL_PAID",
            amount_paid: newTotalPaid,
            amount_due: fullyCleared ? 0 : newDue,
            delivery_amount: fullyCleared ? 0 : Math.round(newDue * 0.9),
            installation_amount: fullyCleared ? 0 : Math.max(0, newDue - Math.round(newDue * 0.9)),
            payment_preference: isEmiPayment ? "online_all" : quoteData.payment_preference,
            payment_history: arrayUnion(buildPaymentRecord(paymentEntity, stageLabel)),
            razorpay_payment_id: paymentId,
            razorpay_order_id: orderId || quoteData.razorpay_order_id || null,
            payment_method: paymentEntity.method || (isEmiPayment ? "emi" : "online"),
            paid_at: new Date().toISOString(),
            updated_at: serverTimestamp(),
          });

          const invRef = adminDb.collection("invoices").doc(quoteId);
          transaction.set(invRef, {
            status: fullyCleared ? "PAID" : "PARTIAL_PAID",
            payment_status: fullyCleared ? "paid" : "PARTIAL_PAID",
            amount_paid: newTotalPaid,
            amount_due: fullyCleared ? 0 : newDue,
            invoice_type: fullyCleared ? "tax_invoice" : "advance_receipt",
            payment_id: paymentId,
            payment_method: paymentEntity.method || (isEmiPayment ? "emi" : "online"),
            updated_at: serverTimestamp(),
          }, { merge: true });

          const bLeadId = quoteData.lead_id || quoteData.leadId;
          if (bLeadId) {
            transaction.update(adminDb.collection("leads").doc(bLeadId), {
              status: "won",
              payment_status: fullyCleared ? "paid" : "PARTIAL_PAID",
              amount_paid: newTotalPaid,
              amount_due: fullyCleared ? 0 : newDue,
              updated_at: serverTimestamp(),
            });
          }

          return {
            status: "processed",
            jobId: quoteData.job_id || "EXISTING",
            customerMobile: quoteData.customer_mobile,
            quoteId,
            leadId: bLeadId || null,
            preferredLanguage: quoteData.preferred_language || null,
            ledgerStage: stageLabel as PaymentLedgerStage,
            ledgerAmount: paidNow,
          };
        }

        // 5. Deduct/Reserve Inventory
        const items = quoteData.pricingSnapshot?.items || quoteData.configurationSnapshot?.items || [];
        const inventoryItems = items
          .filter((i: any) => i.product_id || i.id)
          .map((i: any) => ({ product_id: i.product_id || i.id, qty: i.qty || 1 }));

        let inventoryResult: { success: boolean; insufficientItems?: string[] } = { success: true, insufficientItems: [] };
        if (inventoryItems.length > 0) {
          inventoryResult = await InventoryEngine.attemptDeduction(
            transaction,
            inventoryItems,
            quoteId,
            "invoice"
          );
        }

        // 6. Create Job Card
        const jobId = `JOB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const jobRef = adminDb.collection("jobs").doc(jobId);
        const jobStatus = inventoryResult.success ? "PENDING_DISPATCH" : "BACKORDERED";

        const newJob = {
          id: jobId,
          lead_id: quoteData.lead_id || quoteData.leadId || null,
          quote_id: quoteId,
          invoice_ids: [quoteId],
          change_order_ids: [],
          customer: {
            name: quoteData.customer_name || "",
            mobile: quoteData.customer_mobile || "",
          },
          address: {
            pincode: quoteData.requirementSnapshot?.lead_pincode || quoteData.pincode || "000000",
            city: quoteData.requirementSnapshot?.city || "",
            full_address: quoteData.requirementSnapshot?.full_address || "",
          },
          type: "installation",
          status: jobStatus,
          created_at: new Date().toISOString(),
          server_created_at: serverTimestamp(),
        };
        transaction.set(jobRef, newJob);
        const fullTotal = effectiveOrderTotal > 0 ? effectiveOrderTotal : expectedRupees;
        const isAdvance =
          pType.includes("advance") ||
          pType === "booking" ||
          (!isEmiPayment && expectedRupees <= 1000 && fullTotal > 1000) ||
          (fullTotal > 1000 && expectedRupees < (fullTotal - 10));
        const quoteNewStatus = isAdvance ? "BOOKED" : "PAID";
        const quotePaymentStatus = isAdvance ? "advance_paid" : "paid";
        const actualPaid = expectedRupees;
        const actualDue = isAdvance ? Math.max(0, fullTotal - actualPaid) : 0;

        // 7. Create Invoice Record
        const invoiceRef = adminDb.collection("invoices").doc(quoteId);
        transaction.set(invoiceRef, {
          id: quoteId,
          quote_id: quoteId,
          lead_id: quoteData.lead_id || quoteData.leadId || null,
          customer_name: quoteData.customer_name || "",
          customer_mobile: quoteData.customer_mobile || "",
          total_amount: fullTotal,
          amount_paid: actualPaid,
          amount_due: actualDue,
          currency: "INR",
          status: quoteNewStatus,
          invoice_type: isAdvance ? "advance_receipt" : "tax_invoice",
          payment_id: paymentId,
          order_id: orderId,
          payment_method: paymentEntity.method || (isEmiPayment ? "emi" : "online"),
          created_at: new Date().toISOString(),
          server_created_at: serverTimestamp(),
        });

        // 8. Update Quote Document to BOOKED or PAID with exact amounts
        transaction.update(quoteRef, {
          status: quoteNewStatus,
          payment_status: quotePaymentStatus,
          amount_paid: actualPaid,
          amount_due: actualDue,
          booking_amount: isAdvance ? actualPaid : (quoteData.booking_amount || 0),
          delivery_amount: isAdvance ? Math.round(actualDue * 0.9) : 0,
          installation_amount: isAdvance ? Math.max(0, actualDue - Math.round(actualDue * 0.9)) : 0,
          payment_preference: isAdvance ? "cash_on_delivery" : "online_all",
          payment_history: arrayUnion(buildPaymentRecord(paymentEntity, isAdvance ? "booking" : (isEmiPayment ? "emi" : "full"))),
          delivery_status: "PENDING",
          razorpay_payment_id: paymentId,
          razorpay_order_id: orderId,
          payment_method: paymentEntity.method || (isEmiPayment ? "emi" : "online"),
          paid_at: new Date().toISOString(),
          job_id: jobId,
          updated_at: serverTimestamp(),
        });

        // 9. Update Associated Lead Status to 'won'
        const leadId = quoteData.lead_id || quoteData.leadId;
        if (leadId) {
          const leadRef = adminDb.collection("leads").doc(leadId);
          transaction.update(leadRef, {
            status: "won",
            payment_status: quotePaymentStatus,
            won_quote_id: quoteId,
            latest_quote_id: quoteId,
            last_quote_id: quoteId,
            paid_amount: expectedRupees,
            amount_paid: actualPaid,
            booking_amount: isAdvance ? actualPaid : (quoteData.booking_amount || actualPaid),
            amount_due: actualDue,
            quote_ids: arrayUnion(quoteId),
            quotes: arrayUnion({ quoteId, status: quoteNewStatus, amount_paid: actualPaid }),
            updated_at: serverTimestamp(),
          });
        }


        return {
          status: "processed",
          jobId,
          customerMobile: quoteData.customer_mobile,
          quoteId,
          leadId: quoteData.lead_id || quoteData.leadId || null,
          preferredLanguage: quoteData.preferred_language || null,
          ledgerStage: (isAdvance ? "booking" : isEmiPayment ? "emi" : "full") as PaymentLedgerStage,
          ledgerAmount: Math.round(paidPaise / 100),
        };
      });

      console.log(`[Razorpay Webhook]: Quote ${quoteId} successfully verified & transitioned.`, txResult);

      if (txResult.status === "processed") {
        await recordPaymentLedgerEntry({
          paymentId,
          quoteId: String(txResult.quoteId || quoteId),
          leadId: txResult.leadId || null,
          orderId: orderId || null,
          amountRupees: Number((txResult as any).ledgerAmount || Math.round(paymentEntity.amount / 100)),
          stage: ((txResult as any).ledgerStage || "booking") as PaymentLedgerStage,
          status: "captured",
          method: paymentEntity.method || "online",
          source: "razorpay_webhook",
          razorpayFee: paymentEntity.fee ? paymentEntity.fee / 100 : null,
          razorpayTax: paymentEntity.tax ? paymentEntity.tax / 100 : null,
        });
        try {
          const trackingUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com"}/track/${txResult.quoteId}`;
          const adminMessage = `💰 New Payment Received!\nQuote ID: ${txResult.quoteId}\nJob ID: ${txResult.jobId}\nCustomer Mobile: ${txResult.customerMobile || "N/A"}\nAmount: ₹${(paymentEntity.amount / 100).toFixed(2)}`;
          await sendAdminNotification(adminMessage);

          if (txResult.customerMobile) {
            const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
            const custLocale = await resolveCustomerLocale({
              preferredLanguage: txResult.preferredLanguage,
              leadId: txResult.leadId,
              phone: txResult.customerMobile,
            });
            const notif = getCustomerNotifications(custLocale);
            const customerMessage = notif.bookingPaidConfirmed({
              quoteId: String(txResult.quoteId),
              jobId: String(txResult.jobId),
              trackingUrl,
            });
            await sendCustomerWhatsApp(txResult.customerMobile, customerMessage);
          }
        } catch (notifErr) {
          console.error("[Razorpay Webhook]: Failed to send notifications", notifErr);
        }
      }

    } else if (payload.event === "refund.processed") {
      const refundEntity = payload.payload?.refund?.entity;
      if (!refundEntity) {
        return NextResponse.json({ error: "Missing refund entity in payload" }, { status: 400 });
      }

      const refundPaymentId = refundEntity.payment_id;
      let refundQuoteId = refundEntity.notes?.quote_id;

      // Resilient fallback lookup if quote_id was not explicitly in notes
      if (!refundQuoteId && refundPaymentId) {
        const pQuery = await adminDb.collection("quotes").where("razorpay_payment_id", "==", refundPaymentId).limit(1).get();
        if (!pQuery.empty) {
          refundQuoteId = pQuery.docs[0].id;
        } else {
          const dQuery = await adminDb.collection("quotes").where("delivery_payment_id", "==", refundPaymentId).limit(1).get();
          if (!dQuery.empty) {
            refundQuoteId = dQuery.docs[0].id;
          } else {
            const iQuery = await adminDb.collection("quotes").where("installation_payment_id", "==", refundPaymentId).limit(1).get();
            if (!iQuery.empty) {
              refundQuoteId = iQuery.docs[0].id;
            }
          }
        }
      }

      if (!refundQuoteId) {
        console.error("[Razorpay Webhook Error]: No quote_id found in refund notes or payment mapping.");
        return NextResponse.json({ error: "Unbound refund: missing quote_id" }, { status: 400 });
      }

      const refundTxResult = await adminDb.runTransaction(async (transaction) => {
        const quoteRef = adminDb.collection("quotes").doc(refundQuoteId);
        const quoteDoc = await transaction.get(quoteRef);

        if (!quoteDoc.exists) {
          throw new Error(`Quote ${refundQuoteId} not found in database`);
        }

        const quoteData = quoteDoc.data() as any;

        // Strict Idempotency Check on exact Razorpay Refund ID
        const existingRefundIds = Array.isArray(quoteData.refund_ids) ? quoteData.refund_ids : [];
        if (existingRefundIds.includes(refundEntity.id)) {
          console.log(`[Razorpay Webhook]: Refund ${refundEntity.id} already processed for Quote ${refundQuoteId}. Skipping.`);
          return { status: "already_refunded" };
        }

        // Mathematical calculations
        const thisRefundAmount = Number(refundEntity.amount) / 100;
        const prevRefundTotal = Number(quoteData.refund_amount || 0);
        const newRefundTotal = prevRefundTotal + thisRefundAmount;
        const prevPaidTotal = Number(quoteData.amount_paid || 0);
        const newPaidTotal = Math.max(0, prevPaidTotal - thisRefundAmount);
        const totalPayable = Number(quoteData.total_payable || quoteData.pricingSnapshot?.total_payable || prevPaidTotal);
        
        // Full cancellation if zero balance left or entire amount refunded
        const isFullCancellation = newPaidTotal === 0 || newRefundTotal >= totalPayable;

        // Detect stage of this refund
        const refundStage = refundEntity.notes?.refund_stage || (
          refundPaymentId === quoteData.installation_payment_id ? "installation_final" :
          refundPaymentId === quoteData.delivery_payment_id ? "delivery_90" :
          refundPaymentId === quoteData.razorpay_payment_id ? "advance_booking" :
          quoteData.status === "COMPLETED" ? "installation_final" :
          quoteData.status === "DELIVERY_PAID" ? "delivery_90" : "advance_booking"
        );

        const quoteUpdates: Record<string, any> = {
          refund_id: refundEntity.id,
          refund_ids: arrayUnion(refundEntity.id),
          refund_amount: newRefundTotal,
          amount_paid: newPaidTotal,
          refund_history: arrayUnion({
            refund_id: refundEntity.id,
            payment_id: refundPaymentId,
            amount: thisRefundAmount,
            stage: refundStage,
            reason: refundEntity.notes?.reason || "Customer Refund",
            processed_at: new Date().toISOString()
          }),
          updated_at: serverTimestamp(),
        };

        if (isFullCancellation) {
          quoteUpdates.status = "CANCELLED";
          quoteUpdates.payment_status = "refunded";
        } else {
          quoteUpdates.payment_status = "partially_refunded";
        }

        // Statutory Section 34 CGST Credit Note with exact 18% reverse-GST reconciliation
        const gstPct = Number(quoteData.gst_rate ?? 18) <= 1 ? Math.round(Number(quoteData.gst_rate) * 100) : Number(quoteData.gst_rate ?? 18);
        const creditGross = Math.round(thisRefundAmount * 100) / 100;
        const creditTaxable = Math.round((creditGross / (1 + gstPct / 100)) * 100) / 100;
        const creditGst = Math.round((creditGross - creditTaxable) * 100) / 100;
        const billingStateCode = String(quoteData.billing_details?.state_code || quoteData.state_code || "08").slice(0, 2);
        const isInterStateCredit = Boolean(billingStateCode && billingStateCode !== "08");
        const creditCgst = isInterStateCredit ? 0 : Math.round((creditGst / 2) * 100) / 100;
        const creditSgst = isInterStateCredit ? 0 : Math.round((creditGst - creditCgst) * 100) / 100;
        const creditIgst = isInterStateCredit ? creditGst : 0;
        const istYear = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date());
        const creditNoteNumber = `CN-${istYear}-${String(refundEntity.id).replace(/^rfnd_/, "").slice(0, 8).toUpperCase()}`;
        const creditNoteRef = adminDb.collection("credit_notes").doc(creditNoteNumber);

        transaction.set(creditNoteRef, {
          credit_note_number: creditNoteNumber,
          quote_id: refundQuoteId,
          invoice_id: refundQuoteId,
          payment_id: refundPaymentId,
          refund_id: refundEntity.id,
          refund_stage: refundStage,
          reason: refundEntity.notes?.reason || "Customer Refund (Section 34 CGST Act)",
          place_of_supply: billingStateCode,
          is_inter_state: isInterStateCredit,
          gst_rate: gstPct,
          gross_amount: creditGross,
          taxable_base: creditTaxable,
          gst_amount: creditGst,
          cgst_amount: creditCgst,
          sgst_amount: creditSgst,
          igst_amount: creditIgst,
          is_reconciled: Math.abs(creditTaxable + creditCgst + creditSgst + creditIgst - creditGross) < 0.01,
          issued_at: new Date().toISOString(),
          created_at: serverTimestamp(),
        }, { merge: true });

        quoteUpdates.credit_note_ids = arrayUnion(creditNoteNumber);
        quoteUpdates.last_credit_note_number = creditNoteNumber;

        transaction.update(quoteRef, quoteUpdates);

        const invoiceRef = adminDb.collection("invoices").doc(refundQuoteId);
        const invoiceDoc = await transaction.get(invoiceRef);
        if (invoiceDoc.exists) {
          if (isFullCancellation) {
            transaction.update(invoiceRef, {
              status: "REFUNDED",
              payment_status: "refunded",
              refund_id: refundEntity.id,
              refund_amount: newRefundTotal,
              amount_paid: newPaidTotal,
              credit_note_ids: arrayUnion(creditNoteNumber),
              last_credit_note_number: creditNoteNumber,
              updated_at: serverTimestamp(),
            });
          } else {
            transaction.update(invoiceRef, {
              payment_status: "partially_refunded",
              refund_amount: newRefundTotal,
              amount_paid: newPaidTotal,
              credit_note_ids: arrayUnion(creditNoteNumber),
              last_credit_note_number: creditNoteNumber,
              updated_at: serverTimestamp(),
            });
          }
        }

        const jobId = quoteData.job_id;
        if (jobId && isFullCancellation) {
          const jobRef = adminDb.collection("jobs").doc(jobId);
          const jobDoc = await transaction.get(jobRef);
          if (jobDoc.exists) {
            const jobData = jobDoc.data() as any;
            if (!["completed", "audited"].includes(jobData.status)) {
              transaction.update(jobRef, {
                status: "cancelled",
                cancellation_reason: "Customer Refund",
                updated_at: serverTimestamp(),
              });
            }
          }
        }

        const leadId = quoteData.lead_id || quoteData.leadId;
        if (leadId) {
          if (isFullCancellation) {
            transaction.update(adminDb.collection("leads").doc(leadId), {
              status: "lost",
              lost_reason: "Refunded",
              amount_paid: 0,
              updated_at: serverTimestamp(),
            });
          } else {
            transaction.update(adminDb.collection("leads").doc(leadId), {
              amount_paid: newPaidTotal,
              updated_at: serverTimestamp(),
            });
          }
        }

        const items = quoteData.pricingSnapshot?.items || quoteData.configurationSnapshot?.items || [];
        const inventoryItems = items
          .filter((i: any) => i.product_id || i.id)
          .map((i: any) => ({ product_id: i.product_id || i.id, qty: i.qty || 1 }));

        if (inventoryItems.length > 0 && isFullCancellation) {
          await InventoryEngine.reverseDeduction(transaction, inventoryItems, refundEntity.id, "manual");
        }

        return {
          status: "processed",
          quoteId: refundQuoteId,
          customerMobile: quoteData.customer_mobile,
          amount: thisRefundAmount,
          newPaidTotal,
          isFullCancellation,
          refundStage,
          leadId: quoteData.lead_id || quoteData.leadId || null,
          preferredLanguage: quoteData.preferred_language || null,
        };
      });

      console.log(`[Razorpay Webhook]: Refund for Quote ${refundQuoteId} processed.`, refundTxResult);

      if (refundTxResult.status === "processed") {
        try {
          const stageLabel = refundTxResult.refundStage ? ` (${refundTxResult.refundStage.toUpperCase()})` : "";
          await sendAdminNotification(`💸 Refund Processed${stageLabel}!\nQuote ID: ${refundTxResult.quoteId}\nAmount: ₹${refundTxResult.amount}\nRemaining Paid: ₹${refundTxResult.newPaidTotal}`);
          if (refundTxResult.customerMobile) {
            const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
            const custLocale = await resolveCustomerLocale({
              preferredLanguage: refundTxResult.preferredLanguage,
              leadId: refundTxResult.leadId,
              phone: refundTxResult.customerMobile,
            });
            const notif = getCustomerNotifications(custLocale);
            await sendCustomerWhatsApp(
              refundTxResult.customerMobile,
              notif.refundProcessed({
                amount: Number(refundTxResult.amount).toLocaleString("en-IN"),
                quoteId: String(refundTxResult.quoteId),
              })
            );
          }
        } catch (notifErr) {
          console.error("[Razorpay Webhook]: Failed to send refund notifications", notifErr);
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Razorpay Webhook Error]:", error);
    return NextResponse.json({ error: error.message || "Webhook processing failed" }, { status: 400 });
  }
}
