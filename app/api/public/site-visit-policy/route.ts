import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { resolveSiteVisitPolicy } from "@/lib/geo/site-visit-policy";
import type { GeoPricingRule } from "@/types";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const [settings, geoSnap] = await Promise.all([
      getCachedAdminSettings(),
      adminDb.collection("geo_pricing_rules").where("is_active", "==", true).get(),
    ]);

    const geoRules: GeoPricingRule[] = geoSnap.docs.map((doc: any) => ({
      id: doc.id,
      ...(doc.data() as GeoPricingRule),
    }));

    const policy = resolveSiteVisitPolicy({
      pincode: body?.pincode,
      city: body?.city,
      state: body?.state,
      quoteAmount: body?.quoteAmount,
      isPaidServiceCall: Boolean(body?.isPaidServiceCall),
      hasActiveAmc: Boolean(body?.hasActiveAmc),
      remainingAmcVisits: Number(body?.remainingAmcVisits ?? 0),
      geoRules,
      settings,
    });

    return NextResponse.json({ success: true, policy });
  } catch (error: any) {
    console.error("Site visit policy API error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to evaluate site visit policy" },
      { status: 500 }
    );
  }
}
