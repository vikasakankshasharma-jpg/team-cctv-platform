import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { getBaselineCatalogData } from "@/lib/baseline-quote";
import { serializeDoc, toPlainSerializable } from "@/lib/serialization";
import { PageHeader } from "@/components/admin/PageHeader";
import { CatalogHubTabs } from "@/components/admin/catalog/CatalogHubTabs";
import { HeartPulse, AlertCircle, CheckCircle2, Package, Database, Sparkles, ChevronRight, ArrowUpRight } from "lucide-react";
import { CatalogRepairButton } from "@/components/admin/CatalogRepairButton";
import Link from "next/link";
import type { Product } from "@/types";

export const dynamic = "force-dynamic";

export default async function CatalogHealthPage() {
  await requireAdmin();

  let products: Product[] = [];
  try {
    const productsSnap = await adminDb.collection("products").get();
    products = productsSnap.docs
      .map((doc) => {
        const data = serializeDoc<Product>(doc) as any;
        if (!Array.isArray(data.technologies)) {
          data.technologies = data.technology ? [data.technology] : ["Common"];
        }
        return data as Product;
      })
      .filter((p) => !p.is_deleted);
  } catch (err) {
    console.warn("⚠️ Failed to load products in CatalogHealthPage, using baseline catalog:", err);
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  if (products.length === 0) {
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  // Diagnostic Categories: Ensure the 6 core hardware pillars exist for quotation engine
  const missingMandatory: Product[] = [];
  if (!products.some(p => p.category === 'cctv_camera' || (p.category as string) === 'camera')) {
    missingMandatory.push({ id: 'sys_camera', display_name: 'No Camera Products Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }
  if (!products.some(p => p.category === 'recorder')) {
    missingMandatory.push({ id: 'sys_recorder', display_name: 'No DVR/NVR Recorders Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }
  if (!products.some(p => p.category === 'storage')) {
    missingMandatory.push({ id: 'sys_storage', display_name: 'No Storage/Hard Disks Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }
  if (!products.some(p => p.category === 'power_device')) {
    missingMandatory.push({ id: 'sys_power', display_name: 'No Power Supplies / SMPS Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }
  if (!products.some(p => p.category === 'cable' || p.display_name?.toLowerCase().includes('cable'))) {
    missingMandatory.push({ id: 'sys_cable', display_name: 'No Cable Products Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }
  if (!products.some(p => p.category === 'connector' || p.display_name?.toLowerCase().includes('connector') || p.display_name?.toLowerCase().includes('bnc') || p.display_name?.toLowerCase().includes('rj45'))) {
    missingMandatory.push({ id: 'sys_conn', display_name: 'No Connector Products Found', technical_name: 'Catalog Incomplete', is_active: false } as Product);
  }

  const brandNames = Array.from(new Set(products.map(p => p.brand).filter(Boolean))) as string[];
  const messyBrands: Product[] = [];
  const normalizedSet = new Map<string, string>();
  brandNames.forEach(b => {
      const norm = b.toLowerCase().replace(/\s+/g, '');
      if (normalizedSet.has(norm) && normalizedSet.get(norm) !== b) {
        messyBrands.push({ id: `brand_${norm}`, display_name: `Inconsistent Brand Name: ${b} vs ${normalizedSet.get(norm)}`, technical_name: 'Brand Error', is_active: false } as Product);
      } else {
        normalizedSet.set(norm, b);
      }
  });

  const issues = {
    missing_quotation_eligibility: products.filter(p => p.is_active && !p.is_quotation_eligible),
    missing_channels: products.filter(p => (p.category === "recorder" || p.category === "power_device") && !p.channels && !p.max_cameras),
    unreadable_storage: products.filter(p => {
      if (p.category !== "storage" && p.storage_type !== "Hard Disk") return false;
      if (p.storage_capacity_tb) return false;
      let capStr = "";
      if (typeof p.capacity === "string") capStr = p.capacity.toUpperCase();
      else if (p.display_name) capStr = p.display_name.toUpperCase();
      const tbMatch = capStr.match(/(\d+)\s*TB/);
      const gbMatch = capStr.match(/(\d+)\s*GB/);
      return !tbMatch && !gbMatch;
    }),
    missing_mandatory_categories: missingMandatory,
    brand_normalization_warning: messyBrands,
    missing_catalog_path: products.filter(p => !p.catalog_path),
    missing_cost: products.filter(p => !p.base_cost || p.base_cost <= 0),
    missing_margin: products.filter(p => !p.margin_percentage || p.margin_percentage <= 0),
    zero_unit_price: products.filter(p => !p.unit_price || p.unit_price <= 0),
    missing_mp: products.filter(p => p.category === "cctv_camera" && !p.resolution_mp),
    missing_compatibility: products.filter(p => (p.category === "recorder" || p.category === "accessories") && (!p.compatible_paths || p.compatible_paths.length === 0)),
    uncategorized: products.filter(p => p.category === "unidentified" || !p.category),
    missing_specifications: products.filter(p => !p.technologies || p.technologies.length === 0 || (p.technologies.length === 1 && p.technologies[0] === 'Common')),
    missing_image: products.filter(p => !p.image_url),
  };

  const attributeMap: Record<string, string> = {
    missing_quotation_eligibility: "is_quotation_eligible",
    missing_channels: "channels or max_cameras",
    unreadable_storage: "capacity string (e.g. 1TB)",
    missing_mandatory_categories: "catalog completeness",
    brand_normalization_warning: "consistent spelling",
    missing_catalog_path: "catalog_path",
    missing_cost: "base_cost",
    missing_margin: "margin_percentage",
    zero_unit_price: "unit_price",
    missing_mp: "resolution_mp",
    missing_compatibility: "compatible_paths",
    uncategorized: "category",
    missing_specifications: "technologies",
    missing_image: "image_url"
  };

  const totalIssues = Object.values(issues).reduce((acc, list) => acc + list.length, 0);
  const healthScore = Math.round(Math.max(0, 100 - (totalIssues / (products.length || 1)) * 20));
  const issueEntries = Object.entries(issues);
  const failingChecks = issueEntries.filter(([, list]) => list.length > 0);
  const passingChecks = issueEntries.filter(([, list]) => list.length === 0);

  return (
    <div className="space-y-4">
      <CatalogHubTabs />
      <PageHeader
        icon={HeartPulse}
        title="Catalog Health Audit"
        description="Diagnostic check across pricing, compatibility paths, and quotation readiness."
        badge={`${totalIssues} Issues · ${products.length} SKUs`}
      />

      {/* 4-Card Overview & Action Strip (Light/Dark Consistent) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Integrity Score */}
        <div className="bg-card rounded-xl border border-border p-4 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Data Integrity Score</span>
            <span className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded-md ${
              healthScore >= 85
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : healthScore >= 60
                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
            }`}>
              {healthScore}%
            </span>
          </div>
          <div className="text-2xl font-bold text-foreground tabular-nums mb-2.5">{healthScore}% Verified</div>
          <div className="h-2 w-full bg-secondary rounded-full overflow-hidden mb-2">
            <div
              className={`h-full rounded-full ${healthScore >= 85 ? "bg-emerald-600" : healthScore >= 60 ? "bg-blue-600" : "bg-red-600"}`}
              style={{ width: `${healthScore}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">{totalIssues} attributes need review</p>
        </div>

        {/* Auto-Repair */}
        <div className="bg-card rounded-xl border border-border p-4 flex flex-col justify-between shadow-2xs">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/50 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-foreground leading-snug">Auto-Repair Paths</h4>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">Assign missing catalog group paths</p>
            </div>
          </div>
          <CatalogRepairButton />
        </div>

        {/* Bulk Editor */}
        <Link
          href="/admin/products/bulk"
          className="bg-card hover:border-primary/40 rounded-xl border border-border p-4 flex flex-col justify-between shadow-2xs transition-colors group"
        >
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/50 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-foreground leading-snug">Bulk CSV Editor</h4>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">Export & fix missing fields in bulk</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline">
            <span>Open Bulk Import/Export</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        {/* Spec Optimizer */}
        <Link
          href="/admin/spec-optimizer"
          className="bg-card hover:border-primary/40 rounded-xl border border-border p-4 flex flex-col justify-between shadow-2xs transition-colors group"
        >
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-800/50 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-foreground leading-snug">Spec Optimizer</h4>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">Auto-tag features & MP resolution</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline">
            <span>Open Spec Optimizer</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>

      {/* Compact Passing Checks Summary Bar */}
      {passingChecks.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 mr-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Passing Checks ({passingChecks.length}/{issueEntries.length}):</span>
          </span>
          {passingChecks.map(([key]) => (
            <span
              key={key}
              className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium capitalize"
            >
              {key.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      )}

      {/* Actionable Failing Diagnostics Only */}
      {failingChecks.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-10 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
          <h3 className="text-base font-bold text-foreground">All Catalog Checks Healthy</h3>
          <p className="text-xs text-muted-foreground mt-1">No missing attributes or pricing gaps detected across {products.length} products.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {failingChecks.map(([key, list]) => (
            <div key={key} className="bg-card border border-border rounded-xl overflow-hidden flex flex-col shadow-2xs">
              <div className="px-4 py-3 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                    {key.replace(/_/g, " ")}
                  </h3>
                </div>
                <span className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0">
                  {list.length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto max-h-[280px] p-3 space-y-2">
                {list.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-background border border-border hover:border-primary/40 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-foreground truncate">{p.display_name}</p>
                      {p.technical_name && (
                        <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">{p.technical_name}</p>
                      )}
                      <span className="inline-flex items-center mt-1.5 px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200/70 dark:border-red-800/50 text-[10px] font-semibold">
                        Missing: {attributeMap[key] || "attribute"}
                      </span>
                    </div>
                    <Link
                      href={`/admin/products?edit=${p.id}`}
                      aria-label={`Edit ${p.display_name}`}
                      className="shrink-0 p-2 rounded-lg bg-secondary hover:bg-primary hover:text-primary-foreground text-foreground transition-colors"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
