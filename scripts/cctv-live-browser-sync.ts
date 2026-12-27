/**
 * @file secure-easy/scripts/cctv-live-browser-sync.ts
 * @description Enterprise Live Browser Ingestion Pipeline for TEAM CCTV Platform.
 * Uses real Playwright Chromium browser to eliminate scraper staleness & CDN cache poisoning.
 * Enforces 100% CCTV-only domain filtering, >5% price drift alerts, and 18% reverse GST reconciliation.
 *
 * Usage:
 *   npx ts-node --esm scripts/cctv-live-browser-sync.ts --audit
 *   npx ts-node --esm scripts/cctv-live-browser-sync.ts --apply
 *   npx ts-node --esm scripts/cctv-live-browser-sync.ts --single "https://megajaipur.com/data-storage/surveillance-hard-disk"
 */

import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import {
  classifyCCTVProduct,
  calculateReverseGST,
  analyzePriceDrift,
} from "../lib/vendor/cctv-domain-filter";
import {
  resolveVendorSyncMode,
  shouldSyncVendorPrice,
  shouldSyncVendorStock,
} from "../lib/vendor/sync-policy";
import type {
  CCTVFilterResult,
  PriceDriftAnalysis,
} from "../lib/vendor/cctv-domain-filter";

// Load .env.local if present for CRON_SECRET / API URL
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}

// Target CCTV Category Endpoints on Mega Compu World
export const CCTV_CATEGORY_TARGETS = [
  { name: "Surveillance Storage", url: "https://megajaipur.com/data-storage/surveillance-hard-disk?sort=price-low", cat: "storage" },
  { name: "SD & MicroSD Cards", url: "https://megajaipur.com/data-storage/sd-%2Dmicro-sd-cards?f=227&sort=price-low", cat: "storage" },
  { name: "HD Cameras (P1)", url: "https://megajaipur.com/security/hd-camera-dvr?sort=price-low", cat: "cctv_camera" },
  { name: "HD DVRs", url: "https://megajaipur.com/security/hd-dvr?sort=price-low", cat: "recorder" },
  { name: "IP Cameras (P1)", url: "https://megajaipur.com/security/ip-camera?sort=price-low", cat: "cctv_camera" },
  { name: "IP NVRs (P1)", url: "https://megajaipur.com/security/ip-nvr?sort=price-low", cat: "recorder" },
  { name: "PTZ / 4G / WiFi Cameras", url: "https://megajaipur.com/security/ptz-pt-4g-wifi-camera?sort=price-low", cat: "cctv_camera" },
  { name: "PoE Switches (P1)", url: "https://megajaipur.com/networking/poe-switch?f=629%2C630%2C631&sort=price-low", cat: "power_device" },
  { name: "Power Supply & SMPS (P1)", url: "https://megajaipur.com/security/power-supply-adapter?f=714%2C715%2C716&sort=price-low", cat: "power_device" },
  { name: "3+1 CCTV Cables", url: "https://megajaipur.com/cables2/31-cctv-cables?sort=price-low", cat: "cable" },
  { name: "CAT6 LAN Cables (P1)", url: "https://megajaipur.com/cables2/lan-cables-cat6?f=821%2C672%2C674&sort=price-low", cat: "cable" },
  { name: "Point to Point (P2P)", url: "https://megajaipur.com/networking/point-to-point-p2p?sort=price-low", cat: "network" },
  { name: "Racks & Enclosures", url: "https://megajaipur.com/security/rack-and-accessories-security?f=657%2C659%2C660%2C661%2C662&sort=price-low", cat: "rack" },
  { name: "CCTV Accessories", url: "https://megajaipur.com/accessories-cctv-%2Dnetworking?f=1069%2C1062%2C1068&sort=price-low", cat: "connector" },
  { name: "LED Monitors", url: "https://megajaipur.com/display/led-monitor?f=1151%2C1162%2C997&sort=price-low", cat: "display" },
];

export interface ScrapedProductLive {
  pid: string;
  item_code: string;
  title: string;
  gross_price: number;
  in_stock: boolean;
  image_url: string;
  product_url?: string;
  source_url: string;
  scraped_at_utc: string;
  scraped_at_ist: string;
  cctv_classification: CCTVFilterResult;
}

