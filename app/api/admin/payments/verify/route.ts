import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { recordPaymentLedgerEntry } from "@/lib/finance/payment-ledger";

export async function POST(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(["super_admin", "admin", "internal_accountant"], {
        strictRevocation: true,
      });
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { verificationId, action, notes } = body || {}; // action is "approve" or "reject"
    if (!verificationId || typeof verificationId !== "string" || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
    }

    const vRef = adminDb.collection("offline_verifications").doc(verificationId);

    const outcome = await adminDb.runTransaction(async (tx) => {
      const vSnap = await tx.get(vRef);
      if (!vSnap.exists) return { status: 404 as const, error: "Not found" };

      const vData = vSnap.data();
      if (vData?.status && vData.status !== "pending") {
        return { status: 409 as const, error: "Verification already resolved" };
      }

      const nowIso = new Date().toISOString();
      tx.update(vRef, {
        status: action === "approve" ? "approved" : "rejected",
        resolved_at: nowIso,
        resolved_by: session.uid || session.user?.uid || "unknown",
        admin_notes: typeof notes === "string" ? notes.slice(0, 1000) : null,
      });

      if (action === "approve") {
        if (vData?.lead_id) {
          const leadRef = adminDb.collection("leads").doc(vData.lead_id);
          tx.update(leadRef, { status: "won" });
        }

        const ledgerRef = adminDb.collection("ledger_transactions").doc(`VERIF_${verificationId}`);
        tx.set(ledgerRef, {
          user_id: vData?.installer_id || null,
          user_type: "installer",
          amount: Number(vData?.amount || 0),
          type: "cash_collected",
          description:
            "Verified " +
            String(vData?.method || "MANUAL").toUpperCase() +
            " collection for Job " +
            String(vData?.quote_id || "").slice(-6),
          job_id: vData?.quote_id || null,
          verified_by: session.uid || session.user?.uid || "unknown",
          created_at: nowIso,
        });
      }

      return {
        status: 200 as const,
        approvedData:
          action === "approve"
            ? {
                quoteId: String(vData?.quote_id || verificationId),
                leadId: vData?.lead_id || null,
                amount: Number(vData?.amount || 0),
                method: String(vData?.method || "offline"),
                resolvedBy: session.uid || session.user?.uid || "unknown",
              }
            : null,
      };
    });

    if (outcome.status !== 200) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    if (outcome.approvedData && outcome.approvedData.amount > 0) {
      await recordPaymentLedgerEntry({
        paymentId: `VERIF_${verificationId}`,
        quoteId: outcome.approvedData.quoteId,
        leadId: outcome.approvedData.leadId,
        amountRupees: outcome.approvedData.amount,
        stage: "partial",
        status: "captured",
        method: outcome.approvedData.method,
        source: "offline_approval",
        recordedBy: outcome.approvedData.resolvedBy,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Admin Payments Verify Error]:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
