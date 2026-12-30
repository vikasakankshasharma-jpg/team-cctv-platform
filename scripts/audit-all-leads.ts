import fs from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";
import { extractLeadLocation } from "../lib/geo/pincode-resolver";

function loadEnvLocal() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

function toIso(v: any): string {
  if (!v) return "";
  if (typeof v.toDate === "function") return v.toDate().toISOString();
  if (typeof v._seconds === "number") return new Date(v._seconds * 1000).toISOString();
  if (typeof v === "string") return v;
  return "";
}

async function main() {
  loadEnvLocal();
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
  const db = admin.firestore();

  const [leadsSnap, quotesSnap, payHistSnap, indSnap] = await Promise.all([
    db.collection("leads").orderBy("created_at", "desc").get(),
    db.collection("quotes").get(),
    db.collection("payment_history").get(),
    db.collection("industrial_leads").count().get(),
  ]);

  const quotesById = new Map<string, any>();
  const top50Quotes = [...quotesSnap.docs]
    .sort((a, b) => Date.parse(toIso(b.data()?.created_at)) - Date.parse(toIso(a.data()?.created_at)))
    .slice(0, 50);
  quotesSnap.docs.forEach((d) => quotesById.set(d.id, { id: d.id, ...d.data() }));

  const payIds = new Set<string>();
  payHistSnap.docs.forEach((d) => {
    const pid = d.data()?.payment_id;
    if (pid) payIds.add(String(pid));
  });

  const allLeadIdSet = new Set(leadsSnap.docs.map((d) => d.id));
  const orphanTop50 = top50Quotes.filter((q) => {
    const lid = String(q.data()?.lead_id || q.data()?.leadId || "");
    return !lid || !allLeadIdSet.has(lid);
  });

  const rows: any[] = [];
  const issueCounts: Record<string, number> = {};
  const addIssue = (arr: string[], code: string) => {
    arr.push(code);
    const key = code.split("(")[0];
    issueCounts[key] = (issueCounts[key] || 0) + 1;
  };

  for (const d of leadsSnap.docs) {
    const x = d.data() || {};
    const qId = String(x.latest_quote_id || x.last_quote_id || x.won_quote_id || x.quote_id || d.id);
    const q = quotesById.get(qId) || null;
    const loc = extractLeadLocation(x, q);
    const isDemo = d.id.startsWith("DEMO_");
    const isTest = Boolean(x.is_test) || ["9999999999", "7777777777", "0000000000", "1234567890"].includes(String(x.mobile_number || "").trim());
    const status = String(x.status || "missing").toLowerCase();
    const total = Number(x.total_payable ?? q?.total_payable ?? q?.pricingSnapshot?.total_payable ?? 0);
    const quoteTotal = Number(q?.total_payable ?? q?.pricingSnapshot?.total_payable ?? 0);
    const paid = Number(x.amount_paid ?? x.paid_amount ?? 0);
    const due = typeof x.amount_due === "number" ? Math.round(x.amount_due) : null;
    const payId = String(x.payment_id || "").trim();
    const name = String(x.customer_name || "").trim();
    const phone = String(x.mobile_number || "").replace(/\D/g, "").slice(-10);
    const issues: string[] = [];

    if (!name || /^(mobiles?|test|unknown|rate|price|prospective client)$/i.test(name)) addIssue(issues, "BAD_NAME");
    if (phone.length !== 10) addIssue(issues, "BAD_PHONE");
    if (!loc.pincode) addIssue(issues, "NO_PIN");
    if (loc.city.toLowerCase() === "unknown" || loc.state.toLowerCase() === "unknown") addIssue(issues, "UNKNOWN_LOC");
    if (!x.geo_state || x.geo_state === "UN") addIssue(issues, "NO_GEO_STATE");
    if (!Array.isArray(x.search_tokens) || x.search_tokens.length === 0) addIssue(issues, "NO_SEARCH_TOKENS");
    if (typeof x.updated_at === "string") addIssue(issues, "STRING_UPDATED_AT");
    if (typeof x.created_at === "string") addIssue(issues, "STRING_CREATED_AT");
    if (q && total > 0 && quoteTotal > 0 && Math.abs(total - quoteTotal) > 1) addIssue(issues, `TOTAL_DRIFT(L:${total}/Q:${quoteTotal})`);
    if (total > 0 && paid > 0 && due !== null && Math.abs(due - Math.max(0, Math.round(total - paid))) > 1) {
      addIssue(issues, `DUE_DRIFT(D:${due}/E:${Math.max(0, Math.round(total - paid))})`);
    }
    if (paid > 0 && total > 0 && paid > total + 1) addIssue(issues, `OVERPAID(P:${paid}/T:${total})`);
    if (payId && !isDemo && !/^pay_(demo|test)/i.test(payId) && !payIds.has(payId)) addIssue(issues, "MISSING_PAY_LEDGER");
    if (!q && !["new", "partial", "whatsapp_in_progress", "lost"].includes(status)) addIssue(issues, "NO_QUOTE_DOC");
    if (q) {
      const items = q.items || q.pricingSnapshot?.items || [];
      const tech = String(q.technology || q.pricingSnapshot?.technology || x.technology_choice || "");
      const hasDvr = items.some((i: any) => /\bdvr\b/i.test(String(i.display_name || i.name || i.product_id || "")));
      const hasNvr = items.some((i: any) => /\bnvr\b/i.test(String(i.display_name || i.name || i.product_id || "")));
      const hasPoe = items.some((i: any) => /\bpoe\b/i.test(String(i.display_name || i.name || i.product_id || "")));
      const hasSmps = items.some((i: any) => /\bsmps\b/i.test(String(i.display_name || i.name || i.product_id || "")));
      if (/^HD$/i.test(tech) && (hasNvr || hasPoe)) addIssue(issues, "TOPOLOGY_MIX_HD_IP");
      if (/^IP$/i.test(tech) && (hasDvr || hasSmps)) addIssue(issues, "TOPOLOGY_MIX_IP_HD");
      const gst = Number(q.gst_amount ?? q.pricingSnapshot?.gst_amount ?? 0);
      if (quoteTotal > 0 && gst <= 0) addIssue(issues, "ZERO_GST");
    }
    if (q && q.total_payable && x.status === "new" && paid > 0) addIssue(issues, "PAID_BUT_STATUS_NEW");

    rows.push({
      id: d.id,
      created: toIso(x.created_at).slice(0, 10),
      name: name || "(empty)",
      phone,
      pin: loc.pincode || "—",
      cityState: [loc.city, loc.stateAbbr].filter(Boolean).join(", ") || "—",
      geo: x.geo_state || "—",
      status,
      source: x.source || "—",
      total,
      paid,
      due,
      hasQ: Boolean(q),
      qId: q ? q.id.slice(0, 10) : "—",
      isDemo,
      isTest,
      issues,
    });
  }

  const outJson = {
    auditedAt: new Date().toISOString(),
    totalLeads: rows.length,
    demoLeads: rows.filter((r) => r.isDemo).length,
    testLeads: rows.filter((r) => r.isTest && !r.isDemo).length,
    realLeads: rows.filter((r) => !r.isDemo && !r.isTest).length,
    industrialLeadsCount: indSnap.data().count,
    orphanQuotesInTop50Count: orphanTop50.length,
    orphanTop50Ids: orphanTop50.map((q) => ({ id: q.id, lead_id: q.data()?.lead_id || null, name: q.data()?.customer_name || null })),
    cleanRealLeads: rows.filter((r) => !r.isDemo && !r.isTest && r.issues.length === 0).length,
    issueCounts,
    rows,
  };
  fs.writeFileSync(
    "C:/Users/hp/.gemini/antigravity/brain/b014c296-0ab4-4b9d-8c6a-bdf473fc7ee5/scratch/all-106-leads-audit.json",
    JSON.stringify(outJson, null, 2),
    "utf8"
  );
  console.log(
    "SUMMARY:",
    JSON.stringify(
      {
        totalLeads: outJson.totalLeads,
        realLeads: outJson.realLeads,
        demoLeads: outJson.demoLeads,
        testLeads: outJson.testLeads,
        cleanRealLeads: outJson.cleanRealLeads,
        orphanQuotesInTop50Count: outJson.orphanQuotesInTop50Count,
        orphanTop50Ids: outJson.orphanTop50Ids,
        industrialLeadsCount: outJson.industrialLeadsCount,
        issueCounts: outJson.issueCounts,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
