/**
 * @file scripts/purge-demo-scenarios.ts
 * @description Clean Rollback Script for the Demo Scenario Seed Pack (`scenario_pack_v1`).
 *
 * STRICT SAFETY:
 * - Deletes ONLY documents matching `is_demo === true`, `demo_batch === "scenario_pack_v1"`,
 *   or deterministic `DEMO_` IDs (plus `9190000010xx` demo WhatsApp sessions and their nested subcollections).
 * - NEVER touches genuine products, admins, settings, Vikas Kumar Sharma (`1viB2o5ejTETUwIkTbM1`,
 *   `i8YdrIHWwmFKqO2vximn`), or any real customer lead/quote/job/invoice!
 *
 * Usage:
 *   npm run demo:purge -- --dry-run
 *   npm run demo:purge
 */

import * as dotenv from "dotenv";
import * as path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import { adminDb } from "../lib/firebase-admin";

const DEMO_BATCH = "scenario_pack_v1";
const IS_DRY_RUN = process.argv.includes("--dry-run");

const TARGET_COLLECTIONS = [
  "admins",
  "customers",
  "delivery_agents",
  "hubs",
  "installers",
  "installer_applications",
  "salespeople",
  "promoters",
  "inventory",
  "purchase_orders",
  "leads",
  "quotes",
  "payment_history",
  "invoices",
  "jobs",
  "serial_assets",
  "warranties",
  "amc_subscriptions",
  "amc_contracts",
  "commission_records",
  "commissions",
  "payout_requests",
  "price_match_requests",
  "pending_cash_settlements",
  "offline_verifications",
  "support_tickets",
  "service_tickets",
  "site_visit_bookings",
  "site_surveys",
  "followup_tasks",
  "whatsapp_sessions",
  "channel_transitions",
  "audit_logs",
  "price_change_log",
  "ai_usage_ledger",
  "marketing_templates",
  "tour_events",
];

// Explicit allowlist guard: never delete real Vikas records or existing real admins
const PROTECTED_IDS = new Set([
  "1viB2o5ejTETUwIkTbM1",
  "i8YdrIHWwmFKqO2vximn",
  "team.akanksha.sharma@gmail.com",
  "team.rajasthan.001@gmail.com",
  "vikasakankshasharma@gmail.com",
  "test@example.com",
]);

function isDemoDoc(collectionName: string, docId: string, data: Record<string, any>): boolean {
  if (PROTECTED_IDS.has(docId)) return false;
  if (data.is_demo === true || data.demo_batch === DEMO_BATCH) return true;
  if (docId.startsWith("DEMO_")) return true;
  if (collectionName === "admins" && docId.endsWith("@demo.teamcctv.local")) return true;
  if (collectionName === "whatsapp_sessions" && /^9190000010\d\d$/.test(docId)) return true;
  return false;
}

async function run() {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  console.log(`\n=== PURGE DEMO SCENARIOS (${DEMO_BATCH}) ===`);
  console.log(`Target Project : ${projectId}`);
  console.log(`Mode           : ${IS_DRY_RUN ? "DRY RUN (no deletes)" : "LIVE DELETE"}`);

  let totalDeleted = 0;

  for (const colName of TARGET_COLLECTIONS) {
    const snap = await adminDb.collection(colName).get();
    const toDelete = snap.docs.filter((d) => isDemoDoc(colName, d.id, d.data() || {}));
    if (toDelete.length === 0) continue;

    console.log(`  - ${colName.padEnd(32)} ${toDelete.length} demo doc(s)`);
    totalDeleted += toDelete.length;

    if (!IS_DRY_RUN) {
      for (const doc of toDelete) {
        if (colName === "leads" || colName === "whatsapp_sessions") {
          // Safely remove nested subcollections (price_match_requests, messages)
          await adminDb.recursiveDelete(doc.ref);
        } else {
          await doc.ref.delete();
        }
      }
    }
  }

  console.log(`\nTotal demo docs ${IS_DRY_RUN ? "found" : "purged"}: ${totalDeleted}`);
  console.log(IS_DRY_RUN ? "Dry run complete. Nothing deleted.\n" : "Clean rollback complete.\n");
  process.exit(0);
}

run().catch((err) => {
  console.error("Failed to purge demo scenarios:", err);
  process.exit(1);
});
