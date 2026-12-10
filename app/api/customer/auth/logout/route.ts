import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminDb } from "@/lib/firebase-admin";

export async function POST() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("cctv_session_id")?.value;

  if (sessionId && adminDb) {
    try {
      await adminDb.collection("user_sessions").doc(sessionId).set(
        {
          status: "revoked",
          revoked_at: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (dbErr) {
      console.warn("Customer logout session revocation warning:", dbErr);
    }
  }

  const response = NextResponse.json({ success: true, message: "Logged out successfully" });

  response.cookies.set({ name: "customer_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "cctv_pwa_app", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "cctv_session_id", value: "", maxAge: 0, path: "/" });

  return response;
}
