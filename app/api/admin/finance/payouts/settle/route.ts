import { NextRequest, NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";

const ALLOWED_PAYOUT_COLLECTIONS = new Set([
  "commission_records",
  "commissions",
  "payout_requests",
  "installer_payouts",
  "promoter_payouts",
]);

export async function POST(req: NextRequest) {
  try {
    let adminSession;
    try {
      adminSession = await requireRoleApi(["admin", "super_admin", "internal_accountant"], {
        strictRevocation: true,
      });
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id, type, source_collection, utr_number } = await req.json();

    if (!id || typeof id !== "string" || !source_collection || !ALLOWED_PAYOUT_COLLECTIONS.has(source_collection) || !utr_number || typeof utr_number !== "string") {
      return NextResponse.json({ success: false, error: "Invalid or disallowed payout parameters" }, { status: 400 });
    }

    await adminDb.runTransaction(async (t) => {
      const docRef = adminDb.collection(source_collection).doc(id);
      const docSnap = await t.get(docRef);

      if (!docSnap.exists) {
        throw new Error("NOT_FOUND");
      }

      const data = docSnap.data() || {};
      if (String(data.status || "").toLowerCase() === "paid") {
        throw new Error("ALREADY_PAID");
      }

      // Derive payout amount and recipient strictly from the stored record
      const authoritativeAmount = Number(data.amount ?? data.commission_amount ?? data.net_payout ?? 0);
      const authoritativeRecipient = data.recipient_id || data.promoter_id || data.installer_id || data.salesperson_id || data.user_id || null;
      if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
        throw new Error("INVALID_AMOUNT");
      }

      // Mark as paid
      t.update(docRef, {
        status: "paid",
        utr_number: utr_number.trim(),
        paid_at: serverTimestamp(),
        paid_by: adminSession.uid || adminSession.user?.uid || "unknown",
      });

      // Create a unified transaction record for ledger
      const txRef = adminDb.collection("transactions").doc(`PAYOUT_${source_collection}_${id}`);
      t.set(txRef, {
        type: "payout",
        source_collection,
        recipient_type: type || data.recipient_type || "partner",
        recipient_id: authoritativeRecipient,
        amount: authoritativeAmount,
        status: "SUCCESS",
        utr_reference: utr_number.trim(),
        payment_mode: "MANUAL",
        created_at: serverTimestamp(),
        processed_by: adminSession.uid || adminSession.user?.uid || "unknown",
      });
    });

    return NextResponse.json({ success: true, message: "Payout settled successfully" });
  } catch (error: any) {
    if (error?.message === "NOT_FOUND") {
      return NextResponse.json({ success: false, error: "Payout record not found" }, { status: 404 });
    }
    if (error?.message === "ALREADY_PAID") {
      return NextResponse.json({ success: false, error: "Payout already settled" }, { status: 409 });
    }
    if (error?.message === "INVALID_AMOUNT") {
      return NextResponse.json({ success: false, error: "Invalid stored payout amount" }, { status: 400 });
    }
    console.error("[Settle Payout Error]:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
