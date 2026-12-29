/**
 * Safe Storage Lifecycle Audit & Verified Payment-History Backfill CLI
 *
 * Default mode is 100% READ-ONLY (dry-run).
 * Optional flag:
 *   --backfill-payment-history  Inserts missing verified lead payments (`payment_id` + `amount_paid > 0`)
 *                               into top-level `payment_history` using deterministic `pay_<id>` IDs.
 *                               Never deletes or alters any existing lead, quote, or payment record.
 */

import fs from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";
import { COLLECTION_RETENTION_POLICIES } from "../lib/storage/retention-policy";
import { buildPaymentLedgerEntry } from "../lib/finance/payment-ledger";

const APPLY_BACKFILL = process.argv.includes("--backfill-payment-history");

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

async function main() {
  loadEnvLocal();
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
  }
  const db = admin.firestore();

  console.log(`\n=== Storage Lifecycle Audit (${projectId}) · mode=${APPLY_BACKFILL ? "APPLY_BACKFILL" : "DRY_RUN"} ===`);

  const policyMap = new Map(COLLECTION_RETENTION_POLICIES.map((p) => [p.collection, p]));
  const cols = await db.listCollections();
  const summary: Array<{ col: string; count: number; tier: string; deprecated: boolean }> = [];
  await Promise.all(
    cols.map(async (c: any) => {
      const agg = await c.count().get();
      const pol = policyMap.get(c.id);
      summary.push({
        col: c.id,
        count: agg.data().count,
        tier: pol?.tier || "unclassified",
        deprecated: Boolean(pol?.deprecated),
      });
    })
  );
  summary.sort((a, b) => b.count - a.count);
  console.log("\nTop 20 collections:");
  for (const s of summary.slice(0, 20)) {
    console.log(`  ${s.col.padEnd(26)} ${String(s.count).padStart(6)}  tier=${s.tier}${s.deprecated ? " (DEPRECATED)" : ""}`);
  }

  // Check paid/booked leads vs payment_history & amount_due integrity
  const [leadsSnap, payHistSnap] = await Promise.all([
    db.collection("leads").select(
      "customer_name", "status", "payment_id", "payment_status", "amount_paid", "paid_amount",
      "amount_due", "total_payable", "paid_at", "last_quote_id", "latest_quote_id", "quote_id"
    ).get(),
    db.collection("payment_history").select("payment_id", "lead_id", "amount").get(),
  ]);

  const existingPayIds = new Set<string>();
  for (const p of payHistSnap.docs) {
    const pid = p.data()?.payment_id;
    if (pid) existingPayIds.add(String(pid));
  }

  const missingLedgerLeads: Array<{ id: string; name: string; paymentId: string; paid: number; total: number; due: number | null; quoteId: string; paidAt: string | null }> = [];
  const amountDueMismatches: Array<{ id: string; name: string; total: number; paid: number; storedDue: number; expectedDue: number }> = [];

  for (const d of leadsSnap.docs) {
    const x = d.data() || {};
    const paid = Number(x.amount_paid ?? x.paid_amount ?? 0);
    const total = Number(x.total_payable ?? 0);
    const paymentId = String(x.payment_id || "").trim();
    const isDemoPayId = /^pay_(demo|test)/i.test(paymentId);
    const isRealPaid = paid > 0 && paymentId && !d.id.startsWith("DEMO_") && !isDemoPayId;

    if (total > 0 && paid > 0 && typeof x.amount_due === "number") {
      const expectedDue = Math.max(0, Math.round(total - paid));
      if (Math.abs(Math.round(x.amount_due) - expectedDue) > 1) {
        amountDueMismatches.push({
          id: d.id,
          name: String(x.customer_name || ""),
          total,
          paid,
          storedDue: Math.round(x.amount_due),
          expectedDue,
        });
      }
    }

    if (isRealPaid && !existingPayIds.has(paymentId)) {
      const qId = String(x.latest_quote_id || x.last_quote_id || x.quote_id || d.id);
      missingLedgerLeads.push({
        id: d.id,
        name: String(x.customer_name || ""),
        paymentId,
        paid,
        total,
        due: typeof x.amount_due === "number" ? x.amount_due : null,
        quoteId: qId,
        paidAt: typeof x.paid_at === "string" ? x.paid_at : x.paid_at?.toDate?.()?.toISOString?.() || null,
      });
    }
  }

  console.log(`\nReal paid leads missing from top-level payment_history: ${missingLedgerLeads.length}`);
  for (const m of missingLedgerLeads) {
    console.log(`  - ${m.id} (${m.name}): ${m.paymentId} · paid=₹${m.paid} / total=₹${m.total}`);
  }
  console.log(`\namount_due mismatches (> ₹1 drift): ${amountDueMismatches.length}`);
  for (const m of amountDueMismatches) {
    console.log(`  - ${m.id} (${m.name}): stored=₹${m.storedDue} vs expected=₹${m.expectedDue} (total=₹${m.total}, paid=₹${m.paid})`);
  }

  if (APPLY_BACKFILL && missingLedgerLeads.length > 0) {
    let written = 0;
    for (const m of missingLedgerLeads) {
      const isFull = m.total > 0 && m.paid >= m.total - 1;
      const { docId, entry } = buildPaymentLedgerEntry({
        paymentId: m.paymentId,
        quoteId: m.quoteId,
        leadId: m.id,
        amountRupees: m.paid,
        stage: isFull ? "full" : "booking",
        status: "captured",
        method: m.paymentId.startsWith("pay_") ? "razorpay" : "verified",
        source: "backfill_verified_lead",
        recordedBy: "storage_lifecycle_audit",
        notes: `Verified backfill from lead ${m.id}`,
        capturedAtIso: m.paidAt,
      });
      await db.collection("payment_history").doc(docId).set(entry, { merge: true });
      written++;
    }
    console.log(`\nBackfilled ${written} verified payment_history entries idempotently.`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