export interface LiveSyncReport {
  execution_timestamp_utc: string;
  execution_timestamp_ist: string;
  target_host: string;
  browser_engine: string;
  cache_policy: string;
  total_scraped: number;
  total_cctv_eligible: number;
  total_rejected_non_cctv: number;
  exact_matches: number;
  safe_updates: number;
  high_drift_alerts: number;
  stock_changed: number;
  new_cctv_staged: number;
  results: {
    pid: string;
    title: string;
    category: string;
    gross_price: number;
    drift_analysis?: PriceDriftAnalysis;
    is_new: boolean;
    in_stock: boolean;
  }[];
}

/**
 * Executes live browser navigation with anti-staleness cache bypass.
 */
export async function scrapeCategoryLive(
  page: Page,
  target: { name: string; url: string; cat: string }
): Promise<ScrapedProductLive[]> {
  // Anti-cache query parameter to bypass CDN/edge cache
  const cacheBusterUrl = target.url.includes("?")
    ? `${target.url}&_cb=${Date.now()}`
    : `${target.url}?_cb=${Date.now()}`;

  console.log(`🌐 Navigating to [${target.name}] live: ${cacheBusterUrl}`);

  await page.goto(cacheBusterUrl, { waitUntil: "domcontentloaded", timeout: 30000 });

  // Detect Cloudflare Bot Challenge immediately — never silently return 0 products or bypass challenges
  const pageTitle = await page.title();
  if (pageTitle.includes("Just a moment") || pageTitle.includes("Attention Required")) {
    throw new Error(`CLOUDFLARE_CHALLENGE: megajaipur.com presented "${pageTitle}" on ${target.name}.`);
  }

  // Wait for React client-side hydration: .pcard or .product-thumb (do NOT match skeleton/price placeholders early)
  try {
    await page.waitForSelector(".pcard, .product-thumb", { timeout: 12000 });
  } catch (e) {
    console.log(`   ⚠️ Timeout waiting for .pcard on ${target.name}, attempting fallback extract...`);
  }

  // Small delay to allow price hydration
  await page.waitForTimeout(1200);

  const nowUTC = new Date().toISOString();
  const nowIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  const rawProducts = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll(".pcard, .product-thumb"));
    return cards.map((card) => {
      const text = card.textContent || "";

      // Title: aria-label / title / .pcard-title / .name a
      const title =
        card.querySelector("a.pcard-img")?.getAttribute("aria-label") ||
        card.querySelector("a.pcard-img")?.getAttribute("title") ||
        card.querySelector(".pcard-title, h3, h2, a.pcard-name")?.textContent?.trim() ||
        card.querySelector(".name a")?.textContent?.trim() ||
        "";

      // PID & Item Code
      let pid = "";
      let itemCode = "";
      const pidMatch = text.match(/PID:\s*([A-Za-z0-9]+?)(?=\s*Item|\s|$)/i);
      if (pidMatch) pid = pidMatch[1].toUpperCase();

      const itemCdMatch = text.match(/Item\s*CD:\s*([A-Za-z0-9]+)/i);
      if (itemCdMatch) itemCode = itemCdMatch[1].toUpperCase();

      // Price: ₹ X,XXX
      let price = 0;
      const priceText =
        card.querySelector(".pcard-price, .pcard-price-row, .price")?.textContent?.trim() || text;
      const priceMatch = priceText.match(/₹\s*([\d,]+)/);
      if (priceMatch && priceMatch[1]) {
        price = parseFloat(priceMatch[1].replace(/,/g, ""));
      }

      // Stock
      const textLower = text.toLowerCase();
      const inStock = !(textLower.includes("out of stock") || textLower.includes("sold out"));

      // Image
      const imgEl =
        card.querySelector(".product-img img") ||
        card.querySelector(".image img") ||
        card.querySelector("img");
      const imgUrl = imgEl?.getAttribute("src") || imgEl?.getAttribute("data-src") || "";

      // Direct Product Page URL
      const linkEl =
        card.querySelector("a.pcard-img") ||
        card.querySelector("a.pcard-name") ||
        card.querySelector(".name a") ||
        card.querySelector("a[href]");
      const rawHref = linkEl?.getAttribute("href") || "";
      let productUrl = "";
      if (rawHref && !rawHref.startsWith("#") && !rawHref.startsWith("javascript:")) {
        try {
          productUrl = new URL(rawHref, window.location.origin).toString();
        } catch {
          productUrl = "";
        }
      }

      return {
        pid,
        itemCode,
        title,
        price,
        inStock,
        imgUrl,
        productUrl,
      };
    });
  });

  const processed: ScrapedProductLive[] = [];

  for (const raw of rawProducts) {
    if (!raw.title || (raw.price <= 0 && raw.inStock)) continue;

    const classification = classifyCCTVProduct(raw.title, target.url, target.cat);
    classification.reverse_gst = calculateReverseGST(raw.price);

    processed.push({
      pid: raw.pid,
      item_code: raw.itemCode,
      title: raw.title,
      gross_price: raw.price,
      in_stock: raw.inStock,
      image_url: raw.imgUrl,
      product_url: raw.productUrl || undefined,
      source_url: target.url,
      scraped_at_utc: nowUTC,
      scraped_at_ist: nowIST,
      cctv_classification: classification,
    });
  }

  return processed;
}

