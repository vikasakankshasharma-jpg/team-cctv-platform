import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { loadAdminInventoryHubSnapshot } from "@/lib/admin/inventory-loader";
import { etagMatches } from "@/lib/snapshot-etag";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const tStart = performance.now();
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tAuth = performance.now();

  try {
    const tDbStart = performance.now();
    const { payload, etag } = await loadAdminInventoryHubSnapshot();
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
    console.error("[GET /api/admin/inventory/snapshot] Error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load Inventory snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
