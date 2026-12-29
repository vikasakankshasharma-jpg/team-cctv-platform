import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const LOCALES_DIR = path.join(ROOT, "lib", "i18n", "locales");
const TOURS_DIR = path.join(ROOT, "locales", "tours");
const LOCALE_CODES = ["en", "hi", "mr", "gu", "ta", "te", "kn", "bn", "ml", "pa", "or"] as const;

function parseLocaleEntries(filePath: string): Map<string, string> {
  const txt = fs.readFileSync(filePath, "utf8");
  const map = new Map<string, string>();
  const re = /^\s*"([^"]+)"\s*:\s*"((?:\\.|[^"\\])*)"/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(txt))) {
    map.set(m[1], m[2]);
  }
  return map;
}

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return Array.from(new Set(matches)).sort();
}

const BANNED_TIER_RE = /\b(Pro Elite|Smart Plus|Essential Package|Value Tier|Elite Plan)\b/i;
const BANNED_WARRANTY_RE = /\b2\s*years?\s+onsite\s+warranty\b/i;
const SYNTHETIC_HINDI_RE = /(अनुशंसित|विन्यास|प्रमाणीकरण|निष्पादन|संलग्न)/;

test("all 11 language dictionaries maintain 100% key parity with en.ts", () => {
  const enMap = parseLocaleEntries(path.join(LOCALES_DIR, "en.ts"));
  assert.ok(enMap.size >= 4000, `Expected >= 4000 en keys, got ${enMap.size}`);

  for (const code of LOCALE_CODES) {
    if (code === "en") continue;
    const map = parseLocaleEntries(path.join(LOCALES_DIR, `${code}.ts`));
    const missing = [...enMap.keys()].filter((k) => !map.has(k));
    assert.equal(missing.length, 0, `${code}.ts missing keys: ${missing.slice(0, 5).join(", ")}`);
  }
});

test("all 11 language dictionaries & 11 tour JSONs block banned tiers, warranty copy & synthetic Hindi", () => {
  for (const code of LOCALE_CODES) {
    const map = parseLocaleEntries(path.join(LOCALES_DIR, `${code}.ts`));
    for (const [k, v] of map.entries()) {
      assert.equal(BANNED_TIER_RE.test(v), false, `${code}.ts key "${k}" has banned tier word: ${v}`);
      assert.equal(BANNED_WARRANTY_RE.test(v), false, `${code}.ts key "${k}" has banned warranty phrase: ${v}`);
      assert.equal(SYNTHETIC_HINDI_RE.test(v), false, `${code}.ts key "${k}" has bureaucratic Hindi: ${v}`);
    }

    const tourPath = path.join(TOURS_DIR, `${code}.json`);
    if (fs.existsSync(tourPath)) {
      const raw = fs.readFileSync(tourPath, "utf8");
      assert.equal(BANNED_TIER_RE.test(raw), false, `tours/${code}.json has banned tier word`);
      assert.equal(BANNED_WARRANTY_RE.test(raw), false, `tours/${code}.json has banned warranty phrase`);
      assert.equal(SYNTHETIC_HINDI_RE.test(raw), false, `tours/${code}.json has bureaucratic Hindi`);
    }
  }
});

test("placeholder tokens ({amt}, {name}, etc.) match en.ts across all 11 languages", () => {
  const enMap = parseLocaleEntries(path.join(LOCALES_DIR, "en.ts"));
  const mismatches: string[] = [];

  for (const code of LOCALE_CODES) {
    if (code === "en") continue;
    const map = parseLocaleEntries(path.join(LOCALES_DIR, `${code}.ts`));
    for (const [k, enVal] of enMap.entries()) {
      const val = map.get(k);
      if (val === undefined) continue;
      const enPh = extractPlaceholders(enVal).join(",");
      const trPh = extractPlaceholders(val).join(",");
      if (enPh !== trPh) {
        mismatches.push(`${code}:${k} (en:[${enPh}] vs ${code}:[${trPh}])`);
      }
    }
  }

  assert.equal(
    mismatches.length,
    0,
    `Placeholder mismatches found (${mismatches.length}): ${mismatches.slice(0, 10).join("; ")}`
  );
});

