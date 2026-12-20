/**
 * @file secure-easy/app/(admin)/api/admin/vendor/sync-runs/route.ts
 * @description Admin API to view past sync run history, updated items, unchanged items, and recommendations.
 */

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";

export async function GET(req: Request) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    if (!adminDb) {
      return NextResponse.json({ success: false, error: "Database not initialized" }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const rawLimit = parseInt(searchParams.get("limit") || "15", 10);
    const limitCount = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 15;

    const snapshot = await adminDb
      .collection("vendor_sync_runs")
      .orderBy("started_at", "desc")
      .limit(limitCount)
      .get();

    const runs = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));

    return NextResponse.json({ success: true, runs });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
