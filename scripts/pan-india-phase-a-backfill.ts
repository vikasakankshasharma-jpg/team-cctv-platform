/**
 * Pan-India Phase A Safe Normalization, Geo-Tag, Search-Token, TTL & Rollup Backfill CLI
 *
 * Default mode is READ-ONLY DRY_RUN.
 * Pass `--apply` to execute idempotent batched updates on Firestore.
 *
 * What `--apply` does (zero data deleted, zero pricing/payment amounts modified):
 *  1. `leads`: ensures `updated_at` is a Firestore Timestamp; stamps `geo_state`, `geo_prefix3`, `hub_id`, `search_tokens`.
 *  2. `quotes`: backfills missing or string `created_at` to a Firestore Timestamp derived from
 *     existing `createdAt`, `server_created_at`, `updated_at`, or linked lead's `created_at`
 *     (never invents fake dates; marks `created_at_backfilled: true`).
 *  3. `industrial_leads`: ensures `created_at` is a Firestore Timestamp; stamps `search_tokens`.
 *  4. `kpi_rollups`: recomputes exact `global`, `state_*`, `hub_*` rollups for each IST `YYYY-MM` + `all_time`.
 *  5. Ephemeral collections (`automation_run_logs`, `quote_sessions`, `quote_events`): stamps `expires_at`
 *     so native Firestore TTL cleans up old historical bloat automatically at ₹0 extra!
 */

import fs from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";
import { deriveGeoPartition, buildSearchTokens, getIstMonthKey } from "../lib/scale/pan-india-schema";
import { buildExpiresAtDate } from "../lib/storage/retention-policy";
import { buildRollupDocId, listRollupScopes } from "../lib/scale/kpi-rollups";

const APPLY = process.argv.includes("--apply");

function loadEnvLocal() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

function toDateSafe(v: any): Date | null {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
  if (typeof v._seconds === "number") return new Date(v._seconds * 1000);
  if (typeof v.seconds === "number") return new Date(v.seconds * 1000);
  if (typeof v === "string") {
    const ms = Date.parse(v);
    if (!Number.isNaN(ms)) return new Date(ms);
  }
  return null;
}

function isFirestoreTimestamp(v: any): boolean {
  return Boolean(v && typeof v.toDate === "function");
}

async function commitBatched(db: FirebaseFirestore.Firestore, ops: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }>) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + CHUNK)) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }
}