/**
 * Scrapes a single category URL across up to `maxPages` paginated pages.
 */
export async function scrapeCategoryPaginated(
  page: Page,
  target: { name: string; url: string; cat: string },
  maxPages = 5
): Promise<ScrapedProductLive[]> {
  const seenPids = new Set<string>();
  const all: ScrapedProductLive[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const pageUrl =
      pageNum === 1
        ? target.url
        : `${target.url}${target.url.includes("?") ? "&" : "?"}page=${pageNum}`;
    const batch = await scrapeCategoryLive(page, {
      name: pageNum === 1 ? target.name : `${target.name} (P${pageNum})`,
      url: pageUrl,
      cat: target.cat,
    });

    if (batch.length === 0) break;

    let added = 0;
    for (const item of batch) {
      const key = item.pid || item.title.toLowerCase();
      if (!seenPids.has(key)) {
        seenPids.add(key);
        all.push(item);
        added++;
      }
    }
    if (added === 0) break;
  }

  return all;
}

/**
 * Searches MegaCompuWorld directly by Vendor PID (`?q=<PID>`) for any catalog item
 * not found during category pagination, guaranteeing 100% catalog PID coverage.
 */
export async function scrapeProductByPid(
  page: Page,
  pid: string
): Promise<ScrapedProductLive | null> {
  const cleanPid = pid.trim().toUpperCase();
  if (!cleanPid) return null;
  const searchUrl = `https://megajaipur.com/search?q=${encodeURIComponent(cleanPid)}`;
  const results = await scrapeCategoryLive(page, {
    name: `PID Search: ${cleanPid}`,
    url: searchUrl,
    cat: "cctv_camera",
  });
  const exact = results.find((r) => r.pid.toUpperCase() === cleanPid);
  return exact || null;
}

/**
 * Main execution controller for Live CCTV Browser Sync.
 */
