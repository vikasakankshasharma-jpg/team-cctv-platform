import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { loadAdminLeadsSnapshot } from "@/lib/admin/leads-loader";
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
    const url = new URL(req.url);
    const cursorId = url.searchParams.get("cursorId") || null;
    const rawLimit = Number(url.searchParams.get("limit") || 50);
    const limit = Number.isFinite(rawLimit) ? Math.max(10, Math.min(100, Math.floor(rawLimit))) : 50;
    const tDbStart = performance.now();
    const { payload, etag } = await loadAdminLeadsSnapshot({ cursorId, limit });
    const tDbEnd = performance.now();
    const ifNoneMatch = req.headers.get("if-none-match");

    const baseHeaders: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "X-Snapshot-Source": payload.isQuotaFallback ? "quota-cache" : "live",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tDbEnd - tStart).toFixed(1)}`,
    };

    if (!cursorId && etagMatches(ifNoneMatch, etag)) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return NextResponse.json(payload, { status: 200, headers: baseHeaders });
  } catch (err: any) {
    console.error("[GET /api/admin/leads] Snapshot error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load Customer Journeys snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
