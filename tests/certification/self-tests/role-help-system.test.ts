import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ALL_HELP_ROLES,
  PAGE_HELP_REGISTRY,
  getGuidesForRole,
  mapSessionRoleToHelpRole,
  resolvePageHelp,
} from "../../../lib/help/help-registry.ts";
import { loadTourDictionary } from "../../../lib/i18n/tour-translations.ts";
import type { LocaleCode } from "../../../lib/i18n/mapping.ts";

test("all 8 roles have dedicated guides with concise slides and button help entries", () => {
  assert.equal(ALL_HELP_ROLES.length, 8);
  for (const role of ALL_HELP_ROLES) {
    const guides = getGuidesForRole(role);
    assert.ok(guides.length >= 1, `Role "${role}" must have at least one help guide`);
    for (const guide of guides) {
      assert.ok(guide.slides.length >= 1 && guide.slides.length <= 4, `${guide.pageId} should keep 1-4 concise slides`);
      assert.ok(guide.actions.length >= 2, `${guide.pageId} should document key screen actions`);
      for (const slide of guide.slides) {
        assert.ok(slide.items.length >= 2 && slide.items.length <= 4, `${slide.id} should stay scannable (2-4 items)`);
        for (const item of slide.items) {
          assert.ok(item.title.trim().length > 0 && item.hint.trim().length > 0);
        }
      }
      for (const action of guide.actions) {
        assert.ok(action.label.trim().length > 0);
        assert.ok(action.whatItDoes.trim().length > 0);
        assert.ok(action.nextStep.trim().length > 0);
      }
    }
  }
});

test("resolvePageHelp maps routes accurately across every role portal", () => {
  assert.equal(resolvePageHelp("/wizard", "customer").pageId, "cctv-quotation-wizard");
  assert.equal(resolvePageHelp("/quote/lead-1", "customer").pageId, "quote-catalog");
  assert.equal(resolvePageHelp("/quote/lead-1/review/qt-1", "customer").pageId, "quote-review");
  assert.equal(resolvePageHelp("/track/ord-1", "customer").pageId, "track-booking");
  assert.equal(resolvePageHelp("/customer/dashboard", "customer").pageId, "customer-dashboard");
  assert.equal(resolvePageHelp("/partner/leads", "promoter").pageId, "partner-leads");
  assert.equal(resolvePageHelp("/partner/commissions", "promoter").pageId, "partner-commissions");
  assert.equal(resolvePageHelp("/salesperson/leads", "salesperson").pageId, "salesperson-leads");
  assert.equal(resolvePageHelp("/installer/jobs/j1", "installer").pageId, "installer-job");
  assert.equal(resolvePageHelp("/d/tok123", "logistics").pageId, "delivery-handover");
  assert.equal(resolvePageHelp("/admin/dispatch", "operations").pageId, "delivery-handover");
  assert.equal(resolvePageHelp("/admin/finance", "accountant").pageId, "admin-finance");
  assert.equal(resolvePageHelp("/admin/leads/abc/deal", "staff").pageId, "admin-deal");
  assert.equal(resolvePageHelp("/admin/vendor-import", "staff").pageId, "admin-vendor");
  assert.equal(resolvePageHelp("/admin/operations", "operations").pageId, "admin-operations");
  assert.equal(resolvePageHelp("/admin/settings", "staff").pageId, "admin-dashboard");
});

test("mapSessionRoleToHelpRole covers all platform role names cleanly", () => {
  assert.equal(mapSessionRoleToHelpRole("customer"), "customer");
  assert.equal(mapSessionRoleToHelpRole("partner"), "promoter");
  assert.equal(mapSessionRoleToHelpRole("sales_staff"), "salesperson");
  assert.equal(mapSessionRoleToHelpRole("sales_manager"), "salesperson");
  assert.equal(mapSessionRoleToHelpRole("installer"), "installer");
  assert.equal(mapSessionRoleToHelpRole("dispatch_coordinator"), "logistics");
  assert.equal(mapSessionRoleToHelpRole("external_ca"), "accountant");
  assert.equal(mapSessionRoleToHelpRole("accountant"), "accountant");
  assert.equal(mapSessionRoleToHelpRole("operations_manager"), "operations");
  assert.equal(mapSessionRoleToHelpRole("super_admin"), "staff");
});

