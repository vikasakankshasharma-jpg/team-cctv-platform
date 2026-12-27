import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { invalidateAdminAlertCache } from "@/lib/admin/alert-cache";

export async function POST(req: Request) {
  try {
    // Always verify live revocation state in Firestore for payment approval mutations
    await requireAdminApi({ strictRevocation: true });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, action } = await req.json();

    if (!id || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "Missing or invalid id / action" }, { status: 400 });
    }

    const docRef = adminDb.collection("offline_verifications").doc(String(id));
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    const data = docSnap.data() as any;

    if (action === "approve") {
      await adminDb.runTransaction(async (transaction) => {
        transaction.update(docRef, {
          status: "approved",
          approved_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });

        if (data.quote_id) {
          const quoteRef = adminDb.collection("quotes").doc(String(data.quote_id));
          const qSnap = await transaction.get(quoteRef);
          if (qSnap.exists) {
            transaction.update(quoteRef, {
              status: "PAID",
              payment_status: "captured",
              payment_method: "offline",
              paid_at: new Date().toISOString(),
              updated_at: serverTimestamp(),
            });
          }
        }
      });
    } else {
      await docRef.update({
        status: "rejected",
        rejected_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }

    invalidateAdminAlertCache();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Approve offline error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
