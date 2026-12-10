import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setAppBadge, clearAppBadge } from "../../../lib/pwa-badging.ts";
import { parseUserAgent } from "../../../lib/device-utils.ts";
import { getLockPolicyForRole, formatIdleDuration, getDashboardPathForRole } from "../../../lib/auth-lock-policy.ts";
import { soundAlerts } from "../../../lib/sound-alerts.ts";
import { offlineStorage } from "../../../lib/offline-storage.ts";

describe("PWA Multi-Device & Role Architecture Verification", () => {
  const rootDir = process.cwd();
  const publicDir = path.resolve(rootDir, "public");
  const appDir = path.resolve(rootDir, "app");

  const MANIFEST_FILES = [
    { file: "manifest.json", startUrl: "/", role: "general" },
    { file: "manifest-admin.json", startUrl: "/admin", role: "admin" },
    { file: "manifest-installer.json", startUrl: "/installer/dashboard", role: "installer" },
    { file: "manifest-partner.json", startUrl: "/partner/dashboard", role: "partner" },
    { file: "manifest-salesperson.json", startUrl: "/salesperson/dashboard", role: "salesperson" },
    { file: "manifest-delivery.json", startUrl: "/delivery", role: "delivery" },
  ];

  test("all 6 PWA manifests exist, parse cleanly as JSON, and satisfy PWA install standards", () => {
    for (const m of MANIFEST_FILES) {
      const fullPath = path.join(publicDir, m.file);
      assert.ok(fs.existsSync(fullPath), `Manifest file ${m.file} must exist in public/`);

      const raw = fs.readFileSync(fullPath, "utf-8");
      const json = JSON.parse(raw);

      assert.ok(json.name, `${m.file} must have a valid 'name'`);
      assert.ok(json.short_name, `${m.file} must have a valid 'short_name'`);
      assert.equal(json.start_url, m.startUrl, `${m.file} start_url must match expected role route`);
      assert.equal(json.display, "standalone", `${m.file} display must be 'standalone' for full-screen PWA`);
      assert.ok(json.theme_color, `${m.file} must define a theme_color`);
      assert.ok(json.background_color, `${m.file} must define a background_color`);
      assert.ok(Array.isArray(json.icons) && json.icons.length >= 2, `${m.file} must contain at least 2 icons (192 and 512)`);

      const has192 = json.icons.some((i: any) => i.sizes === "192x192");
      const has512 = json.icons.some((i: any) => i.sizes === "512x512");
      assert.ok(has192, `${m.file} must have 192x192 icon`);
      assert.ok(has512, `${m.file} must have 512x512 icon`);
    }
  });

  test("Service Worker (sw.js) caches all manifests, handles push events, and controls badges", () => {
    const swPath = path.join(publicDir, "sw.js");
    assert.ok(fs.existsSync(swPath), "sw.js must exist in public/");

    const swContent = fs.readFileSync(swPath, "utf-8");

    // Cache list verification
    for (const m of MANIFEST_FILES) {
      assert.ok(swContent.includes(`/${m.file}`), `sw.js must cache /${m.file}`);
    }

    // Web push listeners
    assert.ok(swContent.includes("self.addEventListener('push'"), "sw.js must listen for 'push' events");
    assert.ok(swContent.includes("self.addEventListener('notificationclick'"), "sw.js must listen for 'notificationclick' events");
    assert.ok(swContent.includes("showNotification"), "sw.js must display notifications");

    // Multi-device badging (Windows taskbar, Mac dock, iOS home icon)
    assert.ok(swContent.includes("setAppBadge"), "sw.js must update app badge on push");
    assert.ok(swContent.includes("clearAppBadge"), "sw.js must clear app badge on notification click");
  });

  test("Role layouts link to their authentic manifests", () => {
    const layoutChecks = [
      { file: path.join(appDir, "(admin)/admin/layout.tsx"), manifest: "/manifest-admin.json" },
      { file: path.join(appDir, "(salesperson)/salesperson/layout.tsx"), manifest: "/manifest-salesperson.json" },
      { file: path.join(appDir, "(installer)/layout.tsx"), manifest: "/manifest-installer.json" },
      { file: path.join(appDir, "(partner)/layout.tsx"), manifest: "/manifest-partner.json" },
      { file: path.join(appDir, "delivery/layout.tsx"), manifest: "/manifest-delivery.json" },
    ];

    for (const check of layoutChecks) {
      assert.ok(fs.existsSync(check.file), `Layout file ${check.file} must exist`);
      const content = fs.readFileSync(check.file, "utf-8");
      assert.ok(
        content.includes(`manifest: "${check.manifest}"`) || content.includes(`manifest: '${check.manifest}'`),
        `${check.file} must link to ${check.manifest}`
      );
    }
  });

  test("App Badging API handles SSR and non-browser environments safely without throwing", async () => {
    // In Node.js environment, window/navigator are undefined
    const resSet = await setAppBadge(5);
    assert.equal(resSet, false, "Should return false safely when navigator.setAppBadge is not present");

    const resClear = await clearAppBadge();
    assert.equal(resClear, false, "Should return false safely when navigator.clearAppBadge is not present");
  });

  test("PWA Notification and Briefing API endpoints exist and export valid route handlers", () => {
    const subscribeRoute = path.join(appDir, "api/notifications/push/subscribe/route.ts");
    const sendRoute = path.join(appDir, "api/notifications/push/send/route.ts");
    const triggerRoute = path.join(appDir, "api/daily-briefing/trigger/route.ts");

    assert.ok(fs.existsSync(subscribeRoute), "Push subscribe API route must exist");
    assert.ok(fs.existsSync(sendRoute), "Push send API route must exist");
    assert.ok(fs.existsSync(triggerRoute), "Daily briefing trigger API route must exist");

    const subContent = fs.readFileSync(subscribeRoute, "utf-8");
    const sendContent = fs.readFileSync(sendRoute, "utf-8");
    const trigContent = fs.readFileSync(triggerRoute, "utf-8");

    assert.ok(subContent.includes("export async function POST"), "Subscribe route must export POST handler");
    assert.ok(sendContent.includes("export async function POST"), "Send route must export POST handler");
    assert.ok(trigContent.includes("export async function GET"), "Trigger route must export GET handler");
  });

  test("Web Audio alert chimes synthesizer functions safely in SSR / Node.js without errors", () => {
    assert.doesNotThrow(() => {
      soundAlerts.playLeadAlert();
      soundAlerts.playPaymentSuccess();
      soundAlerts.playJobDispatch();
      soundAlerts.playChecklistChime();
    }, "Audio synthesizer methods must never throw in non-browser environment");

    const initialMute = soundAlerts.getMuteState();
    const toggled = soundAlerts.toggleMute();
    assert.equal(toggled, !initialMute, "Toggle mute must invert the state");
    soundAlerts.toggleMute(); // reset
  });

  test("Offline storage queue manages pending actions safely", () => {
    assert.doesNotThrow(() => {
      const q = offlineStorage.getQueue();
      assert.ok(Array.isArray(q), "Queue must return an array");

      const item = offlineStorage.enqueueAction({
        type: "JOB_CHECKLIST",
        jobId: "test_job_123",
        payload: { checked: true },
      });

      assert.ok(item.id.startsWith("queue_"), "Enqueued item must have unique ID");
      assert.equal(item.jobId, "test_job_123");
      offlineStorage.clearQueue();
    });
  });

  test("vercel.json configures automated Daily Briefing crons for 08:30 AM and 07:30 PM IST", () => {
    const vercelConfigPath = path.join(rootDir, "vercel.json");
    assert.ok(fs.existsSync(vercelConfigPath), "vercel.json must exist");

    const vercelConfig = JSON.parse(fs.readFileSync(vercelConfigPath, "utf-8"));
    assert.ok(Array.isArray(vercelConfig.crons), "vercel.json must contain crons array");

    const morningCron = vercelConfig.crons.find(
      (c: any) => c.path === "/api/cron/daily-briefing" && c.schedule === "0 3 * * *"
    );
    const eveningCron = vercelConfig.crons.find(
      (c: any) => c.path === "/api/cron/daily-briefing" && c.schedule === "0 14 * * *"
    );

    assert.ok(morningCron, "Must configure morning briefing cron at 0 3 * * * (08:30 AM IST)");
    assert.ok(eveningCron, "Must configure evening briefing cron at 0 14 * * * (07:30 PM IST)");
  });

  test("parseUserAgent derives authentic device names, OS, and browser categories for session ledger", () => {
    // Windows 11 Desktop Browser
    const winUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    const winParsed = parseUserAgent(winUa, false);
    assert.equal(winParsed.deviceType, "desktop");
    assert.equal(winParsed.os, "Windows 10/11");
    assert.ok(winParsed.browser.startsWith("Chrome"));
    assert.equal(winParsed.deviceName, "Windows PC");

    // Windows Desktop PWA (Installed App)
    const winPwa = parseUserAgent(winUa, true);
    assert.equal(winPwa.deviceName, "Windows PC (Installed App)");

    // iPhone Mobile Safari
    const iphoneUa = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
    const iphoneParsed = parseUserAgent(iphoneUa, false);
    assert.equal(iphoneParsed.deviceType, "mobile");
    assert.equal(iphoneParsed.os, "iOS 17.4");
    assert.ok(iphoneParsed.browser.startsWith("Safari"));
    assert.equal(iphoneParsed.deviceName, "Apple iPhone");

    // Android Mobile Chrome
    const androidUa = "Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.40 Mobile Safari/537.36";
    const androidParsed = parseUserAgent(androidUa, false);
    assert.equal(androidParsed.deviceType, "mobile");
    assert.equal(androidParsed.os, "Android 14");
    assert.ok(androidParsed.browser.startsWith("Chrome"));
    assert.equal(androidParsed.deviceName, "Android 14 Smartphone");

    // iPad Tablet
    const ipadUa = "Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1";
    const ipadParsed = parseUserAgent(ipadUa, false);
    assert.equal(ipadParsed.deviceType, "tablet");
    assert.equal(ipadParsed.os, "iPadOS 17.2");
    assert.equal(ipadParsed.deviceName, "Apple iPad");
  });

  test("InactivityGuard, ActiveSessionsCard, and Device Session API routes exist and are wired", () => {
    const inactivityGuardPath = path.join(rootDir, "components/auth/InactivityGuard.tsx");
    const activeSessionsCardPath = path.join(rootDir, "components/admin/ActiveSessionsCard.tsx");
    const devicesRoutePath = path.join(rootDir, "app/api/auth/devices/route.ts");
    const sessionRoutePath = path.join(rootDir, "app/api/auth/session/route.ts");

    assert.ok(fs.existsSync(inactivityGuardPath), "InactivityGuard component must exist");
    assert.ok(fs.existsSync(activeSessionsCardPath), "ActiveSessionsCard component must exist");
    assert.ok(fs.existsSync(devicesRoutePath), "Devices API route must exist");
    assert.ok(fs.existsSync(sessionRoutePath), "Session API route must exist");

    const devContent = fs.readFileSync(devicesRoutePath, "utf-8");
    assert.ok(devContent.includes("export async function GET"), "Devices route must export GET handler");
    assert.ok(devContent.includes("export async function POST"), "Devices route must export POST handler");

    const sessContent = fs.readFileSync(sessionRoutePath, "utf-8");
    assert.ok(sessContent.includes("isHeartbeat"), "Session route must support silent background heartbeat");
    assert.ok(sessContent.includes("cctv_session_id"), "Session route must set cctv_session_id cookie");
    assert.ok(sessContent.includes("user_sessions"), "Session route must record active device in Firestore ledger");
  });

  test("Role-based Inactivity Lock Policy enforces strict verification for admin/finance and exempts field/customer roles", () => {
    const adminWeb = getLockPolicyForRole("super_admin", false);
    assert.equal(adminWeb.enabled, true);
    assert.equal(adminWeb.idleMinutes, 20);
    assert.equal(adminWeb.requireVerification, true);

    const adminPwa = getLockPolicyForRole("super_admin", true);
    assert.equal(adminPwa.enabled, true);
    assert.equal(adminPwa.idleMinutes, 240);

    const caStrict = getLockPolicyForRole("external_ca", true);
    assert.equal(caStrict.enabled, true);
    assert.equal(caStrict.idleMinutes, 15);

    const installer = getLockPolicyForRole("installer", false);
    assert.equal(installer.enabled, false);

    const customer = getLockPolicyForRole("customer", false);
    assert.equal(customer.enabled, false);

    // Human-readable idle duration formatting (eliminates '4121 minutes')
    assert.equal(formatIdleDuration(4121, "en"), "2 days 20 hrs");
    assert.equal(formatIdleDuration(4121, "hi"), "2 दिन 20 घंटे");
    assert.equal(formatIdleDuration(45, "en"), "45 mins");

    const lockPinRoute = path.join(rootDir, "app/api/auth/lock-pin/route.ts");
    const quickLockCard = path.join(rootDir, "components/admin/QuickLockSecurityCard.tsx");
    assert.ok(fs.existsSync(lockPinRoute), "lock-pin API route must exist");
    assert.ok(fs.existsSync(quickLockCard), "QuickLockSecurityCard component must exist");
  });

  test("Role manifests define distinct app IDs and standalone role routing resolves every portal", () => {
    const roleManifests = [
      { file: "manifest-admin.json", id: "/admin" },
      { file: "manifest-installer.json", id: "/installer/dashboard" },
      { file: "manifest-partner.json", id: "/partner/dashboard" },
      { file: "manifest-salesperson.json", id: "/salesperson/dashboard" },
      { file: "manifest-delivery.json", id: "/delivery" },
    ];
    for (const rm of roleManifests) {
      const json = JSON.parse(fs.readFileSync(path.join(publicDir, rm.file), "utf-8"));
      assert.equal(json.id, rm.id, `${rm.file} must define distinct id=${rm.id}`);
    }

    assert.equal(getDashboardPathForRole("super_admin"), "/admin");
    assert.equal(getDashboardPathForRole("admin"), "/admin");
    assert.equal(getDashboardPathForRole("sales_staff"), "/salesperson/dashboard");
    assert.equal(getDashboardPathForRole("partner"), "/partner/dashboard");
    assert.equal(getDashboardPathForRole("installer"), "/installer/dashboard");
    assert.equal(getDashboardPathForRole("customer"), "/customer/dashboard");

    assert.ok(
      fs.existsSync(path.join(rootDir, "components/shared/RolePwaInstallPrompt.tsx")),
      "RolePwaInstallPrompt must exist"
    );
    assert.ok(
      fs.existsSync(path.join(rootDir, "components/auth/StandaloneRoleRedirector.tsx")),
      "StandaloneRoleRedirector must exist"
    );
  });
});

