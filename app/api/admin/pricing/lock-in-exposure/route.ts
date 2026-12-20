import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { getCachedProducts, getCachedAddons } from "@/lib/cached-catalog";
import { calculateLockInExposure } from "@/lib/quotation-price-drift";

export async function POST(req: NextRequest) {
  const session = await requireRoleApi(["super_admin", "admin", "inventory_admin", "sales_manager"]).catch(() => null);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const targetType = body?.targetType === "service" ? "service" : "product";

    const productId = body?.productId ? String(body.productId) : undefined;

    const [quotesSnap, settings, cachedProducts, cachedAddons] = await Promise.all([
      adminDb.collection("quotes").orderBy("created_at", "desc").limit(120).get(),
      getCachedAdminSettings(),
      productId ? getCachedProducts().catch(() => []) : Promise.resolve([]),
      productId ? getCachedAddons().catch(() => []) : Promise.resolve([]),
    ]);

    const productMeta = productId
      ? (cachedProducts as any[]).find((p) => p.id === productId) ||
        (cachedAddons as any[]).find((a) => a.id === productId) ||
        null
      : null;

    const quotes = quotesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const exposure = calculateLockInExposure({
      quotes,
      targetType,
      productId,
      productMeta,
      newUnitCost: body?.newUnitCost !== undefined ? Number(body.newUnitCost) : undefined,
      newUnitSell: body?.newUnitSell !== undefined ? Number(body.newUnitSell) : undefined,
      priceStorageBasis: body?.priceStorageBasis ? String(body.priceStorageBasis) : undefined,
      gstRate: body?.gstRate !== undefined ? Number(body.gstRate) : 18,
      serviceUpdates: body?.serviceUpdates && typeof body.serviceUpdates === "object" ? body.serviceUpdates : undefined,
      currentSettings: settings as any,
    });

    return NextResponse.json({ success: true, exposure });
  } catch (err: any) {
    console.error("Lock-in exposure calculation failed:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to calculate lock-in exposure" },
      { status: 500 }
    );
  }
}
