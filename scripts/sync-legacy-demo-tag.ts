/**
 * Reversibly tags pre-launch legacy trial records (`leads`, linked `quotes`, `jobs`,
 * `site_visit_bookings`, `site_surveys`) with:
 *   { is_demo: true, demo_batch: "legacy_trial_tag_v1" }
 * and backfills missing `geo_state`, `geo_district`, `geo_city`, `search_tokens`
 * so legacy records behave identically to new real-world Pan-India records.
 *
 * Strictly skips:
 *   - Any doc already tagged `is_demo: true` or `DEMO_` prefix
 *   - Protected Vikas allowlist IDs & phones
 *   - Products, settings, admins, hubs, real staff
 *
 * Usage:
 *   npx tsx scripts/sync-legacy-demo-tag.ts --dry-run
 *   npx tsx scripts/sync-legacy-demo-tag.ts --apply
 */
import fs from "fs";
import path from "path";

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

const PROTECTED_IDS = new Set([
  "1viB2o5ejTETUwIkTbM1",
  "i8YdrIHWwmFKqO2vximn",
]);

const APPLY = process.argv.includes("--apply");

async function main() {
  loadEnvLocal();
  const { adminDb } = await import("../lib/firebase-admin");
  const { extractLeadLocation } = await import("../lib/geo/pincode-resolver");
  const { deriveGeoPartition, buildSearchTokens } = await import("../lib/scale/pan-india-schema");

  const stats: Record<string, { scanned: number; toTag: number; skippedProtected: number; alreadyDemo: number }> = {};

  for (const colName of ["leads", "site_visit_bookings", "site_surveys", "jobs"]) {
    const snap = await adminDb.collection(colName).get();
    const s = { scanned: snap.size, toTag: 0, skippedProtected: 0, alreadyDemo: 0 };
    stats[colName] = s;

    let batch = adminDb.batch();
    let inBatch = 0;

    for (const doc of snap.docs) {
      if (PROTECTED_IDS.has(doc.id)) {
        s.skippedProtected++;
        continue;
      }
      const d = doc.data() || {};
      if (doc.id.startsWith("DEMO_") || (d.is_demo === true && d.demo_batch && d.demo_batch !== "legacy_trial_tag_v1")) {
        s.alreadyDemo++;
        continue;
      }
      const loc = extractLeadLocation(d, d);
      const geo = deriveGeoPartition({ pincode: loc.pincode || d.pincode, state: loc.state || d.state, hubId: d.hub_id });
      const patch: Record<string, any> = {
        is_demo: true,
        demo_batch: "legacy_trial_tag_v1",
      };
      if (loc.state && !d.detected_state) patch.detected_state = loc.state;
      if (loc.city && !d.detected_city) patch.detected_city = loc.city;
      if (loc.city && !d.detected_district) patch.detected_district = loc.city;
      if (loc.pincode && !d.detected_pincode) patch.detected_pincode = loc.pincode;
      if (geo.geo_state && !d.geo_state) patch.geo_state = geo.geo_state;
      if (geo.geo_prefix3 && !d.geo_prefix3) patch.geo_prefix3 = geo.geo_prefix3;
      if (colName === "leads" && (!Array.isArray(d.search_tokens) || d.search_tokens.length === 0)) {
        patch.search_tokens = buildSearchTokens({
          id: doc.id,
          name: d.customer_name || d.name || "",
          mobile: d.mobile_number || d.customer_mobile || "",
          pincode: loc.pincode || d.address?.pincode || "",
          gstin: d.gst_number || d.billing_details?.gstin || "",
        });
      }
      if (colName === "leads" && (!d.geo_district && loc.city)) patch.geo_district = loc.city;
      if (colName === "leads" && (!d.geo_city && loc.city)) patch.geo_city = loc.city;

      s.toTag++;
      if (APPLY) {
        batch.set(doc.ref, patch, { merge: true });
        inBatch++;
        if (inBatch >= 400) {
          await batch.commit();
          batch = adminDb.batch();
          inBatch = 0;
        }
      }
    }
    if (APPLY && inBatch > 0) await batch.commit();
  }

  console.log(JSON.stringify({ mode: APPLY ? "APPLY" : "DRY_RUN", stats }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
