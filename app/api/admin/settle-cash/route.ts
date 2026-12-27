import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { invalidateAdminAlertCache } from "@/lib/admin/alert-cache";

export async function POST(req: Request) {
  try {
    // Always verify live revocation state in Firestore for financial settlement mutations
    await requireAdminApi({ strictRevocation: true });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { quoteId, type } = await req.json();

    if (!quoteId || (type !== "DELIVERY" && type !== "INSTALLER")) {
      return NextResponse.json({ error: "Invalid or missing quoteId / type" }, { status: 400 });
    }

    const quoteRef = adminDb.collection("quotes").doc(String(quoteId));

    if (type === "DELIVERY") {
      await quoteRef.update({
        cash_collection_status: "SETTLED_WITH_ADMIN",
        cash_settled_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await quoteRef.update({
        installer_cash_status: "SETTLED_WITH_ADMIN",
        installer_cash_settled_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }

    invalidateAdminAlertCache();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Settle cash error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
