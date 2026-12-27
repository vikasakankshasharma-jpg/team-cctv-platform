import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { loadAdminOverviewSnapshot } from "@/lib/admin/overview-loader";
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
    const { payload, etag } = await loadAdminOverviewSnapshot();
    const tDbEnd = performance.now();
    const ifNoneMatch = req.headers.get("if-none-match");

    const baseHeaders: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "X-Snapshot-Source": payload.isQuotaFallback ? "quota-cache" : "live",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tDbEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(ifNoneMatch, etag)) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return NextResponse.json(payload, { status: 200, headers: baseHeaders });
  } catch (err: any) {
    console.error("[GET /api/admin/overview] Snapshot error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load Executive Overview snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
