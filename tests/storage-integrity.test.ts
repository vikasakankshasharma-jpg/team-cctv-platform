import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  COLLECTION_RETENTION_POLICIES,
  PROTECTED_STATUTORY_COLLECTIONS,
  AUTO_TTL_COLLECTIONS,
  isTtlAllowed,
  buildExpiresAtDate,
} from "../lib/storage/retention-policy";
import {
  buildPaymentLedgerDocId,
  buildPaymentLedgerEntry,
  reverseGstBreakup,
} from "../lib/finance/payment-ledger";
import {
  normalizeAuditLogDoc,
  buildRoleHistoryEntry,
  inferHistoryRetentionTier,
} from "../lib/audit/role-history";

const ROOT = process.cwd();

test("firestore.indexes.json applies TTL only to ephemeral collections and never to statutory 8-year vaults", () => {
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, "firestore.indexes.json"), "utf8"));
  const overrides: Array<{ collectionGroup: string; fieldPath: string; ttl?: boolean }> =
    idx.fieldOverrides || [];
  const ttlCols = overrides.filter((o) => o.ttl === true).map((o) => o.collectionGroup);

  assert.ok(ttlCols.includes("whatsapp_dedupe_locks"), "TTL required on whatsapp_dedupe_locks");
  assert.ok(ttlCols.includes("otp_verifications"), "TTL required on otp_verifications");
  assert.ok(ttlCols.includes("automation_run_logs"), "TTL required on automation_run_logs");
  assert.ok(ttlCols.includes("quote_sessions"), "TTL required on quote_sessions");
  assert.ok(ttlCols.includes("quote_events"), "TTL required on quote_events");

  for (const col of ttlCols) {
    assert.equal(
      isTtlAllowed(col),
      true,
      `TTL check mismatch for ${col}`
    );
    assert.equal(
      PROTECTED_STATUTORY_COLLECTIONS.has(col),
      false,
      `CRITICAL: Statutory 8-year collection "${col}" must NEVER have Firestore TTL!`
    );
  }

  for (const statutory of [
    "invoices",
    "credit_notes",
    "payment_history",
    "commission_records",
    "payout_requests",
    "purchase_orders",
    "warranties",
    "amc_contracts",
  ]) {
    assert.equal(PROTECTED_STATUTORY_COLLECTIONS.has(statutory), true, `${statutory} must be statutory_8yr`);
  }

  assert.ok(AUTO_TTL_COLLECTIONS.length >= 5);
  assert.ok(COLLECTION_RETENTION_POLICIES.length >= 40);
  const exp = buildExpiresAtDate(30, 1_700_000_000_000);
  assert.equal(exp.getTime(), 1_700_000_000_000 + 30 * 86_400_000);
});

test("payment-ledger enforces deterministic idempotent IDs and ₹0.00 reverse-GST reconciliation", () => {
  const gstPos = reverseGstBreakup(28774);
  assert.equal(Number((gstPos.taxableBase + gstPos.gstAmount).toFixed(2)), 28774);
  assert.equal(Number((gstPos.cgst + gstPos.sgst).toFixed(2)), gstPos.gstAmount);

  const gstNeg = reverseGstBreakup(-5900);
  assert.equal(Number((gstNeg.taxableBase + gstNeg.gstAmount).toFixed(2)), -5900);
  assert.ok(gstNeg.taxableBase < 0 && gstNeg.gstAmount < 0);

  const idWebhook = buildPaymentLedgerDocId({ paymentId: "pay_ABC123", stage: "booking", source: "razorpay_webhook" });
  const idVerify = buildPaymentLedgerDocId({ paymentId: "pay_ABC123", stage: "booking", source: "razorpay_verify" });
  assert.equal(idWebhook, idVerify, "Webhook and Verify must collide on the exact same doc ID to prevent double-counting");

  const idRefund = buildPaymentLedgerDocId({
    paymentId: "pay_ABC123",
    refundId: "rfnd_XYZ",
    stage: "refund",
    source: "razorpay_refund",
  });
  assert.equal(idRefund, "refund_rfnd_XYZ");

  const built = buildPaymentLedgerEntry({
    paymentId: "pay_ABC123",
    refundId: "rfnd_XYZ",
    quoteId: "Q1",
    leadId: "L1",
    amountRupees: 500,
    stage: "refund",
    status: "refunded",
    source: "razorpay_refund",
  });
  assert.equal(built.entry.amount, -500);
  assert.equal(built.entry.retention_tier, "statutory_8yr");
  assert.equal(Number((built.entry.taxable_base + built.entry.gst_amount).toFixed(2)), -500);
});

