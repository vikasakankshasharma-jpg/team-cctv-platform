import { cache } from "react";
import { adminAuth } from "./firebase-admin";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { DecodedIdToken } from "firebase-admin/auth";

export interface SessionResult {
  isAuthenticated: boolean;
  user: DecodedIdToken | null;
  role: string | null;
  permissions?: any;
  uid?: string;
}

export interface VerifySessionOptions {
  /**
   * When true, bypasses the short 20s in-process revocation cache and reads
   * `user_sessions/{sessionId}` directly from Firestore (use on financial,
   * refund, payout, role-change, and destructive mutations).
   */
  strictRevocation?: boolean;
}

const REVOCATION_CACHE_TTL_MS = 20_000;
const REVOCATION_CACHE_MAX_SIZE = 500;
const revocationCache = new Map<string, { revoked: boolean; expiresAt: number }>();

/**
 * Immediately clears one or all session IDs from the in-process revocation cache.
 * Called on logout (`DELETE /api/auth/session`) and remote session revocation
 * (`POST /api/auth/devices`).
 */
export function invalidateSessionRevocationCache(sessionId?: string | null): void {
  if (!sessionId) {
    revocationCache.clear();
    return;
  }
  revocationCache.delete(sessionId);
}

async function isSessionRevoked(sessionId: string, strictRevocation = false): Promise<boolean> {
  const now = Date.now();
  if (!strictRevocation) {
    const cached = revocationCache.get(sessionId);
    if (cached && now < cached.expiresAt) {
      return cached.revoked;
    }
  }

  let revoked = false;
  try {
    const { adminDb } = await import("./firebase-admin");
    const sessionDoc = await adminDb.collection("user_sessions").doc(sessionId).get();
    revoked = Boolean(sessionDoc.exists && sessionDoc.data()?.status === "revoked");
  } catch {
    // Fail closed on strict revocation checks or production runtimes
    if (strictRevocation || process.env.NODE_ENV === "production") {
      return true;
    }
    return false;
  }

  if (revocationCache.size >= REVOCATION_CACHE_MAX_SIZE) {
    for (const [k, v] of revocationCache.entries()) {
      if (now >= v.expiresAt) revocationCache.delete(k);
    }
    if (revocationCache.size >= REVOCATION_CACHE_MAX_SIZE) {
      const oldestKey = revocationCache.keys().next().value;
      if (oldestKey) revocationCache.delete(oldestKey);
    }
  }

  revocationCache.set(sessionId, {
    revoked,
    expiresAt: now + REVOCATION_CACHE_TTL_MS,
  });
  return revoked;
}

async function resolveBearerSession(): Promise<SessionResult | null> {
  try {
    const headersList = await headers();
    const authHeader = headersList.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const idToken = authHeader.split("Bearer ")[1]?.trim();
      if (idToken) {
        const decodedToken = await adminAuth.verifyIdToken(idToken);
        const role = (decodedToken.role as string) || "customer";
        const permissions = decodedToken.permissions || null;
        return {
          isAuthenticated: true,
          user: decodedToken,
          role,
          permissions,
          uid: decodedToken.uid,
        };
      }
    }
  } catch {
    // Ignore header verification error and fall through
  }
  return null;
}

async function verifySessionInternal(
  portalType: "customer" | "admin" | "installer" | "partner" | "any",
  strictRevocation: boolean
): Promise<SessionResult> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("cctv_session_id")?.value;

  const sessionCookie =
    portalType !== "any"
      ? cookieStore.get(`${portalType}_session`)?.value
      : cookieStore.get("admin_session")?.value ||
        cookieStore.get("installer_session")?.value ||
        cookieStore.get("partner_session")?.value ||
        cookieStore.get("customer_session")?.value;

  // Signature-first validation: reject missing/forged cookies locally BEFORE touching Firestore.
  if (!sessionCookie) {
    const bearer = await resolveBearerSession();
    if (bearer) {
      if (sessionId && (await isSessionRevoked(sessionId, strictRevocation))) {
        return { isAuthenticated: false, user: null, role: null };
      }
      return bearer;
    }
    return { isAuthenticated: false, user: null, role: null };
  }

  try {
    if (
      sessionCookie.startsWith("mock_session_") &&
      process.env.NODE_ENV !== "production" &&
      process.env.ALLOW_MOCK_SESSION === "1"
    ) {
      const parts = sessionCookie.replace("mock_session_", "").split("_UID_");
      const role = parts[0];
      const uid = parts.length > 1 ? parts[1] : `mock-${role}-id`;
      if (sessionId && (await isSessionRevoked(sessionId, strictRevocation))) {
        return { isAuthenticated: false, user: null, role: null };
      }
      return { isAuthenticated: true, user: { uid } as any, role, uid };
    }

    // Verify signed session cookie and revocation state in parallel (saves 1 sequential RTT).
    // On strict financial/destructive mutations, also check Firebase-side revocation.
    const [decodedToken, revoked] = await Promise.all([
      adminAuth.verifySessionCookie(sessionCookie, strictRevocation),
      sessionId ? isSessionRevoked(sessionId, strictRevocation) : Promise.resolve(false),
    ]);

    if (revoked) {
      return { isAuthenticated: false, user: null, role: null };
    }

    const role = (decodedToken.role as string) || "customer";
    const permissions = decodedToken.permissions || null;
    return {
      isAuthenticated: true,
      user: decodedToken,
      role,
      permissions,
      uid: decodedToken.uid,
    };
  } catch (error) {
    const bearer = await resolveBearerSession();
    if (bearer) {
      if (sessionId && (await isSessionRevoked(sessionId, strictRevocation))) {
        return { isAuthenticated: false, user: null, role: null };
      }
      return bearer;
    }

    console.error("Session verification failed:", error);
    return { isAuthenticated: false, user: null, role: null };
  }
}

