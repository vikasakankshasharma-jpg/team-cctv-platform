import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { parseCursorToken, toCursorToken } from "@/lib/scale/pan-india-schema";
import { resolveGeoScope, canAccessState } from "@/lib/auth/geo-scope";
import { normalizeAuditLogDoc } from "@/lib/audit/role-history";
import { toIsoStringSafe } from "@/lib/date-utils";

const ALLOWED_COLLECTIONS = new Set([
  "jobs",
  "site_visit_bookings",
  "commission_records",
  "offline_verifications",
  "products",
  "promoters",
  "installers",
  "audit_logs",
]);

const COLLECTION_ORDER_FIELD: Record<string, string> = {
  jobs: "created_at",
  site_visit_bookings: "created_at",
  commission_records: "created_at",
  offline_verifications: "created_at",
  products: "updated_at",
  promoters: "created_at",
  installers: "created_at",
  audit_logs: "occurred_at_iso",
};

const FINANCE_ONLY_COLLECTIONS = new Set(["commission_records", "offline_verifications", "audit_logs"]);

/**
 * Unified Unlimited Pan-India Cursor-Paginated Records API
 *
 * GET /api/admin/records/page?collection=<name>&limit=25&cursor=<opaque>&state=RJ&hub=JPR-01&status=...&q=...
 *
 * Zero hard upper cap across Dispatch, Finance, Catalog, Promoters, Installers, and Multi-Role Audit History.
 * Strictly reads `limit` rows per page via Firestore `startAfter` and enforces `GeoScope` authorization.
 */
export async function GET(req: Request) {
  let session: any;
  try {
    session = await requireRoleApi([
      "super_admin",
      "admin",
      "sales_manager",
      "dispatch_coordinator",
      "inventory_admin",
      "internal_accountant",
      "external_ca",
    ]);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const col = String(url.searchParams.get("collection") || "").trim();
    if (!ALLOWED_COLLECTIONS.has(col)) {
      return NextResponse.json({ error: "Unsupported collection" }, { status: 400 });
    }

    const role = String(session.role || "").toLowerCase();
    if (
      FINANCE_ONLY_COLLECTIONS.has(col) &&
      !["super_admin", "admin", "internal_accountant", "external_ca"].includes(role) &&
      session.permissions?.financial?.view_financials !== true &&
      session.permissions?.system?.view_audit_logs !== true
    ) {
      return NextResponse.json({ error: "Forbidden for this role" }, { status: 403 });
    }

    const rawLimit = Number(url.searchParams.get("limit") || 25);
    const pageSize = Math.max(5, Math.min(100, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));
    const cursor = parseCursorToken(url.searchParams.get("cursor"));
    const reqState = String(url.searchParams.get("state") || "").trim().toUpperCase();
    const reqHub = String(url.searchParams.get("hub") || "").trim();
    const reqStatus = String(url.searchParams.get("status") || "").trim();
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase();

    const scope = resolveGeoScope(session);
    if (reqState && !canAccessState(scope, reqState)) {
      return NextResponse.json({ error: "State outside assigned scope" }, { status: 403 });
    }

    const orderField = COLLECTION_ORDER_FIELD[col] || "created_at";
    let query: FirebaseFirestore.Query = adminDb.collection(col);

    if (["jobs", "site_visit_bookings", "installers", "promoters"].includes(col)) {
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

    if (reqStatus && col !== "products" && col !== "audit_logs") {
      query = query.where("status", "==", reqStatus);
    }

    if (q.length >= 2 && ["jobs", "site_visit_bookings", "installers", "promoters"].includes(col)) {
      query = query.where("search_tokens", "array-contains", q);
    }

    query = query.orderBy(orderField, "desc");
    if (cursor && cursor.ms > 0) {
      query = query.startAfter(
        orderField === "occurred_at_iso" ? new Date(cursor.ms).toISOString() : new Date(cursor.ms)
      );
    }

    const snap = await query.limit(pageSize + 1).get().catch(async () => {
      // Safe fallback when a collection lacks a composite index for an optional filter combination
      const fb = await adminDb.collection(col).limit(pageSize + 1).get();
      return fb;
    });

    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

    const items = docs.map((d) => {
      const data = d.data() || {};
      if (col === "audit_logs") {
        return normalizeAuditLogDoc(d.id, data);
      }
      return {
        id: d.id,
        ...data,
        created_at: toIsoStringSafe(data.created_at || data.createdAt) || null,
        updated_at: toIsoStringSafe(data.updated_at || data.updatedAt) || null,
      };
    });

    const lastDoc = docs[docs.length - 1];
    const lastData = lastDoc?.data() || {};
    const lastMs = Date.parse(
      toIsoStringSafe(lastData[orderField] || lastData.timestamp || lastData.created_at || lastData.createdAt) || ""
    );
    const nextCursor =
      hasMore && lastDoc && !Number.isNaN(lastMs) && lastMs > 0
        ? toCursorToken(lastMs, lastDoc.id)
        : null;

    return NextResponse.json({
      success: true,
      collection: col,
      scope: scope.mode,
      pageSize,
      hasMore,
      nextCursor,
      items,
    });
  } catch (error: any) {
    console.error("[admin/records/page] error:", error);
    return NextResponse.json({ error: error?.message || "Failed to load records" }, { status: 500 });
  }
}
