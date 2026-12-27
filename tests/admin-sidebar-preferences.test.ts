import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ADMIN_SIDEBAR_PINS,
  getDefaultAdminSidebarPins,
  getFilteredAdminNavGroups,
  sanitizeAdminSidebarPins,
} from "../lib/admin/admin-nav-config";

describe("Admin sidebar pin defaults & sanitization", () => {
  it("seeds RBAC-safe role-specific defaults", () => {
    const dispatchItems = getFilteredAdminNavGroups("dispatch_coordinator").flatMap((g) => g.items);
    const dispatchPins = getDefaultAdminSidebarPins("dispatch_coordinator", dispatchItems);
    assert.deepEqual(dispatchPins, ["overview", "dispatch", "team"]);

    const caItems = getFilteredAdminNavGroups("external_ca").flatMap((g) => g.items);
    const caPins = getDefaultAdminSidebarPins("external_ca", caItems);
    assert.deepEqual(caPins, ["overview", "finance", "analytics"]);

    const invItems = getFilteredAdminNavGroups("inventory_admin").flatMap((g) => g.items);
    const invPins = getDefaultAdminSidebarPins("inventory_admin", invItems);
    assert.deepEqual(invPins, ["overview", "products", "inventory"]);
  });

  it("caps pins at MAX_ADMIN_SIDEBAR_PINS, deduplicates, and strips unauthorized IDs", () => {
    const allowed = new Set(["overview", "leads", "whatsapp", "dispatch", "support", "finance"]);
    const result = sanitizeAdminSidebarPins(
      ["leads", "leads", "unauthorized_x", "overview", "whatsapp", "dispatch", "support", "finance"],
      allowed
    );
    assert.equal(result.length, MAX_ADMIN_SIDEBAR_PINS);
    assert.deepEqual(result, ["leads", "overview", "whatsapp", "dispatch", "support"]);
  });

  it("preserves explicit empty pin arrays and rejects non-arrays", () => {
    const allowed = new Set(["overview", "leads"]);
    assert.deepEqual(sanitizeAdminSidebarPins([], allowed), []);
    assert.deepEqual(sanitizeAdminSidebarPins(null, allowed), []);
    assert.deepEqual(sanitizeAdminSidebarPins("overview", allowed), []);
  });
});
