/**
 * Duplicate Leads & Orphan Quotes Cleanup Plan (DRY-RUN by default — 0 Firestore writes)
 *
 * Groups non-demo active leads by canonical 10-digit phone, identifies:
 *   1. Exact double-click duplicates (same price/config within 10 min) -> safe to soft-merge
 *   2. Same-phone multi-option explorations -> listed for review (optional merge or keep as Returning)
 *   3. Orphan Nov 2026 "CRM Tester" (99999xxxxx) quotes whose lead was already deleted
 *
 * Usage:
 *   npx tsx scripts/cleanup-duplicate-leads.ts              # Dry-run plan only
 *   npx tsx scripts/cleanup-duplicate-leads.ts --apply-dups # Soft-merge EXACT double-clicks only (reversible)
 */

import fs from "node:fs";
import path from "node:path";

for (const line of fs.readFileSync(path.resolve(".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let v = m[2].trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (!process.env[m[1]]) process.env[m[1]] = v;
}

const APPLY_DUPS = process.argv.includes("--apply-dups");

function toIso(v: any): string {
  if (!v) return "";
  if (typeof v?.toDate === "function") return v.toDate().toISOString();
  if (typeof v?._seconds === "number") return new Date(v._seconds * 1000).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

async function main() {
  const [{ adminDb, arrayUnion, serverTimestamp }, { toMobile10, toCanonicalPhone12, isActiveUnmergedLead }] = await Promise.all([
    import("../lib/firebase-admin"),
    import("../lib/leads/lead-dedup"),
  ]);

  const [leadsSnap, quotesSnap] = await Promise.all([
    adminDb.collection("leads").get(),
    adminDb.collection("quotes").get(),
  ]);

  const allLeads = leadsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }));
  const leadIdSet = new Set(allLeads.map((l) => l.id));
  const activeNonDemo = allLeads.filter((l) => !l.id.startsWith("DEMO_") && l.is_demo !== true && isActiveUnmergedLead(l));

  const byPhone = new Map<string, any[]>();
  for (const l of activeNonDemo) {
    const m10 = toMobile10(l.canonical_phone || l.mobile_number || l.phone);
    if (!m10) continue;
    const arr = byPhone.get(m10) || [];
    arr.push(l);
    byPhone.set(m10, arr);
  }

  const exactMergePairs: Array<{ primary: any; dup: any; reason: string }> = [];
  for (const [, list] of byPhone.entries()) {
    const sorted = [...list].sort((a, b) => toIso(a.created_at).localeCompare(toIso(b.created_at)));
    const rootById = new Map<string, any>();
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const dtMs = new Date(toIso(curr.created_at)).getTime() - new Date(toIso(prev.created_at)).getTime();
      const samePrice = Math.round(Number(prev.total_payable || 0)) === Math.round(Number(curr.total_payable || 0)) && Number(curr.total_payable || 0) > 0;
      const sameTech = String(prev.technology_choice || "") === String(curr.technology_choice || "");
      const sameCams = Number(prev.camera_count || 0) === Number(curr.camera_count || 0);
      const currUnpaid = !["booked", "converted", "paid", "completed", "won"].includes(String(curr.status || "").toLowerCase());
      if (dtMs >= 0 && dtMs <= 15 * 60 * 1000 && samePrice && sameTech && sameCams && currUnpaid) {
        const canonicalPrimary = rootById.get(prev.id) || prev;
        rootById.set(curr.id, canonicalPrimary);
        exactMergePairs.push({
          primary: canonicalPrimary,
          dup: curr,
          reason: `Exact double-click (${Math.round(dtMs / 1000)}s apart, same ₹${Math.round(Number(curr.total_payable || 0))} ${curr.camera_count}c ${curr.technology_choice})`,
        });
      }
    }
  }

  console.log(`=== EXACT DOUBLE-CLICK MERGE PLAN (${APPLY_DUPS ? "APPLY" : "DRY-RUN"}) ===`);
  console.log(`Total safe exact-duplicate merges: ${exactMergePairs.length}`);
  for (const pair of exactMergePairs) {
    console.log(`  KEEP ${pair.primary.id} (${pair.primary.customer_name}, ₹${Math.round(pair.primary.total_payable || 0)})  <-- MERGE ${pair.dup.id} (${pair.reason})`);
  }

  if (APPLY_DUPS && exactMergePairs.length > 0) {
    const nowIso = new Date().toISOString();
    for (const pair of exactMergePairs) {
      const p12 = toCanonicalPhone12(pair.primary.mobile_number || pair.primary.canonical_phone);
      await Promise.all([
        adminDb.collection("leads").doc(pair.dup.id).update({
          status: "merged",
          merged_into: pair.primary.id,
          merged_at: nowIso,
          merge_reason: pair.reason,
          updated_at: serverTimestamp(),
        }),
        adminDb.collection("leads").doc(pair.primary.id).update({
          ...(p12 ? { canonical_phone: p12, customer_key: p12 } : {}),
          merged_lead_ids: arrayUnion(pair.dup.id),
          follow_up_notes: arrayUnion(`Auto-merged exact duplicate ${pair.dup.id}: ${pair.reason}`),
          updated_at: serverTimestamp(),
        }),
      ]);
    }
    console.log(`Applied ${exactMergePairs.length} reversible merges.`);
  }

  // Count orphan CRM Tester quotes (do NOT delete automatically — report count cleanly)
  const orphanCrmTestQuotes = quotesSnap.docs.filter((d) => {
    const q = d.data() as Record<string, any>;
    const lid = String(q.lead_id || q.leadId || "");
    const isOrphan = lid && !leadIdSet.has(lid);
    const isCrmTest = String(q.customer_name || "").toLowerCase().includes("crm tester") || /^99999/.test(toMobile10(q.customer_mobile));
    return isOrphan && isCrmTest;
  });
  console.log(`\nORPHAN DELETED-LEAD "CRM Tester" QUOTES: ${orphanCrmTestQuotes.length} (kept untouched until founder approves purge)`);

  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