test("tracked admin & WhatsApp Hub screens stay free of stiff developer jargon", () => {
  const guardedFiles: Array<{ rel: string; banned: RegExp[] }> = [
    { rel: "components/admin/settings/tabs/CommunicationsTab.tsx", banned: [/WhatsApp Orchestration/i, /Dynamic Message Payload/i] },
    { rel: "components/admin/ProductModal.tsx", banned: [/Resolution Payload/i] },
    { rel: "components/admin/settings/tabs/SystemTab.tsx", banned: [/re-querying Firestore/i] },
    { rel: "components/admin/BulkImportExport.tsx", banned: [/Writing to Firestore/i, /Firestore has been updated/i] },
    { rel: "components/admin/ProductEnrichmentClient.tsx", banned: [/updates to Firestore/i] },
    { rel: "components/admin/analytics/TourPerformanceWidget.tsx", banned: [/funnel telemetry/i, /tour telemetry/i, /Funnel Telemetry/i] },
    { rel: "app/(admin)/admin/analytics/funnel/page.tsx", banned: [/drop-off telemetry/i] },
    { rel: "components/admin/leads/ChannelHandoffsTab.tsx", banned: [/>\s*Latency\s*</i] },
    { rel: "components/whatsapp-hub/WhatsAppAdminHub.tsx", banned: [/session telemetry/i] },
    { rel: "app/(admin)/admin/products/page.tsx", banned: [/Dual IP ONVIF Streams/i] },
    { rel: "app/(admin)/admin/bookings/page.tsx", banned: [/Firestore Free Spark Quota/i] },
    { rel: "components/admin/ProfitabilityAnalyticsClient.tsx", banned: [/Firestore Free Spark Quota/i] },
    { rel: "components/admin/finance/BillingDashboardClient.tsx", banned: [/GCP Telemetry/i, /cloud telemetry/i, /Database Telemetry/i] },
    { rel: "components/admin/finance/DashboardCostPulseCard.tsx", banned: [/billing telemetry/i] },
    { rel: "components/admin/leads/DeleteQuoteModal.tsx", banned: [/documents from Firestore/i] },
    { rel: "components/admin/leads/LeadsSnapshotShell.tsx", banned: [/Cached Telemetry/i, /Spark Quota/i, /canonical mobile number/i, /canonical phone/i] },
  ];

  for (const g of guardedFiles) {
    const src = fs.readFileSync(path.join(ROOT, g.rel), "utf8");
    for (const re of g.banned) {
      assert.equal(re.test(src), false, `${g.rel} still contains disallowed jargon matching ${re}`);
    }
  }
});

test("admin locale keys stay free of dev jargon, scrape claims & false AI wording", () => {
  const adminKeyGuards: Array<{ key: string; banned: RegExp[] }> = [
    { key: "adm_dash_quota_t", banned: [/Cached Telemetry/i, /Spark Quota/i, /Firestore/i] },
    { key: "adm_dash_quota_d", banned: [/Google Cloud Firestore/i, /Spark Plan/i, /operational metrics/i] },
    { key: "adm_leads_live_sync", banned: [/Firestore Pipeline/i] },
    { key: "adm_qm_del_perm_d", banned: [/from Firestore/i] },
    { key: "adm_vi_empty_stag", banned: [/\bScrape\b/i, /ஸ்க்ரேப்|স্ক্র্যাপ|ସ୍କ୍ରାପ୍|ಸ್ಕ್ರೇಪ್|സ്ക്രേപ്പ്|స్క్రేప్/] },
    { key: "adm_vi_sub", banned: [/\bScrape\b/i, /normalization/i, /ஸ்க்ரேப்பிங்|স্ক্র্যাপ|ସ୍କ୍ରାପିଂ|ಸ್ಕ್ರೇಪಿಂಗ್|സ്ക്രേപ്പിംഗ്|స్క్రేపింగ్/, /AI\s*(?:न|से|नर|नो|स|क्र|नॉ|ନ|ਸ|சீ|న)/] },
  ];

  for (const code of LOCALE_CODES) {
    const map = parseLocaleEntries(path.join(LOCALES_DIR, `${code}.ts`));
    for (const g of adminKeyGuards) {
      const val = map.get(g.key);
      assert.ok(val !== undefined, `${code}.ts missing guarded key "${g.key}"`);
      for (const re of g.banned) {
        assert.equal(re.test(val), false, `${code}.ts key "${g.key}" matched disallowed pattern ${re}: ${val}`);
      }
    }
  }
});

test("all 11 languages keep unified ₹712 EMI copy without stale ₹649 or unverified EMI promises", () => {
  const STALE_649_RE = /(?:₹|Rs\.?\s*)(?:649|৬৪৯|୬୪୯|६४९|૬૪૯|௬௪௯|౬౪౯|೬೪೯|൬൪൯|੬੪੯)/;
  const FALSE_EMI_RE = /(No[- ]Cost EMI|Zero foreclosure|Instant bank approval|नो कॉस्ट EMI|নো কস্ট EMI|નો કોસ્ટ EMI|నో కాస్ట్ EMI|நோ-காஸ்ட் EMI|നോ കോസ്റ്റ് EMI|नो कॉस्ट|ନୋ କଷ୍ଟ|ਨੋ ਕੌਸਟ|फोरक्लोज़र|ফোরক্লোজার|ફોરક્લોઝર|ஃபோர்குளோஷர்|ఫోర్‌క్లోజర్|ഫോർക്ലോഷർ|फोरक्लोजर|ଫୋରକ୍ଲୋଜର|ਫੋਰਕਲੋਜ਼ਰ|ಫೋರ್‌ಕ್ಲೋಸರ್)/i;

  for (const code of LOCALE_CODES) {
    const map = parseLocaleEntries(path.join(LOCALES_DIR, `${code}.ts`));
    for (const key of ["land_pill_emi", "tag_emi_desc", "faq_3_a"]) {
      const val = map.get(key) || "";
      assert.equal(STALE_649_RE.test(val), false, `${code}.ts key "${key}" still has stale ₹649: ${val}`);
    }
    for (const key of ["emi_zero_title", "qrc_convert_emi", "qrc_instant_approval", "qrc_zero_foreclosure"]) {
      const val = map.get(key) || "";
      assert.equal(FALSE_EMI_RE.test(val), false, `${code}.ts key "${key}" has unverified EMI promise: ${val}`);
    }
  }
});
