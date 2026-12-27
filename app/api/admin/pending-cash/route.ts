import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { computeSnapshotEtag, etagMatches } from "@/lib/snapshot-etag";
import { getCachedPendingCash, setCachedPendingCash } from "@/lib/admin/alert-cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const tStart = performance.now();
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const tAuth = performance.now();

  const url = new URL(req.url);
  const bypassCache = url.searchParams.get("force") === "1";
  const ifNoneMatch = req.headers.get("if-none-match");

  if (!bypassCache) {
    const cached = getCachedPendingCash();
    if (cached) {
      const tEnd = performance.now();
      const headers: Record<string, string> = {
        ETag: cached.etag,
        "Cache-Control": "private, no-store",
        Vary: "Cookie, Authorization",
        "X-Cache-Status": "HIT",
        "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=0.0, total;dur=${(tEnd - tStart).toFixed(1)}`,
      };
      if (etagMatches(ifNoneMatch, cached.etag)) {
        return new NextResponse(null, { status: 304, headers });
      }
      return NextResponse.json(cached.payload, { status: 200, headers });
    }
  }

  try {
    const tDbStart = performance.now();
    const [staffSnap, installerSnap] = await Promise.all([
      adminDb
        .collection("quotes")
        .where("cash_collection_status", "==", "COLLECTED_BY_STAFF")
        .limit(100)
        .get(),
      adminDb
        .collection("quotes")
        .where("installer_cash_status", "==", "COLLECTED_BY_INSTALLER")
        .limit(100)
        .get(),
    ]);
    const tDbEnd = performance.now();

    const holdings: any[] = [];

    staffSnap.docs.forEach((doc) => {
      const data = doc.data();
      holdings.push({
        quote_id: doc.id,
        staff_name: data.assigned_delivery_staff?.name || "Delivery Staff",
        staff_phone: data.assigned_delivery_staff?.phone || "",
        amount: data.cash_collected_amount || 0,
        type: "DELIVERY",
      });
    });

    installerSnap.docs.forEach((doc) => {
      const data = doc.data();
      holdings.push({
        quote_id: doc.id,
        staff_name: data.assigned_installer?.name || "Installer",
        staff_phone: data.assigned_installer?.phone || "",
        amount: data.installer_cash_amount || 0,
        type: "INSTALLER",
      });
    });

    const payload = { success: true, pendingCashQuotes: holdings };
    const etag = computeSnapshotEtag(payload);
    setCachedPendingCash(payload, etag);

    const tEnd = performance.now();
    const headers: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "X-Cache-Status": "MISS",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(ifNoneMatch, etag)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return NextResponse.json(payload, { status: 200, headers });
  } catch (error: any) {
    console.error("Pending cash error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
