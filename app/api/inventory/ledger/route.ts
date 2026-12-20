import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";

export async function GET() {
  try {
    await requireAdminApi();
    const snapshot = await adminDb.collection("stock_ledger").orderBy("timestamp", "desc").limit(100).get();
    const ledger = snapshot.docs.map(doc => doc.data());
    return NextResponse.json({ success: true, data: ledger });
  } catch (error: any) {
    if (error?.message === "Unauthorized") return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
