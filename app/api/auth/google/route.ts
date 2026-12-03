import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";

/**
 * Staff & Admin Google Sign-In verification endpoint.
 * Strictly enforces an active Firestore allowlist (`admins` / `salespeople`);
 * arbitrary Gmail accounts are never auto-provisioned and receive HTTP 403.
 */
export async function POST(req: NextRequest) {
  let locale = resolveRequestLocale(req);
  try {
    const limit = await rateLimit(req, 10, 60_000);
    if (!limit.success) {
      return NextResponse.json({ error: getApiMessage(locale, "too_many_attempts") }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    locale = resolveRequestLocale(req, body);
    const idToken = typeof body?.idToken === "string" ? body.idToken.trim() : "";

    if (!idToken) {
      return NextResponse.json({ error: getApiMessage(locale, "missing_fields") }, { status: 400 });
    }

    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const email = (decoded.email || "").toLowerCase().trim();

    if (!email || decoded.email_verified !== true) {
      return NextResponse.json({ error: getApiMessage(locale, "forbidden") }, { status: 403 });
    }

    const { ip, ua } = getRequestMetadata(req);

    let role: string | null = null;
    let permissions: Record<string, any> | null = null;

    // 1. Check active Admins & Staff directory
    const adminSnap = await adminDb
      .collection("admins")
      .where("email", "==", email)
      .where("is_active", "==", true)
      .limit(1)
      .get();

    if (!adminSnap.empty) {
      const adminData = adminSnap.docs[0].data();
      role = adminData.role || "super_admin";
      permissions = adminData.permissions || null;
    }

    // 2. Fallback check active Sales Staff with matching email
    if (!role) {
      const spSnap = await adminDb
        .collection("salespeople")
        .where("email", "==", email)
        .where("is_active", "==", true)
        .limit(1)
        .get();

      if (!spSnap.empty) {
        role = "sales_staff";
        const spDoc = spSnap.docs[0];
        if (!spDoc.data().firebase_uid) {
          await spDoc.ref.update({ firebase_uid: decoded.uid });
        }
      }
    }

    // 3. Positive Allowlist Enforcement (Default DENY)
    if (!role) {
      await createAuditLog({
        action: "ADMIN_LOGIN_FAILURE",
        actor_id: decoded.uid,
        actor_email: email,
        resource_type: "auth",
        ip_address: ip,
        user_agent: ua,
        metadata: { reason: "Google email not in authorized admin/staff allowlist or inactive", type: "google" },
      });
      return NextResponse.json(
        { error: "Access denied. This Google email is not registered as an active staff/admin account." },
        { status: 403 }
      );
    }

    const claims = permissions ? { role, permissions } : { role };
    await adminAuth.setCustomUserClaims(decoded.uid, claims);
    const customToken = await adminAuth.createCustomToken(decoded.uid, claims);

    await createAuditLog({
      action: "ADMIN_LOGIN",
      actor_id: decoded.uid,
      actor_email: email,
      resource_type: "auth",
      ip_address: ip,
      user_agent: ua,
      metadata: { role, type: "google" },
    });

    return NextResponse.json({ success: true, customToken, role });
  } catch (error: unknown) {
    console.error("Google staff auth error:", error);
    const message = error instanceof Error ? error.message : "Authentication failed";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
