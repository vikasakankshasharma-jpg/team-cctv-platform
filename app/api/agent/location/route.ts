import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { isValidIndiaCoords } from "@/lib/geo/types";

const FIELD_ROLES = [
  "installer",
  "delivery",
  "delivery_agent",
  "delivery_rider",
  "rider",
  "sales_staff",
  "salesperson",
  "sales_manager",
  "operations_manager",
  "dispatch_coordinator",
  "admin",
  "super_admin",
];

/**
 * POST /api/agent/location
 * Active-shift GPS heartbeat (called every ~60s by field agents when shift is active).
 * Stores canonical agent dot in `agent_locations/{uid}` for Operations God-View Dispatch Console.
 */
export async function POST(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(FIELD_ROLES);
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const status = String(body?.status || "online").slice(0, 32);

    if (Number.isNaN(lat) || Number.isNaN(lng) || !isValidIndiaCoords(lat, lng)) {
      return NextResponse.json(
        { success: false, error: "Valid Indian GPS coordinates are required." },
        { status: 400 }
      );
    }

    const agentId = session.uid || (session.user as any)?.uid;
    if (!agentId) {
      return NextResponse.json({ success: false, error: "Missing agent identity" }, { status: 400 });
    }

    await adminDb
      .collection("agent_locations")
      .doc(String(agentId))
      .set(
        {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          role: String(session.role || "installer"),
          name: String(body?.name || (session.user as any)?.name || "Field Agent").slice(0, 80),
          status,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("POST /api/agent/location error:", err?.message || err);
    return NextResponse.json({ success: false, error: "Failed to record location" }, { status: 500 });
  }
}
