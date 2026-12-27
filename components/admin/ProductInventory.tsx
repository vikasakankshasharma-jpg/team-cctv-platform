import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { 
  Search, ChevronDown, ChevronRight, Edit2, Copy, Camera, Monitor, Plus, 
  Layers, Zap, Package, HardDrive, Cpu, ShieldCheck, ExternalLink,
  ListFilter, Filter, Wrench, Shield, Tv, Box, Server, Square, CheckSquare, Trash2, X, ArrowUp, ArrowDown, ArrowUpDown
} from "lucide-react";
import type { Product } from "@/types";
import { formatPriceFreshness } from "@/lib/date-utils";
import { buildVendorLiveCheckUrl, isDirectVendorProductUrl } from "@/lib/vendor/vendor-url";
import { getCanonicalSupplierKey, getCanonicalSupplierLabel } from "@/lib/vendor/pid-matcher";
import {
  dedupeVendorOffers,
  resolveVendorSyncMode,
  type VendorSyncMode,
} from "@/lib/vendor/sync-policy";
import { extractPackSize, resolvePackLoosePricing } from "@/lib/vendor/pack-pricing";
import { 
  getCanonicalBrandKey, 
  getCanonicalBrandName, 
  inferBrandFromName, 
  isBrandMatch 
} from "@/lib/brand-utils";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

// â”€â”€â”€ Config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const MUST_HAVE_CATEGORIES: Record<string, { label: string; icon: any }> = {
  cctv_camera:  { label: "Cameras (IP / HD / Wi-Fi)", icon: Camera },
  recorder:     { label: "Recorders (NVR/DVR/XVR)",    icon: Monitor },
  storage:      { label: "Storage (HDD & MicroSD)",    icon: HardDrive },
  connector:    { label: "Connectors (RJ45/BNC/DC)",   icon: Zap },
  cable:        { label: "Cables (CAT6/3+1)",          icon: Layers },
  power_device: { label: "Power Device (PoE/SMPS)",    icon: Cpu },
};

const OPTIONAL_CATEGORIES: Record<string, { label: string; icon: any }> = {
  display:      { label: "Display Screen (LCD/TV)",    icon: Tv },
  camera_mount: { label: "Camera Mount Box",           icon: Box },
  rack:         { label: "Racks (Recorder/Switch)",    icon: Server },
  network:      { label: "Network Devices (Router)",   icon: Cpu },
  hdmi_cable:   { label: "HDMI Cables",                icon: Layers },
  accessories:  { label: "Other Accessories",          icon: Package },
  others:       { label: "Installation / Others",      icon: Wrench },
  unidentified: { label: "Uncategorized Imported Hardware", icon: Package },
};

const CATEGORIES = { ...MUST_HAVE_CATEGORIES, ...OPTIONAL_CATEGORIES };

function sellingPrice(p: Product): number {
  if (p.unit_price !== undefined && p.unit_price > 0) {
    return p.unit_price;
  }
  if (p.base_cost !== undefined && p.margin_percentage !== undefined) {
    return Math.round(p.base_cost + p.base_cost * (p.margin_percentage / 100));
  }
  return 0;
}

// â”€â”€â”€ Stat Chip â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Chip({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5 bg-card border border-border rounded-xl shadow-2xs flex-1 min-w-[140px]">
      <div className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
      <div className="flex flex-col min-w-0">
        <span className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider truncate">{label}</span>
        <span className="text-base font-bold text-foreground tabular-nums leading-tight mt-0.5">{value}</span>
      </div>
    </div>
  );
}

// â”€â”€â”€ SubCategory Group â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


type SortField = "name" | "brand" | "stock" | "price" | "price_updated" | "status" | null;
type SortDirection = "asc" | "desc";

function sortProducts(products: Product[], field?: SortField, direction?: SortDirection): Product[] {
  if (!field) return products;
  const dir = direction || "asc";

  return [...products].sort((a, b) => {
    let cmp = 0;
    if (field === "name") {
      const nameA = (a.display_name || a.technical_name || "").toLowerCase();
      const nameB = (b.display_name || b.technical_name || "").toLowerCase();
      cmp = nameA.localeCompare(nameB);
    } else if (field === "brand") {
      const brandA = (a.brand || "").toLowerCase();
      const brandB = (b.brand || "").toLowerCase();
      cmp = brandA.localeCompare(brandB);
    } else if (field === "price") {
      const priceA = sellingPrice(a);
      const priceB = sellingPrice(b);
      cmp = priceA - priceB;
    } else if (field === "stock") {
      const stockA = typeof a.stock_quantity === "number" ? a.stock_quantity : (a.in_stock ? 100 : -1);
      const stockB = typeof b.stock_quantity === "number" ? b.stock_quantity : (b.in_stock ? 100 : -1);
      cmp = stockA - stockB;
    } else if (field === "price_updated") {
      const tsA = formatPriceFreshness(getEffectiveSyncTimestamp(a)).timestampMs;
      const tsB = formatPriceFreshness(getEffectiveSyncTimestamp(b)).timestampMs;
      cmp = tsA - tsB;
    } else if (field === "status") {
      const statusA = a.is_active ? 1 : 0;
      const statusB = b.is_active ? 1 : 0;
      cmp = statusA - statusB;
    }

    return dir === "asc" ? cmp : -cmp;
  });
}

