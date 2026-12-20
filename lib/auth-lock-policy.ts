/**
 * @file lib/auth-lock-policy.ts
 * @description Role-based inactivity screen lock policies and human-readable idle duration formatting.
 */

export interface RoleLockPolicy {
  enabled: boolean;
  idleMinutes: number;
  requireVerification: boolean;
  allowWallboardExemption: boolean;
  policyLabel: string;
}

const DISABLED_ROLES = new Set(["customer", "installer", "delivery", "partner"]);

/**
 * Returns the inactivity lock policy tailored to a user's RBAC role and client mode (browser vs installed PWA).
 */
export function getLockPolicyForRole(
  role?: string | null,
  isStandalone: boolean = false
): RoleLockPolicy {
  const r = String(role || "admin").toLowerCase().trim();

  if (DISABLED_ROLES.has(r)) {
    return {
      enabled: false,
      idleMinutes: 0,
      requireVerification: false,
      allowWallboardExemption: false,
      policyLabel: "Field / Customer Exempt",
    };
  }

  // External Chartered Accountant / Auditor: strict 15-min lock across all modes
  if (r === "external_ca") {
    return {
      enabled: true,
      idleMinutes: 15,
      requireVerification: true,
      allowWallboardExemption: false,
      policyLabel: "Strict Audit Policy (15m)",
    };
  }

  // Internal Accountant: high financial sensitivity
  if (r === "internal_accountant") {
    return {
      enabled: true,
      idleMinutes: isStandalone ? 120 : 15,
      requireVerification: true,
      allowWallboardExemption: false,
      policyLabel: isStandalone ? "Finance Desktop (2h)" : "Finance Web (15m)",
    };
  }

  // Super Admin / Admin: full authority over pricing, refunds & staff
  if (r === "super_admin" || r === "admin") {
    return {
      enabled: true,
      idleMinutes: isStandalone ? 240 : 20,
      requireVerification: true,
      allowWallboardExemption: true,
      policyLabel: isStandalone ? "Admin Desktop (4h)" : "Admin Web (20m)",
    };
  }

  // Dispatch Coordinator / Inventory Admin: passive monitoring desks need longer timeouts
  if (r === "dispatch_coordinator" || r === "inventory_admin") {
    return {
      enabled: true,
      idleMinutes: isStandalone ? 720 : 60,
      requireVerification: true,
      allowWallboardExemption: true,
      policyLabel: isStandalone ? "Operations Desktop (12h)" : "Operations Web (60m)",
    };
  }

  // Sales Manager / Sales Staff / Default Internal Staff
  return {
    enabled: true,
    idleMinutes: isStandalone ? 480 : 30,
    requireVerification: true,
    allowWallboardExemption: false,
    policyLabel: isStandalone ? "Sales Desktop (8h)" : "Sales Web (30m)",
  };
}

/**
 * Formats an idle duration in minutes into a clean, human-readable string
 * (e.g. "2 days 20 hrs" instead of "4121 minutes").
 */
export function formatIdleDuration(totalMinutes: number, locale: string = "en"): string {
  const mins = Math.max(1, Math.floor(totalMinutes));
  const isHindi = locale.startsWith("hi");

  if (mins < 60) {
    return isHindi ? `${mins} मिनट` : `${mins} min${mins === 1 ? "" : "s"}`;
  }

  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;

  if (hours < 24) {
    if (remMins === 0) {
      return isHindi ? `${hours} घंटे` : `${hours} hr${hours === 1 ? "" : "s"}`;
    }
    return isHindi
      ? `${hours} घंटे ${remMins} मिनट`
      : `${hours} hr${hours === 1 ? "" : "s"} ${remMins} min${remMins === 1 ? "" : "s"}`;
  }

  const days = Math.floor(hours / 24);
  const remHours = hours % 24;

  if (remHours === 0) {
    return isHindi ? `${days} दिन` : `${days} day${days === 1 ? "" : "s"}`;
  }
  return isHindi
    ? `${days} दिन ${remHours} घंटे`
    : `${days} day${days === 1 ? "" : "s"} ${remHours} hr${remHours === 1 ? "" : "s"}`;
}

/**
 * Resolves the canonical home dashboard path for any authenticated role.
 */
export function getDashboardPathForRole(role?: string | null): string {
  const r = String(role || "").toLowerCase().trim();
  if (!r || r === "customer") return "/customer/dashboard";
  if (r === "partner") return "/partner/dashboard";
  if (r === "installer") return "/installer/dashboard";
  if (r === "sales_staff") return "/salesperson/dashboard";
  if (r === "sales_manager") return "/admin/leads";
  if (r === "dispatch_coordinator") return "/admin/dispatch";
  if (r === "inventory_admin") return "/admin/inventory";
  if (r === "internal_accountant") return "/admin/finance";
  if (r === "external_ca") return "/admin/finance?tab=exports";
  return "/admin";
}

/**
 * Detects installed PWA / standalone app display modes across Android WebAPK,
 * Chrome/Edge minimal-ui shortcuts, Desktop apps, and iOS Home Screen apps.
 */
export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

const LAST_TRACKING_KEY = "team_last_tracking_v1";
const TRACKING_TTL_MS = 1000 * 60 * 60 * 24 * 60; // 60 days

/**
 * Persists an opaque booking/quote reference (zero PII) so returning customers
 * or installed tracking apps reopen straight to their active installation tracker.
 */
export function saveLastCustomerTrackingId(trackingId?: string | null): void {
  if (typeof window === "undefined" || !trackingId) return;
  const clean = String(trackingId).trim();
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(clean)) return;
  try {
    localStorage.setItem(
      LAST_TRACKING_KEY,
      JSON.stringify({ id: clean, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastCustomerTrackingPath(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_TRACKING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: string; savedAt?: number };
    const clean = typeof parsed?.id === "string" ? parsed.id.trim() : "";
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(clean)) return null;
    if (typeof parsed.savedAt === "number" && Date.now() - parsed.savedAt > TRACKING_TTL_MS) {
      localStorage.removeItem(LAST_TRACKING_KEY);
      return null;
    }
    return `/track/${encodeURIComponent(clean)}`;
  } catch {
    return null;
  }
}