async function main() {
  loadEnvLocal();
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
  }
  const db = admin.firestore();
  const Ts = admin.firestore.Timestamp;

  console.log(`\n=== Pan-India Phase A Backfill (${projectId}) · mode=${APPLY ? "APPLY" : "DRY_RUN"} ===`);

  // 1. Leads
  const leadsSnap = await db.collection("leads").get();
  const leadCreatedAtMap = new Map<string, Date>();
  const leadOps: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> = [];
  const rollupAcc = new Map<string, Record<string, number>>();
  const addRollup = (scope: string, period: string, field: string, delta: number) => {
    if (!delta) return;
    const id = buildRollupDocId(scope, period);
    const cur = rollupAcc.get(id) || { __scope: scope as any, __period: period as any };
    cur[field] = (cur[field] || 0) + delta;
    rollupAcc.set(id, cur);
  };

  for (const d of leadsSnap.docs) {
    const x = d.data() || {};
    const cDate = toDateSafe(x.created_at) || toDateSafe(x.createdAt);
    if (cDate) leadCreatedAtMap.set(d.id, cDate);

    const pin = String(x.address?.pincode || x.detected_pincode || x.pincode || x.wizard_answers?.customer_pincode || "").replace(/\D/g, "");
    const st = String(x.address?.state || x.detected_state || x.state || "");
    const hubId = String(x.hub_id || "unassigned");
    const geo = deriveGeoPartition({ pincode: pin, state: st, hubId });
    const tokens = buildSearchTokens({
      id: d.id,
      name: x.customer_name,
      mobile: x.mobile_number || x.customer_mobile,
      pincode: pin,
      company: x.company_name,
      gstin: x.gst_number || x.billing_details?.gstin,
      city: x.detected_city || x.address?.city,
    });

    const patch: Record<string, any> = {};
    if (!isFirestoreTimestamp(x.created_at) && cDate) patch.created_at = Ts.fromDate(cDate);
    if (!isFirestoreTimestamp(x.updated_at)) {
      const uDate = toDateSafe(x.updated_at) || cDate;
      if (uDate) patch.updated_at = Ts.fromDate(uDate);
    }
    if (x.geo_state !== geo.geo_state) patch.geo_state = geo.geo_state;
    if (x.geo_prefix3 !== geo.geo_prefix3) patch.geo_prefix3 = geo.geo_prefix3;
    if (!x.hub_id) patch.hub_id = geo.hub_id;
    if (!Array.isArray(x.search_tokens) || x.search_tokens.length === 0) patch.search_tokens = tokens;

    if (Object.keys(patch).length > 0) leadOps.push({ ref: d.ref, data: patch });

    // Accumulate exact rollups (skip DEMO_ & test leads from business totals)
    if (!d.id.startsWith("DEMO_") && !x.is_test) {
      const monthKey = getIstMonthKey(cDate || new Date());
      const stLower = String(x.status || "").toLowerCase();
      const paidAmt = Number(x.amount_paid ?? x.paid_amount ?? 0);
      const revAmt = Number(x.total_payable ?? 0);
      const isBooked = Boolean(x.payment_id) || ["booked", "won", "converted", "paid"].includes(stLower);
      const isPaid = ["won", "converted", "paid"].includes(stLower) || x.payment_status === "paid";

      for (const scope of listRollupScopes(geo)) {
        for (const period of [monthKey, "all_time"]) {
          addRollup(scope, period, "leads_total", 1);
          if (isBooked) addRollup(scope, period, "booked_count", 1);
          if (isPaid) addRollup(scope, period, "paid_count", 1);
          if (isBooked && revAmt > 0) addRollup(scope, period, "revenue_inr", Math.round(revAmt));
          if (paidAmt > 0) addRollup(scope, period, "amount_paid_inr", Math.round(paidAmt));
        }
      }
    }
  }
  console.log(`Leads scanned: ${leadsSnap.size} | updates needed: ${leadOps.length}`);

  // 2. Quotes (normalize missing/string created_at to Timestamp!)
  const quotesSnap = await db.collection("quotes").select("created_at", "createdAt", "server_created_at", "updated_at", "lead_id", "leadId", "total_payable").get();
  const quoteOps: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> = [];
  let quoteNoDateSource = 0;
  for (const d of quotesSnap.docs) {
    const x = d.data() || {};
    if (isFirestoreTimestamp(x.created_at)) continue;
    const refLeadId = String(x.lead_id || x.leadId || "");
    const derived =
      toDateSafe(x.created_at) ||
      toDateSafe(x.createdAt) ||
      toDateSafe(x.server_created_at) ||
      toDateSafe(x.updated_at) ||
      leadCreatedAtMap.get(refLeadId) ||
      null;
    if (derived) {
      quoteOps.push({
        ref: d.ref,
        data: { created_at: Ts.fromDate(derived), created_at_backfilled: true },
      });
    } else {
      quoteNoDateSource++;
    }
  }
  console.log(`Quotes scanned: ${quotesSnap.size} | Timestamp backfills: ${quoteOps.length} | no date source (skipped): ${quoteNoDateSource}`);

  // 3. Industrial Leads
  const indSnap = await db.collection("industrial_leads").get();
  const indOps: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> = [];
  for (const d of indSnap.docs) {
    const x = d.data() || {};
    const cDate = toDateSafe(x.created_at) || new Date();
    const patch: Record<string, any> = {};
    if (!isFirestoreTimestamp(x.created_at)) patch.created_at = Ts.fromDate(cDate);
    if (!Array.isArray(x.search_tokens) || x.search_tokens.length === 0) {
      patch.search_tokens = buildSearchTokens({
        id: d.id,
        mobile: String(x.phone || ""),
        name: String(x.customer_name || x.property_type || ""),
      });
    }
    if (Object.keys(patch).length > 0) indOps.push({ ref: d.ref, data: patch });

    const monthKey = getIstMonthKey(cDate);
    for (const period of [monthKey, "all_time"]) {
      addRollup("global", period, "industrial_leads_total", 1);
    }
  }
  console.log(`Industrial leads scanned: ${indSnap.size} | updates needed: ${indOps.length}`);

  // 4. Stamp `expires_at` on historical ephemeral logs (native Firestore TTL cleans them at ₹0!)
  const ephConfigs: Array<{ col: string; days: number; dateField: string }> = [
    { col: "automation_run_logs", days: 30, dateField: "executed_at" },
    { col: "quote_sessions", days: 30, dateField: "lastActivityAt" },
    { col: "quote_events", days: 90, dateField: "timestamp" },
  ];
  const ephOps: Array<{ col: string; ops: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> }> = [];
  for (const cfg of ephConfigs) {
    const snap = await db.collection(cfg.col).select("expires_at", cfg.dateField).get();
    const ops: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> = [];
    for (const d of snap.docs) {
      const x = d.data() || {};
      if (isFirestoreTimestamp(x.expires_at)) continue;
      const base = toDateSafe(x[cfg.dateField]) || new Date();
      const expDate = buildExpiresAtDate(cfg.days, base.getTime());
      ops.push({ ref: d.ref, data: { expires_at: Ts.fromDate(expDate) } });
    }
    ephOps.push({ col: cfg.col, ops });
    console.log(`Ephemeral ${cfg.col}: scanned=${snap.size} | needs expires_at=${ops.length}`);
  }

  console.log(`KPI Rollup docs prepared: ${rollupAcc.size}`);
  for (const [id, data] of Array.from(rollupAcc.entries()).filter(([k]) => k.startsWith("global__"))) {
    console.log(`  ${id}:`, JSON.stringify({ leads: data.leads_total || 0, industrial: data.industrial_leads_total || 0, booked: data.booked_count || 0, paid: data.paid_count || 0, rev: data.revenue_inr || 0, amtPaid: data.amount_paid_inr || 0 }));
  }

  if (APPLY) {
    if (leadOps.length) await commitBatched(db, leadOps);
    if (quoteOps.length) await commitBatched(db, quoteOps);
    if (indOps.length) await commitBatched(db, indOps);
    for (const e of ephOps) {
      if (e.ops.length) await commitBatched(db, e.ops);
    }
    const rollupOps = Array.from(rollupAcc.entries()).map(([id, data]) => {
      const { __scope, __period, ...metrics } = data as any;
      return {
        ref: db.collection("kpi_rollups").doc(id),
        data: {
          scope: __scope,
          period: __period,
          ...metrics,
          seeded_at: Ts.now(),
          updated_at: Ts.now(),
        },
      };
    });
    if (rollupOps.length) await commitBatched(db, rollupOps);
    console.log("\n✅ Phase A backfill applied cleanly!");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