function SubCategoryGroup({
  label,
  products,
  onEdit,
    onDuplicate,
    onToggle,
    onDelete,
  selectedIds,
  onToggleSelect,
  onSelectAllGroup,
  onDeselectAllGroup,
  onRefresh,
  sortField,
  sortDirection = "asc",
  onToggleSort
}: {
  label: string;
  products: Product[];
  onEdit: (p: Product) => void;
    onDuplicate?: (p: Product) => void;
  onToggle: (p: Product) => void;
  onDelete?: (p: Product) => void;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onSelectAllGroup?: (ids: string[]) => void;
  onDeselectAllGroup?: (ids: string[]) => void;
  onAddProduct?: (category: string) => void;
  onRefresh?: () => void;
  sortField?: SortField;
  sortDirection?: SortDirection;
  onToggleSort?: (field: SortField) => void;
}) {
  const [open, setOpen] = useState(true);
  const router = useRouter();
  const [switchingSupplierId, setSwitchingSupplierId] = useState<string | null>(null);
  const [updatingSyncModeId, setUpdatingSyncModeId] = useState<string | null>(null);

  const handleUpdateSyncMode = async (product: Product, mode: VendorSyncMode) => {
    if (!product.id) return;
    setUpdatingSyncModeId(product.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: product.id,
          vendor_sync_mode: mode,
          include_in_auto_sync: mode !== "manual_lock",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to update sync mode");
      const label = mode === "price_only" ? "Price Only (manual listing)" : mode === "manual_lock" ? "Manual Lock (excluded)" : "Full Sync (price + stock)";
      toast.success(`Sync mode set to ${label}`);
      onRefresh?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update sync mode");
    } finally {
      setUpdatingSyncModeId(null);
    }
  };

  const handleSwitchSupplier = async (
    product: Product,
    mode: "auto_lowest_in_stock" | "manual_pinned",
    vendorId?: string
  ) => {
    if (!product.id) return;
    setSwitchingSupplierId(product.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: product.id,
          supplier_selection_mode: mode,
          ...(vendorId ? { active_supplier_vendor_id: vendorId } : {}),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(
          mode === "auto_lowest_in_stock"
            ? `Switched ${product.display_name} to Auto-Lowest In-Stock Supplier`
            : `Pinned supplier for ${product.display_name}`
        );
        onRefresh?.();
        router.refresh();
      } else {
        toast.error(json.error || "Failed to switch supplier");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to switch supplier");
    } finally {
      setSwitchingSupplierId(null);
    }
  };

  const handleUnlinkSupplier = async (product: Product, vendorId: string, vendorName: string) => {
    if (!product.id) return;
    setSwitchingSupplierId(product.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, unlink_vendor_id: vendorId }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`Unlinked ${vendorName} from ${product.display_name}`);
        onRefresh?.();
        router.refresh();
      } else {
        toast.error(json.error || "Failed to unlink vendor");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to unlink vendor");
    } finally {
      setSwitchingSupplierId(null);
    }
  };

  const sortedProducts = useMemo(() => {
    return sortProducts(products, sortField, sortDirection);
  }, [products, sortField, sortDirection]);
  
  const allSelected = sortedProducts.every(p => p.id && selectedIds?.has(p.id));
  const someSelected = sortedProducts.some(p => p.id && selectedIds?.has(p.id));

  const handleSelectAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allSelected) {
      onDeselectAllGroup?.(products.map(p => p.id).filter((id): id is string => !!id));
    } else {
      onSelectAllGroup?.(products.map(p => p.id).filter((id): id is string => !!id));
    }
  };
  
  return (
    <div className="border-t border-border first:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-muted/30 transition-colors group/sub"
      >
        <div className="flex items-center gap-3">
          {selectedIds && (
            <div onClick={handleSelectAll} className="mr-2 cursor-pointer hover:opacity-80">
              {allSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : someSelected ? <Square className="w-4 h-4 text-primary opacity-50 fill-primary/20" /> : <Square className="w-4 h-4 text-muted-foreground" />}
            </div>
          )}
          <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          <span className="text-xs font-semibold text-foreground">
            {label || "General Infrastructure"}
          </span>
          <Badge variant="secondary" className="text-[10px]">{products.length} Items</Badge>
        </div>
      </button>

      {open && (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left text-sm border-collapse min-w-[980px]">
            <colgroup>
              <col style={{ width: '22%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
            <thead className="bg-muted/20 border-y border-border">
              <tr className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground select-none">
                <th 
                  onClick={() => onToggleSort?.("name")} 
                  className="px-6 py-3 font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by SKU / Product Name"
                >
                  <div className="flex items-center gap-1.5">
                    <span>SKU / Information</span>
                    {sortField === "name" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th 
                  onClick={() => onToggleSort?.("brand")} 
                  className="px-6 py-3 font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by Manufacturer"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Manufacturer</span>
                    {sortField === "brand" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th className="px-6 py-3 font-medium">Specs</th>
                <th 
                  onClick={() => onToggleSort?.("stock")} 
                  className="px-6 py-3 text-center font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by Stock Availability"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>Stock</span>
                    {sortField === "stock" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th 
                  onClick={() => onToggleSort?.("price")} 
                  className="px-6 py-3 text-right font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by Pricing (GST Paid)"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Pricing</span>
                    <Badge variant="outline" className="text-[9px] bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800 font-bold px-1.5 py-0">
                      GST Paid
                    </Badge>
                    {sortField === "price" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th 
                  onClick={() => onToggleSort?.("price_updated")} 
                  className="px-4 py-3 text-left font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by Last Price Update"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Price Updated</span>
                    {sortField === "price_updated" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th 
                  onClick={() => onToggleSort?.("status")} 
                  className="px-6 py-3 text-center font-medium cursor-pointer hover:text-foreground transition-colors group/header"
                  title="Click to sort by Active / Inactive Status"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>Status</span>
                    {sortField === "status" ? (
                      sortDirection === "asc" ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" /> : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover/header:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                </th>
                <th className="px-6 py-3 text-center font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {sortedProducts.map((p) => {
                const isSelected = p.id ? selectedIds?.has(p.id) : false;
                return (
                  <tr
                    key={p.id}
                    className={`group/row transition-colors ${!p.is_active ? "opacity-60 bg-muted/10" : "hover:bg-muted/30"} ${isSelected ? "bg-primary/5" : ""}`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {selectedIds && (
                          <div onClick={() => p.id && onToggleSelect?.(p.id)} className="mr-1 cursor-pointer hover:opacity-80">
                            {isSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                          </div>
                        )}
                        <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center border border-border">
                          <Package className="w-4 h-4 text-muted-foreground" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-sm text-foreground line-clamp-2 leading-snug" title={p.display_name}>
                            {p.display_name}
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <code className="text-[10px] font-mono text-muted-foreground bg-secondary px-1.5 py-0.5 rounded border border-border">
                              {p.internal_sku ? `SKU: ${p.internal_sku}` : "NO SKU"}
                            </code>
                            {(p.vendor_product_id || p.vendor_pid) ? (
                              <span className="inline-flex items-center text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800" title="Vendor Product ID (Single Source of Truth)">
                                PID: {p.vendor_product_id || p.vendor_pid}
                              </span>
                            ) : (
                              <span className="text-[9px] text-zinc-500 bg-zinc-100 dark:bg-zinc-800/60 px-1.5 py-0.5 rounded border border-border" title="No Vendor PID linked — link a Vendor PID for automated price sync">
                                No Vendor PID
                              </span>
                            )}
                            {p.hsn_code ? (
                              <span className="inline-flex items-center text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800" title="Statutory GST HSN Code">
                                HSN: {p.hsn_code}
                              </span>
                            ) : (
                              <span className="text-[9px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800" title="HSN code pending - using category fallback">
                                No HSN
                              </span>
                            )}
                            <code className="text-[10px] font-mono text-muted-foreground">{p.technical_name || "ID_MISSING"}</code>
                          </div>
                          {p.vendor_offers && Object.keys(p.vendor_offers).length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <button
                                type="button"
                                disabled={switchingSupplierId === p.id}
                                onClick={() => handleSwitchSupplier(p, "auto_lowest_in_stock")}
                                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border transition-colors ${
                                  (p.supplier_selection_mode || "auto_lowest_in_stock") === "auto_lowest_in_stock"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                                    : "bg-background text-muted-foreground border-border hover:bg-muted"
                                }`}
                                title="Automatically pick the cheapest In-Stock vendor offer"
                              >
                                ⚡ Auto-Lowest
                              </button>
                              {(() => {
                                const uniqueOffers = dedupeVendorOffers(
                                  p.vendor_offers,
                                  p.active_supplier_vendor_id || p.vendor_id || "default_mcw"
                                );
                                const canUnlink = uniqueOffers.length > 1;
                                return uniqueOffers.map((offer) => {
                                  const isActiveOffer =
                                    (p.active_supplier_vendor_id || p.vendor_id || "default_mcw") === offer.vendor_id;
                                  return (
                                    <span key={offer.vendor_id} className="inline-flex items-center">
                                      <button
                                        type="button"
                                        disabled={switchingSupplierId === p.id}
                                        onClick={() => handleSwitchSupplier(p, "manual_pinned", offer.vendor_id)}
                                        className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 border transition-colors ${
                                          canUnlink ? "rounded-l border-r-0" : "rounded"
                                        } ${
                                          isActiveOffer
                                            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40 font-bold"
                                            : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                        }`}
                                        title={`Click to pin ${offer.vendor_name} (${offer.vendor_pid}) as active supplier`}
                                      >
                                        <span>{isActiveOffer ? "★" : "📌"} {offer.vendor_name}:</span>
                                        <span>₹{Number(offer.base_cost || 0).toLocaleString("en-IN")}</span>
                                        {!offer.in_stock && <span className="text-red-500 font-sans">OOS</span>}
                                      </button>
                                      {canUnlink && (
                                        <button
                                          type="button"
                                          disabled={switchingSupplierId === p.id}
                                          onClick={() => handleUnlinkSupplier(p, offer.vendor_id, offer.vendor_name)}
                                          className={`text-[9px] px-1 py-0.5 rounded-r border transition-colors ${
                                            isActiveOffer
                                              ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40 hover:bg-red-500/20 hover:text-red-600"
                                              : "bg-muted/40 text-muted-foreground border-border hover:bg-red-500/20 hover:text-red-600"
                                          }`}
                                          title={`Unlink ${offer.vendor_name} (${offer.vendor_pid})`}
                                        >
                                          ×
                                        </button>
                                      )}
                                    </span>
                                  );
                                });
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground">
                          {p.brand || "Generic"}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {p.resolution_mp && (
                          <Badge variant="outline" className="text-[9px] bg-primary/5 text-primary border-primary/20">
                            {p.resolution_mp}MP
                          </Badge>
                        )}
                        {p.channels && (
                          <Badge variant="outline" className="text-[9px]">
                            {p.channels}CH
                          </Badge>
                        )}
                        <Badge variant="secondary" className="text-[9px]">
                          {p.technologies?.join(', ') || "HD"}
                        </Badge>
                        {p.has_speaker ? (
                          <Badge variant="outline" className="text-[9px] bg-purple-500/10 text-purple-600 border-purple-200 dark:border-purple-800">
                            2-Way Talk
                          </Badge>
                        ) : p.has_audio ? (
                          <Badge variant="outline" className="text-[9px] bg-blue-500/10 text-blue-600 border-blue-200 dark:border-blue-800">
                            Mic
                          </Badge>
                        ) : null}
                        {p.has_sd_slot && (
                          <Badge variant="outline" className="text-[9px] bg-amber-500/10 text-amber-600 border-amber-200 dark:border-amber-800">
                            SD: {p.max_sd_capacity_gb || 128}GB
                          </Badge>
                        )}
                        {p.has_siren && (
                          <Badge variant="outline" className="text-[9px] bg-red-500/10 text-red-600 border-red-200 dark:border-red-800">
                            Siren
                          </Badge>
                        )}
                        {(p.is_metal_body || p.body_material === "metal") && (
                          <Badge variant="outline" className="text-[9px] bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-200">
                            Metal
                          </Badge>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <Badge variant={p.stock_quantity === undefined ? "secondary" : p.stock_quantity <= 0 ? "destructive" : p.stock_quantity < 10 ? "secondary" : "default"} className={`text-[10px] ${p.stock_quantity !== undefined && p.stock_quantity > 0 && p.stock_quantity >= 10 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' : ''}`}>
                        {p.stock_quantity === undefined ? "N/A" : p.stock_quantity}
                      </Badge>
                    </td>

                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-col items-end">
                        {/* GST Paid (Inclusive) */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-foreground">
                            ₹{Math.round(sellingPrice(p) * (1 + (p.gst_rate ?? 18) / 100)).toLocaleString("en-IN")}
                          </span>
                          <span className="text-[9px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100/90 dark:bg-blue-950/70 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                            GST Paid
                          </span>
                        </div>
                        {/* Pre-GST (Taxable Base) */}
                        <div className="flex items-center gap-1 mt-0.5 text-[11px] font-medium text-muted-foreground">
                          <span>Pre-GST: ₹{sellingPrice(p).toLocaleString("en-IN")}</span>
                          <span className="text-[9px] font-mono text-zinc-400">({p.gst_rate ?? 18}%)</span>
                        </div>
                        {/* Dealer / Base Cost (Ex-GST & GST Paid) & Margin + Live Vendor Price Link */}
                        <div className="flex items-center justify-end gap-1.5 mt-0.5 text-[10px] text-muted-foreground flex-wrap">
                          <span>Dealer Cost: ₹{Number(p.base_cost || 0).toLocaleString("en-IN")}</span>
                          <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/50 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                            GST Paid: ₹{Math.round(Number(p.base_cost || 0) * (1 + (p.gst_rate ?? 18) / 100)).toLocaleString("en-IN")}
                          </span>
                          {p.margin_percentage !== undefined && (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">+{p.margin_percentage}%</span>
                          )}
                          {(() => {
                            const packSz = extractPackSize(p);
                            if (!packSz || packSz <= 1) return null;
                            const resolvedPack = resolvePackLoosePricing(p);
                            const perPcGstPaid = Math.max(1, Math.round(resolvedPack.looseUnitPrice * (1 + (p.gst_rate ?? 18) / 100)));
                            return (
                              <span
                                className="text-[9px] font-mono font-semibold text-violet-700 dark:text-violet-300 bg-violet-100/80 dark:bg-violet-950/50 px-1.5 py-0.5 rounded border border-violet-200 dark:border-violet-800"
                                title={`Pack of ${packSz}: auto per-piece rate used in quotations`}
                              >
                                Pack/{packSz} · ~₹{perPcGstPaid}/pc
                              </span>
                            );
                          })()}
                          {(() => {
                            const liveUrl = buildVendorLiveCheckUrl(p);
                            if (!liveUrl) return null;
                            const isDirect = isDirectVendorProductUrl(p);
                            return (
                              <a
                                href={liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const freshUrl = buildVendorLiveCheckUrl(p, Date.now());
                                  if (freshUrl) e.currentTarget.href = freshUrl;
                                }}
                                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border transition-colors ${
                                  isDirect
                                    ? "text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60"
                                    : "text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                                }`}
                                title={
                                  isDirect
                                    ? "Open saved MegaCompuWorld product URL with cache-buster (_cb) for real-time price"
                                    : "Search MegaCompuWorld by Vendor PID with cache-buster (_cb) for real-time price"
                                }
                              >
                                <span>{isDirect ? "Check Live Price" : "Live PID Check"}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            );
                          })()}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      {(() => {
                        const syncTs = getEffectiveSyncTimestamp(p);
                        const priceTs = p.price_updated_at || p.updated_at || p.created_at;
                        const syncFresh = formatPriceFreshness(syncTs);
                        const priceFresh = formatPriceFreshness(priceTs);
                        const hasVendorSyncTs = Boolean(
                          p.last_synced_at ||
                            Object.values(p.vendor_offers || {}).some((o: any) => Boolean(o?.last_synced_at))
                        );
                        const isNoChange =
                          p.last_sync_status === "no_change" ||
                          (hasVendorSyncTs && syncFresh.timestampMs - priceFresh.timestampMs > 60000);
                        const pillClass =
                          syncFresh.tier === "fresh"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                            : syncFresh.tier === "aging"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                            : syncFresh.tier === "stale"
                            ? "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30"
                            : "bg-muted text-muted-foreground border-border";
                        const primaryLabel = hasVendorSyncTs
                          ? p.last_sync_status === "updated" && !isNoChange
                            ? `Updated ${syncFresh.label}`
                            : `Synced ${syncFresh.label}`
                          : priceFresh.label;
                        const noChangeDaysLabel =
                          priceFresh.daysAgo <= 0
                            ? "today"
                            : `${priceFresh.daysAgo}d`;
                        return (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${pillClass}`}>
                                {primaryLabel}
                              </span>
                              {p.price_update_source && (
                                <span className="text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                                  {p.price_update_source}
                                </span>
                              )}
                              {(() => {
                                const mode = resolveVendorSyncMode(p);
                                if (mode === "manual_lock") {
                                  return (
                                    <span
                                      className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                      title="Excluded from automated vendor price & stock sync"
                                    >
                                      🔒 Manual Lock
                                    </span>
                                  );
                                }
                                if (mode === "price_only") {
                                  return (
                                    <span
                                      className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                                      title="Price syncs from vendor; Active/Inactive stays manually controlled"
                                    >
                                      Price Only
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                              {p.manually_deactivated && !p.is_active && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border border-zinc-500/30"
                                  title="Manually deactivated by admin — auto-sync will not reactivate this product"
                                >
                                  Manually Off
                                </span>
                              )}
                              {p.vendor_status === "delisted_in_stock" && p.is_active && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30"
                                  title="Not currently listed on vendor site, kept Active because stock in hand > 0"
                                >
                                  📦 Stock-Only
                                </span>
                              )}
                              {p.vendor_status === "delisted_deactivated" && !p.is_active && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30"
                                  title="Auto-deactivated after missing from vendor with 0 stock in hand"
                                >
                                  Vendor Delisted
                                </span>
                              )}
                              {p.vendor_status === "missing_review_pending" && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                  title="Missing in last vendor full crawl — kept Active in Review-Only mode"
                                >
                                  ⚠️ Missing Review
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-mono text-muted-foreground leading-tight">
                              {syncFresh.exactIST}
                            </p>
                            {(isNoChange || (!hasVendorSyncTs && priceFresh.daysAgo >= 1)) && (
                              <p
                                className="text-[10px] font-medium text-slate-600 dark:text-slate-400 leading-tight"
                                title={`Last price change: ${priceFresh.exactIST}`}
                              >
                                No price change ({noChangeDaysLabel})
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td className="px-6 py-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggle(p)}
                          title={p.is_active ? "Active in Store & Quotes (Click to Deactivate)" : "Inactive / Archived (Click to Activate)"}
                          className="group/toggle inline-flex items-center gap-2 cursor-pointer focus:outline-none select-none transition-transform active:scale-95"
                        >
                          {/* High-contrast accessible toggle track */}
                          <span
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ease-in-out border ${
                              p.is_active
                                ? "bg-emerald-500 border-emerald-600 dark:bg-emerald-600 dark:border-emerald-500"
                                : "bg-zinc-200 border-zinc-300 dark:bg-zinc-700 dark:border-zinc-600"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out ${
                                p.is_active ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </span>

                          {/* Explicit visual text badge with indicator dot */}
                          {p.is_active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium tracking-wide bg-zinc-100 text-zinc-500 border border-zinc-200 dark:bg-zinc-800/60 dark:text-zinc-400 dark:border-zinc-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                              Inactive
                            </span>
                          )}
                        </button>

                        {/* Inline 3-State Sync Policy Dropdown (Price vs Listing Decoupled) */}
                        <select
                          aria-label={`Sync mode for ${p.display_name || p.id}`}
                          value={resolveVendorSyncMode(p)}
                          disabled={updatingSyncModeId === p.id}
                          onChange={(e) => handleUpdateSyncMode(p, e.target.value as VendorSyncMode)}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer disabled:opacity-50"
                          title="Full Sync: price + stock. Price Only: update price only, keep Active/Inactive manual. Manual Lock: skip sync completely."
                        >
                          <option value="full">Full Sync</option>
                          <option value="price_only">Price Only</option>
                          <option value="manual_lock">Manual Lock</option>
                        </select>

                        {/* Stock status badge if out of stock */}
                        {(p.stock_status === "out_of_stock" || p.stock_status === "on_order" || p.stock_status === "discontinued") && (
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                            p.stock_status === "out_of_stock" ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800" :
                            p.stock_status === "on_order" ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800" :
                            "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-900/30 dark:text-zinc-400 dark:border-zinc-800"
                          }`}>
                            {p.stock_status === "out_of_stock" ? "Out of Stock" : p.stock_status === "on_order" ? "On Order" : "Discontinued"}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => onEdit(p)}
                          title="Edit Product"
                          className="p-2 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {onDelete && (
                          <button
                            onClick={() => onDelete(p)}
                            title="Delete Product"
                            className="p-2 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// â”€â”€â”€ Category Section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CategorySection({
  categoryKey,
  products,
  onEdit,
    onDuplicate,
    onToggle,
    onDelete,
  selectedIds,
  onToggleSelect,
  onSelectAllGroup,
  onDeselectAllGroup,
  onAddProduct,
  onRefresh,
  filterTech = "all",
  sortField,
  sortDirection = "asc",
  onToggleSort
}: {
  categoryKey: string;
  products: Product[];
  onEdit: (p: Product) => void;
    onDuplicate?: (p: Product) => void;
  onToggle: (p: Product) => void;
  onDelete?: (p: Product) => void;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onSelectAllGroup?: (ids: string[]) => void;
  onDeselectAllGroup?: (ids: string[]) => void;
  onAddProduct?: (category: string, technology?: string) => void;
  onRefresh?: () => void;
  filterTech?: string;
  sortField?: SortField;
  sortDirection?: SortDirection;
  onToggleSort?: (field: SortField) => void;
}) {
  const [open, setOpen] = useState(true);
  const router = useRouter();
  const [switchingSupplierId, setSwitchingSupplierId] = useState<string | null>(null);

  const handleSwitchSupplier = async (
    product: Product,
    mode: "auto_lowest_in_stock" | "manual_pinned",
    vendorId?: string
  ) => {
    if (!product.id) return;
    setSwitchingSupplierId(product.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: product.id,
          supplier_selection_mode: mode,
          ...(vendorId ? { active_supplier_vendor_id: vendorId } : {}),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(
          mode === "auto_lowest_in_stock"
            ? `Switched ${product.display_name} to Auto-Lowest In-Stock Supplier`
            : `Pinned supplier for ${product.display_name}`
        );
        router.refresh();
      } else {
        toast.error(json.error || "Failed to switch supplier");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to switch supplier");
    } finally {
      setSwitchingSupplierId(null);
    }
  };
  const cfg = CATEGORIES[categoryKey] || { label: categoryKey, icon: Package };
  const Icon = cfg.icon;

  // Group by catalog_path (Sub-categories) with smart wireless detection
  const subGroups = useMemo(() => {
    const groups: Record<string, Product[]> = {};
    products.forEach(p => {
      let path = p.catalog_path || p.group_path;
      if (!path) {
        const t = (p.technology || p.technologies?.[0] || "").toLowerCase();
        const name = (p.display_name || p.technical_name || "").toLowerCase();
        if (p.category === "cctv_camera") {
          if (t === "wireless" || t === "wifi" || (p as any).has_wifi) path = "cctv_camera/wifi/WiFi Camera";
          else if (t === "ip") path = "cctv_camera/ip/IP Camera";
          else path = "cctv_camera/hd/HD Camera";
        } else if (p.category === "recorder") {
          if (t === "ip" || name.includes("nvr")) path = "recorder/ip/IP NVR";
          else path = "recorder/hd/HD DVR";
        } else if (p.category === "storage") {
          if (t === "wireless" || (p as any).storage_type?.toLowerCase().includes("micro") || name.includes("microsd") || name.includes("sd card")) {
            path = "storage/microsd/MicroSD Card";
          } else {
            path = "storage/hdd/Surveillance HDD";
          }
        } else if (p.category === "power_device") {
          if (name.includes("poe")) path = "power_device/poe/PoE Switch";
          else if (name.includes("gigabit") || name.includes("switch")) path = "power_device/network/Network Switch";
          else path = "power_device/smps/SMPS Power Supply";
        } else if (p.category === "cable") {
          if (name.includes("cat6") || name.includes("lan") || name.includes("ethernet") || t === "ip") path = "cable/cat6/CAT6 Network Cable";
          else path = "cable/coaxial/3+1 Coaxial Cable";
        } else if (p.category === "connector") {
          if (name.includes("bnc")) path = "connector/bnc/BNC Video Connector";
          else if (name.includes("dc")) path = "connector/dc/DC Power Connector";
          else if (name.includes("rj45")) path = "connector/rj45/RJ45 Connector";
          else path = "connector/accessories/Connectors and Pins";
        } else if (p.category === "rack") {
          path = "rack/cctv_rack/Wall-Mount CCTV Rack";
        } else if (p.category === "hdmi_cable") {
          path = "hdmi_cable/display/HDMI Display Cable";
        } else if (p.category === "network") {
          if (name.includes("4g") || name.includes("sim") || name.includes("router")) path = "network/router/4G Wireless Router";
          else path = "network/general/Network Devices";
        } else if (p.category === "accessories") {
          if (name.includes("junction") || name.includes("box")) path = "accessories/junction/Waterproof Junction Box";
          else path = "accessories/general/Installation Accessories";
        } else {
          path = "General";
        }
      }
      const pathParts = path.split('/');
      let subName = pathParts.length > 2 ? pathParts.slice(2).join(' - ') : (pathParts[pathParts.length-1] || "General");
      if (subName === "HDD") subName = "Surveillance HDD";
      if (!groups[subName]) groups[subName] = [];
      groups[subName].push(p);
    });
    return groups;
  }, [products]);

  if (products.length === 0) return null;

  return (
    <Card className="overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 mb-6">
      <div
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-5 bg-card hover:bg-muted/30 transition-colors border-b border-border cursor-pointer select-none"
      >
        <div className="flex items-center gap-4">
          <div className="p-2.5 rounded-xl bg-secondary text-foreground">
            <Icon className="w-5 h-5" />
          </div>
          <div className="text-left">
            <span className="text-sm font-semibold tracking-tight block">{cfg.label}</span>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] text-muted-foreground font-medium">Hardware Library</span>
              <span className="w-1 h-1 rounded-full bg-border" />
              <Badge variant="outline" className="text-[9px] font-medium">{products.length} Items</Badge>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
           {onAddProduct && (
              <button
                onClick={(e) => { e.stopPropagation(); onAddProduct(categoryKey, filterTech === "Wireless" ? "Wireless" : "HD"); }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors outline-none"
              >
                <Plus className="w-3.5 h-3.5" /> Add New
              </button>
           )}
          <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </div>
      </div>

      {open && (
        <div className="flex flex-col bg-card">
          {Object.entries(subGroups).sort().map(([subLabel, items]) => (
            <SubCategoryGroup
              key={subLabel}
              label={subLabel}
              products={items}
              onEdit={onEdit}
              onDuplicate={onDuplicate}
              onToggle={onToggle}
              onDelete={onDelete}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
              onSelectAllGroup={onSelectAllGroup}
              onDeselectAllGroup={onDeselectAllGroup}
              onAddProduct={onAddProduct}
              onRefresh={onRefresh}
              sortField={sortField}
              sortDirection={sortDirection}
              onToggleSort={onToggleSort}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

// â”€â”€â”€ Main Export â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface ProductInventoryProps {
  products: Product[];
  onEdit: (p: Product) => void;
    onDuplicate?: (p: Product) => void;
  onToggle: (p: Product) => void;
  onDelete?: (p: Product) => void;
  onFiltersChange?: (filters: { category: string; technology: string }) => void;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onSelectAllGroup?: (ids: string[]) => void;
  onDeselectAllGroup?: (ids: string[]) => void;
  onAddProduct?: (category: string, technology?: string) => void;
  onRefresh?: () => void;
}


function matchesSearch(p: Product, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    p.display_name.toLowerCase().includes(q) ||
    Boolean(p.technical_name?.toLowerCase().includes(q)) ||
    Boolean(p.internal_sku?.toLowerCase().includes(q)) ||
    Boolean((p.brand || '').toLowerCase().includes(q)) ||
    Boolean(p.hsn_code?.toLowerCase().includes(q))
  );
}

function matchesTech(p: Product, tech: string): boolean {
  if (tech === "all") return true;
  return Boolean(
    p.technologies?.includes(tech as any) ||
    (tech === "Wireless" && (p.technologies?.includes("WiFi" as any) || p.technology === "Wireless" || p.technology === "WiFi" || (p as any).has_wifi)) ||
    (tech === "both" && (p.technologies?.includes("both" as any) || p.technologies?.includes("Common" as any) || p.technology === "Common")) ||
    p.technology === tech
  );
}

function getEffectiveSyncTimestamp(p: Product): any {
  let latestOfferTs: any = null;
  let latestOfferMs = 0;
  for (const offer of Object.values(p.vendor_offers || {})) {
    const ts = (offer as any)?.last_synced_at;
    if (!ts) continue;
    const ms = formatPriceFreshness(ts).timestampMs;
    if (ms > latestOfferMs) {
      latestOfferMs = ms;
      latestOfferTs = ts;
    }
  }
  const topSyncTs = p.last_synced_at;
  const topSyncMs = topSyncTs ? formatPriceFreshness(topSyncTs).timestampMs : 0;
  if (topSyncMs >= latestOfferMs && topSyncMs > 0) return topSyncTs;
  if (latestOfferMs > 0) return latestOfferTs;
  return p.price_updated_at || p.updated_at || p.created_at;
}

function isVendorDelistedOrReview(p: Product): boolean {
  return (
    p.vendor_status === "delisted_deactivated" ||
    p.vendor_status === "missing_review_pending" ||
    (p.is_active === false && p.price_update_source === "Vendor Missing (0 Stock)")
  );
}

function matchesStatusFilter(p: Product, filterStatus: string): boolean {
  if (filterStatus === "all") return true;
  if (filterStatus === "stale_price") {
    return formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale";
  }
  if (filterStatus === "vendor_delisted") {
    return isVendorDelistedOrReview(p);
  }
  return filterStatus === "active" ? Boolean(p.is_active) : !p.is_active;
}

function getEffectiveLegacyVendorId(p: Product): string | null {
  if (p.vendor_id) return String(p.vendor_id).trim();
  if (p.active_supplier_vendor_id) return String(p.active_supplier_vendor_id).trim();
  if (p.vendor_product_id || p.vendor_pid) return "default_mcw";
  return null;
}

function formatVendorDisplayName(vendorId: string, explicitName?: string): string {
  if (explicitName && explicitName.trim() && explicitName.trim() !== vendorId) return explicitName.trim();
  if (vendorId === "default_mcw") return "Mega Compu World";
  if (vendorId === "mega-jaipur") return "Mega Compu World (mega-jaipur)";
  return vendorId;
}

function matchesSupplierFilter(p: Product, filterSupplier: string): boolean {
  if (filterSupplier === "all") return true;
  const offers = p.vendor_offers ? Object.values(p.vendor_offers) : [];
  if (filterSupplier === "__multi__") return offers.length > 1;
  if (filterSupplier === "__no_pid__") return !p.vendor_product_id && !p.vendor_pid && offers.length === 0;
  if (offers.some((o) => getCanonicalSupplierKey(o.vendor_id, o.vendor_name) === filterSupplier)) return true;
  if (p.vendor_id && getCanonicalSupplierKey(p.vendor_id) === filterSupplier) return true;
  if (p.active_supplier_vendor_id && getCanonicalSupplierKey(p.active_supplier_vendor_id) === filterSupplier) return true;
  const legacyId = getEffectiveLegacyVendorId(p);
  return legacyId ? getCanonicalSupplierKey(legacyId) === filterSupplier : false;
}

export function ProductInventory({ 
  products, 
  onEdit,
    onDuplicate,
    onToggle, 
    onDelete,
  onFiltersChange,
  selectedIds,
  onToggleSelect,
  onSelectAllGroup,
  onDeselectAllGroup,
  onAddProduct,
  onRefresh
}: ProductInventoryProps) {
  const [search, setSearch]         = useState("");
  const [filterCat, setFilterCat]   = useState<string>("all");
  const [filterTech, setFilterTech] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterBrand, setFilterBrand] = useState<string>("all");
  const [filterSupplier, setFilterSupplier] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState<number>(50);
  const [sortField, setSortField]       = useState<SortField>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [isReactivatingDelisted, setIsReactivatingDelisted] = useState(false);

  const vendorDelistedTotal = useMemo(
    () => products.filter((p) => isVendorDelistedOrReview(p)).length,
    [products]
  );

  const handleReactivateDelisted = async () => {
    if (vendorDelistedTotal === 0 || isReactivatingDelisted) return;
    setIsReactivatingDelisted(true);
    try {
      const res = await fetch("/api/admin/products/reactivate-delisted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `Reactivated ${data.reactivatedCount} product(s)`);
        if (onRefresh) onRefresh();
        else window.location.reload();
      } else {
        toast.error(data.error || "Failed to reactivate products");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to reactivate products");
    } finally {
      setIsReactivatingDelisted(false);
    }
  };

  const handleToggleSort = (field: SortField) => {
    if (sortField !== field) {
      setSortField(field);
      const defaultDir = (field === "price" || field === "stock" || field === "status") ? "desc" : "asc";
      setSortDirection(defaultDir);
    } else if (sortDirection === "asc") {
      setSortDirection("desc");
    } else {
      setSortField(null);
      setSortDirection("asc");
    }
  };

  useEffect(() => {
    onFiltersChange?.({
      category: filterCat === "all" ? "" : filterCat,
      technology: filterTech === "all" ? "" : filterTech,
    });
  }, [filterCat, filterTech, onFiltersChange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisibleCount(50);
  }, [search, filterCat, filterTech, filterStatus, filterBrand, filterSupplier]);

  // Dynamic available brands based on category, technology, status, supplier, and search
  const availableBrands = useMemo(() => {
    const brandCounts = new Map<string, { name: string; count: number }>();

    for (const p of products) {
      if (search && !matchesSearch(p, search)) continue;
      if (!matchesStatusFilter(p, filterStatus)) continue;
      if (!matchesSupplierFilter(p, filterSupplier)) continue;

      const pCat = p.category || "addon";
      if (filterCat !== "all" && pCat !== filterCat) continue;

      if (!matchesTech(p, filterTech)) continue;

      const rawBrand = p.brand || inferBrandFromName(p.display_name);
      if (!rawBrand) continue;
      const key = getCanonicalBrandKey(rawBrand);
      if (!key || key === "all") continue;
      const canonicalName = getCanonicalBrandName(rawBrand);

      const existing = brandCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        brandCounts.set(key, { name: canonicalName, count: 1 });
      }
    }

    return Array.from(brandCounts.values()).sort((a, b) => {
      if (a.name === "Budget Brand") return -1;
      if (b.name === "Budget Brand") return 1;
      return a.name.localeCompare(b.name);
    });
  }, [products, search, filterCat, filterTech, filterStatus, filterSupplier]);

  // Dynamic available categories based on brand, technology, status, supplier, and search
  const availableCategories = useMemo(() => {
    const catCounts = new Map<string, number>();

    for (const p of products) {
      if (search && !matchesSearch(p, search)) continue;
      if (!matchesStatusFilter(p, filterStatus)) continue;
      if (!matchesSupplierFilter(p, filterSupplier)) continue;

      if (filterBrand !== "all" && !isBrandMatch(p, filterBrand)) continue;

      if (!matchesTech(p, filterTech)) continue;

      const pCat = p.category || "addon";
      catCounts.set(pCat, (catCounts.get(pCat) || 0) + 1);
    }

    const list: Array<{ key: string; label: string; count: number }> = [];
    for (const [key, cfg] of Object.entries(CATEGORIES)) {
      const count = catCounts.get(key) || 0;
      if (count > 0) {
        list.push({ key, label: cfg.label, count });
      }
    }

    for (const [key, count] of catCounts.entries()) {
      if (!CATEGORIES[key] && count > 0) {
        list.push({ key, label: key.charAt(0).toUpperCase() + key.slice(1), count });
      }
    }

    return list;
  }, [products, search, filterBrand, filterTech, filterStatus, filterSupplier]);

  // Dynamic technology counts based on category, brand, status, supplier, and search
  const techCounts = useMemo(() => {
    const counts = { all: 0, IP: 0, HD: 0, Wireless: 0, both: 0 };
    for (const p of products) {
      if (search && !matchesSearch(p, search)) continue;
      if (!matchesStatusFilter(p, filterStatus)) continue;
      if (!matchesSupplierFilter(p, filterSupplier)) continue;
      if (filterCat !== "all" && (p.category || "addon") !== filterCat) continue;
      if (filterBrand !== "all" && !isBrandMatch(p, filterBrand)) continue;

      counts.all += 1;
      if (matchesTech(p, "IP")) counts.IP += 1;
      if (matchesTech(p, "HD")) counts.HD += 1;
      if (matchesTech(p, "Wireless")) counts.Wireless += 1;
      if (matchesTech(p, "both")) counts.both += 1;
    }
    return counts;
  }, [products, search, filterCat, filterBrand, filterStatus, filterSupplier]);

  // Dynamic status counts based on category, brand, technology, supplier, and search
  const statusCounts = useMemo(() => {
    const counts = { all: 0, active: 0, inactive: 0, stale: 0, vendorDelisted: 0 };
    for (const p of products) {
      if (search && !matchesSearch(p, search)) continue;
      if (!matchesSupplierFilter(p, filterSupplier)) continue;
      if (filterCat !== "all" && (p.category || "addon") !== filterCat) continue;
      if (filterBrand !== "all" && !isBrandMatch(p, filterBrand)) continue;
      if (!matchesTech(p, filterTech)) continue;

      counts.all += 1;
      if (p.is_active) counts.active += 1;
      else counts.inactive += 1;
      if (formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale") {
        counts.stale += 1;
      }
      if (isVendorDelistedOrReview(p)) {
        counts.vendorDelisted += 1;
      }
    }
    return counts;
  }, [products, search, filterCat, filterBrand, filterTech, filterSupplier]);

  // Bidirectional auto-reset handlers
  const handleCategoryChange = (newCat: string) => {
    setFilterCat(newCat);
    if (newCat !== "all" && filterBrand !== "all") {
      const hasProductsForBrand = products.some(p => {
        const matchSearch = matchesSearch(p, search);
        const matchCat = (p.category || "addon") === newCat;
        const matchBrand = isBrandMatch(p, filterBrand);
        const matchStatus = filterStatus === "all" || (filterStatus === "stale_price" ? formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale" : (filterStatus === "active" ? p.is_active : !p.is_active));
        const matchTech = matchesTech(p, filterTech);
        return matchSearch && matchCat && matchBrand && matchStatus && matchTech;
      });
      if (!hasProductsForBrand) {
        setFilterBrand("all");
      }
    }
  };

  const handleBrandChange = (newBrand: string) => {
    setFilterBrand(newBrand);
    if (newBrand !== "all" && filterCat !== "all") {
      const hasProductsForCat = products.some(p => {
        const matchSearch = matchesSearch(p, search);
        const matchCat = (p.category || "addon") === filterCat;
        const matchBrand = isBrandMatch(p, newBrand);
        const matchStatus = filterStatus === "all" || (filterStatus === "stale_price" ? formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale" : (filterStatus === "active" ? p.is_active : !p.is_active));
        const matchTech = matchesTech(p, filterTech);
        return matchCat && matchBrand && matchStatus && matchTech;
      });
      if (!hasProductsForCat) {
        setFilterCat("all");
      }
    }
  };

  const handleTechChange = (newTech: string) => {
    setFilterTech(newTech);
    if (newTech !== "all") {
      if (filterCat !== "all") {
        const hasProductsInCat = products.some(p => {
          const matchCat = (p.category || "addon") === filterCat;
          const matchTech = matchesTech(p, newTech);
          const matchStatus = filterStatus === "all" || (filterStatus === "stale_price" ? formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale" : (filterStatus === "active" ? p.is_active : !p.is_active));
          return matchCat && matchTech && matchStatus;
        });
        if (!hasProductsInCat) setFilterCat("all");
      }
      if (filterBrand !== "all") {
        const hasProductsInBrand = products.some(p => {
          const matchBrand = isBrandMatch(p, filterBrand);
          const matchTech = matchesTech(p, newTech);
          const matchStatus = filterStatus === "all" || (filterStatus === "stale_price" ? formatPriceFreshness(getEffectiveSyncTimestamp(p)).tier === "stale" : (filterStatus === "active" ? p.is_active : !p.is_active));
          return matchBrand && matchTech && matchStatus;
        });
        if (!hasProductsInBrand) setFilterBrand("all");
      }
    }
  };

  const handleClearAllFilters = () => {
    setSearch("");
    setFilterCat("all");
    setFilterBrand("all");
    setFilterTech("all");
    setFilterStatus("all");
    setFilterSupplier("all");
    setSortField(null);
    setSortDirection("asc");
  };

  // Safety fallback effect to prevent stale values
  useEffect(() => {
    if (filterBrand !== "all") {
      const brandFound = availableBrands.some(b => b.name === filterBrand || isBrandMatch({ brand: b.name }, filterBrand));
      if (!brandFound) {
        setFilterBrand("all");
      }
    }
  }, [availableBrands, filterBrand]);

  useEffect(() => {
    if (filterCat !== "all") {
      const catFound = availableCategories.some(c => c.key === filterCat);
      if (!catFound) {
        setFilterCat("all");
      }
    }
  }, [availableCategories, filterCat]);

  const availableSuppliers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    let total = 0;
    let multiCount = 0;
    let noPidCount = 0;
    for (const p of products) {
      if (search && !matchesSearch(p, search)) continue;
      if (filterCat !== "all" && (p.category || "addon") !== filterCat) continue;
      if (filterBrand !== "all" && !isBrandMatch(p, filterBrand)) continue;
      if (!matchesTech(p, filterTech)) continue;
      if (!matchesStatusFilter(p, filterStatus)) continue;

      total++;
      const offers = p.vendor_offers ? Object.values(p.vendor_offers) : [];
      if (offers.length > 1) multiCount++;
      if (!p.vendor_product_id && !p.vendor_pid && offers.length === 0) noPidCount++;
      if (offers.length > 0) {
        const seenForProduct = new Set<string>();
        offers.forEach((o) => {
          const rawId = String(o.vendor_id || "default_mcw").trim();
          const key = getCanonicalSupplierKey(rawId, o.vendor_name);
          if (!key || seenForProduct.has(key)) return;
          seenForProduct.add(key);
          const label = getCanonicalSupplierLabel(rawId, o.vendor_name);
          const cur = map.get(key) || { id: key, name: label, count: 0 };
          cur.count += 1;
          map.set(key, cur);
        });
      } else {
        const legacyId = getEffectiveLegacyVendorId(p);
        if (legacyId) {
          const key = getCanonicalSupplierKey(legacyId);
          const label = getCanonicalSupplierLabel(legacyId);
          const cur = map.get(key) || {
            id: key,
            name: label,
            count: 0,
          };
          cur.count += 1;
          map.set(key, cur);
        }
      }
    }
    return {
      total,
      list: Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      multiCount,
      noPidCount,
    };
  }, [products, search, filterCat, filterBrand, filterTech, filterStatus]);

  useEffect(() => {
    if (filterSupplier === "all") return;
    if (filterSupplier === "__multi__" && availableSuppliers.multiCount === 0) setFilterSupplier("all");
    else if (filterSupplier === "__no_pid__" && availableSuppliers.noPidCount === 0) setFilterSupplier("all");
    else if (
      filterSupplier !== "__multi__" &&
      filterSupplier !== "__no_pid__" &&
      !availableSuppliers.list.some((s) => s.id === filterSupplier)
    ) {
      setFilterSupplier("all");
    }
  }, [availableSuppliers, filterSupplier]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchSearch = matchesSearch(p, search);
      const matchCat    = filterCat === "all"    || (p.category || "addon") === filterCat;
      const matchTech   = matchesTech(p, filterTech);
      const matchStatus = matchesStatusFilter(p, filterStatus);
      const matchBrand  = filterBrand === "all"  || isBrandMatch(p, filterBrand);
      const matchSupplier = matchesSupplierFilter(p, filterSupplier);
      return matchSearch && matchCat && matchTech && matchStatus && matchBrand && matchSupplier;
    });
  }, [products, search, filterCat, filterTech, filterStatus, filterBrand, filterSupplier]);

  const counts = useMemo(() => ({
    camera:    filtered.filter((p) => p.category === "cctv_camera").length,
    recorder:  filtered.filter((p) => p.category === "recorder").length,
    addons:    filtered.filter((p) => !["cctv_camera", "recorder"].includes(p.category || "")).length,
    active:    products.filter((p) => p.is_active).length,
    total:     products.length,
  }), [filtered, products]);

  const visibleFiltered = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const hasActiveFilters = Boolean(
    search || filterCat !== "all" || filterBrand !== "all" || filterTech !== "all" || filterStatus !== "all" || filterSupplier !== "all" || sortField !== null
  );

  const hasCoreItems = useMemo(() => {
    return Object.keys(MUST_HAVE_CATEGORIES).some(cat => 
      visibleFiltered.some(p => (p.category || "accessories") === cat)
    );
  }, [visibleFiltered]);

  const hasOptionalItems = useMemo(() => {
    return Object.keys(OPTIONAL_CATEGORIES).some(cat => 
      visibleFiltered.some(p => (p.category || "accessories") === cat)
    );
  }, [visibleFiltered]);

  return (
    <div className="space-y-8">

      {/* ── Stats bar ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Chip label="Total Catalog"         value={counts.total}     dot="bg-slate-400" />
        <Chip label="CCTV Cameras"          value={counts.camera}    dot="bg-blue-600" />
        <Chip label="DVR & NVR Units"       value={counts.recorder}  dot="bg-amber-500" />
        <Chip label="Storage & Infra"       value={counts.addons}    dot="bg-indigo-500" />
        <Chip label="Active SKUs"           value={counts.active}    dot="bg-emerald-600" />
      </div>

      {/* ── GST Paid Master Accounting Callout ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 text-xs">
        <div className="flex items-center gap-2">
          <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] px-2 py-0.5 shadow-2xs">
            GST PAID
          </Badge>
          <span className="font-semibold text-blue-950 dark:text-blue-200">
            Catalog Pricing Accounting: All wholesale base costs and customer unit selling prices are GST-paid (18% GST inclusive).
          </span>
        </div>
        <span className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">
          Tax-Inclusive Standard
        </span>
      </div>

      {/* ── Filter bar ── */}
      <Card className="p-4 sm:p-5 sticky top-2 z-20 shadow-md backdrop-blur-md bg-card/95 border-border/80 transition-all">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-secondary text-foreground">
              <ListFilter className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight">Inventory Filters</h3>
              <p className="text-xs text-muted-foreground">
                Showing {filtered.length} of {products.length} SKUs
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {vendorDelistedTotal > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleReactivateDelisted}
                  disabled={isReactivatingDelisted}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Restore all products falsely marked Vendor Delisted / Missing Review back to Active (skips Manually Off items)"
                >
                  {isReactivatingDelisted ? "Reactivating..." : `Reactivate All Vendor-Delisted (${vendorDelistedTotal})`}
                </button>
                <a
                  href="/admin/vendor-import"
                  className="px-2.5 py-1 rounded-md bg-blue-600/10 hover:bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Open Vendor Import & run Known PIDs Only to recheck direct product URLs for missing/delisted items"
                >
                  Recheck URLs →
                </a>
              </>
            )}
            {hasActiveFilters && (
              <button
                onClick={handleClearAllFilters}
                className="text-xs text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Reset All
              </button>
            )}
          </div>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-2.5">
          <div className="relative lg:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <select 
            value={filterCat} 
            onChange={(e) => handleCategoryChange(e.target.value)} 
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">All Categories ({availableCategories.reduce((s, c) => s + c.count, 0)})</option>
            {availableCategories.map(c => (
              <option key={c.key} value={c.key}>{c.label} ({c.count})</option>
            ))}
          </select>

          <select 
            value={filterBrand} 
            onChange={(e) => handleBrandChange(e.target.value)} 
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">All Brands ({availableBrands.reduce((s, b) => s + b.count, 0)})</option>
            {availableBrands.map(b => (
              <option key={b.name} value={b.name}>{b.name} ({b.count})</option>
            ))}
          </select>

          <select 
            value={filterTech} 
            onChange={(e) => handleTechChange(e.target.value)} 
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">All Tech ({techCounts.all})</option>
            {techCounts.IP > 0 && <option value="IP">Digital IP System ({techCounts.IP})</option>}
            {techCounts.HD > 0 && <option value="HD">Analog HD System ({techCounts.HD})</option>}
            {techCounts.Wireless > 0 && <option value="Wireless">Smart Wireless (Wi-Fi) ({techCounts.Wireless})</option>}
            {techCounts.both > 0 && <option value="both">Hybrid Tech ({techCounts.both})</option>}
          </select>

          <select 
            value={filterStatus} 
            onChange={(e) => setFilterStatus(e.target.value)} 
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">All Status ({statusCounts.all})</option>
            <option value="active">Active Deployment ({statusCounts.active})</option>
            <option value="inactive">Off-line / Archive ({statusCounts.inactive})</option>
            {statusCounts.vendorDelisted > 0 && (
              <option value="vendor_delisted">Vendor Delisted / Review ({statusCounts.vendorDelisted})</option>
            )}
            <option value="stale_price">Stale Prices (&gt;30d) ({statusCounts.stale})</option>
          </select>

          <select
            value={filterSupplier}
            onChange={(e) => setFilterSupplier(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Filter by Supplier"
          >
            <option value="all">All Suppliers ({availableSuppliers.total})</option>
            {availableSuppliers.multiCount > 0 && (
              <option value="__multi__">Multi-Vendor (2+) ({availableSuppliers.multiCount})</option>
            )}
            {availableSuppliers.noPidCount > 0 && (
              <option value="__no_pid__">No Vendor PID ({availableSuppliers.noPidCount})</option>
            )}
            {availableSuppliers.list.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.count})</option>
            ))}
          </select>

          <select 
            value={sortField ? `${sortField}-${sortDirection}` : "default"} 
            onChange={(e) => {
              const val = e.target.value;
              if (val === "default") {
                setSortField(null);
              } else {
                const [f, d] = val.split("-") as [SortField, SortDirection];
                setSortField(f);
                setSortDirection(d);
              }
            }}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="default">Sort: Default</option>
            <option value="price-asc">Pricing: Low to High (₹ ↑)</option>
            <option value="price-desc">Pricing: High to Low (₹ ↓)</option>
            <option value="price_updated-asc">Price Updated: Oldest First</option>
            <option value="price_updated-desc">Price Updated: Newest First</option>
            <option value="name-asc">Name: A to Z</option>
            <option value="name-desc">Name: Z to A</option>
            <option value="brand-asc">Manufacturer: A to Z</option>
            <option value="brand-desc">Manufacturer: Z to A</option>
            <option value="stock-desc">Stock: High to Low</option>
            <option value="status-desc">Status: Active First</option>
            <option value="status-asc">Status: Inactive First</option>
          </select>
        </div>

        {/* Active Filter Chips */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-border">
            <span className="text-xs font-medium text-muted-foreground mr-1">Active:</span>
            {search && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Search: &ldquo;{search}&rdquo;
                <button onClick={() => setSearch("")} className="hover:bg-muted rounded p-0.5" title="Remove search filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {filterCat !== "all" && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Segment: {CATEGORIES[filterCat]?.label || filterCat}
                <button onClick={() => handleCategoryChange("all")} className="hover:bg-muted rounded p-0.5" title="Remove category filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {filterBrand !== "all" && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Brand: {filterBrand}
                <button onClick={() => handleBrandChange("all")} className="hover:bg-muted rounded p-0.5" title="Remove manufacturer filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {filterTech !== "all" && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Tech: {filterTech === "IP" ? "Digital IP" : filterTech === "HD" ? "Analog HD" : filterTech === "Wireless" ? "Smart Wireless" : "Hybrid"}
                <button onClick={() => handleTechChange("all")} className="hover:bg-muted rounded p-0.5" title="Remove technology filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {filterStatus !== "all" && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Status: {filterStatus === "active" ? "Active" : "Off-line"}
                <button onClick={() => setFilterStatus("all")} className="hover:bg-muted rounded p-0.5" title="Remove status filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {filterSupplier !== "all" && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Supplier: {filterSupplier === "__multi__" ? "Multi-Vendor (2+)" : filterSupplier === "__no_pid__" ? "No Vendor PID" : (availableSuppliers.list.find(s => s.id === filterSupplier)?.name || filterSupplier)}
                <button onClick={() => setFilterSupplier("all")} className="hover:bg-muted rounded p-0.5" title="Remove supplier filter">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {sortField && (
              <Badge variant="secondary" className="gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-normal">
                Sort: {
                  sortField === "price" ? (sortDirection === "asc" ? "Pricing: Low to High" : "Pricing: High to Low") :
                  sortField === "name" ? (sortDirection === "asc" ? "Name: A to Z" : "Name: Z to A") :
                  sortField === "brand" ? (sortDirection === "asc" ? "Manufacturer: A to Z" : "Manufacturer: Z to A") :
                  sortField === "stock" ? "Stock: High to Low" :
                  (sortDirection === "desc" ? "Status: Active First" : "Status: Inactive First")
                }
                <button onClick={() => setSortField(null)} className="hover:bg-muted rounded p-0.5" title="Reset sort">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            <button
              onClick={handleClearAllFilters}
              className="text-xs text-primary hover:underline font-semibold ml-2 py-0.5 cursor-pointer"
            >
              Clear All ({filtered.length} matching)
            </button>
          </div>
        )}
      </Card>

      {/* ── Category groups ── */}
      {filtered.length > 0 && (
        <div>
          {hasCoreItems && (
            <>
              <div className="pt-4 pb-4">
                <h2 className="text-xl font-bold tracking-tight text-primary">
                  Core CCTV Hardware
                </h2>
                <p className="text-sm text-muted-foreground">
                  Essential cameras, recorders, surveillance storage, and power components.
                </p>
              </div>
              {Object.keys(MUST_HAVE_CATEGORIES).map((cat) => {
                const items = visibleFiltered.filter((p) => {
                  const pCat = p.category || "accessories";
                  return pCat === cat;
                });
                
                return (
                  <CategorySection
                    key={cat}
                    categoryKey={cat}
                    products={items}
                    onEdit={onEdit}
                    onDuplicate={onDuplicate}
                    onToggle={onToggle}
                    onDelete={onDelete}
                    selectedIds={selectedIds}
                    onToggleSelect={onToggleSelect}
                    onSelectAllGroup={onSelectAllGroup}
                    onDeselectAllGroup={onDeselectAllGroup}
                    onAddProduct={onAddProduct}
                    onRefresh={onRefresh}
                    filterTech={filterTech}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onToggleSort={handleToggleSort}
                  />
                );
              })}
            </>
          )}

          {hasOptionalItems && (
            <>
              <div className="pt-8 pb-4">
                <h2 className="text-xl font-bold tracking-tight text-primary">Optional Upgrades</h2>
                <p className="text-sm text-muted-foreground">Add-ons, maintenance, and secondary hardware.</p>
              </div>
              {Object.keys(OPTIONAL_CATEGORIES).map((cat) => {
                const items = visibleFiltered.filter((p) => {
                  const pCat = p.category || "accessories";
                  return pCat === cat;
                });
                
                return (
                  <CategorySection
                    key={cat}
                    categoryKey={cat}
                    products={items}
                    onEdit={onEdit}
                    onDuplicate={onDuplicate}
                    onToggle={onToggle}
                    onDelete={onDelete}
                    selectedIds={selectedIds}
                    onToggleSelect={onToggleSelect}
                    onSelectAllGroup={onSelectAllGroup}
                    onDeselectAllGroup={onDeselectAllGroup}
                    onAddProduct={onAddProduct}
                    onRefresh={onRefresh}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onToggleSort={handleToggleSort}
                  />
                );
              })}
            </>
          )}
        </div>
      )}

      {visibleCount < filtered.length && (
        <div className="flex justify-center mt-6">
          <button 
            onClick={() => setVisibleCount(v => v + 50)}
            className="flex items-center gap-2 bg-secondary hover:bg-secondary/80 text-secondary-foreground px-6 py-2.5 rounded-full text-xs font-semibold transition-colors"
          >
            Load More
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

{filtered.length === 0 && (
        <Card className="flex flex-col items-center justify-center p-16 text-center border-dashed">
          <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center mb-6">
            <Package className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold tracking-tight mb-2">No products found</h3>
          <p className="text-sm text-muted-foreground max-w-sm mb-6">
            We couldn't find any products matching your current filters.
          </p>
          <button 
            onClick={() => {setSearch(""); setFilterCat("all"); setFilterTech("all"); setFilterStatus("all"); setFilterBrand("all"); setFilterSupplier("all");}}
            className="bg-primary text-primary-foreground hover:bg-primary/90 px-6 py-2.5 rounded-md text-sm font-semibold transition-colors"
          >
            Reset Filters
          </button>
        </Card>
      )}
    </div>
  );
}