test("QuickGuideModal and RoleHelpDrawer are mounted across all role portals", () => {
  const mounts = [
    ["components/wizard/WizardClientV2.tsx", "QuickGuideModal"],
    ["components/admin/AdminHeader.tsx", "RoleHelpDrawer"],
    ["components/admin/Sidebar.tsx", "RoleHelpDrawer"],
    ["app/(salesperson)/salesperson/layout.tsx", "RoleHelpDrawer"],
    ["components/salesperson/Sidebar.tsx", "RoleHelpDrawer"],
    ["components/installer/InstallerSidebar.tsx", "RoleHelpDrawer"],
    ["components/partner/PartnerSidebar.tsx", "RoleHelpDrawer"],
    ["app/operations/layout.tsx", "RoleHelpDrawer"],
    ["app/d/[token]/PublicDeliveryClient.tsx", "RoleHelpDrawer"],
    ["app/d/[token]/PublicDeliveryClient.tsx", "ActionHelpTooltip"],
    ["app/(admin)/admin/leads/[leadId]/deal/page.tsx", "ActionHelpTooltip"],
  ];

  for (const [relPath, symbol] of mounts) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
    assert.ok(content.includes(symbol), `${relPath} must mount ${symbol}`);
  }

  // Ensure InteractivePageTour uses pinned flex-col footer instead of whole-card overflow-y-auto
  const tourSrc = fs.readFileSync(
    path.join(process.cwd(), "components/tour/InteractivePageTour.tsx"),
    "utf8",
  );
  assert.ok(
    tourSrc.includes("flex flex-col overflow-hidden") && tourSrc.includes("flex-1 min-h-0 overflow-y-auto"),
    "InteractivePageTour must pin header and footer outside scroll area",
  );
  assert.ok(PAGE_HELP_REGISTRY.length >= 10, "Registry should cover all major screens across roles");
});

test("attached demo videos and poster thumbnails exist in public/videos", () => {
  const expected = [
    "customer-guide-demo.webm",
    "customer-guide-demo-poster.png",
    "partner-guide-demo.webm",
    "partner-guide-demo-poster.png",
    "installer-guide-demo.webm",
    "installer-guide-demo-poster.png",
  ];
  for (const file of expected) {
    const full = path.join(process.cwd(), "public", "videos", file);
    assert.ok(fs.existsSync(full), `Missing demo media asset: ${file}`);
    assert.ok(fs.statSync(full).size > 10_000, `Demo media asset looks empty: ${file}`);
  }
});

test("all 11 languages contain complete Quick Guide Story translations", async () => {
  const languages: LocaleCode[] = ["en", "hi", "mr", "gu", "ta", "te", "kn", "bn", "ml", "pa", "or"];
  const requiredKeys = [
    "qg_label",
    "qg_close",
    "qg_dont_show_next",
    "qg_turn_off_all",
    "qg_back",
    "qg_next",
    "qg_done",
    "qg_demo_customer",
    "qg_wiz_s1_badge",
    "qg_wiz_s1_title",
    "qg_wiz_s1_i1_t",
    "qg_wiz_s1_i2_t",
    "qg_wiz_s1_i3_t",
    "qg_wiz_s1_i4_t",
    "qg_wiz_s2_title",
    "qg_wiz_s3_title",
  ];

  for (const lang of languages) {
    const dict = await loadTourDictionary(lang);
    for (const key of requiredKeys) {
      assert.ok(
        dict[key] && dict[key].trim().length > 0,
        `Language "${lang}" must have non-empty Quick Guide key "${key}"`,
      );
    }
  }
});
