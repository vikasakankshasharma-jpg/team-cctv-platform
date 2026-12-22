import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";

/**
 * GET /api/admin/team/coverage-snapshot
 * Lightweight read endpoint powering the live Team-Derived Coverage Map inside TerritoryMatrix.
 */
export async function GET() {
  try {
    await requireRoleApi([
      "super_admin",
      "admin",
      "operations_manager",
      "dispatch_coordinator",
      "sales_manager",
    ]);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [instSnap, hubSnap] = await Promise.all([
      adminDb.collection("installers").where("is_active", "==", true).get(),
      adminDb.collection("hubs").where("is_active", "==", true).get().catch(() => ({ docs: [] as any[] })),
    ]);

    const installers = instSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        is_active: data.is_active,
        kyc_status: data.kyc_status,
        team_type: data.team_type,
        entity_type: data.entity_type,
        alliance_partner_name: data.alliance_partner_name,
        team_size: data.team_size,
        working_hours: data.working_hours,
        territory: data.territory,
        serviceable_pincodes: data.serviceable_pincodes,
      };
    });

    const hubs = hubSnap.docs.map((d: any) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        is_active: data.is_active,
        latitude: data.latitude,
        longitude: data.longitude,
        location: data.location,
        pincode_coverage: data.pincode_coverage,
        stock_capacity: data.stock_capacity,
      };
    });

    return NextResponse.json({ success: true, installers, hubs });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load coverage snapshot" }, { status: 500 });
  }
}
