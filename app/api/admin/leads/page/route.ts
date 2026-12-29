import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { parseCursorToken, toCursorToken } from "@/lib/scale/pan-india-schema";
import { resolveGeoScope, canAccessState } from "@/lib/auth/geo-scope";
import { toIsoStringSafe } from "@/lib/date-utils";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";

/**
 * Unlimited Pan-India Cursor-Paginated Leads & Industrial (B2B / 16+ Cam) API
 *
 * GET /api/admin/leads/page?collection=leads|industrial_leads&limit=25&cursor=<opaque>&state=RJ&hub=JPR-01&q=<term>
 *
 * - Zero hard upper cap: reads strictly `limit` (max 100) rows per page using Firestore `startAfter`.
 * - Enforces multi-role `GeoScope` so regional/hub managers only see their assigned territory.
 * - Uses `search_tokens` `array-contains` for instant O(1) SaaS-free phone/PIN/name/ID lookups.
 */
export async function GET(req: Request) {
  let session: any;
  try {
    session = await requireRoleApi([
      "super_admin",
      "admin",
      "sales_manager",
      "salesperson",
      "dispatch_coordinator",
      "internal_accountant",
      "external_ca",
    ]);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const colParam = url.searchParams.get("collection") === "industrial_leads" ? "industrial_leads" : "leads";
    const rawLimit = Number(url.searchParams.get("limit") || 25);
    const pageSize = Math.max(5, Math.min(100, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));
    const cursor = parseCursorToken(url.searchParams.get("cursor"));
    const reqState = String(url.searchParams.get("state") || "").trim().toUpperCase();
    const reqHub = String(url.searchParams.get("hub") || "").trim();
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().replace(/^#/, "");

    const scope = resolveGeoScope(session);

    // Block cross-state snooping for scoped regional staff
    if (reqState && !canAccessState(scope, reqState)) {
      return NextResponse.json({ error: "State outside assigned scope" }, { status: 403 });
    }

    let query: FirebaseFirestore.Query = adminDb.collection(colParam);

    if (colParam === "leads") {
      if (scope.mode === "states" && scope.states.length > 0) {
        query = reqState
          ? query.where("geo_state", "==", reqState)
          : query.where("geo_state", "in", scope.states.slice(0, 10));
      } else if (reqState) {
        query = query.where("geo_state", "==", reqState);
      }

      if (scope.mode === "hubs" && scope.hub_ids.length > 0) {
        query = reqHub && scope.hub_ids.includes(reqHub)
          ? query.where("hub_id", "==", reqHub)
          : query.where("hub_id", "in", scope.hub_ids.slice(0, 10));
      } else if (reqHub) {
        query = query.where("hub_id", "==", reqHub);
      }
    }

    if (q.length >= 2) {
      query = query.where("search_tokens", "array-contains", q);
    }

    query = query.orderBy("created_at", "desc");

    if (cursor && cursor.ms > 0) {
      query = query.startAfter(new Date(cursor.ms));
    }

    // Fetch +1 to know accurately if another page exists without a second query
    const snap = await query.limit(pageSize + 1).get();
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

    const items = docs.map((d) => {
      const x = d.data() || {};
      if (colParam === "industrial_leads") {
        return {
          id: d.id,
          source: x.source || "industrial_form",
          lead_id: x.lead_id || null,
          customer_name: x.customer_name || "Industrial Inquiry",
          phone: String(x.phone || ""),
          requested_camera_count: Number(x.requested_camera_count || 0),
          property_type: x.property_type || null,
          technology: x.technology || null,
          required_storage_tb: x.required_storage_tb ?? null,
          shortfall_tb: x.shortfall_tb ?? null,
          status: String(x.status || "new").toLowerCase(),
          created_at: toIsoStringSafe(x.created_at) || new Date(0).toISOString(),
        };
      }
      const loc = extractLeadLocation(x, null);
      return {
        id: d.id,
        customer_name: x.customer_name || "Unknown",
        mobile_number: x.mobile_number || x.customer_mobile || "",
        status: String(x.status || "new").toUpperCase(),
        total_payable: Number(x.total_payable || 0),
        amount_paid: Number(x.amount_paid ?? x.paid_amount ?? 0),
        amount_due: typeof x.amount_due === "number" ? x.amount_due : null,
        pincode: loc.pincode || null,
        city: loc.city || null,
        state_abbr: loc.stateAbbr || null,
        geo_state: x.geo_state || null,
        hub_id: x.hub_id || "unassigned",
        created_at: toIsoStringSafe(x.created_at) || new Date(0).toISOString(),
      };
    });

    const lastDoc = docs[docs.length - 1];
    const lastCreatedMs = lastDoc ? Date.parse(toIsoStringSafe(lastDoc.data()?.created_at) || "") : 0;
    const nextCursor = hasMore && lastDoc && !Number.isNaN(lastCreatedMs) && lastCreatedMs > 0
      ? toCursorToken(lastCreatedMs, lastDoc.id)
      : null;

    return NextResponse.json({
      success: true,
      collection: colParam,
      scope: scope.mode,
      pageSize,
      hasMore,
      nextCursor,
      items,
    });
  } catch (error: any) {
    console.error("[admin/leads/page] error:", error);
    return NextResponse.json({ error: error?.message || "Failed to load page" }, { status: 500 });
  }
}
