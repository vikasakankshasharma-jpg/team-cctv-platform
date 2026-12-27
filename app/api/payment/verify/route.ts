import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";

export async function POST(request: Request) {
  try {
    const { quoteId, paymentId } = await request.json();
    if (!quoteId || !paymentId) {
      return NextResponse.json({ success: false, error: "Missing payload" }, { status: 400 });
    }

    // Fallback Verification for preview environments where webhooks fail to reach localhost/vercel preview branches
    let quoteRef = adminDb.collection("quotes").doc(quoteId);
    let docSnap = await quoteRef.get();

    // Check case variations or nested subcollection if not found in root quotes
    if (!docSnap.exists) {
      const upperSnap = await adminDb.collection("quotes").doc(quoteId.toUpperCase()).get();
      if (upperSnap.exists) {
        quoteRef = adminDb.collection("quotes").doc(quoteId.toUpperCase());
        docSnap = upperSnap;
      }
    }

    if (!docSnap.exists) {
      try {
        const cgSnap = await adminDb.collectionGroup("quotes").where("id", "==", quoteId).limit(1).get();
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
      const coRef = adminDb.collection("change_orders").doc(quoteId);
      const coSnap = await coRef.get();
      if (coSnap.exists) {
        const coData = coSnap.data() as any;
        await coRef.update({
          status: "approved",
          payment_status: "paid",
          payment_id: paymentId,
          paid_at: new Date().toISOString(),
          updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString()
        });

        // Also update supplementary invoice
        const suppInvSnap = await adminDb.collection("invoices").where("change_order_id", "==", quoteId).limit(1).get();
        if (!suppInvSnap.empty) {
          await suppInvSnap.docs[0].ref.update({
            payment_status: "paid",
            amount_paid: coData.total_payable,
            amount_due: 0,
            payment_references: [paymentId],
            updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString()
          });
        }

        return NextResponse.json({ success: true, is_change_order: true });
      }
    }

    if (docSnap.exists) {
      const data = docSnap.data() as any;
      const resolvedLeadId = data?.lead_id || data?.leadId || quoteId;

      if (data?.payment_type === "site_visit_fee") {
        const visitPaidAmt = Number(data?.razorpay_order_amount || data?.visit_charge || 500);
        const paidAtIso = new Date().toISOString();
        const validityDays = 15;
        const expiresAtIso = new Date(Date.now() + validityDays * 86_400_000).toISOString();
        await quoteRef.update({
          visit_payment_status: "paid",
          visit_amount_paid: visitPaidAmt,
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
            visit_amount_paid: visitPaidAmt,
            visit_payment_id: paymentId,
            visit_paid_at: paidAtIso,
            visit_credit_validity_days: validityDays,
            visit_credit_expires_at: expiresAtIso,
            updated_at: serverTimestamp ? serverTimestamp() : paidAtIso,
          }, { merge: true }),
        ];
        surveysSnap?.docs.forEach((d) =>
          updates.push(d.ref.set({ visit_payment_status: "paid", visit_amount_paid: visitPaidAmt, visit_payment_id: paymentId, visit_paid_at: paidAtIso, visit_credit_expires_at: expiresAtIso, status: "pending" }, { merge: true }))
        );
        bookingsSnap?.docs.forEach((d) =>
          updates.push(d.ref.set({ visit_payment_status: "paid", visit_amount_paid: visitPaidAmt, visit_payment_id: paymentId, visit_paid_at: paidAtIso, visit_credit_expires_at: expiresAtIso, status: "pending" }, { merge: true }))
        );
        await Promise.all(updates);
        return NextResponse.json({ success: true, is_site_visit_fee: true, visit_amount_paid: visitPaidAmt });
      }

      const isAlreadyPaid = data?.status === "PAID" || data?.payment_status === "paid" || data?.payment_status === "captured";

      // Calculate totals (accounting for negotiated price, smart-pay discount, and paid site visit fee credit)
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

      const orderAmt = Math.round(Number(data?.razorpay_order_amount || 0));
      const isEmiOrder = data?.payment_type === "emi" || data?.payment_type === "emi_remaining";
      const isFullPayment =
        isRemainingSettlement ||
        data?.payment_type === "full" ||
        isSmartPay ||
        isEmiOrder ||
        (orderAmt > 500 && totalAmount > 0 && orderAmt >= totalAmount - 1);

      const amountPaid = isRemainingSettlement
        ? Math.min(totalAmount, Math.round(Number(data?.amount_paid || 0)) + orderAmt)
        : isFullPayment
        ? (orderAmt > 0 ? orderAmt : totalAmount)
        : Math.min(500, totalAmount || 500);

      const amountDue = isFullPayment && (isRemainingSettlement ? amountPaid >= totalAmount - 1 : true)
        ? 0
        : Math.max(0, totalAmount - amountPaid);

      if (!isAlreadyPaid) {
        const updateData: any = {
          status: amountDue === 0 && isFullPayment ? "PAID" : "BOOKED",
          payment_status: amountDue === 0 && isFullPayment ? "paid" : "advance_paid",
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
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Fallback verify error", e);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