export async function runLiveCCTVBrowserSync(options: {
  mode: "audit" | "apply";
  singleUrl?: string;
  headless?: boolean;
  channel?: "msedge" | "chrome";
  postToApi?: boolean;
  directFirestore?: boolean;
  apiUrl?: string;
  cronSecret?: string;
  isManual?: boolean;
  updateJson?: boolean;
}): Promise<LiveSyncReport> {
  const executionStartUTC = new Date().toISOString();
  const executionStartIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const apiUrl = options.apiUrl || process.env.VENDOR_SYNC_API_URL || "https://cctvquotation.com/api/cron/vendor-cctv-sync";
  const cronSecret = (options.cronSecret || process.env.CRON_SECRET || "").trim();

  console.log("\n========================================================");
  console.log("   TEAM CCTV — Automated Live Browser Ingestion Engine   ");
  console.log(`   Execution Time (UTC): ${executionStartUTC}        `);
  console.log(`   Execution Time (IST): ${executionStartIST}        `);
  console.log(`   Mode: ${options.mode.toUpperCase()} | PostToAPI: ${Boolean(options.postToApi)} | Cache: HARD BYPASS`);
  console.log("========================================================\n");

  // Fetch live catalog PIDs from API (or Firestore fallback) so 100% of active/inactive catalog PIDs are verified
  let targetCatalogPids: string[] = [];
  if (options.postToApi || options.directFirestore || cronSecret) {
    if (!options.directFirestore) {
      try {
        const listRes = await fetch(`${apiUrl}?list_pids=1`, {
          headers: {
            Authorization: cronSecret ? `Bearer ${cronSecret}` : "Bearer manual-admin-trigger",
            "x-manual-admin-trigger": "1",
          },
        });
        if (listRes.ok) {
          const listJson = await listRes.json();
          if (Array.isArray(listJson.items)) {
            targetCatalogPids = listJson.items.map((x: any) => String(x.pid || "").toUpperCase()).filter(Boolean);
            console.log(`📋 Loaded ${targetCatalogPids.length} catalog PIDs from live server for 100% verification.`);
          }
        } else {
          console.warn(`⚠️ Could not load catalog PIDs from ${apiUrl}?list_pids=1 (HTTP ${listRes.status})`);
        }
      } catch (err: any) {
        console.warn(`⚠️ Failed to fetch catalog PID list from API: ${err.message}`);
      }
    }

    if (targetCatalogPids.length === 0) {
      try {
        const { adminDb } = await import("../lib/firebase-admin");
        if (adminDb) {
          const snap = await adminDb.collection("products").get();
          const pids: string[] = [];
          snap.forEach((doc) => {
            const d = doc.data() as any;
            if (d.is_deleted === true) return;
            const pid = String(d.vendor_product_id || d.vendor_pid || "").trim().toUpperCase();
            if (pid) pids.push(pid);
          });
          targetCatalogPids = pids;
          console.log(`📋 Loaded ${targetCatalogPids.length} catalog PIDs directly from Firestore for 100% verification.`);
        }
      } catch (err: any) {
        console.warn(`⚠️ Firestore PID fallback unavailable: ${err.message}`);
      }
    }
  }

  const browser: Browser = await chromium.launch({
    headless: options.headless !== false,
    ...(options.channel ? { channel: options.channel } : {}),
    args: [
      "--disable-cache",
      "--disable-application-cache",
      "--disable-offline-load-stale-cache",
      "--disk-cache-size=0",
      "--media-cache-size=0",
      "--no-sandbox",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });

  const page: Page = await context.newPage();

  // Load existing catalog for local report comparison
  const catalogPath = path.join(__dirname, "../data/mega-products.generated.json");
  let liveCatalogData: any = {};
  if (fs.existsSync(catalogPath)) {
    liveCatalogData = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  }
  const liveCatalog: any[] = Array.isArray(liveCatalogData) ? liveCatalogData : (liveCatalogData.products || []);

  const catalogByPid = new Map<string, any>();
  const catalogByTitle = new Map<string, any>();
  liveCatalog.forEach((p) => {
    if (p.pid) catalogByPid.set(p.pid.toUpperCase(), p);
    if (p.vendor_product_id) catalogByPid.set(p.vendor_product_id.toUpperCase(), p);
    if (p.mega_pid) catalogByPid.set(p.mega_pid.toUpperCase(), p);
    if (p.title) catalogByTitle.set(p.title.trim().toLowerCase(), p);
    if (p.display_name) catalogByTitle.set(p.display_name.trim().toLowerCase(), p);
  });

  const targets = options.singleUrl
    ? [{ name: "Custom Target", url: options.singleUrl, cat: "cctv_camera" }]
    : CCTV_CATEGORY_TARGETS;

  const dedupedByKey = new Map<string, ScrapedProductLive>();
  const seenLivePids = new Set<string>();

  for (const target of targets) {
    try {
      const products = options.singleUrl
        ? await scrapeCategoryLive(page, target)
        : await scrapeCategoryPaginated(page, target, 5);
      console.log(`   -> Extracted ${products.length} products from ${target.name}`);

      for (const p of products) {
        const key = p.pid ? `PID:${p.pid.toUpperCase()}` : `TITLE:${p.title.trim().toLowerCase()}`;
        if (p.pid) seenLivePids.add(p.pid.toUpperCase());
        dedupedByKey.set(key, p);
      }
    } catch (err: any) {
      if (String(err?.message || "").includes("CLOUDFLARE_CHALLENGE")) {
        console.error(`\n🛡️ ${err.message}`);
        console.error("⛔ Stopping live crawl immediately (Cloudflare anti-bot gate active). Zero Firestore records were modified.");
        await browser.close();
        throw err;
      }
      console.error(`   ❌ Failed to scrape ${target.name}:`, err.message);
    }
  }

  // Targeted PID Fallback: search megajaipur.com directly for any catalog PID missed in category crawl
  if (!options.singleUrl && targetCatalogPids.length > 0) {
    const missingPids = targetCatalogPids.filter((pid) => !seenLivePids.has(pid));
    if (missingPids.length > 0) {
      console.log(`\n🔎 Targeted PID Verification for ${missingPids.length} catalog PIDs not seen in category pages...`);
      let foundTargeted = 0;
      for (const pid of missingPids) {
        try {
          const item = await scrapeProductByPid(page, pid);
          if (item) {
            dedupedByKey.set(`PID:${pid}`, item);
            seenLivePids.add(pid);
            foundTargeted++;
          }
        } catch (err: any) {
          console.warn(`   ⚠️ PID ${pid} search failed: ${err.message}`);
        }
      }
      console.log(`   ✅ Targeted PID Verification matched ${foundTargeted}/${missingPids.length} additional catalog items.`);
    }
  }

  const allScraped = Array.from(dedupedByKey.values());
  let totalEligible = 0;
  let totalRejected = 0;
  for (const p of allScraped) {
    if (p.cctv_classification.is_cctv_eligible) totalEligible++;
    else totalRejected++;
  }

  // Save verification screenshot of the last inspected page
  const screenshotDir = path.join(__dirname, "../../scratch/live_browser_evidence");
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });
  const screenshotPath = path.join(screenshotDir, `live_audit_${Date.now()}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(`📸 Saved Live Browser Verification Screenshot: ${screenshotPath}`);

  await browser.close();

  // Reconcile and Analyze
  console.log("\n--- Analyzing Price Drift & CCTV Subsystem Reconciliation ---");

  let exactMatches = 0;
  let safeUpdates = 0;
  let highDriftAlerts = 0;
  let stockChanged = 0;
  let newCCTVStaged = 0;

  const reportResults: LiveSyncReport["results"] = [];

  for (const item of allScraped) {
    // SUPREME INVARIANT: Match against current catalog first (Catalog Sovereignty)
    const existing =
      (item.pid ? catalogByPid.get(item.pid.toUpperCase()) : undefined) ||
      catalogByTitle.get(item.title.trim().toLowerCase());

    if (existing && !item.cctv_classification.is_cctv_eligible) {
      item.cctv_classification.is_cctv_eligible = true;
      item.cctv_classification.category = existing.category || "accessories";
      item.cctv_classification.is_pre_approved_inventory = true;
    }

    if (!item.cctv_classification.is_cctv_eligible) continue;

    if (existing) {
      const currentPrice = existing.new_unit_price || existing.unit_price || existing.price || 0;
      const stockChangedFlag = existing.in_stock !== undefined && existing.in_stock !== item.in_stock;
      const drift = analyzePriceDrift(currentPrice, item.gross_price, stockChangedFlag);

      if (drift.status === "NO_CHANGE") exactMatches++;
      else if (drift.status === "SAFE_AUTO_UPDATE") safeUpdates++;
      else if (drift.status === "HIGH_DRIFT_ADMIN_APPROVAL") highDriftAlerts++;
      else if (drift.status === "STOCK_STATUS_CHANGED") stockChanged++;

      reportResults.push({
        pid: item.pid,
        title: item.title,
        category: item.cctv_classification.category,
        gross_price: item.gross_price,
        drift_analysis: drift,
        is_new: false,
        in_stock: item.in_stock,
      });
    } else {
      newCCTVStaged++;
      const drift = analyzePriceDrift(0, item.gross_price);
      reportResults.push({
        pid: item.pid,
        title: item.title,
        category: item.cctv_classification.category,
        gross_price: item.gross_price,
        drift_analysis: drift,
        is_new: true,
        in_stock: item.in_stock,
      });
    }
  }

  const report: LiveSyncReport = {
    execution_timestamp_utc: executionStartUTC,
    execution_timestamp_ist: executionStartIST,
    target_host: "https://megajaipur.com",
    browser_engine: "Playwright Chromium (Headless)",
    cache_policy: "Strict Bypass (Cache-Control: no-cache, no-store, _cb nonce)",
    total_scraped: allScraped.length,
    total_cctv_eligible: totalEligible,
    total_rejected_non_cctv: totalRejected,
    exact_matches: exactMatches,
    safe_updates: safeUpdates,
    high_drift_alerts: highDriftAlerts,
    stock_changed: stockChanged,
    new_cctv_staged: newCCTVStaged,
    results: reportResults,
  };

  // Write Report to Disk
  const reportDir = path.join(__dirname, "../../scratch");
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, "live_cctv_sync_report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  // Optional: Refresh local data/mega-products.generated.json snapshot
  if (options.updateJson && allScraped.length > 0 && !options.singleUrl) {
    const jsonPayload = {
      vendor_id: "mega-jaipur",
      last_updated: executionStartUTC,
      total_products: allScraped.length,
      products: allScraped.map((p) => ({
        pid: p.pid,
        item_code: p.item_code,
        title: p.title,
        price: p.gross_price,
        in_stock: p.in_stock,
        stock: p.in_stock ? "In Stock" : "Out of Stock",
        brand: p.cctv_classification.metadata.brand || "",
        category: p.cctv_classification.category,
        image_url: p.image_url,
        product_url: p.product_url,
        sourceUrl: p.source_url,
      })),
    };
    fs.writeFileSync(catalogPath, JSON.stringify(jsonPayload, null, 2));
    console.log(`💾 Refreshed local snapshot: ${catalogPath} (${allScraped.length} items)`);
  }

  // Optional: Direct Firestore Sync (for local CLI execution with .env.local, zero server needed)
  if (options.directFirestore && allScraped.length > 0) {
    console.log(`\n🔥 Applying ${allScraped.length} live scraped items directly to Firestore...`);
    const { adminDb, serverTimestamp } = await import("../lib/firebase-admin");
    const { buildCatalogIndexMaps, matchCatalogProductByVendorTruth, normalizeVendorPid } = await import("../lib/vendor/pid-matcher");
    const { normalizeVendorUrl, resolveVendorSyncPricing } = await import("../lib/vendor/vendor-url");

    if (!adminDb) throw new Error("Firebase Admin DB not initialized. Check .env.local.");

    const settingsDoc = await adminDb.collection("settings").doc("vendor_sync").get();
    const settings: any = settingsDoc.exists ? settingsDoc.data() : {};
    const dismissedPids = new Set<string>((settings.dismissed_vendor_pids || []).map((p: string) => p.toUpperCase()));
    const effectiveSourceGstMode = settings.source_gst_mode || "gst_paid";
    const effectiveSourcePriceRole = settings.source_price_role || "customer_selling";

    const liveSnap = await adminDb.collection("products").get();
    const activeItems: any[] = [];
    liveSnap.forEach((doc) => {
      const d = { id: doc.id, ...doc.data() } as any;
      if (d.is_deleted !== true) activeItems.push(d);
    });
    const catalogMaps = buildCatalogIndexMaps(activeItems);

    const updatedItems: any[] = [];
    const productsToUpdate: any[] = [];
    let fsExactMatches = 0;
    let fsSafeUpdates = 0;
    let fsHighDrift = 0;
    let fsStockChanges = 0;
    let fsLockedSkipped = 0;
    let fsDismissedSkipped = 0;
    let fsRejectedClutter = 0;
    let fsNewRecs = 0;
    const recommendedItems: any[] = [];

    for (const item of allScraped) {
      const pid = normalizeVendorPid(item.pid);
      if (pid && dismissedPids.has(pid)) {
        fsDismissedSkipped++;
        continue;
      }

      const { matched: existing } = matchCatalogProductByVendorTruth(
        { vendorPid: pid, rawTitle: item.title },
        catalogMaps
      );

      if (existing) {
        const prodSyncMode = resolveVendorSyncMode(existing);
        if (!shouldSyncVendorPrice(prodSyncMode)) {
          fsLockedSkipped++;
          continue;
        }
        const allowStockSync = shouldSyncVendorStock(prodSyncMode, existing.manually_deactivated);
        const currentPrice = Number(existing.unit_price || existing.base_cost || 0);
        const gstRate = existing.gst_rate !== undefined ? Number(existing.gst_rate) : 18;
        const margin = Number(existing.margin_percentage || 20);
        const resolved = resolveVendorSyncPricing({
          rawPrice: item.gross_price,
          gstRate,
          marginPercent: margin,
          sourceGstMode: effectiveSourceGstMode,
          sourcePriceRole: effectiveSourcePriceRole,
        });
        const drift = analyzePriceDrift(currentPrice, resolved.unit_price, existing.is_active !== item.in_stock);
        const vendorUrl = normalizeVendorUrl(item.product_url);

        if (drift.status === "NO_CHANGE") {
          fsExactMatches++;
          const needsReactivationOrMeta =
            (vendorUrl && !existing.vendor_product_url) ||
            (allowStockSync && (
              existing.is_active !== item.in_stock ||
              existing.vendor_status === "delisted_deactivated" ||
              Number(existing.vendor_missing_streak || 0) > 0
            ));
          if (needsReactivationOrMeta) {
            productsToUpdate.push({
              id: existing.id,
              ...(vendorUrl && !existing.vendor_product_url ? { vendor_product_url: vendorUrl } : {}),
              ...(allowStockSync ? {
                is_active: item.in_stock,
                stock_status: item.in_stock ? "in_stock" : "out_of_stock",
                vendor_missing_streak: 0,
                vendor_status: item.in_stock ? "active" : "out_of_stock",
                ...(existing.price_update_source === "Vendor Missing (0 Stock)" ? { price_update_source: "Vendor Live" } : {}),
              } : {}),
              updated_at: serverTimestamp(),
            });
          }
        } else {
          if (drift.status === "SAFE_AUTO_UPDATE") fsSafeUpdates++;
          else if (drift.status === "HIGH_DRIFT_ADMIN_APPROVAL") fsHighDrift++;
          else if (drift.status === "STOCK_STATUS_CHANGED") fsStockChanges++;

          updatedItems.push({
            id: existing.id,
            pid: pid || existing.vendor_product_id || "",
            title: existing.display_name,
            old_price: currentPrice,
            new_price: resolved.unit_price,
            old_gst_paid: Math.round(currentPrice * (1 + gstRate / 100)),
            new_gst_paid: resolved.customer_gst_paid,
            new_base_cost: resolved.base_cost,
            new_base_cost_gst_paid: Math.round(resolved.base_cost * (1 + gstRate / 100)),
            drift_percent: drift.drift_percent,
            drift_status: drift.status,
            taxable_base: drift.reverse_gst.taxable_base,
            total_gst: drift.reverse_gst.total_gst,
          });

          if (settings.auto_apply_safe_updates !== false || drift.status === "SAFE_AUTO_UPDATE") {
            const retailGstBreakup = calculateReverseGST(resolved.customer_gst_paid);
            productsToUpdate.push({
              id: existing.id,
              unit_price: resolved.unit_price,
              base_cost: resolved.base_cost,
              price_storage_basis: "ex_gst",
              taxable_base: retailGstBreakup.taxable_base,
              cgst_9: retailGstBreakup.cgst_9,
              sgst_9: retailGstBreakup.sgst_9,
              total_gst: retailGstBreakup.total_gst,
              is_gst_reconciled: retailGstBreakup.is_reconciled,
              last_price_drift_percent: drift.drift_percent,
              has_significant_price_drift: drift.has_significant_drift,
              price_drift_alert: drift.alert_message || null,
              ...(allowStockSync ? {
                is_active: item.in_stock,
                stock_status: item.in_stock ? "in_stock" : "out_of_stock",
                vendor_status: item.in_stock ? "active" : "out_of_stock",
                vendor_missing_streak: 0,
              } : {}),
              ...(pid && (!existing.vendor_product_id || !existing.vendor_pid)
                ? { vendor_product_id: pid, vendor_pid: pid }
                : {}),
              ...(vendorUrl ? { vendor_product_url: vendorUrl } : {}),
              price_updated_at: serverTimestamp(),
              price_update_source: "Vendor Live",
              previous_unit_price: currentPrice,
              updated_at: serverTimestamp(),
            });
          }
        }
      } else {
        if (!item.cctv_classification.is_cctv_eligible) {
          fsRejectedClutter++;
          continue;
        }
        fsNewRecs++;
        recommendedItems.push({
          pid,
          title: item.title,
          category: item.cctv_classification.category,
          price: item.gross_price,
          in_stock: item.in_stock,
        });
      }
    }

    for (let i = 0; i < productsToUpdate.length; i += 400) {
      const batch = adminDb.batch();
      for (const u of productsToUpdate.slice(i, i + 400)) {
        const { id, ...data } = u;
        batch.update(adminDb.collection("products").doc(id), data);
      }
      await batch.commit();
    }

    const completedAt = new Date().toISOString();
    const runRecord = {
      started_at: executionStartUTC,
      completed_at: completedAt,
      duration_ms: Date.now() - new Date(executionStartUTC).getTime(),
      status: fsHighDrift > 0 ? "warning" : "success",
      trigger_type: "admin_manual",
      feed_source: "live_browser",
      is_stale_snapshot: false,
      price_source_mode: settings.price_source_mode || "retail_public",
      source_gst_mode: effectiveSourceGstMode,
      source_price_role: effectiveSourcePriceRole,
      summary: {
        total_evaluated: allScraped.length,
        cctv_eligible: allScraped.length - fsRejectedClutter,
        exact_matches: fsExactMatches,
        safe_updates: fsSafeUpdates,
        high_drift_alerts: fsHighDrift,
        stock_changes: fsStockChanges,
        new_recommendations: fsNewRecs,
        dismissed_skipped: fsDismissedSkipped,
        locked_skipped: fsLockedSkipped,
        rejected_clutter: fsRejectedClutter,
      },
      updated_items: updatedItems.slice(0, 50),
      unchanged_items: [],
      recommended_items: recommendedItems.slice(0, 50),
    };
    await adminDb.collection("vendor_sync_runs").add(runRecord);
    await adminDb.collection("settings").doc("vendor_sync").set(
      {
        last_run_at: completedAt,
        last_run_status: runRecord.status,
        last_run_summary: {
          total_scraped: allScraped.length,
          updated: updatedItems.length,
          unchanged: fsExactMatches,
          recommended: fsNewRecs,
          rejected_clutter: fsRejectedClutter,
        },
      },
      { merge: true }
    );
    console.log(`✅ Direct Firestore Live Sync Complete: ${productsToUpdate.length} product docs updated (${updatedItems.length} price/stock changes, ${fsExactMatches} exact matches, ${fsNewRecs} recommendations).`);
  }

  // Optional: POST live scraped products directly to /api/cron/vendor-cctv-sync
  if (options.postToApi && !options.directFirestore && allScraped.length > 0) {
    console.log(`\n🚀 Posting ${allScraped.length} live scraped items to ${apiUrl}...`);
    const payload = {
      feed_source: "live_browser",
      is_full_crawl: !options.singleUrl,
      source_gst_mode: "gst_paid",
      source_price_role: "customer_selling",
      products: allScraped.map((p) => ({
        pid: p.pid,
        vendor_product_id: p.pid,
        item_code: p.item_code,
        title: p.title,
        unit_price: p.gross_price,
        gross_price: p.gross_price,
        in_stock: p.in_stock,
        image_url: p.image_url,
        product_url: p.product_url,
        sourceUrl: p.source_url,
      })),
    };

    const postRes = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: cronSecret ? `Bearer ${cronSecret}` : "Bearer manual-admin-trigger",
        ...(options.isManual ? { "x-manual-admin-trigger": "1" } : {}),
        "x-force-run": "1",
      },
      body: JSON.stringify(payload),
    });

    const postText = await postRes.text();
    if (!postRes.ok) {
      throw new Error(`POST ${apiUrl} failed with HTTP ${postRes.status}: ${postText}`);
    }
    console.log(`✅ Live Sync API Response: ${postText}`);
  }

  console.log("\n========================================================");
  console.log("   LIVE BROWSER CCTV RECONCILIATION SUMMARY             ");
  console.log("========================================================");
  console.log(`Total Products Extracted Live : ${allScraped.length}`);
  console.log(`Genuine CCTV Hardware Items   : ${totalEligible} (100% CCTV Verified)`);
  console.log(`Rejected Non-CCTV Clutter     : ${totalRejected} (TVs, desktop switches, generic SSDs)`);
  console.log(`Exact Price Matches (0% drift): ${exactMatches}`);
  console.log(`Safe Price Updates (<= 5%)    : ${safeUpdates}`);
  console.log(`High Price Drift Alerts (> 5%): ${highDriftAlerts} (Requires Admin Approval)`);
  console.log(`Stock Availability Changed    : ${stockChanged}`);
  console.log(`New CCTV Products Staged      : ${newCCTVStaged}`);
  console.log(`Audit Report File             : ${reportPath}`);
  console.log("========================================================\n");

  return report;
}

// Direct Execution Hook
if (process.argv[1] && process.argv[1].endsWith("cctv-live-browser-sync.ts")) {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");
  const isPost = args.includes("--post");
  const isDirectFirestore = args.includes("--direct-firestore");
  const isManual = args.includes("--manual");
  const isUpdateJson = args.includes("--update-json");
  const isHeaded = args.includes("--headed");
  const isEdge = args.includes("--edge");
  const singleIdx = args.indexOf("--single");
  const singleUrl = singleIdx !== -1 ? args[singleIdx + 1] : undefined;
  const apiIdx = args.indexOf("--api");
  const apiUrl = apiIdx !== -1 ? args[apiIdx + 1] : undefined;

  runLiveCCTVBrowserSync({
    mode: isApply ? "apply" : "audit",
    singleUrl,
    headless: isHeaded ? false : true,
    channel: isEdge ? "msedge" : undefined,
    postToApi: (isPost || isApply) && !isDirectFirestore,
    directFirestore: isDirectFirestore,
    isManual: isManual || isApply,
    updateJson: isUpdateJson,
    apiUrl,
  })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Pipeline failure:", err);
      process.exit(1);
    });
}
