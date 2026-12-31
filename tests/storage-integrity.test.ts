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
import {
  deriveGeoPartition,
  buildSearchTokens,
  toCursorToken,
  parseCursorToken,
  getIstMonthKey,
} from "../lib/scale/pan-india-schema";
import {
  resolveGeoScope,
  isEntityInGeoScope,
  canAccessState,
} from "../lib/auth/geo-scope";
import { buildRollupDocId, listRollupScopes } from "../lib/scale/kpi-rollups";
import { parseCableLengthMeters, computeSyncedLooseRates } from "../lib/vendor/loose-rate-sync";
import {
  toCanonicalPhone12,
  buildLeadIntentFingerprint,
  findExactDuplicateLead,
  isProtectedPaidLead,
} from "../lib/leads/lead-dedup";
import { matchesLeadSearchQuery, groupLeadsByCustomer, findSuspectedDuplicatePair } from "../lib/admin/lead-search";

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

test("Pan-India schema helpers, IST rollups, cursor tokens, and TTL writers stay airtight", () => {
  assert.deepEqual(deriveGeoPartition({ pincode: "302012", state: "Rajasthan", hubId: "JPR-01" }), {
    geo_state: "RJ",
    geo_prefix3: "302",
    hub_id: "JPR-01",
  });
  assert.deepEqual(deriveGeoPartition({ pincode: "635109", state: "Tamil Nadu" }), {
    geo_state: "TN",
    geo_prefix3: "635",
    hub_id: "unassigned",
  });

  const tokens = buildSearchTokens({
    id: "LEAD-99",
    name: "Rajesh Gupta",
    mobile: "+91 9876543210",
    pincode: "302012",
    gstin: "08ABCDE1234F1Z5",
  });
  assert.ok(tokens.includes("9876543210"));
  assert.ok(tokens.includes("302012"));
  assert.ok(tokens.includes("rajesh"));
  assert.ok(tokens.includes("raj"));
  assert.ok(tokens.includes("08abcde1234f1z5"));

  const cur = toCursorToken(1798500000123, "abc123");
  assert.deepEqual(parseCursorToken(cur), { ms: 1798500000123, id: "abc123" });
  assert.equal(parseCursorToken("invalid!!!"), null);

  // IST midnight rollover: 2026-12-31T19:00:00Z is 2027-01-01 00:30 IST
  assert.equal(getIstMonthKey("2026-12-31T19:00:00.000Z"), "2027-01");
  assert.equal(getIstMonthKey("2026-12-31T18:00:00.000Z"), "2026-12");

  // Multi-role GeoScope enforcement
  const saScope = resolveGeoScope({ role: "super_admin", uid: "u0" });
  assert.equal(saScope.mode, "all_india");
  assert.equal(canAccessState(saScope, "MH"), true);

  const rjScope = resolveGeoScope({
    role: "state_head",
    uid: "u1",
    permissions: { geo_scope: { mode: "states", states: ["RJ", "GJ"] } },
  });
  assert.equal(canAccessState(rjScope, "RJ"), true);
  assert.equal(canAccessState(rjScope, "MH"), false);
  assert.equal(isEntityInGeoScope(rjScope, { geo_state: "GJ" }), true);
  assert.equal(isEntityInGeoScope(rjScope, { geo_state: "KA" }), false);

  const unknownFutureRole = resolveGeoScope({ role: "special_field_auditor", uid: "u9" });
  assert.equal(unknownFutureRole.mode, "own");
  assert.equal(isEntityInGeoScope(unknownFutureRole, { assigned_to: "u9" }), true);
  assert.equal(isEntityInGeoScope(unknownFutureRole, { assigned_to: "u2" }), false);

  assert.equal(buildRollupDocId("state_RJ", "2026-12"), "state_RJ__2026-12");
  assert.deepEqual(listRollupScopes({ geo_state: "RJ", hub_id: "JPR-01" }).sort(), [
    "global",
    "hub_JPR-01",
    "state_RJ",
  ]);

  // Ephemeral writers must stamp expires_at for native Firestore TTL
  const trackSrc = fs.readFileSync(path.join(ROOT, "app/api/analytics/track/route.ts"), "utf8");
  assert.ok(trackSrc.includes("buildExpiresAtDate(90)"), "quote_events must stamp 90d expires_at");
  assert.ok(trackSrc.includes("buildExpiresAtDate(30)"), "quote_sessions must stamp 30d expires_at");

  const schedSrc = fs.readFileSync(path.join(ROOT, "lib/automation/schedules-store.ts"), "utf8");
  assert.ok(schedSrc.includes("buildExpiresAtDate(30)"), "automation_run_logs must stamp 30d expires_at");

  // Cursor API must enforce geo_scope & startAfter
  const pageSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/leads/page/route.ts"), "utf8");
  assert.ok(pageSrc.includes("resolveGeoScope") && pageSrc.includes("startAfter"), "paginated leads API must enforce geo_scope and startAfter");

  // Industrial tab must stay wired into LeadsHubClient
  const hubSrc = fs.readFileSync(path.join(ROOT, "components/admin/leads/LeadsHubClient.tsx"), "utf8");
  assert.ok(hubSrc.includes("IndustrialLeadsTab"), "LeadsHubClient must mount IndustrialLeadsTab");

  // Unified cursor API must cover all Pan-India admin collections with startAfter + GeoScope
  const recordsSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/records/page/route.ts"), "utf8");
  for (const col of ["jobs", "site_visit_bookings", "commission_records", "offline_verifications", "products", "promoters", "installers", "audit_logs"]) {
    assert.ok(recordsSrc.includes(`"${col}"`), `records/page API must support ${col}`);
  }
  assert.ok(recordsSrc.includes("startAfter") && recordsSrc.includes("resolveGeoScope") && recordsSrc.includes("normalizeAuditLogDoc"));

  // overview-loader must read O(1) kpi_rollups
  const ovSrc = fs.readFileSync(path.join(ROOT, "lib/admin/overview-loader.ts"), "utf8");
  assert.ok(ovSrc.includes("kpi_rollups") && ovSrc.includes("buildRollupDocId"), "overview-loader must read pre-computed kpi_rollups");

  // Staff UI & API must support Pan-India geo_scope and audit ROLE_CHANGE
  const staffUiSrc = fs.readFileSync(path.join(ROOT, "components/admin/StaffManagementClient.tsx"), "utf8");
  assert.ok(staffUiSrc.includes("Pan-India Geo-Scope") && staffUiSrc.includes("isEditingExisting"), "StaffManagementClient must support Pan-India geo_scope and editable email on invite");
  const staffApiSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/staff/route.ts"), "utf8");
  assert.ok(staffApiSrc.includes("cleanPermissions.geo_scope") && staffApiSrc.includes("ROLE_CHANGE"), "staff API must sanitize geo_scope and audit ROLE_CHANGE");

  // CursorHistoryDrawer must be wired across all 5 remaining admin hubs
  for (const rel of [
    "components/admin/dispatch/DispatchSnapshotShell.tsx",
    "components/admin/finance/FinanceSnapshotShell.tsx",
    "components/admin/inventory/InventorySnapshotShell.tsx",
    "components/admin/PromotersSnapshotShell.tsx",
    "components/admin/InstallersSnapshotShell.tsx",
  ]) {
    assert.ok(fs.readFileSync(path.join(ROOT, rel), "utf8").includes("CursorHistoryDrawer"), `${rel} must mount CursorHistoryDrawer`);
  }

  // Ranjith workspace UI regressions
  const visitSrc = fs.readFileSync(path.join(ROOT, "components/shared/SiteVisitControlPanel.tsx"), "utf8");
  assert.ok(visitSrc.includes("paidVisitAmount: paidVisitAmt,"), "SiteVisitControlPanel must never treat unpaid visitCharge as already paid");
  const profitSrc = fs.readFileSync(path.join(ROOT, "components/admin/leads/QuotationProfitBreakupCard.tsx"), "utf8");
  assert.ok(profitSrc.includes("Gross Deal (Incl. GST)"), "Profit card must label overall.revenue accurately as Gross Deal (Incl. GST)");
  const dualSrc = fs.readFileSync(path.join(ROOT, "components/admin/leads/DualChannelSyncCard.tsx"), "utf8");
  assert.equal(dualSrc.includes("Canonical key:"), false, "DualChannelSyncCard must use plain Matched phone: label");

  // Immutable quote versioning must prevent amount_due drift and preserve PDF metadata
  const verSrc = fs.readFileSync(path.join(ROOT, "lib/quotation/versioning.ts"), "utf8");
  assert.ok(verSrc.includes("leadUpdate.amount_due = Math.max(0, Math.round(newTotal - existingPaid))"), "versioning.ts must recalculate amount_due on revisions");
  assert.ok(verSrc.includes("service_status") && verSrc.includes("preferred_language"), "versioning.ts must carry advisory and locale metadata into v+1 PDFs");

  // Cable ex_gst scaling parity across engine, loose-rate sync, and drift detector
  const peSrc = fs.readFileSync(path.join(ROOT, "lib/pricing-engine.ts"), "utf8");
  assert.ok(peSrc.includes("cost_per_meter: scale(item.cost_per_meter)"), "pricing-engine must scale ex_gst cost_per_meter");
  assert.ok(peSrc.includes("per_piece_price: scale(item.per_piece_price)"), "pricing-engine must scale ex_gst per_piece_price");
  const lrSrc = fs.readFileSync(path.join(ROOT, "lib/vendor/loose-rate-sync.ts"), "utf8");
  assert.ok(lrSrc.includes("item.length_meters"), "loose-rate-sync must read length_meters");
  const drSrc = fs.readFileSync(path.join(ROOT, "lib/quotation-price-drift.ts"), "utf8");
  assert.ok(drSrc.includes("parseCableLengthMeters") && drSrc.includes("cost_per_meter: scale(item.cost_per_meter)"), "quotation-price-drift must reuse parseCableLengthMeters and scale ex_gst cost_per_meter");

  // Yard-to-meter cable safety (90y = 82.296m -> 82m floor, never 90m)
  assert.equal(parseCableLengthMeters({ category: "cable", display_name: "Securelink 3+1 CCTV Cable Copper 90y", length_meters: 90 }), 82);
  assert.equal(parseCableLengthMeters({ category: "cable", display_name: "Multybyte 3+1 Cable (90 Meter Bundle)", length_meters: 90 }), 90);
  const yardRates = computeSyncedLooseRates({ category: "cable", display_name: "Securelink 3+1 CCTV Cable Copper 90y", length_meters: 90, base_cost: 835, margin_percentage: 20 });
  assert.equal(yardRates.divisor, 82);
  assert.equal(yardRates.cost_per_meter, 10.18);
  assert.equal(yardRates.per_meter_price, 12);

  // Paid / converted order revision reason guard
  const revSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/quotes/revise/route.ts"), "utf8");
  assert.ok(revSrc.includes("isProtectedOrder") && revSrc.includes("trimmedNotes.length < 10"), "revise API must require clear reason on paid/converted orders");

  // Smart lead deduplication: blocks accidental double-clicks only, NEVER blocks intentional spec changes
  assert.equal(toCanonicalPhone12("+91 98344 29288"), "919834429288");
  assert.equal(toCanonicalPhone12("09834429288"), "919834429288");
  const fpWireless = buildLeadIntentFingerprint({ mobile: "9834429288", pincode: "412101", camera_count: 8, technology: "Wireless", recording_days: 60 });
  const fpWirelessAgain = buildLeadIntentFingerprint({ mobile: "+919834429288", pincode: "412101", camera_count: 8, technology: "Wireless", recording_days: 60 });
  const fpIp = buildLeadIntentFingerprint({ mobile: "9834429288", pincode: "412101", camera_count: 8, technology: "IP", recording_days: 60 });
  assert.equal(fpWireless, fpWirelessAgain, "Same intent across phone formats must match fingerprint");
  assert.notEqual(fpWireless, fpIp, "Different technology on same site MUST NOT collide");
  const now = 1_800_000_000_000;
  const dupHit = findExactDuplicateLead(
    [{ id: "L1", submission_fingerprint: fpWireless, created_at: new Date(now - 120_000).toISOString(), status: "new" }],
    { fingerprint: fpWirelessAgain, nowMs: now }
  );
  assert.equal(dupHit?.id, "L1", "Double-click within 5 min must reuse existing lead");
  const specChangeHit = findExactDuplicateLead(
    [{ id: "L1", submission_fingerprint: fpWireless, created_at: new Date(now - 60_000).toISOString(), status: "new" }],
    { fingerprint: fpIp, nowMs: now }
  );
  assert.equal(specChangeHit, null, "Intentional Wireless -> IP exploration 1 min later must NEVER be blocked");
  assert.equal(isProtectedPaidLead({ status: "converted", total_payable: 20000, amount_paid: 20000 }), true);
  assert.equal(isProtectedPaidLead({ status: "quoted", total_payable: 20000, amount_paid: 0 }), false);

  // All 4 server write paths + auth-gated customer picker + reversible admin merge API
  for (const rel of [
    "app/actions/lead.ts",
    "app/api/submissions/route.ts",
    "app/api/public/book-survey/route.ts",
    "app/api/bookings/route.ts",
  ]) {
    assert.ok(fs.readFileSync(path.join(ROOT, rel), "utf8").includes("lead-dedup"), `${rel} must use lib/leads/lead-dedup`);
  }
  const eqSrc = fs.readFileSync(path.join(ROOT, "app/api/customer/existing-quotes/route.ts"), "utf8");
  assert.ok(eqSrc.includes("verifyIdToken") && eqSrc.includes("verifySession") && eqSrc.includes("total_cable_length_meters"), "existing-quotes API must be auth-gated and forward cable lengths");
  const mergeSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/leads/merge/route.ts"), "utf8");
  assert.ok(mergeSrc.includes("requireAdminApi") && mergeSrc.includes("merged_into") && mergeSrc.includes("LEAD_MERGE"), "merge API must be admin-only, reversible, and audited");

  // Cable meters must differentiate intent fingerprints (60m vs 120m never collide!)
  const fp60m = buildLeadIntentFingerprint({ mobile: "9834429288", pincode: "302017", camera_count: 4, technology: "HD", recording_days: 7, cabling_done: false, cable_meters: 60 });
  const fp120m = buildLeadIntentFingerprint({ mobile: "9834429288", pincode: "302017", camera_count: 4, technology: "HD", recording_days: 7, cabling_done: false, cable_meters: 120 });
  assert.notEqual(fp60m, fp120m, "Copying same setup with different cable length MUST produce a distinct fingerprint");
  assert.ok(fs.existsSync(path.join(ROOT, "components/wizard/QuickSiteAdjustModal.tsx")), "QuickSiteAdjustModal must exist for 1-screen cable/pincode copy");

  // Universal lead search (amount ranges, spaced phone, district, tech) & non-destructive customer grouping
  const sampleRows: any[] = [
    { id: "1wYeMW", customer_name: "Alanmario", customer_mobile: "9834429288", state: "Maharashtra", district: "Pune", city: "Pune", pincode: "412101", technology: "IP", camera_count: 8, total_payable: 42661, leadStatus: "NEW", status: "new", version_count: 1, createdAt: "2026-12-30T12:42:00Z" },
    { id: "1zVEUh", customer_name: "Alanmario", customer_mobile: "9834429288", state: "Maharashtra", district: "Pune", city: "Pune", pincode: "412101", technology: "Wireless", camera_count: 8, total_payable: 50883, leadStatus: "QUOTED", status: "quoted", version_count: 3, createdAt: "2026-12-27T16:43:00Z" },
    { id: "bZW1Bv", customer_name: "Ranjith", customer_mobile: "8190052852", state: "Tamil Nadu", district: "Chennai", city: "Chennai", pincode: "600078", technology: "HD", camera_count: 7, total_payable: 29866, leadStatus: "QUOTED", status: "quoted", version_count: 2, createdAt: "2026-12-28T16:19:00Z" },
  ];
  assert.equal(matchesLeadSearchQuery(sampleRows[0], "98344 29288"), true);
  assert.equal(matchesLeadSearchQuery(sampleRows[0], "₹42,661"), true);
  assert.equal(matchesLeadSearchQuery(sampleRows[0], ">40k"), true);
  assert.equal(matchesLeadSearchQuery(sampleRows[2], ">40k"), false);
  assert.equal(matchesLeadSearchQuery(sampleRows[1], "45k-55k"), true);
  assert.equal(matchesLeadSearchQuery(sampleRows[2], "chennai hd"), true);
  const grouped = groupLeadsByCustomer(sampleRows);
  assert.equal(grouped.length, 2, "2 Alanmario quotes must group into 1 customer row without hiding either");
  assert.equal(grouped[0].totalQuotes, 2);
  assert.equal(grouped[0].totalVersions, 4);
  assert.equal(grouped[0].bestLead.id, "1zVEUh", "Highest stage (QUOTED) must surface as bestLead");

  // Suspected duplicate helper: null for different tech / paid / deliberate copy; hit only for matching unpaid spec
  assert.equal(findSuspectedDuplicatePair(grouped[0].leads), null, "IP vs Wireless quotes on same PIN must NOT flag as duplicates");
  assert.deepEqual(
    findSuspectedDuplicatePair([
      { id: "dupA", pincode: "302017", camera_count: 4, technology: "HD", leadStatus: "NEW", status: "new", isPaid: false } as any,
      { id: "dupB", pincode: "302017", camera_count: 4, technology: "hd", leadStatus: "QUOTED", status: "quoted", isPaid: false } as any,
    ]),
    { aId: "dupA", bId: "dupB", pincode: "302017", cameraCount: 4, technology: "HD" }
  );
  assert.equal(
    findSuspectedDuplicatePair([
      { id: "paidA", pincode: "302017", camera_count: 4, technology: "HD", leadStatus: "WON", status: "paid", isPaid: true } as any,
      { id: "unpaidB", pincode: "302017", camera_count: 4, technology: "HD", leadStatus: "NEW", status: "new", isPaid: false } as any,
    ]),
    null,
    "Paid/won orders must never be flagged as duplicate pairs"
  );
  assert.equal(
    findSuspectedDuplicatePair([
      { id: "origA", pincode: "302017", camera_count: 4, technology: "HD", leadStatus: "NEW", status: "new", isPaid: false } as any,
      { id: "copyB", pincode: "302017", camera_count: 4, technology: "HD", leadStatus: "NEW", status: "new", isPaid: false, copied_from_lead_id: "origA" } as any,
    ]),
    null,
    "Deliberate Copy for New Site must never be flagged as a duplicate"
  );
});
