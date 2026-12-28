/**
 * @file scripts/security-day0-check.ts
 * @description Zero-secret-leak Day 0 / Go-Live Security Preflight Auditor.
 *
 * Strictly NEVER prints any environment variable value or token character.
 * Reports only PASS / WARN / FAIL status labels.
 *
 * Usage:
 *   npm run security:day0
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

type Status = "PASS" | "WARN" | "FAIL";
const results: Array<{ status: Status; label: string; detail: string }> = [];

function record(status: Status, label: string, detail: string) {
  results.push({ status, label, detail });
  const icon = status === "PASS" ? "[PASS]" : status === "WARN" ? "[WARN]" : "[FAIL]";
  console.log(`${icon} ${label}: ${detail}`);
}

function classifyEnvValue(key: string, val: string | undefined): "MISSING" | "PLACEHOLDER" | "TEST" | "LIVE" | "SET" {
  const clean = (val || "").trim().replace(/^["']|["']$/g, "");
  if (!clean) return "MISSING";
  if (/placeholder|your_|changeme|example\.com|todo/i.test(clean)) return "PLACEHOLDER";
  if (key.includes("RAZORPAY_KEY_ID")) {
    if (clean.startsWith("rzp_live_")) return "LIVE";
    if (clean.startsWith("rzp_test_")) return "TEST";
  }
  return "SET";
}

function loadEnvMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const file of [".env.production", ".env.production.local", ".env.local"]) {
    const p = path.join(ROOT, file);
    if (!fs.existsSync(p)) continue;
    for (const raw of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = raw.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && m[2].trim()) map[m[1]] = m[2].trim();
    }
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === "string" && v.trim()) map[k] = v;
  }
  return map;
}

function main() {
  console.log("===================================================");
  console.log("  TEAM CCTV Platform — Day 0 Security Preflight    ");
  console.log("  (Zero secrets printed; status labels only)       ");
  console.log("===================================================\n");

  // 1. Check no sensitive files tracked in git
  try {
    const tracked = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean);
    const risky = tracked.filter(
      (f) =>
        /(^|\/)\.env(\.|$)/i.test(f) &&
        !f.endsWith(".env.example") ||
        /(service.?account.*\.json|\.pem$|\.key$|\.p12$)/i.test(f)
    );
    if (risky.length === 0) {
      record("PASS", "Git tracked secrets", "0 .env / key / service-account files tracked");
    } else {
      record("FAIL", "Git tracked secrets", `Found risky tracked files: ${risky.join(", ")}`);
    }
  } catch {
    record("WARN", "Git tracked secrets", "Could not inspect git ls-files");
  }

  // 2. Check hardcoded fallback secrets in runtime API code
  const apiDir = path.join(ROOT, "app", "api");
  const badFallbackHits: string[] = [];
  const otpLeakHits: string[] = [];

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
        const rel = path.relative(ROOT, full).replace(/\\/g, "/");
        const src = fs.readFileSync(full, "utf8");
        if (src.includes("test_cron_secret") || src.includes("team-briefing-manual")) {
          badFallbackHits.push(rel);
        }
        const lines = src.split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (/console\.(log|info|warn)\(.*\$\{otp\}|console\.(log|info|warn)\(.*,\s*otp\b/i.test(line)) {
            if (!line.includes("[DEV]")) {
              otpLeakHits.push(`${rel}:${idx + 1}`);
            }
          }
        });
      }
    }
  }
  walk(apiDir);

  if (badFallbackHits.length === 0) {
    record("PASS", "Hardcoded cron bypasses", "None detected in app/api");
  } else {
    record("FAIL", "Hardcoded cron bypasses", badFallbackHits.join(", "));
  }

  if (otpLeakHits.length === 0) {
    record("PASS", "Production OTP log guard", "No unguarded OTP logs detected in app/api");
  } else {
    record("FAIL", "Production OTP log guard", otpLeakHits.join(", "));
  }

  // 3. Check webhook timingSafeEqual enforcement
  const webhooks = [
    "app/api/webhooks/razorpay/route.ts",
    "app/api/webhooks/payment/route.ts",
    "app/api/webhooks/whatsapp/route.ts",
  ];
  for (const wh of webhooks) {
    const p = path.join(ROOT, wh);
    if (!fs.existsSync(p)) {
      record("WARN", `Webhook ${wh}`, "File not found");
      continue;
    }
    const src = fs.readFileSync(p, "utf8");
    record(
      src.includes("timingSafeEqual") ? "PASS" : "FAIL",
      `Webhook timingSafeEqual`,
      `${wh} ${src.includes("timingSafeEqual") ? "uses constant-time check" : "missing timingSafeEqual"}`
    );
  }

  // 4. Check critical env var readiness (local merged view — Vercel Production may differ)
  console.log("\n--- Local Env Readiness (check Vercel Production dashboard separately) ---");
  const env = loadEnvMap();
  const criticalKeys = [
    "RAZORPAY_KEY_ID",
    "NEXT_PUBLIC_RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "PAYMENT_WEBHOOK_SECRET",
    "CRON_SECRET",
    "OMNICHANNEL_HANDOFF_SECRET",
    "NEXTAUTH_SECRET",
    "WHATSAPP_APP_SECRET",
    "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "MSG91_AUTH_KEY",
    "RESEND_API_KEY",
    "GEMINI_API_KEY",
    "MERCHANT_UPI_ID",
    "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY",
    "NEXT_PUBLIC_MAPPLS_API_KEY",
    "NEXT_PUBLIC_META_PIXEL_ID",
  ];

  for (const key of criticalKeys) {
    const st = classifyEnvValue(key, env[key]);
    if (st === "LIVE" || st === "SET") {
      record("PASS", key, st);
    } else if (st === "TEST") {
      record("WARN", key, "TEST mode (switch to rzp_live_ on Day 0)");
    } else {
      record("WARN", key, `${st} (verify in Vercel Production env vars)`);
    }
  }

  const fails = results.filter((r) => r.status === "FAIL").length;
  const warns = results.filter((r) => r.status === "WARN").length;
  const passes = results.filter((r) => r.status === "PASS").length;
  console.log(`\nSummary: ${passes} PASS | ${warns} WARN | ${fails} FAIL`);
  process.exit(fails > 0 ? 1 : 0);
}

main();
