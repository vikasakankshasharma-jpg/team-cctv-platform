import { NextResponse } from "next/server";
import { verifySession } from "@/lib/auth-server";
import { loadSalespersonDashboardSnapshot } from "@/lib/salesperson/dashboard-loader";
import { etagMatches } from "@/lib/snapshot-etag";

export const dynamic = "force-dynamic";

const ALLOWED_SALES_ROLES = ["sales_staff", "sales_manager", "admin", "super_admin"];

export async function GET(req: Request) {
  const tStart = performance.now();
  const session = await verifySession();
  const role = String(session.role || "").toLowerCase();
  if (!session.isAuthenticated || !session.user?.uid || !ALLOWED_SALES_ROLES.includes(role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tAuth = performance.now();

  try {
    const tDbStart = performance.now();
    const { payload, etag } = await loadSalespersonDashboardSnapshot(session.user.uid);
    const tDbEnd = performance.now();
    const baseHeaders: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tDbEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return NextResponse.json(payload, { status: 200, headers: baseHeaders });
  } catch (err: any) {
    console.error("[GET /api/salesperson/dashboard] Error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load salesperson dashboard snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
