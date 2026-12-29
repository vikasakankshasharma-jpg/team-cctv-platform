import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { cleanEnvVar } from "@/lib/env-utils";
import { rateLimit } from "@/lib/rate-limit";
import { recordPaymentLedgerEntry } from "@/lib/finance/payment-ledger";

interface RazorpayPaymentEntity {
  id: string;
  amount: number; // paise
  currency: string;
  status: string;
  order_id?: string | null;
  notes?: Record<string, any>;
}

function verifyHmacSignature(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

async function fetchVerifiedRazorpayPayment(
  paymentId: string,
  keyId: string,
  keySecret: string
): Promise<RazorpayPaymentEntity | null> {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) {
    return null;
  }
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: { Authorization: `Basic ${auth}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const payment = (await res.json()) as RazorpayPaymentEntity;
  if (payment.currency !== "INR") return null;
  if (payment.status !== "captured" && payment.status !== "authorized") return null;
  return payment;
}

export async function POST(request: Request) {
  try {
    const rl = await rateLimit(request, 20, 60_000);
    if (!rl.success) {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const {
      quoteId,
      paymentId: bodyPaymentId,
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
    } = body || {};

    const paymentId = String(razorpay_payment_id || bodyPaymentId || "").trim();
    const safeQuoteId = String(quoteId || "").trim();

    if (!safeQuoteId || !paymentId) {
      return NextResponse.json({ success: false, error: "Missing payload" }, { status: 400 });
    }

    const keyId = cleanEnvVar(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
    const keySecret = cleanEnvVar(process.env.RAZORPAY_KEY_SECRET);
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { success: false, error: "Payment gateway verification unavailable" },
        { status: 503 }
      );
    }

    // Cryptographic HMAC check when signature is supplied
    let hmacVerified = false;
    if (razorpay_order_id && razorpay_signature) {
      hmacVerified = verifyHmacSignature(
        String(razorpay_order_id),
        paymentId,
        String(razorpay_signature),
        keySecret
      );
      if (!hmacVerified) {
        return NextResponse.json({ success: false, error: "Invalid payment signature" }, { status: 401 });
      }
    }

    // Always confirm real payment state, currency, order binding, and captured amount via Razorpay API
    const rzpPayment = await fetchVerifiedRazorpayPayment(paymentId, keyId, keySecret);
    if (!rzpPayment) {
      return NextResponse.json(
        { success: false, error: "Payment could not be verified with Razorpay" },
        { status: 401 }
      );
    }
    const verifiedPaidRupees = Math.round(Number(rzpPayment.amount || 0) / 100);
    if (verifiedPaidRupees <= 0) {
      return NextResponse.json({ success: false, error: "Invalid verified payment amount" }, { status: 400 });
    }

    let quoteRef = adminDb.collection("quotes").doc(safeQuoteId);
    let docSnap = await quoteRef.get();

    // Check case variations or nested subcollection if not found in root quotes
    if (!docSnap.exists) {
      const upperSnap = await adminDb.collection("quotes").doc(safeQuoteId.toUpperCase()).get();
      if (upperSnap.exists) {
        quoteRef = adminDb.collection("quotes").doc(safeQuoteId.toUpperCase());
        docSnap = upperSnap;
      }
    }

    if (!docSnap.exists) {
      try {
        const cgSnap = await adminDb.collectionGroup("quotes").where("id", "==", safeQuoteId).limit(1).get();
        if (!cgSnap.empty) {
          docSnap = cgSnap.docs[0];
          quoteRef = docSnap.ref as any;
        }
      } catch (err) {
        console.warn("CollectionGroup lookup failed:", err);
      }
    }

    if (!docSnap.exists) {
      // Check change_orders collection
      const coRef = adminDb.collection("change_orders").doc(safeQuoteId);
      const coSnap = await coRef.get();
      if (coSnap.exists) {
        const coData = coSnap.data() as any;
        const expectedCoAmt = Math.round(Number(coData.total_payable || 0));
        const orderMatches =
          (coData.razorpay_order_id && rzpPayment.order_id === coData.razorpay_order_id) ||
          String(rzpPayment.notes?.quoteId || rzpPayment.notes?.quote_id || rzpPayment.notes?.change_order_id || "") === safeQuoteId;

        if (!orderMatches || (expectedCoAmt > 0 && verifiedPaidRupees < expectedCoAmt - 1)) {
          return NextResponse.json({ success: false, error: "Payment does not match change order" }, { status: 403 });
        }

        await coRef.update({
          status: "approved",
          payment_status: "paid",
          payment_id: paymentId,
          paid_at: new Date().toISOString(),
          updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString()
        });

        // Also update supplementary invoice
        const suppInvSnap = await adminDb.collection("invoices").where("change_order_id", "==", safeQuoteId).limit(1).get();
        if (!suppInvSnap.empty) {
          await suppInvSnap.docs[0].ref.update({
            payment_status: "paid",
            amount_paid: verifiedPaidRupees,
            amount_due: 0,
            payment_references: [paymentId],
            updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString()
          });
        }

        return NextResponse.json({ success: true, is_change_order: true });
      }

      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    if (docSnap.exists) {
      const data = docSnap.data() as any;
      const resolvedLeadId = data?.lead_id || data?.leadId || safeQuoteId;

      // Ensure verified Razorpay payment actually belongs to this quote/order
      const noteQuoteId = String(rzpPayment.notes?.quoteId || rzpPayment.notes?.quote_id || "");
      const matchesOrder =
        (data?.razorpay_order_id && rzpPayment.order_id === data.razorpay_order_id) ||
        (data?.order_id && rzpPayment.order_id === data.order_id) ||
        (noteQuoteId && noteQuoteId.toUpperCase() === safeQuoteId.toUpperCase());

      if (!matchesOrder) {
        return NextResponse.json(
          { success: false, error: "Payment is not bound to this quotation" },
          { status: 403 }
        );
      }

      if (data?.payment_type === "site_visit_fee") {
        const expectedVisitAmt = Math.round(Number(data?.razorpay_order_amount || data?.visit_charge || 500));
        if (verifiedPaidRupees < expectedVisitAmt - 1) {
          return NextResponse.json({ success: false, error: "Payment amount mismatch" }, { status: 400 });
        }
        const paidAtIso = new Date().toISOString();
        const validityDays = 15;
        const expiresAtIso = new Date(Date.now() + validityDays * 86_400_000).toISOString();
        await quoteRef.update({
          visit_payment_status: "paid",
          visit_amount_paid: verifiedPaidRupees,
          visit_payment_id: paymentId,
          visit_paid_at: paidAtIso,
          visit_credit_validity_days: validityDays,
          visit_credit_expires_at: expiresAtIso,
          updated_at: serverTimestamp ? serverTimestamp() : paidAtIso,
        });
        const [surveysSnap, bookingsSnap] = await Promise.all([
          adminDb.collection("site_surveys").where("lead_id", "==", resolvedLeadId).get().catch(() => null),
          adminDb.collection("site_visit_bookings").where("lead_id", "==", resolvedLeadId).get().catch(() => null),
        ]);
        const updates: Promise<any>[] = [
          adminDb.collection("leads").doc(resolvedLeadId).set({
            visit_payment_status: "paid",
            visit_amount_paid: verifiedPaidRupees,
            visit_payment_id: paymentId,
            visit_paid_at: paidAtIso,
            visit_credit_validity_days: validityDays,
            visit_credit_expires_at: expiresAtIso,
            updated_at: serverTimestamp ? serverTimestamp() : paidAtIso,
          }, { merge: true }),
        ];
        surveysSnap?.docs.forEach((d) =>
          updates.push(d.ref.set({ visit_payment_status: "paid", visit_amount_paid: verifiedPaidRupees, visit_payment_id: paymentId, visit_paid_at: paidAtIso, visit_credit_expires_at: expiresAtIso, status: "pending" }, { merge: true }))
        );
        bookingsSnap?.docs.forEach((d) =>
          updates.push(d.ref.set({ visit_payment_status: "paid", visit_amount_paid: verifiedPaidRupees, visit_payment_id: paymentId, visit_paid_at: paidAtIso, visit_credit_expires_at: expiresAtIso, status: "pending" }, { merge: true }))
        );
        await Promise.all(updates);
        await recordPaymentLedgerEntry({
          paymentId,
          quoteId: safeQuoteId,
          leadId: resolvedLeadId,
          orderId: rzpPayment.order_id || null,
          amountRupees: verifiedPaidRupees,
          stage: "site_visit_fee",
          status: rzpPayment.status === "authorized" ? "authorized" : "captured",
          method: "razorpay",
          source: "razorpay_verify",
          capturedAtIso: paidAtIso,
        });
        return NextResponse.json({ success: true, is_site_visit_fee: true, visit_amount_paid: verifiedPaidRupees });
      }

      const isAlreadyPaid = data?.status === "PAID" || data?.payment_status === "paid" || data?.payment_status === "captured";

      // Calculate totals using server-side quote totals and Razorpay-verified rupees
      const isSmartPay =
        data?.payment_type === "full_discount" || data?.payment_type === "full_discounted";
      const rawTotalAmount = Math.round(Number(
        (isSmartPay ? data?.total_payable_after_discount : null) ??
        data?.negotiated_final_price ??
        data?.total_amount ??
        data?.pricingSnapshot?.total_payable ??
        data?.total_payable ??
        data?.total ??
        0
      ));
      const visitCredit = Math.max(0, Math.round(Number(data?.visit_fee_credit_applied ?? 0)));
      const totalAmount =
        visitCredit > 0 && !(isSmartPay && data?.total_payable_after_discount) && data?.visit_fee_adjustment_mode !== "refund_to_source"
          ? Math.max(0, rawTotalAmount - visitCredit)
          : rawTotalAmount;

      const isRemainingSettlement =
        data?.payment_type === "emi_remaining" ||
        ((data?.status === "BOOKED" || data?.payment_status === "advance_paid") &&
          Number(data?.amount_paid || 0) > 0 &&
          (data?.payment_type === "emi" || data?.payment_type === "full" || isSmartPay));

      const previousPaid = Math.round(Number(data?.amount_paid || 0));
      const amountPaid = isRemainingSettlement
        ? Math.min(totalAmount, previousPaid + verifiedPaidRupees)
        : Math.max(previousPaid, verifiedPaidRupees);

      const isFullPayment = totalAmount > 0 && amountPaid >= totalAmount - 1;
      const amountDue = isFullPayment ? 0 : Math.max(0, totalAmount - amountPaid);

      if (!isAlreadyPaid) {
        const updateData: any = {
          status: isFullPayment ? "PAID" : "BOOKED",
          payment_status: isFullPayment ? "paid" : "advance_paid",
          is_advance: !isFullPayment,
          amount_paid: amountPaid,
          amount_due: amountDue,
          payment_id: paymentId,
          paid_at: new Date().toISOString(),
          updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString(),
        };

        if (!isFullPayment) {
          updateData.booking_amount = amountPaid;
        }

        await quoteRef.update(updateData);
      }

      const leadId = data?.lead_id || data?.leadId;
      if (leadId) {
        const leadRef = adminDb.collection("leads").doc(leadId);
        const leadSnap = await leadRef.get();
        if (leadSnap.exists) {
          const leadPatch: Record<string, any> = {
            status: isFullPayment ? "converted" : "booked",
            payment_status: isFullPayment ? "paid" : "advance_paid",
            amount_paid: amountPaid,
            amount_due: amountDue,
            payment_id: paymentId,
            paid_at: new Date().toISOString(),
            updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString(),
          };
          if (visitCredit > 0) {
            leadPatch.visit_payment_status = "adjusted_in_quote";
          }
          await leadRef.update(leadPatch).catch(() => {});
        }
      }

      // Always append idempotently to top-level statutory `payment_history` ledger
      await recordPaymentLedgerEntry({
        paymentId,
        quoteId: safeQuoteId,
        leadId: leadId || resolvedLeadId,
        orderId: rzpPayment.order_id || null,
        amountRupees: verifiedPaidRupees,
        stage: isRemainingSettlement ? "emi_remaining" : isFullPayment ? "full" : "booking",
        status: rzpPayment.status === "authorized" ? "authorized" : "captured",
        method: "razorpay",
        source: "razorpay_verify",
      });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Payment verify error", e);
    return NextResponse.json({ success: false, error: "Verification failed" }, { status: 500 });
  }
}
