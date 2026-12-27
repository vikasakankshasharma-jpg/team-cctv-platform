import { NextResponse } from "next/server";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { loadInstallerDashboardSnapshot } from "@/lib/installer/dashboard-loader";
import { etagMatches } from "@/lib/snapshot-etag";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const tStart = performance.now();
  const session = await verifyInstallerSession();
  if (!session.isAuthenticated || !session.installerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tAuth = performance.now();

  try {
    const tDbStart = performance.now();
    const { payload, etag } = await loadInstallerDashboardSnapshot(
      session.installerId,
      session.installerName || "Installer"
    );
    const tDbEnd = performance.now();
    const baseHeaders: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tDbEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return NextResponse.json(payload, { status: 200, headers: baseHeaders });
  } catch (err: any) {
    console.error("[GET /api/installer/dashboard] Error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load installer dashboard snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
