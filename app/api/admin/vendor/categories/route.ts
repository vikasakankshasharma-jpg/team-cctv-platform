import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";

export async function GET(request: Request) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const db = adminDb;
    const snapshot = await db.collection("vendor_categories").orderBy("level").get();
    
    const categories = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    return NextResponse.json({ success: true, categories });
  } catch (error: any) {
    console.error("Error fetching vendor categories:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