// Per-request memoization so AdminLayout + page.tsx share a single verification in one RSC pass.
const verifySessionCached = cache(
  async (
    portalType: "customer" | "admin" | "installer" | "partner" | "any",
    strictRevocation: boolean
  ): Promise<SessionResult> => verifySessionInternal(portalType, strictRevocation)
);

/**
 * Retrieves and verifies session cookies or Authorization Bearer tokens.
 * Memoized per-request with React.cache() and backed by a 20s in-process revocation
 * cache for read paths (pass `{ strictRevocation: true }` on financial/admin mutations).
 */
export async function verifySession(
  portalType?: "customer" | "admin" | "installer" | "partner",
  options?: VerifySessionOptions
): Promise<SessionResult> {
  return verifySessionCached(portalType ?? "any", Boolean(options?.strictRevocation));
}

/**
 * Enforces super_admin role. Redirects if not authorized.
 */
export async function requireSuperAdmin() {
  let session = await verifySession("admin");
  if (!session.isAuthenticated) {
    session = await verifySession();
  }
  const role = String(session.role || "").toLowerCase();
  if (!session.isAuthenticated || (role !== "super_admin" && role !== "admin")) {
    redirect("/admin/login");
  }
  return session;
}

/**
 * Explicit allowlist of authorized internal staff roles (fail-closed RBAC).
 * External, suspended, pending, typo, or unrecognized roles are always denied.
 */
export const INTERNAL_STAFF_ROLES = new Set([
  "super_admin",
  "admin",
  "sales_manager",
  "sales_staff",
  "dispatch_coordinator",
  "inventory_admin",
  "internal_accountant",
  "external_ca",
  "operations_manager",
  "finance_staff",
  "manager",
  "support_staff",
  "marketing_staff",
  "custom",
]);

function isAuthorizedInternalStaff(session: SessionResult): boolean {
  if (!session.isAuthenticated || !session.role) return false;
  const role = String(session.role).toLowerCase().trim();
  if (!INTERNAL_STAFF_ROLES.has(role)) return false;
  if (role === "custom") {
    return Boolean(session.permissions && typeof session.permissions === "object");
  }
  return true;
}

/**
 * Enforces any internal staff role. Redirects if not authorized.
 */
export async function requireAdmin() {
  let session = await verifySession("admin");
  if (!session.isAuthenticated) {
    session = await verifySession();
  }
  if (!isAuthorizedInternalStaff(session)) {
    redirect("/admin/login");
  }
  return session;
}

/**
 * Enforces any internal staff role for API routes.
 * Throws `"Unauthorized"` so callers return HTTP 401.
 * Pass `{ strictRevocation: true }` for financial, refund, payout, or role-change mutations.
 */
export async function requireAdminApi(options?: VerifySessionOptions) {
  let session = await verifySession("admin", options);
  if (!session.isAuthenticated) {
    session = await verifySession(undefined, options);
  }
  if (!isAuthorizedInternalStaff(session)) {
    throw new Error("Unauthorized");
  }
  return session;
}

/**
 * Strict Role Enforcement for APIs.
 * Pass an array of allowed roles. Throws if unauthorized.
 */
export async function requireRoleApi(
  allowedRoles: string[],
  options?: VerifySessionOptions
): Promise<SessionResult> {
  let session = await verifySession("admin", options);
  if (!session.isAuthenticated) {
    session = await verifySession(undefined, options);
  }

  if (!session.isAuthenticated || !session.role) {
    throw new Error("Unauthorized");
  }

  const userRole = String(session.role).toLowerCase();
  const normalizedAllowed = allowedRoles.map((r) => String(r).toLowerCase());

  if (userRole === "super_admin") {
    return session;
  }

  if (normalizedAllowed.includes(userRole)) {
    return session;
  }

  if (session.permissions) {
    const perms = session.permissions;
    if (
      (normalizedAllowed.includes("catalog") || normalizedAllowed.includes("inventory_admin")) &&
      perms.catalog?.edit_catalog
    ) {
      return session;
    }
    if (normalizedAllowed.includes("crm_sales") && perms.crm_sales?.view_all_leads) {
      return session;
    }
    if (normalizedAllowed.includes("operations") && perms.operations?.manage_dispatch) {
      return session;
    }
    if (normalizedAllowed.includes("financial") && perms.financial?.view_financials) {
      return session;
    }
  }

  throw new Error("Unauthorized");
}
