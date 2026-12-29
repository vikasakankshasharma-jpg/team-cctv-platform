/**
 * Future-Proof Multi-Role Geo-Scope Authorization & Query Partitioning (Zero Imports)
 *
 * Scales cleanly across ANY number of states, hubs, cities, PIN codes, and future custom
 * staff roles (e.g. `regional_hub_manager`, `state_head_mh`, `night_dispatch`, `external_ca`,
 * `special_staff`) without modifying route logic.
 */

export type GeoScopeMode = "all_india" | "states" | "hubs" | "pincodes" | "own";

export interface GeoScope {
  mode: GeoScopeMode;
  states: string[];   // 2-letter uppercase codes (e.g. ["RJ", "GJ"])
  hub_ids: string[];  // e.g. ["JPR-01", "JPR-02"]
  pincodes: string[]; // 6-digit PINs
  uid?: string | null;
}

export interface SessionLike {
  uid?: string | null;
  role?: string | null;
  permissions?: Record<string, any> | null;
}

const ALL_INDIA_ROLES = new Set([
  "super_admin",
  "admin",
  "internal_accountant",
  "external_ca",
  "finance_staff",
  "inventory_admin",
]);

function cleanUpperList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(
    new Set(val.map((v) => String(v || "").trim().toUpperCase()).filter(Boolean))
  );
}

function cleanStringList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(new Set(val.map((v) => String(v || "").trim()).filter(Boolean)));
}

/**
 * Resolves a session's authoritative Pan-India data visibility scope.
 * Defaults safely:
 *  - Global admin/finance/inventory roles => `all_india`
 *  - Explicit `permissions.geo_scope` => enforced strictly
 *  - Field/partner roles without `geo_scope` => `own` (least privilege)
 */
export function resolveGeoScope(session: SessionLike): GeoScope {
  const role = String(session.role || "").trim().toLowerCase();
  const rawScope = session.permissions?.geo_scope;

  if (rawScope && typeof rawScope === "object") {
    const mode = String(rawScope.mode || "").trim().toLowerCase() as GeoScopeMode;
    if (mode === "all_india" && ALL_INDIA_ROLES.has(role)) {
      return { mode: "all_india", states: [], hub_ids: [], pincodes: [], uid: session.uid || null };
    }
    if (mode === "states") {
      const states = cleanUpperList(rawScope.states);
      if (states.length > 0) return { mode: "states", states, hub_ids: [], pincodes: [], uid: session.uid || null };
    }
    if (mode === "hubs") {
      const hub_ids = cleanStringList(rawScope.hub_ids);
      if (hub_ids.length > 0) return { mode: "hubs", states: [], hub_ids, pincodes: [], uid: session.uid || null };
    }
    if (mode === "pincodes") {
      const pincodes = cleanStringList(rawScope.pincodes).map((p) => p.replace(/\D/g, "")).filter((p) => p.length === 6);
      if (pincodes.length > 0) return { mode: "pincodes", states: [], hub_ids: [], pincodes, uid: session.uid || null };
    }
  }

  if (ALL_INDIA_ROLES.has(role)) {
    return { mode: "all_india", states: [], hub_ids: [], pincodes: [], uid: session.uid || null };
  }

  return { mode: "own", states: [], hub_ids: [], pincodes: [], uid: session.uid || null };
}

/**
 * Checks whether a single record falls within a staff member's assigned GeoScope.
 */
export function isEntityInGeoScope(
  scope: GeoScope,
  entity: {
    geo_state?: string | null;
    state_abbr?: string | null;
    hub_id?: string | null;
    pincode?: string | null;
    owner_uid?: string | null;
    assigned_to?: string | null;
  }
): boolean {
  if (scope.mode === "all_india") return true;
  if (scope.mode === "states") {
    const st = String(entity.geo_state || entity.state_abbr || "").trim().toUpperCase();
    return Boolean(st) && scope.states.includes(st);
  }
  if (scope.mode === "hubs") {
    const hub = String(entity.hub_id || "").trim();
    return Boolean(hub) && scope.hub_ids.includes(hub);
  }
  if (scope.mode === "pincodes") {
    const pin = String(entity.pincode || "").replace(/\D/g, "");
    return pin.length === 6 && scope.pincodes.includes(pin);
  }
  if (scope.mode === "own" && scope.uid) {
    return entity.owner_uid === scope.uid || entity.assigned_to === scope.uid;
  }
  return false;
}

/**
 * Checks whether a requested state filter is permitted for this GeoScope.
 * Prevents a regional manager assigned to RJ from querying MH data via URL query params.
 */
export function canAccessState(scope: GeoScope, stateCode: string): boolean {
  if (scope.mode === "all_india") return true;
  if (scope.mode === "states") return scope.states.includes(stateCode.trim().toUpperCase());
  return false;
}
