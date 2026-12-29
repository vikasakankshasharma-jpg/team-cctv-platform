import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";

export async function GET() {
  try {
    try {
      await requireRoleApi(["super_admin", "admin", "internal_accountant", "operations_manager"]);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snap = await adminDb
      .collection("offline_verifications")
      .where("status", "==", "pending")
      .limit(100)
      .get();

    const pending = snap.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    return NextResponse.json({ success: true, pending });
  } catch (error: any) {
    console.error("Pending offline verifications error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
