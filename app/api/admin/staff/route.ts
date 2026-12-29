import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";

export async function GET() {
  try {
    const session = await verifySession("admin", { strictRevocation: true });
    const isAuthorized = session.isAuthenticated && (session.role === "super_admin" || session.permissions?.system?.manage_staff === true);
    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized: Super Admin or manage_staff permission required" }, { status: 403 });
    }

    const snap = await adminDb.collection("admins").orderBy("createdAt", "desc").limit(200).get();
    const staffList = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json({ success: true, staffList });
  } catch (error: any) {
    console.error("Error fetching staff:", error);
    return NextResponse.json({ error: "Failed to fetch staff list" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await verifySession("admin", { strictRevocation: true });
    const isSuperAdmin = session.isAuthenticated && session.role === "super_admin";
    const isAuthorized = isSuperAdmin || (session.isAuthenticated && session.permissions?.system?.manage_staff === true);
    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized: Super Admin or manage_staff permission required" }, { status: 403 });
    }

    const body = await request.json();
    const { email, name, mobile_number, role_template, is_active, hub_id, permissions } = body;

    if (!email || !name || !mobile_number) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const targetEmail = String(email).toLowerCase().trim();
    const targetRole = String(role_template || "custom").toLowerCase().trim();

    if (targetRole === "super_admin" && !isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden: Only Super Admin can assign super_admin role" }, { status: 403 });
    }

    const docRef = adminDb.collection("admins").doc(targetEmail);
    const existingSnap = await docRef.get();
    if (existingSnap.exists && String(existingSnap.data()?.role || "").toLowerCase() === "super_admin" && !isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden: Only Super Admin can modify a super_admin account" }, { status: 403 });
    }

    await docRef.set({
      email: targetEmail,
      name: String(name).trim().slice(0, 120),
      mobile_number: String(mobile_number).trim(),
      role: targetRole,
      is_active: is_active ?? true,
      hub_id: hub_id || "all",
      permissions: permissions || {},
      ...(existingSnap.exists ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
      updatedBy: session.uid || session.user?.uid || "unknown",
    }, { merge: true });

    return NextResponse.json({ success: true, message: "Staff member saved successfully." });
  } catch (error: any) {
    console.error("Error saving staff:", error);
    return NextResponse.json({ error: "Failed to save staff member" }, { status: 500 });
  }
}