test("all primary payment routes write idempotently to top-level payment_history", () => {
  const routes = [
    "app/api/payment/verify/route.ts",
    "app/api/webhooks/razorpay/route.ts",
    "app/api/admin/quotes/manual-payment/route.ts",
    "app/api/payment/refund/route.ts",
    "app/api/admin/payments/verify/route.ts",
  ];
  for (const rel of routes) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(src.includes("recordPaymentLedgerEntry"), `${rel} must call recordPaymentLedgerEntry`);
  }
});

test("loaders prevent silent truncation of active products, open jobs, and pending commissions", () => {
  const reportsSrc = fs.readFileSync(path.join(ROOT, "lib/admin/reports-loader.ts"), "utf8");
  assert.equal(reportsSrc.includes('where("is_active", "==", true).limit(50)'), false, "reports-loader must not truncate active products at 50");

  const dispatchSrc = fs.readFileSync(path.join(ROOT, "lib/admin/dispatch-loader.ts"), "utf8");
  assert.ok(dispatchSrc.includes("openJobsSnap"), "dispatch-loader must fetch open jobs explicitly");
  assert.ok(dispatchSrc.includes("openBookingsSnap"), "dispatch-loader must fetch open site_visit_bookings explicitly");

  const financeSrc = fs.readFileSync(path.join(ROOT, "lib/admin/finance-loader.ts"), "utf8");
  assert.ok(financeSrc.includes("pendingCommSnap"), "finance-loader must fetch all pending commissions explicitly");
  assert.ok(financeSrc.includes("pendingVerSnap"), "finance-loader must fetch all pending offline verifications explicitly");
});

test("universal multi-role history normalizer reads both legacy schemas and future custom roles", () => {
  const legacyA = normalizeAuditLogDoc("a1", {
    action: "INVENTORY_RECEIVE",
    actorUid: "u1",
    actorRole: "inventory_admin",
    resourceType: "inventory",
    resourceId: "sku_1",
    timestamp: "2026-11-10T10:53:25.524Z",
    success: true,
  });
  assert.equal(legacyA.actor_role, "inventory_admin");
  assert.equal(legacyA.entity_id, "sku_1");

  const legacyB = normalizeAuditLogDoc("b1", {
    action: "PAYMENT_RECEIVE",
    actor: "acc_9",
    entity_type: "lead",
    entity_id: "L99",
    created_at: "2026-12-05T03:41:09.401Z",
  });
  assert.equal(legacyB.actor_uid, "acc_9");
  assert.equal(legacyB.parent_lead_id, "L99");
  assert.equal(legacyB.retention_tier, "statutory_8yr");

  const futureRole = buildRoleHistoryEntry({
    action: "DISPATCH_HANDOVER",
    actorUid: "sp_42",
    actorRole: "regional_hub_auditor",
    entityType: "job",
    entityId: "JOB-1",
    parentLeadId: "L1",
  });
  assert.equal(futureRole.actor_role, "regional_hub_auditor");
  assert.equal(futureRole.retention_tier, "operational_1yr");
  assert.equal(inferHistoryRetentionTier("INVOICE_CREATE"), "statutory_8yr");
});
