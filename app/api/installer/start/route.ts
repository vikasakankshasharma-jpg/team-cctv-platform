import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { rateLimit } from "@/lib/rate-limit";

function safeOtpEqual(stored: unknown, provided: unknown): boolean {
  if (typeof stored !== "string" || typeof provided !== "string" || !stored || !provided) return false;
  const a = Buffer.from(stored.trim());
  const b = Buffer.from(provided.trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const rl = await rateLimit(req, 10, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
    }

    const session = await verifyInstallerSession();
    if (!session.isAuthenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { quoteId, otp } = await req.json();

    if (!quoteId || !otp) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const quoteRef = adminDb.collection("quotes").doc(quoteId);
    const quoteSnap = await quoteRef.get();

    if (!quoteSnap.exists) {
      return NextResponse.json({ error: "Quote not found" }, { status: 404 });
    }

    const quoteData = quoteSnap.data();

    const assignedId = quoteData?.assigned_installer_id || quoteData?.assigned_to_installer_id;
    if (assignedId && session.installerId && assignedId !== session.installerId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!safeOtpEqual(quoteData?.install_start_otp, String(otp))) {
      return NextResponse.json({ error: "Invalid Start OTP" }, { status: 400 });
    }

    await quoteRef.update({
      install_status: "STARTED",
      install_started_at: serverTimestamp(),
      install_started_by: session.installerId || session.uid || "installer",
      updated_at: serverTimestamp(),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Installer Start Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
