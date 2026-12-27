"use client";

import { useEffect, useState } from "react";
import { Product } from "@/types";
import { Loader2, Plus, Save, X, Package, IndianRupee, BadgeDollarSign, Camera, Info, Settings, Tag, Target, HardDrive, Trash2, Sparkles, ChevronDown, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { ProductInventory } from "@/components/admin/ProductInventory";
import { ProductsSkeleton } from "@/components/admin/ProductsSkeleton";
import { BackButton } from "@/components/admin/BackButton";
import { BulkImportExport } from "@/components/admin/BulkImportExport";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { CategoryGroupSelector } from "@/components/admin/CategoryGroupSelector";
import { BrandSelector } from "@/components/admin/BrandSelector";
import { SpecBadgePicker } from "@/components/admin/SpecBadgePicker";
import { getRegisteredCanonicalBrands } from "@/lib/brand-utils";
import { BUILTIN_SPEC_BRAIN, deriveProductCapabilitiesFromSpecs, type SpecKnowledgeEntry } from "@/lib/vendor/spec-brain";
import { buildVendorLiveCheckUrl, normalizeVendorUrl } from "@/lib/vendor/vendor-url";
import { normalizeVendorPid } from "@/lib/vendor/pid-matcher";
import { computeSyncedLooseRates, resolveLooseUnitInfo } from "@/lib/vendor/loose-rate-sync";
import { LockInExposureBanner } from "@/components/admin/LockInExposureBanner";
import { PageHeader } from "@/components/admin/PageHeader";
import { CatalogHubTabs } from "@/components/admin/catalog/CatalogHubTabs";
import Link from "next/link";
import { auth } from "@/lib/firebase-client";
import { SyncStatusPill } from "@/components/shared/SyncStatusPill";
import {
  DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
  clearAllSnapshots,
  readSnapshot,
  readSnapshotSync,
  subscribeSnapshotEvents,
  writeSnapshot,
} from "@/lib/client/snapshot-cache";

const PRODUCTS_CACHE_KEY = "admin:products:catalog";
const PRODUCTS_SCHEMA_VERSION = 1;

interface ProductsCachedSnapshot {
  products: Product[];
  featureTags: any[];
  registeredBrands: string[];
  specKnowledge: SpecKnowledgeEntry[];
}

export default function AdminProductsPage() {
  const initialCacheHit =
    typeof window !== "undefined"
      ? readSnapshotSync<ProductsCachedSnapshot>(PRODUCTS_CACHE_KEY, {
          schemaVersion: PRODUCTS_SCHEMA_VERSION,
        })
      : null;

  const [products, setProducts] = useState<Product[]>(() => initialCacheHit?.data?.products ?? []);
  const [featureTags, setFeatureTags] = useState<any[]>(() => initialCacheHit?.data?.featureTags ?? []);
  const [registeredBrands, setRegisteredBrands] = useState<string[]>(
    () => initialCacheHit?.data?.registeredBrands ?? getRegisteredCanonicalBrands()
  );
  const [specKnowledge, setSpecKnowledge] = useState<SpecKnowledgeEntry[]>(
    () => initialCacheHit?.data?.specKnowledge ?? BUILTIN_SPEC_BRAIN
  );
  const [isLoading, setIsLoading] = useState(!initialCacheHit);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => initialCacheHit?.savedAt ?? null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [hasLiveSync, setHasLiveSync] = useState(false);

  // Helper to extract bearer token for API calls
  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    try {
      if (auth?.currentUser) {
        const token = await auth.currentUser.getIdToken();
        if (token) return { "Authorization": `Bearer ${token}` };
      }
    } catch {
      // Fall back to cookie auth
    }
    return {};
  };

  // Helper for unauthorized toast with 1-click re-login
  const showUnauthorizedToast = () => {
    toast.error("सत्र समाप्त हो गया है (Session Expired / Unauthorized)। कृपया पुनः लॉगिन करें।", {
      action: {
        label: "लॉगिन करें",
        onClick: () => {
          window.location.href = `/admin/login?redirect=${encodeURIComponent(window.location.pathname)}`;
        }
      },
      duration: 8000
    });
  };

  // Active filters â€” kept in sync with ProductInventory for intelligent export
  const [activeFilters, setActiveFilters] = useState<{ category: string; technology: string }>({
    category: "",
    technology: "",
  });
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"basic" | "specs" | "pricing" | "marketing">("basic");

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    void readSnapshot<ProductsCachedSnapshot>(PRODUCTS_CACHE_KEY, {
      schemaVersion: PRODUCTS_SCHEMA_VERSION,
    }).then((hit) => {
      if (active && hit?.data && !hasLiveSync) {
        setProducts(hit.data.products || []);
        setFeatureTags(hit.data.featureTags || []);
        if (Array.isArray(hit.data.registeredBrands) && hit.data.registeredBrands.length > 0) {
          setRegisteredBrands(hit.data.registeredBrands);
        }
        if (Array.isArray(hit.data.specKnowledge) && hit.data.specKnowledge.length > 0) {
          setSpecKnowledge(hit.data.specKnowledge);
        }
        setLastSyncedAt(hit.savedAt);
        setIsLoading(false);
      }
    });

    fetchData();

    const onOnline = () => {
      setIsOffline(false);
      void fetchData();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const unsubscribe = subscribeSnapshotEvents((evt) => {
      if (evt.type === "CLEAR_ALL" && active) {
        setProducts([]);
        setFeatureTags([]);
        setLastSyncedAt(null);
        setHasLiveSync(false);
      }
    });

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOffline(true);
      setIsSyncing(false);
      setIsLoading(false);
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const authHeaders = await getAuthHeaders();
      const [prodRes, tagRes, brandRes, specRes] = await Promise.all([
        fetch(`/api/admin/products?_t=${Date.now()}`, { headers: authHeaders }),
        fetch(`/api/admin/features?_t=${Date.now()}`, { headers: authHeaders }),
        fetch(`/api/admin/brands?_t=${Date.now()}`, { headers: authHeaders }),
        fetch(`/api/admin/vendor/spec-knowledge?_t=${Date.now()}`, { headers: authHeaders })
      ]);
      const prodData = await prodRes.json();
      const tagData = await tagRes.json();
      const brandData = await brandRes.json().catch(() => ({}));
      const specData = await specRes.json().catch(() => ({}));
      
      if (prodRes.status === 401 || prodRes.status === 403 || prodData.error === "Unauthorized") {
        await clearAllSnapshots();
        setProducts([]);
        showUnauthorizedToast();
        return;
      }

      const nextProducts = prodData.success ? prodData.products : products;
      const nextTags = tagData.success ? tagData.tags : featureTags;
      const nextBrands =
        brandData?.success && Array.isArray(brandData.brands)
          ? brandData.brands
          : registeredBrands;
      const nextSpecs =
        specData?.success && Array.isArray(specData.entries)
          ? specData.entries
          : specKnowledge;

      if (prodData.success) setProducts(nextProducts);
      if (tagData.success) setFeatureTags(nextTags);
      if (brandData?.success && Array.isArray(brandData.brands)) {
        setRegisteredBrands(nextBrands);
      }
      if (specData?.success && Array.isArray(specData.entries)) {
        setSpecKnowledge(nextSpecs);
      }

      const now = Date.now();
      setIsOffline(false);
      setHasLiveSync(true);
      setLastSyncedAt(now);
      if (prodData.success) {
        void writeSnapshot<ProductsCachedSnapshot>(
          PRODUCTS_CACHE_KEY,
          {
            products: nextProducts,
            featureTags: nextTags,
            registeredBrands: nextBrands,
            specKnowledge: nextSpecs,
          },
          {
            schemaVersion: PRODUCTS_SCHEMA_VERSION,
            ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
            savedAt: now,
          }
        );
      }
    } catch (error) {
      console.error("Failed to load data:", error);
      const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
      setIsOffline(offlineNow);
      setSyncError(offlineNow ? "Offline — showing saved catalog" : "Failed to sync catalog");
      if (products.length === 0) {
        toast.error("Failed to load catalog data");
      }
    } finally {
      setIsSyncing(false);
      setIsLoading(false);
    }
  };

  const fetchProducts = async () => {
    setIsSyncing(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/admin/products?_t=${Date.now()}`, { headers: authHeaders });
      const data = await res.json();
      if (res.status === 401 || res.status === 403 || data.error === "Unauthorized") {
        await clearAllSnapshots();
        setProducts([]);
        showUnauthorizedToast();
        return;
      }
      if (data.success) {
        setProducts(data.products);
        const now = Date.now();
        setLastSyncedAt(now);
        setHasLiveSync(true);
        void writeSnapshot<ProductsCachedSnapshot>(
          PRODUCTS_CACHE_KEY,
          {
            products: data.products,
            featureTags,
            registeredBrands,
            specKnowledge,
          },
          {
            schemaVersion: PRODUCTS_SCHEMA_VERSION,
            ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
            savedAt: now,
          }
        );
      }
    } catch (error) {
      console.error("Failed to load products:", error);
      if (products.length === 0) {
        toast.error("Failed to load catalog");
      }
    } finally {
      setIsSyncing(false);
      setIsLoading(false);
    }
  };

  const handleToggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const handleSelectAllGroup = (ids: string[]) => {
    const newSet = new Set(selectedIds);
    ids.forEach(id => newSet.add(id));
    setSelectedIds(newSet);
  };

  const handleDeselectAllGroup = (ids: string[]) => {
    const newSet = new Set(selectedIds);
    ids.forEach(id => newSet.delete(id));
    setSelectedIds(newSet);
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedIds.size} products?`)) return;

    const ids = Array.from(selectedIds).join(",");
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/admin/products?ids=${ids}`, {
        method: "DELETE",
        headers: authHeaders
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 403 || data.error === "Unauthorized") {
        showUnauthorizedToast();
        return;
      }
      if (data.success) {
        toast.success("Products deleted successfully");
        setSelectedIds(new Set());
        fetchProducts();
      } else {
        throw new Error(data.error);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete products");
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!product.id) return;
    if (!confirm(`Are you sure you want to delete "${product.display_name}"?`)) return;

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/admin/products?id=${product.id}`, {
        method: "DELETE",
        headers: authHeaders
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 403 || data.error === "Unauthorized") {
        showUnauthorizedToast();
        return;
      }
      if (data.success) {
        toast.success(`"${product.display_name}" deleted successfully`);
        setSelectedIds(prev => {
          const next = new Set(prev);
          next.delete(product.id!);
          return next;
        });
        fetchProducts();
      } else {
        throw new Error(data.error);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete product");
    }
  };

  const handleToggleActive = async (product: Product) => {
    const id = product.id!;
    const currentStatus = product.is_active;
    const prevManualOff = product.manually_deactivated;
    const nextStatus = !currentStatus;
    const nextManualOff = !nextStatus;
    try {
      // Optimistic update (marks manual deactivation so auto-sync will not revive)
      setProducts(products.map(p => p.id === id ? { ...p, is_active: nextStatus, manually_deactivated: nextManualOff } : p));
      
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders
        },
        body: JSON.stringify({ id, is_active: nextStatus, manually_deactivated: nextManualOff })
      });
      
      if (res.status === 401 || res.status === 403) {
        // Revert optimistic update
        setProducts(products.map(p => p.id === id ? { ...p, is_active: currentStatus, manually_deactivated: prevManualOff } : p));
        showUnauthorizedToast();
        return;
      }
      if (!res.ok) throw new Error("Update failed");
      toast.success(currentStatus ? "Marked Inactive (Protected from auto-sync)" : "Marked Active");
    } catch (error) {
      // Revert optimistic update
      setProducts(products.map(p => p.id === id ? { ...p, is_active: currentStatus, manually_deactivated: prevManualOff } : p));
      toast.error("Failed to update status");
    }
  };

  // Helper to auto-compute catalog paths for unassigned products
  const autoComputeCatalogPath = (category: string, tech?: string) => {
    const t = (tech || "").toLowerCase();
    if (category === "cctv_camera") {
      if (t === "hd") return "cctv_camera/hd/HD Camera";
      if (t === "ip") return "cctv_camera/ip/IP Camera";
      if (t === "wifi" || t === "wireless") return "cctv_camera/wifi/WiFi Camera";
      return "cctv_camera/General";
    }
    if (category === "recorder") {
      if (t === "hd") return "recorder/hd/DVR";
      if (t === "ip") return "recorder/ip/NVR";
      return "recorder/xvr/XVR";
    }
    if (category === "storage") return "storage/HDD";
    if (category === "cable") return "cable/Transmission Cable";
    if (category === "power_device") return "power_device/Power Supply";
    if (category === "connector") return "connector/Connectors";
    if (category === "network") return "network/Network Device";
    if (category === "accessories") return "accessories/Accessory";
    return `${category}/General`;
  };

    const handleDuplicate = (product: Product) => {
    const { id, created_at, updated_at, ...rest } = product;
    if (rest.category === 'rack' && !rest.rack_u_height) {
      const match = rest.display_name?.toLowerCase().match(/(\\d+)\\s*u\\b/);
      if (match) rest.rack_u_height = parseInt(match[1]);
    }
    setEditingProduct({ 
      ...rest, 
      display_name: (rest.display_name || "") + " (Copy)",
      technical_name: "" 
    });
    setActiveTab('basic');
    setIsModalOpen(true);
  };

  const handleEdit = (product: Product) => {
    const p = { ...product };
    
    // Auto-fill missing specific specs from title or technologies for backwards compatibility
    if (p.category === 'rack' && !p.rack_u_height) {
      const match = p.display_name?.toLowerCase().match(/(\d+)\s*u\b/);
      if (match) p.rack_u_height = parseInt(match[1]);
      else if (p.technologies?.some(t => t.toLowerCase().endsWith('u'))) {
        const uTech = p.technologies.find(t => t.toLowerCase().endsWith('u'));
        if (uTech) p.rack_u_height = parseInt(uTech);
      }
    }
    if (p.category === 'cable' && !p.cable_length_m) {
      const match = p.display_name?.toLowerCase().match(/(\d+)\s*(?:m|mtr|mtrs|meter|meters|roll|rolls)\b/);
      if (match) p.cable_length_m = parseInt(match[1]);
    }
    if (p.category === 'power_device') {
      if (!p.power_voltage_v) {
        const match = p.display_name?.match(/\b(\d+(?:\.\d+)?)\s*v\b/i);
        if (match) p.power_voltage_v = parseFloat(match[1]);
      }
      if (!p.power_amperage_a) {
        const match = p.display_name?.match(/\b(\d+(?:\.\d+)?)\s*a\b/i);
        if (match) p.power_amperage_a = parseFloat(match[1]);
      }
      if (!p.power_wattage_w) {
        const match = p.display_name?.match(/\b(\d+(?:\.\d+)?)\s*w\b/i);
        if (match) p.power_wattage_w = parseFloat(match[1]);
      }
    }

    // Auto-fill catalog_path for pre-selection if it's missing
    if (!p.catalog_path && !p.group_path && !p.group_id) {
      const computedPath = autoComputeCatalogPath(p.category || "", p.technologies?.[0]);
      p.catalog_path = computedPath;
      p.group_path = computedPath;
    }

    setEditingProduct(p);
    setActiveTab("basic");
    setIsModalOpen(true);
  };

  const handleAdd = (category: any = "cctv_camera", tech: string = "HD") => {
    const isWireless = tech === "Wireless" || tech === "WiFi";
    const defaultPath = category === "cctv_camera"
      ? (isWireless ? "cctv_camera/wifi/WiFi Camera" : (tech === "IP" ? "cctv_camera/ip/IP Camera" : "cctv_camera/hd/HD Camera"))
      : (category === "storage" ? (isWireless ? "storage/microsd/MicroSD Card" : "storage/HDD") : undefined);

    const defaultHsn = category === "recorder" ? "8521" : category === "storage" ? "8471" : category === "cable" ? "8544" : category === "power_device" ? "8504" : category === "rack" ? "8529" : category === "connector" ? "8536" : "8525";

    setEditingProduct({
      display_name: "",
      technical_name: "",
      brand: "",
      category: category,
      technology: (isWireless ? "Wireless" : tech) as any,
      technologies: [isWireless ? "Wireless" : (tech as any)],
      catalog_path: defaultPath,
      group_path: defaultPath,
      form_factor: isWireless ? "ptz" : "dome",
      has_wifi: isWireless,
      is_active: true,
      hsn_code: defaultHsn,
      gst_rate: 18,
      base_cost: 0,
      margin_percentage: 15,
      unit_price: 0,
      stock_quantity: 100
    });
    setActiveTab("basic");
    setIsModalOpen(true);
  };

  // Auto-calculate daily GB per camera based on resolution and compression
  const calculateDailyStorage = (resMp?: number, compression?: string) => {
    if (!resMp) return undefined;
    // Base heuristic: 2MP H.264 â‰ˆ 25GB/day. H.265 saves ~50%.
    const baseGB = resMp * 10; // rough baseline
    if (compression === "H.265" || compression === "H.265+") {
      return Math.round(baseGB * 0.5);
    }
    return Math.round(baseGB);
  };

  // Update storage whenever relevant fields change
  useEffect(() => {
    if (editingProduct && editingProduct.category === "cctv_camera" && editingProduct.resolution_mp) {
      const estimated = calculateDailyStorage(editingProduct.resolution_mp, editingProduct.compression);
      if (estimated && estimated !== editingProduct.daily_gb_per_camera) {
        setEditingProduct(prev => ({ ...prev, daily_gb_per_camera: estimated }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProduct?.resolution_mp, editingProduct?.compression, editingProduct?.category]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    
    setIsSaving(true);
    try {
      const isNew = !editingProduct.id;
      const method = isNew ? "POST" : "PATCH";
      
      // Preserve entered unit_price, or auto calc based on cost + margin
      const payload = { ...editingProduct };
      const normalizedPid = normalizeVendorPid(payload.vendor_product_id || payload.vendor_pid);
      if (normalizedPid) {
        payload.vendor_product_id = normalizedPid;
      } else if (!isNew) {
        payload.vendor_product_id = "";
      } else {
        delete payload.vendor_product_id;
      }
      const normalizedVendorUrl = normalizeVendorUrl(payload.vendor_product_url);
      if (normalizedVendorUrl) {
        payload.vendor_product_url = normalizedVendorUrl;
      } else if (!isNew) {
        payload.vendor_product_url = "";
      } else {
        delete payload.vendor_product_url;
      }
      if (payload.unit_price === undefined || payload.unit_price <= 0) {
        if (payload.base_cost !== undefined && payload.margin_percentage !== undefined) {
          payload.unit_price = Math.round(Number(payload.base_cost) + (Number(payload.base_cost) * (Number(payload.margin_percentage) / 100)));
        }
      }

      // Safe defaults for recorders
      if (payload.category === "recorder") {
        if (!payload.compression) payload.compression = "H.264";
        if (!payload.hdd_slots) payload.hdd_slots = 1;
      }

      // Auto-generate technical_name from display_name if empty
      if (!payload.technical_name && payload.display_name) {
        payload.technical_name = payload.display_name
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .replace(/\s+/g, "_")
          .substring(0, 80);
      }

      // Auto-assign catalog_path if missing
      if (!payload.catalog_path && !payload.group_id) {
        const computedPath = autoComputeCatalogPath(payload.category || "", payload.technologies?.[0]);
        payload.catalog_path = computedPath;
        payload.group_path = computedPath;
      }

      // Auto-tag features based on specifications (replaces manual wizard tags)
      if (payload.category === "cctv_camera") {
        const computedFeatures = new Set(payload.features || []);
        
        // Add tags based on explicit truthy checks
        if (payload.has_audio) computedFeatures.add("audio");
        if (payload.has_speaker) {
          computedFeatures.add("speaker");
          computedFeatures.add("2-way");
          computedFeatures.add("audio");
        }
        if (payload.has_siren) {
          computedFeatures.add("siren");
          computedFeatures.add("active_deterrence");
        }
        if (payload.is_varifocal) computedFeatures.add("varifocal");
        if (payload.is_metal_body || payload.body_material === "metal") computedFeatures.add("metal_body");
        if (payload.has_sd_slot) {
          computedFeatures.add("sd_slot");
          payload.max_sd_capacity_gb = Number(payload.max_sd_capacity_gb) || 128;
        } else {
          delete payload.max_sd_capacity_gb;
        }
        if (payload.night_vision_type === "color" || payload.night_vision_type === "dual_light" || payload.night_vision_type === "starlight") computedFeatures.add("color");
        
        // PT vs PTZ handling
        const isPtz = payload.form_factor === "ptz" || (Number(payload.optical_zoom_x) > 1);
        const isPt = payload.form_factor === "indoor_pt" || payload.form_factor === "outdoor_pt" || payload.is_pt || payload.form_factor === "ptz";
        if (isPtz) computedFeatures.add("ptz");
        if (isPt) {
          computedFeatures.add("pt");
          computedFeatures.add("pan_tilt");
        }

        if (payload.is_solar) computedFeatures.add("solar");
        if (payload.has_4g) computedFeatures.add("4g");
        if (payload.has_wifi) computedFeatures.add("wifi");
        if (payload.is_360) computedFeatures.add("360");

        // Multi-Lens handling
        const isMulti = payload.form_factor === "multi_lens" || payload.form_factor === "dual_lens" || payload.is_dual_lens || payload.is_triple_lens || payload.is_quad_lens;
        if (isMulti) {
          computedFeatures.add("multi_lens");
          if (payload.is_dual_lens || payload.lens_count === 2) computedFeatures.add("dual_lens");
          if (payload.is_triple_lens || payload.lens_count === 3) computedFeatures.add("triple_lens");
          if (payload.is_quad_lens || payload.lens_count === 4) computedFeatures.add("quad_lens");
        }

        // Remove tags if they are explicitly false/missing
        if (!payload.has_audio && !payload.has_speaker) computedFeatures.delete("audio");
        if (!payload.has_speaker) {
          computedFeatures.delete("speaker");
          computedFeatures.delete("2-way");
        }
        if (!payload.has_siren) {
          computedFeatures.delete("siren");
          computedFeatures.delete("active_deterrence");
        }
        if (!payload.is_varifocal) computedFeatures.delete("varifocal");
        if (!payload.is_metal_body && payload.body_material !== "metal") computedFeatures.delete("metal_body");
        if (!payload.has_sd_slot) computedFeatures.delete("sd_slot");
        if (!(payload.night_vision_type === "color" || payload.night_vision_type === "dual_light" || payload.night_vision_type === "starlight")) computedFeatures.delete("color");
        if (!isPtz) computedFeatures.delete("ptz");
        if (!isPt) {
          computedFeatures.delete("pt");
          computedFeatures.delete("pan_tilt");
        }
        if (!payload.is_solar) computedFeatures.delete("solar");
        if (!payload.has_4g) computedFeatures.delete("4g");
        if (!payload.has_wifi) computedFeatures.delete("wifi");
        if (!payload.is_360) computedFeatures.delete("360");
        if (!isMulti) {
          computedFeatures.delete("multi_lens");
          computedFeatures.delete("dual_lens");
          computedFeatures.delete("triple_lens");
          computedFeatures.delete("quad_lens");
        } else {
          if (!payload.is_dual_lens && payload.lens_count !== 2) computedFeatures.delete("dual_lens");
          if (!payload.is_triple_lens && payload.lens_count !== 3) computedFeatures.delete("triple_lens");
          if (!payload.is_quad_lens && payload.lens_count !== 4) computedFeatures.delete("quad_lens");
        }

        payload.features = Array.from(computedFeatures);
      }

      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/admin/products", {
        method,
        headers: {
          "Content-Type": "application/json",
          ...authHeaders
        },
        body: JSON.stringify(payload)
      });
      
      const data = await res.json();
      if (!data.success) {
        if (res.status === 401 || res.status === 403 || data.error === "Unauthorized") {
          showUnauthorizedToast();
          return;
        }
        throw new Error(data.error || "Failed to save product");
      }
      
      toast.success(isNew ? "Product Added Successfully" : "Product Updated");
      setIsModalOpen(false);
      fetchProducts(); // Refresh list
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "Failed to save product");
    } finally {
      setIsSaving(false);
    }
  };

  const tabs = [
    { id: "basic", label: "Identity", icon: <Info className="w-4 h-4" /> },
    { id: "specs", label: "Specs", icon: <Settings className="w-4 h-4" /> },
    { id: "pricing", label: "Pricing", icon: <Tag className="w-4 h-4" /> },
    { id: "marketing", label: "Marketing", icon: <Target className="w-4 h-4" /> }
  ] as const;

  return (
    <div className="space-y-4 pb-16">
      <CatalogHubTabs />
      <PageHeader
        icon={Package}
        title="Product Master"
        description="Manage hardware SKUs, wholesale costs, GST-paid customer pricing, and vendor live price links."
        badge={isLoading && products.length === 0 ? "Loading…" : `${products.length} SKUs`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill
              isSyncing={isSyncing}
              isOffline={isOffline}
              isStale={!hasLiveSync && lastSyncedAt !== null}
              lastSyncedAt={lastSyncedAt}
              error={syncError}
              onRefresh={() => void fetchData()}
            />
            <BulkImportExport
              activeFilters={activeFilters}
              onImportSuccess={fetchProducts}
            />

            {selectedIds.size > 0 && (
              <button
                onClick={handleDeleteSelected}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-destructive text-destructive-foreground rounded-lg text-xs font-semibold hover:bg-destructive/90 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ({selectedIds.size})</span>
              </button>
            )}

            <Link
              href="/admin/products/health"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-card hover:bg-secondary border border-border text-foreground rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              <span>Health Audit</span>
            </Link>

            <Link
              href="/admin/products/enrich"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI Enrich</span>
            </Link>

            <button
              onClick={() => handleAdd()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>New Product</span>
            </button>
          </div>
        }
      />

      {/* ── Main Content Area ────────────────────────────────────────────── */}
      <div>
        {isLoading ? (
          <ProductsSkeleton />
        ) : (
          <div>
            <ProductInventory onAddProduct={handleAdd}
              products={products}
              onRefresh={fetchProducts}
              onEdit={handleEdit}
              onDuplicate={handleDuplicate}
              onToggle={handleToggleActive}
              onDelete={handleDeleteProduct}
              onFiltersChange={setActiveFilters}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAllGroup={handleSelectAllGroup}
              onDeselectAllGroup={handleDeselectAllGroup}
            />
          </div>
        )}
      </div>

      {/* â”€â”€ Premium Modal Interface (Tabbed) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {isModalOpen && editingProduct && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-card rounded-2xl shadow-lg w-full max-w-5xl max-h-[90vh] flex flex-col border border-border overflow-hidden">
            
            {/* Modal Header & Tabs */}
            <div className="bg-card border-b border-border shrink-0">
              <div className="flex items-center justify-between px-6 py-5">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground">
                    {editingProduct.category === "cctv_camera" ? <Camera className="w-5 h-5" /> : 
                     editingProduct.category === "recorder" ? <HardDrive className="w-5 h-5" /> :
                     <Package className="w-5 h-5" />}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">
                      {editingProduct.id ? "Edit Product" : "New Product"}
                    </h2>
                    <div className="flex items-center gap-2 mt-0.5">
                       <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">SKU:</span>
                       <code className="text-xs font-mono font-medium text-foreground">{editingProduct.technical_name || "PENDING"}</code>
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground rounded-full hover:bg-secondary transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              {/* Tabs */}
              <div className="px-6 flex gap-6">
                {tabs.map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 pb-3 text-sm font-semibold transition-all border-b-2 ${
                      activeTab === tab.id 
                        ? 'border-primary text-primary' 
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-card">
              <form id="product-form" onSubmit={handleSave} className="max-w-3xl">
                
                {/* â”€â”€ TAB 1: BASIC IDENTITY â”€â”€ */}
                {activeTab === "basic" && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                    
                    {/* Media Upload */}
                    <ImageUploader 
                      value={editingProduct.image_url || null}
                      onChange={(url) => setEditingProduct({ ...editingProduct, image_url: url || undefined })}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Commercial Label *</label>
                        <input 
                          required
                          type="text" 
                          value={editingProduct.display_name || ""}
                          onChange={e => setEditingProduct({...editingProduct, display_name: e.target.value})}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          placeholder="e.g. 5MP Full Color Night Vision IP Camera"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Brand</label>
                        <BrandSelector
                          value={editingProduct.brand || ""}
                          brands={registeredBrands}
                          placeholder="-- Select Brand --"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          onBrandAdded={(b) =>
                            setRegisteredBrands((prev) =>
                              Array.from(new Set([...prev, b])).sort((a, b2) => a.localeCompare(b2))
                            )
                          }
                          onChange={(newBrand) => setEditingProduct({ ...editingProduct, brand: newBrand })}
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Category</label>
                        <select 
                          value={editingProduct.category || "cctv_camera"}
                          onChange={e => setEditingProduct({...editingProduct, category: e.target.value as any})}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                        >
                          <option value="cctv_camera">Camera (Wired HD, IP & Wireless Wi-Fi)</option>
                          <option value="recorder">Recorder Unit (DVR / NVR / XVR)</option>
                          <option value="storage">Storage (Surveillance HDD & MicroSD)</option>
                          <option value="accessories">Hardware Accessory</option>
                          <option value="cable">Transmission Line</option>
                          <option value="power_device">Power Supply / UPS</option>
                          <option value="network">Network & Switches</option>
                          <option value="rack">Rack / Enclosure</option>
                          <option value="display">Display / Monitor</option>
                          <option value="connector">Connectors (RJ45/BNC/DC)</option>
                          <option value="camera_mount">Camera Mount Box</option>
                          <option value="hdmi_cable">HDMI Cables</option>
                          <option value="others">Installation / Others</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Technology</label>
                        <select 
                          value={
                            (editingProduct.technologies?.includes("Common" as any) || editingProduct.technologies?.includes("both" as any) || editingProduct.technology === "Common" || editingProduct.technology === "both")
                              ? "Common"
                              : (editingProduct.technologies?.[0] || editingProduct.technology || "Common")
                          }
                          onChange={e => {
                            const val = e.target.value;
                            const isW = val === "Wireless";
                            const isCommon = val === "Common" || val === "both";
                            setEditingProduct({
                              ...editingProduct,
                              technology: val as any,
                              technologies: isCommon ? ["Common", "Wireless", "HD", "IP"] as any : [val as any],
                              has_wifi: isW ? true : editingProduct.has_wifi,
                              form_factor: (isW && (!editingProduct.form_factor || editingProduct.form_factor === "dome")) ? "ptz" : editingProduct.form_factor
                            });
                          }}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                        >
                          <option value="HD">Analog HD</option>
                          <option value="IP">Digital IP</option>
                          <option value="Wireless">Smart Wireless (Wi-Fi)</option>
                          <option value="Common">Hybrid / Common</option>
                        </select>
                      </div>
                      {/* Tally-Style Group Selector */}
                      <CategoryGroupSelector
                        value={editingProduct.group_id || editingProduct.group_path || editingProduct.catalog_path || null}
                        onChange={(groupId, fullPath) => setEditingProduct({...editingProduct, group_id: groupId, group_path: fullPath, catalog_path: fullPath || undefined})}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Technical SKU</label>
                        <input 
                          type="text" 
                          value={editingProduct.technical_name || ""}
                          onChange={e => setEditingProduct({...editingProduct, technical_name: e.target.value})}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono"
                          placeholder="e.g. hikvision_2mp_colorvu_dome"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Stock Quantity</label>
                        <input 
                          type="number" 
                          value={editingProduct.stock_quantity !== undefined ? editingProduct.stock_quantity : ""}
                          onChange={e => setEditingProduct({...editingProduct, stock_quantity: e.target.value ? Number(e.target.value) : 0})}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          placeholder="Current stock level"
                        />
                      </div>
                    </div>

                    {/* Vendor PID & Direct Live Price Monitoring Link */}
                    <div className="p-4 bg-indigo-50/40 dark:bg-indigo-950/20 rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                          <span>MegaCompuWorld Sync &amp; Live Price Link</span>
                          <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-100/90 dark:bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                            PID = Primary Truth
                          </span>
                        </label>
                        {(() => {
                          const liveUrl = buildVendorLiveCheckUrl(editingProduct);
                          if (!liveUrl) return null;
                          return (
                            <a
                              href={liveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                const fresh = buildVendorLiveCheckUrl(editingProduct, Date.now());
                                if (fresh) e.currentTarget.href = fresh;
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                            >
                              <span>Check Live Price</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          );
                        })()}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Vendor PID</label>
                          <input
                            type="text"
                            value={editingProduct.vendor_product_id || editingProduct.vendor_pid || ""}
                            onChange={e => setEditingProduct({ ...editingProduct, vendor_product_id: e.target.value.toUpperCase() })}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono uppercase ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="e.g. P2576"
                          />
                        </div>
                        <div className="md:col-span-2 space-y-1.5">
                          <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Direct Vendor Product URL (Optional)</label>
                          <input
                            type="url"
                            value={editingProduct.vendor_product_url || ""}
                            onChange={e => setEditingProduct({ ...editingProduct, vendor_product_url: e.target.value })}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="https://megajaipur.com/... (falls back to PID search if blank)"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Every click on <strong>Check Live Price</strong> appends a fresh cache-buster (<code>_cb</code>) so you always see the live MegaCompuWorld price without stale CDN cache.
                      </p>
                    </div>

                    {/* HSN / SAC Code (Mandatory for Indian GST Invoices) */}
                    <div className="p-4 bg-muted/40 rounded-xl border border-border space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                          <span>HSN / SAC Code</span>
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100/90 dark:bg-amber-950/70 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                            Required for Invoicing
                          </span>
                        </label>
                        {editingProduct.hsn_code && (
                          <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            Active HSN: {editingProduct.hsn_code}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                        <input 
                          type="text" 
                          value={editingProduct.hsn_code || ""}
                          onChange={e => setEditingProduct({...editingProduct, hsn_code: e.target.value.trim()})}
                          className="flex h-10 w-full sm:w-48 rounded-md border border-input bg-background px-3 py-2 text-sm font-mono font-bold tracking-wider ring-offset-background"
                          placeholder="e.g. 8525"
                        />
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase">1-Click Presets:</span>
                          {[
                            { code: "8525", label: "8525 (Camera)" },
                            { code: "8521", label: "8521 (Recorder)" },
                            { code: "8471", label: "8471 (Storage)" },
                            { code: "8544", label: "8544 (Cable)" },
                            { code: "8504", label: "8504 (Power)" },
                            { code: "8529", label: "8529 (Accessory)" },
                            { code: "9987", label: "9987 (Service)" },
                          ].map(preset => (
                            <button
                              key={preset.code}
                              type="button"
                              onClick={() => setEditingProduct({ ...editingProduct, hsn_code: preset.code })}
                              className={`text-[10px] px-2 py-1 rounded font-mono transition-all border ${
                                editingProduct.hsn_code === preset.code
                                  ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                                  : "bg-secondary text-secondary-foreground hover:bg-muted border-border"
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        HSN is rendered on generated PDF tax invoices for B2B input tax credit (ITC) and statutory compliance.
                      </p>
                    </div>
                  </div>
                )}

                {/* ── TAB 2: TECHNICAL SPECS ── */}
                {activeTab === "specs" && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                    {/* Smart Specification Badges + System Brain */}
                    <div className="p-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/5">
                      <SpecBadgePicker
                        value={editingProduct.technologies || []}
                        category={editingProduct.category}
                        knowledge={specKnowledge}
                        onKnowledgeUpdated={(entries) => setSpecKnowledge(entries)}
                        label="Specification Badges & System Brain"
                        helperBadges={
                          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                            Synced with Customer Catalog, Pricing Topology &amp; Auto-Detect Brain
                          </span>
                        }
                        onChange={(nextSpecs) => {
                          const derived = deriveProductCapabilitiesFromSpecs(
                            nextSpecs,
                            specKnowledge,
                            editingProduct
                          );
                          setEditingProduct({
                            ...editingProduct,
                            technologies: nextSpecs as any,
                            features: derived.features,
                            ...derived.structuredHints,
                          });
                        }}
                      />
                    </div>
                    
                    {editingProduct.category === "cctv_camera" && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Resolution (MP)</label>
                          <input 
                            type="number" 
                            value={editingProduct.resolution_mp || ""}
                            onChange={e => setEditingProduct({...editingProduct, resolution_mp: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Compression</label>
                          <select 
                            value={editingProduct.compression || "H.265"}
                            onChange={e => setEditingProduct({...editingProduct, compression: e.target.value as any})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="H.264">H.264</option>
                            <option value="H.265">H.265</option>
                            <option value="H.265+">H.265+</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-emerald-500 uppercase tracking-wider ml-1">Auto-Storage (GB/Day)</label>
                          <input 
                            readOnly
                            type="number" 
                            value={editingProduct.daily_gb_per_camera || ""}
                            className="flex h-10 w-full rounded-md border border-input bg-emerald-500/10 px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-semibold placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 text-emerald-600"
                            placeholder="Calculated automatically"
                          />
                        </div>
                        
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Night Vision Type</label>
                          <select 
                            value={editingProduct.night_vision_type || "ir"}
                            onChange={e => setEditingProduct({...editingProduct, night_vision_type: e.target.value as any})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="ir">IR (B&W)</option>
                            <option value="color">Full Color</option>
                            <option value="dual_light">Dual Light</option>
                            <option value="starlight">Starlight</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">NV Range (m)</label>
                          <input 
                            type="number" 
                            value={editingProduct.night_vision_range_m || ""}
                            onChange={e => setEditingProduct({...editingProduct, night_vision_range_m: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Form Factor</label>
                          <select 
                            value={editingProduct.form_factor || "dome"}
                            onChange={e => {
                              const val = e.target.value;
                              let updates: Partial<Product> = { form_factor: val as any };
                              if (val === "indoor_pt") {
                                updates.is_pt = true;
                                updates.ip_rating = "Indoor";
                                updates.optical_zoom_x = undefined;
                              } else if (val === "outdoor_pt") {
                                updates.is_pt = true;
                                updates.ip_rating = editingProduct.ip_rating && editingProduct.ip_rating !== "Indoor" ? editingProduct.ip_rating : "IP66";
                                updates.optical_zoom_x = undefined;
                              } else if (val === "ptz") {
                                updates.is_pt = true;
                                updates.ip_rating = editingProduct.ip_rating && editingProduct.ip_rating !== "Indoor" ? editingProduct.ip_rating : "IP66";
                                if (!editingProduct.optical_zoom_x) updates.optical_zoom_x = 4;
                              } else if (val === "multi_lens") {
                                const count = editingProduct.lens_count || 2;
                                updates.lens_count = count;
                                updates.is_dual_lens = count === 2;
                                updates.is_triple_lens = count === 3;
                                updates.is_quad_lens = count === 4;
                                updates.multi_lens_archetype = editingProduct.multi_lens_archetype || "fixed_plus_pt";
                                updates.is_pt = true;
                                updates.nvr_channels_consumed = editingProduct.nvr_channels_consumed || 1;
                                updates.recording_streams_count = editingProduct.recording_streams_count || count;
                              } else if (val === "bullet") {
                                updates.is_pt = false;
                                if (!editingProduct.ip_rating || editingProduct.ip_rating === "Indoor") updates.ip_rating = "IP67";
                              } else if (val === "dome") {
                                updates.is_pt = false;
                                if (!editingProduct.ip_rating) updates.ip_rating = "Indoor";
                              }
                              setEditingProduct({ ...editingProduct, ...updates });
                            }}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="dome">Indoor Ceiling Dome</option>
                            <option value="bullet">Outdoor Bullet (Weatherproof)</option>
                            <option value="indoor_pt">Indoor Pan & Tilt (PT)</option>
                            <option value="outdoor_pt">Outdoor Pan & Tilt (PT)</option>
                            <option value="ptz">Commercial PTZ (Motorized Optical Zoom)</option>
                            <option value="multi_lens">Multi-Lens Multi-Sensor (Dual / Triple / Quad)</option>
                            <option value="turret">Turret / Eyeball</option>
                            <option value="wire_free_battery">Wire-Free / Battery Powered</option>
                            <option value="video_doorbell">Smart Video Doorbell</option>
                          </select>
                        </div>
                        
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Lens (mm)</label>
                            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground cursor-pointer hover:text-foreground">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.is_varifocal} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    is_varifocal: checked,
                                    lens_mm: checked && !editingProduct.lens_mm ? "2.8 - 12" : editingProduct.lens_mm
                                  });
                                }}
                                className="w-3.5 h-3.5 rounded border-input accent-primary" 
                              />
                              <span>Varifocal</span>
                            </label>
                          </div>
                          <input 
                            type="text" 
                            value={editingProduct.lens_mm !== undefined && editingProduct.lens_mm !== null ? String(editingProduct.lens_mm) : ""}
                            onChange={e => setEditingProduct({...editingProduct, lens_mm: e.target.value})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder={editingProduct.is_varifocal ? "e.g. 2.8 - 12" : "e.g. 2.8, 3.6"}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Viewing Angle (°)</label>
                          <input 
                            type="number" 
                            value={editingProduct.viewing_angle_deg || ""}
                            onChange={e => setEditingProduct({...editingProduct, viewing_angle_deg: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder="e.g. 110"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">IP Rating</label>
                          <select 
                            value={editingProduct.ip_rating || "Indoor"}
                            onChange={e => setEditingProduct({...editingProduct, ip_rating: e.target.value})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="Indoor">Indoor Only</option>
                            <option value="IP65">IP65</option>
                            <option value="IP66">IP66</option>
                            <option value="IP67">IP67</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">
                            Optical Zoom (x) {editingProduct.form_factor === "ptz" && <span className="text-primary font-bold">(PTZ)</span>}
                          </label>
                          <input 
                            type="number" 
                            step="1"
                            value={editingProduct.optical_zoom_x || ""}
                            onChange={e => setEditingProduct({...editingProduct, optical_zoom_x: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder="e.g. 4, 10, 25"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Digital Zoom (x)</label>
                          <input 
                            type="number" 
                            step="1"
                            value={editingProduct.digital_zoom_x || ""}
                            onChange={e => setEditingProduct({...editingProduct, digital_zoom_x: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder="e.g. 16"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Body Material</label>
                          <select 
                            value={editingProduct.body_material || (editingProduct.is_metal_body ? "metal" : "plastic")}
                            onChange={e => {
                              const val = e.target.value as "plastic" | "metal" | "semi_metal";
                              setEditingProduct({
                                ...editingProduct, 
                                body_material: val,
                                is_metal_body: val === "metal" || val === "semi_metal"
                              });
                            }}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="plastic">Full Plastic Body</option>
                            <option value="metal">Full Metal Body (Aluminium)</option>
                            <option value="semi_metal">Semi-Metal (Metal Face + Plastic Housing)</option>
                          </select>
                        </div>
                        <div className="space-y-2 col-span-1 md:col-span-3">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">AI Analytics Features</label>
                          <div className="flex flex-wrap gap-1.5 items-center p-2.5 rounded-xl border border-input bg-background">
                            {Array.from(new Set([
                              "person_detect",
                              "vehicle_detect",
                              "line_crossing",
                              "intrusion_detect",
                              "face_detect",
                              "motion_ai",
                              "auto_tracking",
                              "perimeter_protect",
                              ...(editingProduct.ai_features || []),
                            ])).map((preset) => {
                              const currentList = editingProduct.ai_features || [];
                              const active = currentList.includes(preset);
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    const next = active
                                      ? currentList.filter((f) => f !== preset)
                                      : [...currentList, preset];
                                    setEditingProduct({
                                      ...editingProduct,
                                      ai_features: next.length > 0 ? next : undefined,
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                                    active
                                      ? "bg-purple-600 text-white border-purple-600"
                                      : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                  }`}
                                >
                                  {active ? "✓ " : "+ "}
                                  {preset.replace(/_/g, " ")}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Multi-Lens Architecture Configuration */}
                        {(editingProduct.form_factor === "multi_lens" || 
                          editingProduct.form_factor === "dual_lens" || 
                          editingProduct.is_dual_lens || 
                          editingProduct.is_triple_lens || 
                          editingProduct.is_quad_lens) && (
                          <div className="col-span-1 md:col-span-3 p-4 bg-primary/5 rounded-2xl border border-primary/20 space-y-3.5 animate-in fade-in slide-in-from-top-1">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-primary/10 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-primary/15 text-primary text-[10px] font-extrabold uppercase tracking-wider rounded-md">Multi-Lens Architecture</span>
                                <span className="text-xs font-bold text-foreground">Multi-Sensor Specifications & Sizing</span>
                              </div>
                              <span className="text-[11px] text-muted-foreground">Configures independent lens roles, NVR channels, & storage multiplier</span>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                              {/* Lens Count */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Lens Count</label>
                                <div className="flex rounded-lg border border-input p-0.5 bg-background h-9">
                                  {[
                                    { count: 2, label: "2 (Dual)" },
                                    { count: 3, label: "3 (Triple)" },
                                    { count: 4, label: "4 (Quad)" }
                                  ].map(item => {
                                    const activeCount = editingProduct.lens_count || (editingProduct.is_triple_lens ? 3 : editingProduct.is_quad_lens ? 4 : 2);
                                    const isSel = activeCount === item.count;
                                    return (
                                      <button
                                        key={item.count}
                                        type="button"
                                        onClick={() => {
                                          setEditingProduct({
                                            ...editingProduct,
                                            lens_count: item.count,
                                            is_dual_lens: item.count === 2,
                                            is_triple_lens: item.count === 3,
                                            is_quad_lens: item.count === 4,
                                            recording_streams_count: item.count
                                          });
                                        }}
                                        className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                                          isSel
                                            ? "bg-primary text-primary-foreground shadow-sm"
                                            : "text-muted-foreground hover:text-foreground"
                                        }`}
                                      >
                                        {item.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Lens Archetype */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Lens Setup / Archetype</label>
                                <select
                                  value={editingProduct.multi_lens_archetype || "fixed_plus_pt"}
                                  onChange={e => setEditingProduct({
                                    ...editingProduct, 
                                    multi_lens_archetype: e.target.value as any,
                                    is_pt: e.target.value.includes("pt")
                                  })}
                                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs appearance-none"
                                >
                                  <option value="fixed_plus_pt">Fixed Overview + Pan-Tilt (PT)</option>
                                  <option value="fixed_plus_ptz">Fixed Overview + Motorized PTZ Zoom</option>
                                  <option value="panoramic_stitched">Panoramic 180° / 360° Stitched</option>
                                  <option value="multi_directional">Multi-Directional Independent</option>
                                </select>
                              </div>

                              {/* NVR Channels Consumed */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">NVR Channels Used</label>
                                <select
                                  value={editingProduct.nvr_channels_consumed || 1}
                                  onChange={e => setEditingProduct({...editingProduct, nvr_channels_consumed: Number(e.target.value)})}
                                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs appearance-none"
                                >
                                  <option value={1}>1 Channel (App Split-View / Stitched)</option>
                                  <option value={2}>2 Channels (Dual IP Video Streams)</option>
                                  <option value={3}>3 Channels (Triple IP Streams)</option>
                                  <option value={4}>4 Channels (Quad IP Streams)</option>
                                </select>
                              </div>

                              {/* Recording Streams / Storage Multiplier */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Recording Streams</label>
                                <select
                                  value={editingProduct.recording_streams_count || editingProduct.lens_count || 2}
                                  onChange={e => setEditingProduct({...editingProduct, recording_streams_count: Number(e.target.value)})}
                                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs appearance-none"
                                >
                                  <option value={1}>1 Stream (Combined / Motion Substream)</option>
                                  <option value={2}>2 Streams (Dual 24/7 Recording)</option>
                                  <option value={3}>3 Streams (Triple 24/7 Recording)</option>
                                  <option value={4}>4 Streams (Quad 24/7 Recording)</option>
                                </select>
                              </div>

                              {/* Lens Breakdown Summary */}
                              <div className="space-y-1 col-span-1 sm:col-span-2 md:col-span-4">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Per-Lens Specification Breakdown</label>
                                <input
                                  type="text"
                                  value={editingProduct.lens_breakdown || ""}
                                  onChange={e => setEditingProduct({...editingProduct, lens_breakdown: e.target.value})}
                                  placeholder="e.g. 3MP Fixed Overview (2.8mm Wide) + 3MP Smart Pan-Tilt (6mm Auto-Tracking)"
                                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                        
                        {/* Hardware Capabilities (Replaces old toggles + wizard tags) */}
                        <div className="col-span-1 md:col-span-3 mt-4">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 block">Hardware Capabilities</label>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.has_audio} onChange={e => setEditingProduct({...editingProduct, has_audio: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">Audio Mic</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.has_speaker} 
                                onChange={e => setEditingProduct({
                                  ...editingProduct, 
                                  has_speaker: e.target.checked,
                                  has_audio: e.target.checked ? true : editingProduct.has_audio
                                })} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <span className="text-xs font-semibold text-foreground">Inbuilt Speaker</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.has_siren} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    has_siren: checked,
                                    has_speaker: checked ? true : editingProduct.has_speaker,
                                    has_audio: checked ? true : editingProduct.has_audio
                                  });
                                }} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <div className="flex flex-col">
                                <span className="text-xs font-semibold text-foreground">Siren / Strobe</span>
                                <span className="text-[10px] text-muted-foreground">Active Deterrence</span>
                              </div>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.wdr} onChange={e => setEditingProduct({...editingProduct, wdr: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">WDR</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.poe} onChange={e => setEditingProduct({...editingProduct, poe: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">PoE Support</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.has_sd_slot} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    has_sd_slot: checked,
                                    max_sd_capacity_gb: checked ? (editingProduct.max_sd_capacity_gb || 128) : undefined
                                  });
                                }} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <span className="text-xs font-semibold text-foreground">SD Slot</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.has_wifi} onChange={e => setEditingProduct({...editingProduct, has_wifi: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">WiFi</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.is_solar} onChange={e => setEditingProduct({...editingProduct, is_solar: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">Solar Powered</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.has_4g} onChange={e => setEditingProduct({...editingProduct, has_4g: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">4G / SIM</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.is_360} onChange={e => setEditingProduct({...editingProduct, is_360: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">360 Degree</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input type="checkbox" checked={!!editingProduct.is_pt} onChange={e => setEditingProduct({...editingProduct, is_pt: e.target.checked})} className="w-4 h-4 rounded border-input accent-primary" />
                              <span className="text-xs font-semibold text-foreground">PT (Pan & Tilt)</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.is_dual_lens} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    is_dual_lens: checked,
                                    is_triple_lens: false,
                                    is_quad_lens: false,
                                    lens_count: checked ? 2 : undefined,
                                    form_factor: checked && (!editingProduct.form_factor || editingProduct.form_factor === "dome") ? "multi_lens" : editingProduct.form_factor
                                  });
                                }} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <span className="text-xs font-semibold text-foreground">Dual Camera</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.is_triple_lens} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    is_dual_lens: false,
                                    is_triple_lens: checked,
                                    is_quad_lens: false,
                                    lens_count: checked ? 3 : undefined,
                                    form_factor: checked && (!editingProduct.form_factor || editingProduct.form_factor === "dome") ? "multi_lens" : editingProduct.form_factor
                                  });
                                }} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <span className="text-xs font-semibold text-foreground">Triple Camera</span>
                            </label>
                            <label className="flex items-center gap-3 p-3 border border-border rounded-xl cursor-pointer hover:bg-muted/50">
                              <input 
                                type="checkbox" 
                                checked={!!editingProduct.is_quad_lens} 
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setEditingProduct({
                                    ...editingProduct, 
                                    is_dual_lens: false,
                                    is_triple_lens: false,
                                    is_quad_lens: checked,
                                    lens_count: checked ? 4 : undefined,
                                    form_factor: checked && (!editingProduct.form_factor || editingProduct.form_factor === "dome") ? "multi_lens" : editingProduct.form_factor
                                  });
                                }} 
                                className="w-4 h-4 rounded border-input accent-primary" 
                              />
                              <span className="text-xs font-semibold text-foreground">Quad Camera</span>
                            </label>
                          </div>

                          {editingProduct.has_sd_slot && (
                            <div className="mt-3 p-3.5 bg-primary/5 rounded-xl border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
                              <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                  <span>Max Supported MicroSD Capacity</span>
                                  <span className="text-[10px] bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded-full">Default: 128 GB</span>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-0.5">Limits customer MicroSD selection in quotation to avoid quoting incompatible card sizes.</p>
                              </div>
                              <div className="flex items-center gap-1.5 bg-background p-1 rounded-lg border border-border shrink-0">
                                {[64, 128, 256, 512].map((cap) => {
                                  const isSelected = (editingProduct.max_sd_capacity_gb || 128) === cap;
                                  return (
                                    <button
                                      key={cap}
                                      type="button"
                                      onClick={() => setEditingProduct({ ...editingProduct, max_sd_capacity_gb: cap })}
                                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                                        isSelected 
                                          ? "bg-primary text-primary-foreground shadow-sm" 
                                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                      }`}
                                    >
                                      {cap} GB {cap === 128 && <span className="opacity-75 text-[10px]">(Default)</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {["recorder", "power_device", "network"].includes(editingProduct.category || "") && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Channels</label>
                          <select 
                            value={editingProduct.channels || 4}
                            onChange={e => setEditingProduct({...editingProduct, channels: Number(e.target.value)})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value={4}>4 Channels</option>
                            <option value={8}>8 Channels</option>
                            <option value={16}>16 Channels</option>
                            <option value={32}>32 Channels</option>
                            <option value={64}>64 Channels</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Max Cameras Supported</label>
                          <input 
                            type="number" 
                            value={editingProduct.max_cameras || editingProduct.channels || 4}
                            onChange={e => setEditingProduct({...editingProduct, max_cameras: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Resolution Tier</label>
                          <select 
                            value={editingProduct.resolution_tier || "good"}
                            onChange={e => setEditingProduct({...editingProduct, resolution_tier: e.target.value as any})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="good">Up to 2MP</option>
                            <option value="very_clear">Up to 5MP</option>
                            <option value="crystal_clear">Up to 8MP (4K)</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Compression Technology</label>
                          <select 
                            value={editingProduct.compression || "H.264"}
                            onChange={e => setEditingProduct({...editingProduct, compression: e.target.value as any})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="H.264">H.264 (Default · Safe Storage)</option>
                            <option value="H.265">H.265 (Smart Compression)</option>
                            <option value="H.265+">H.265+ (Ultra Compression)</option>
                            <option value="H.265 Pro+">H.265 Pro+ (Hikvision / CP Plus)</option>
                          </select>
                          <p className="text-[10px] text-muted-foreground ml-1">Defaults to H.264 for safer storage estimation if not specified.</p>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">SATA HDD Slots</label>
                          <select 
                            value={editingProduct.hdd_slots || 1}
                            onChange={e => setEditingProduct({...editingProduct, hdd_slots: Number(e.target.value)})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value={1}>1 SATA Slot (Single HDD)</option>
                            <option value={2}>2 SATA Slots (Dual HDD)</option>
                            <option value={4}>4 SATA Slots (4 HDDs)</option>
                            <option value={8}>8 SATA Slots (8 HDDs)</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">U Height</label>
                          <select 
                            value={editingProduct.rack_u_height || ""}
                            onChange={e => setEditingProduct({...editingProduct, rack_u_height: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="">Select U-Height...</option>
                            {[1, 1.5, 2, 3, 4, 5, 6].map(u => <option key={u} value={u}>{u}U</option>)}
                          </select>
                        </div>
                      </div>
                    )}
                    
                    {(editingProduct.category === "rack" || editingProduct.group_path?.toLowerCase().includes("rack")) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">U Height</label>
                          <select 
                            value={editingProduct.rack_u_height || ""}
                            onChange={e => setEditingProduct({...editingProduct, rack_u_height: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 appearance-none"
                          >
                            <option value="">Select U-Height...</option>
                            {[2, 4, 6, 9, 12, 15, 18, 22, 24, 27, 32, 42].map(u => <option key={u} value={u}>{u}U</option>)}
                          </select>
                        </div>
                      </div>
                    )}

                    {editingProduct.category === "cable" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Cable Type</label>
                          <select 
                            value={editingProduct.cable_type || ""}
                            onChange={e => setEditingProduct({...editingProduct, cable_type: e.target.value})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background appearance-none"
                          >
                            <option value="">Select Cable Type</option>
                            <option value="Cat6">Cat6 (IP/Network)</option>
                            <option value="Cat5e">Cat5e (IP/Network)</option>
                            <option value="3+1 CCTV">3+1 CCTV (Coaxial)</option>
                            <option value="4+1 CCTV">4+1 CCTV (Coaxial)</option>
                            <option value="2 Core Power">2 Core Power Cable</option>
                            <option value="Optical Fiber">Optical Fiber</option>
                            <option value="HDMI">HDMI Cable</option>
                            <option value="VGA">VGA Cable</option>
                            <option value="Patch Cord">Patch Cord</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Length (Meters)</label>
                          <input 
                            type="number" 
                            value={editingProduct.cable_length_m || ""}
                            onChange={e => setEditingProduct({...editingProduct, cable_length_m: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 90, 305"
                          />
                        </div>
                      </div>
                    )}

                    {["connector", "camera_mount", "accessories", "others"].includes(editingProduct.category || "") && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Pack / Bundle Size (Units per Pack)</label>
                          <input
                            type="number"
                            min="1"
                            value={editingProduct.pack_size || ""}
                            onChange={e => setEditingProduct({ ...editingProduct, pack_size: e.target.value ? Number(e.target.value) : undefined })}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 100 for Pack of 100 (Optional)"
                          />
                        </div>
                      </div>
                    )}

                    {editingProduct.category === "storage" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Storage Type</label>
                          <select 
                            value={editingProduct.storage_type || ""}
                            onChange={e => {
                              const val = e.target.value;
                              const isSd = val === "Micro SD" || val === "MicroSD";
                              setEditingProduct({
                                ...editingProduct, 
                                storage_type: val,
                                technologies: isSd ? ["Wireless", "Common"] : (editingProduct.technologies || ["Common"])
                              });
                            }}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background appearance-none"
                          >
                            <option value="">Select Type...</option>
                            <option value="Surveillance HDD">Surveillance HDD</option>
                            <option value="Micro SD">Surveillance MicroSD Card</option>
                            <option value="SSD">SSD</option>
                          </select>
                        </div>
                        {editingProduct.storage_type === "Micro SD" || editingProduct.storage_type === "MicroSD" ? (
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Card Capacity (GB)</label>
                            <select
                              value={editingProduct.storage_capacity_gb || 64}
                              onChange={e => {
                                const gb = Number(e.target.value);
                                setEditingProduct({
                                  ...editingProduct, 
                                  storage_capacity_gb: gb, 
                                  capacity: `${gb}GB`, 
                                  storage_capacity_tb: gb / 1000
                                });
                              }}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background appearance-none"
                            >
                              <option value={32}>32 GB</option>
                              <option value={64}>64 GB</option>
                              <option value={128}>128 GB</option>
                              <option value={256}>256 GB</option>
                              <option value={512}>512 GB</option>
                            </select>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Capacity (TB)</label>
                            <input 
                              type="number" 
                              step="0.1"
                              value={editingProduct.storage_capacity_tb || ""}
                              onChange={e => setEditingProduct({...editingProduct, storage_capacity_tb: e.target.value ? Number(e.target.value) : undefined})}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                              placeholder="e.g. 1, 2, 4, 8"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {editingProduct.category === "power_device" && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Output Voltage (V)</label>
                          <input 
                            type="number" 
                            step="0.1"
                            value={editingProduct.power_voltage_v || ""}
                            onChange={e => setEditingProduct({...editingProduct, power_voltage_v: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 12, 24"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Amperage (A)</label>
                          <input 
                            type="number" 
                            step="0.1"
                            value={editingProduct.power_amperage_a || ""}
                            onChange={e => setEditingProduct({...editingProduct, power_amperage_a: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 1.7, 5, 10"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Wattage (W)</label>
                          <input 
                            type="number" 
                            step="1"
                            value={editingProduct.power_wattage_w || ""}
                            onChange={e => setEditingProduct({...editingProduct, power_wattage_w: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 60, 120"
                          />
                        </div>
                      </div>
                    )}

                    {editingProduct.category === "network" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Total Ports</label>
                          <input 
                            type="number" 
                            value={editingProduct.network_ports || ""}
                            onChange={e => setEditingProduct({...editingProduct, network_ports: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                            placeholder="e.g. 4, 8, 16, 24"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Speed</label>
                          <select 
                            value={editingProduct.network_speed || ""}
                            onChange={e => setEditingProduct({...editingProduct, network_speed: e.target.value})}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background appearance-none"
                          >
                            <option value="">Select Speed...</option>
                            <option value="10/100 Mbps">10/100 Mbps</option>
                            <option value="Gigabit">Gigabit (10/100/1000)</option>
                            <option value="10G">10G</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {!["cctv_camera", "recorder", "rack", "cable", "storage", "network"].includes(editingProduct.category || "") && (
                      <div className="p-4 md:p-10 border border-dashed border-border rounded-2xl text-center">
                        <p className="text-muted-foreground text-sm font-medium">No specific technical attributes for this category.</p>
                      </div>
                    )}

                    {/* â”€â”€ Dynamic Custom Specifications â”€â”€ */}
                    <div className="pt-6 mt-6 border-t border-border">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">Custom Specifications</h4>
                          <p className="text-xs text-muted-foreground mt-0.5">Add arbitrary key-value pairs for this product (e.g. Color, Material, Thread Size).</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const current = editingProduct.custom_attributes || [];
                            setEditingProduct({
                              ...editingProduct,
                              custom_attributes: [...current, { key: "", value: "" }]
                            });
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Field
                        </button>
                      </div>

                      <div className="space-y-3">
                        {(editingProduct.custom_attributes || []).map((attr, index) => (
                          <div key={index} className="flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                            <div className="flex-1 space-y-1.5">
                              <input
                                type="text"
                                value={attr.key}
                                onChange={e => {
                                  const newAttrs = [...(editingProduct.custom_attributes || [])];
                                  newAttrs[index] = { ...newAttrs[index], key: e.target.value };
                                  setEditingProduct({ ...editingProduct, custom_attributes: newAttrs });
                                }}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background font-medium"
                                placeholder="Attribute Name (e.g. Color)"
                              />
                            </div>
                            <div className="flex-[2] space-y-1.5">
                              <input
                                type="text"
                                value={attr.value}
                                onChange={e => {
                                  const newAttrs = [...(editingProduct.custom_attributes || [])];
                                  newAttrs[index] = { ...newAttrs[index], value: e.target.value };
                                  setEditingProduct({ ...editingProduct, custom_attributes: newAttrs });
                                }}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                placeholder="Value (e.g. Matte Black)"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const newAttrs = [...(editingProduct.custom_attributes || [])];
                                newAttrs.splice(index, 1);
                                setEditingProduct({ ...editingProduct, custom_attributes: newAttrs });
                              }}
                              className="w-10 h-10 shrink-0 flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        {(!editingProduct.custom_attributes || editingProduct.custom_attributes.length === 0) && (
                          <div className="p-6 border border-dashed border-border rounded-xl text-center bg-muted/20">
                            <p className="text-muted-foreground text-xs font-medium">No custom specifications added yet.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* â”€â”€ TAB 3: PRICING ENGINE â”€â”€ */}
                {activeTab === "pricing" && (() => {
                  const currentGstRate = editingProduct.gst_rate !== undefined ? Number(editingProduct.gst_rate) : 18;
                  
                  // Pre-GST Selling Price (Taxable Base)
                  const derivedPreGstSelling = (editingProduct.unit_price !== undefined && editingProduct.unit_price > 0)
                    ? Number(editingProduct.unit_price)
                    : ((editingProduct.base_cost !== undefined && editingProduct.margin_percentage !== undefined)
                        ? Math.round(Number(editingProduct.base_cost) + (Number(editingProduct.base_cost) * (Number(editingProduct.margin_percentage) / 100)))
                        : 0);

                  // GST Paid Selling Price (Gross Inclusive MRP)
                  const derivedGstPaidSelling = Math.round(derivedPreGstSelling * (1 + currentGstRate / 100));
                  const gstAmountSelling = Math.max(0, derivedGstPaidSelling - derivedPreGstSelling);

                  // Base Purchase Cost (Pre-GST and GST Paid)
                  const baseCostPreGst = Number(editingProduct.base_cost || 0);
                  const baseCostGstPaid = Math.round(baseCostPreGst * (1 + currentGstRate / 100));

                  // Profit Metrics
                  const grossProfitVal = Math.round(derivedPreGstSelling - baseCostPreGst);
                  const grossProfitPct = baseCostPreGst > 0 ? ((grossProfitVal / baseCostPreGst) * 100).toFixed(1) : "0";

                  return (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      {/* GST Slab Selector Banner */}
                      <div className="bg-card border border-border rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                            <BadgeDollarSign className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-foreground">GST Statutory Tax Slab</h4>
                            <p className="text-xs text-muted-foreground">Standard GST rate for CCTV hardware & installations in India is 18%.</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">GST Rate:</label>
                          <select
                            value={currentGstRate}
                            onChange={e => {
                              const newRate = Number(e.target.value);
                              setEditingProduct({ ...editingProduct, gst_rate: newRate });
                            }}
                            className="h-10 px-3 rounded-lg border border-input bg-background text-sm font-bold font-mono text-primary appearance-none cursor-pointer"
                          >
                            <option value={18}>18% (Standard CCTV / Electronics)</option>
                            <option value={28}>28% (Luxury / Specialized Displays)</option>
                            <option value={12}>12% (Telecom / Network Gear)</option>
                            <option value={5}>5% (Essential Parts)</option>
                            <option value={0}>0% (Tax Exempt)</option>
                          </select>
                        </div>
                      </div>

                      {/* Customer Selling Price (Bidirectional) */}
                      <div className="bg-secondary/40 rounded-2xl p-6 border border-border space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                          <div>
                            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 flex-wrap">
                              <span>Customer Selling Price</span>
                              <div className="inline-flex rounded-full border border-border overflow-hidden bg-background">
                                {([
                                  { id: "full", label: "Full Sync", title: "Sync price & stock from vendor (never auto-deactivates missing crawls)" },
                                  { id: "price_only", label: "Price Only", title: "Sync price only; keep Active/Inactive manually controlled" },
                                  { id: "manual_lock", label: "Manual Lock", title: "Exclude from vendor price & stock sync completely" },
                                ] as const).map((opt) => {
                                  const currentMode =
                                    editingProduct.vendor_sync_mode ||
                                    (editingProduct.include_in_auto_sync === false ? "manual_lock" : "full");
                                  const selected = currentMode === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      title={opt.title}
                                      onClick={() =>
                                        setEditingProduct({
                                          ...editingProduct,
                                          vendor_sync_mode: opt.id,
                                          include_in_auto_sync: opt.id !== "manual_lock",
                                        })
                                      }
                                      className={`px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                        selected
                                          ? opt.id === "manual_lock"
                                            ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                            : opt.id === "price_only"
                                            ? "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                                            : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </h3>
                            <p className="text-xs text-muted-foreground">Submit either Pre-GST Price or GST Paid Price — the system calculates and submits the other automatically.</p>
                          </div>
                          <div className="flex flex-col sm:items-end gap-1.5">
                            <div className="text-right">
                              <span className="text-[10px] font-bold uppercase text-muted-foreground">Quotation Slab</span>
                              <div className="text-xs font-mono font-bold text-primary">+{currentGstRate}% GST on Invoices</div>
                            </div>
                            {(() => {
                              const liveUrl = buildVendorLiveCheckUrl(editingProduct);
                              if (!liveUrl) return null;
                              return (
                                <a
                                  href={liveUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => {
                                    const fresh = buildVendorLiveCheckUrl(editingProduct, Date.now());
                                    if (fresh) e.currentTarget.href = fresh;
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-2.5 py-1 rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors"
                                  title="Open live MegaCompuWorld page with cache-buster (_cb) to compare cost & customer price"
                                >
                                  <span>Check Live Price</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              );
                            })()}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {/* Pre-GST Price Box */}
                          <div className="space-y-1.5 p-4 rounded-xl bg-background border border-border shadow-sm">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                                Pre-GST Price (Taxable Base ₹)
                              </label>
                              <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">
                                Ex-GST
                              </span>
                            </div>
                            <input 
                              type="number"
                              step="any"
                              value={derivedPreGstSelling || ""}
                              onChange={e => {
                                const preGst = e.target.value ? Number(e.target.value) : 0;
                                const cost = Number(editingProduct.base_cost || 0);
                                const newMargin = (cost > 0 && preGst > 0)
                                  ? Math.round(((preGst - cost) / cost) * 100 * 10) / 10
                                  : editingProduct.margin_percentage;
                                setEditingProduct({
                                  ...editingProduct,
                                  unit_price: preGst,
                                  margin_percentage: newMargin
                                });
                              }}
                              placeholder="e.g. 1000"
                              className="flex h-12 w-full rounded-md border border-input bg-card px-3 py-2 text-lg font-bold font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <p className="text-[11px] text-muted-foreground">Stored in DB and billed as taxable line item.</p>
                          </div>

                          {/* GST Paid Price Box */}
                          <div className="space-y-1.5 p-4 rounded-xl bg-primary/5 border border-primary/20 shadow-sm">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-primary uppercase tracking-wider">
                                GST Paid Price (Inclusive MRP ₹)
                              </label>
                              <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100/90 dark:bg-blue-950/70 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                                Total Customer Price
                              </span>
                            </div>
                            <input 
                              type="number"
                              step="any"
                              value={derivedGstPaidSelling || ""}
                              onChange={e => {
                                const gstPaid = e.target.value ? Number(e.target.value) : 0;
                                const preGst = gstPaid > 0 ? Math.round((gstPaid / (1 + currentGstRate / 100)) * 100) / 100 : 0;
                                const cost = Number(editingProduct.base_cost || 0);
                                const newMargin = (cost > 0 && preGst > 0)
                                  ? Math.round(((preGst - cost) / cost) * 100 * 10) / 10
                                  : editingProduct.margin_percentage;
                                setEditingProduct({
                                  ...editingProduct,
                                  unit_price: preGst,
                                  margin_percentage: newMargin
                                });
                              }}
                              placeholder="e.g. 1180"
                              className="flex h-12 w-full rounded-md border border-primary/30 bg-card px-3 py-2 text-lg font-bold font-mono text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            />
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>Includes ₹{gstAmountSelling.toLocaleString('en-IN')} GST ({currentGstRate}%)</span>
                              <span className="font-semibold text-primary">₹{derivedGstPaidSelling.toLocaleString('en-IN')} total</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Distributor Purchase Cost & Margin Engine */}
                      <div className="bg-secondary/30 rounded-2xl p-6 border border-border space-y-4">
                        <div className="border-b border-border/60 pb-3">
                          <h3 className="text-sm font-bold text-foreground">Distributor Cost & Margin Analysis</h3>
                          <p className="text-xs text-muted-foreground">Enter vendor purchase cost (Pre-GST or GST-Paid) and expected profit margin.</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
                          {/* Pre-GST Base Cost */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">
                                Purchase Cost (Pre-GST ₹)
                              </label>
                              <span className="text-[10px] text-muted-foreground font-mono">Ex-GST</span>
                            </div>
                            <input 
                              type="number" 
                              step="any"
                              value={editingProduct.base_cost !== undefined ? editingProduct.base_cost : ""}
                              onChange={e => {
                                const cost = e.target.value ? Number(e.target.value) : 0;
                                const margin = Number(editingProduct.margin_percentage || 15);
                                const newPreGst = Math.round(cost + (cost * (margin / 100)));
                                setEditingProduct({
                                  ...editingProduct,
                                  base_cost: cost,
                                  unit_price: newPreGst
                                });
                              }}
                              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-mono font-bold"
                              placeholder="0"
                            />
                          </div>

                          {/* GST Paid Purchase Cost */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">
                                Purchase Cost (GST Paid ₹)
                              </label>
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-semibold">Inc. GST</span>
                            </div>
                            <input 
                              type="number" 
                              step="any"
                              value={baseCostGstPaid || ""}
                              onChange={e => {
                                const paidCost = e.target.value ? Number(e.target.value) : 0;
                                const cost = paidCost > 0 ? Math.round((paidCost / (1 + currentGstRate / 100)) * 100) / 100 : 0;
                                const margin = Number(editingProduct.margin_percentage || 15);
                                const newPreGst = Math.round(cost + (cost * (margin / 100)));
                                setEditingProduct({
                                  ...editingProduct,
                                  base_cost: cost,
                                  unit_price: newPreGst
                                });
                              }}
                              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-mono font-bold"
                              placeholder="0"
                            />
                          </div>

                          {/* Margin % */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Margin (%)</label>
                              {baseCostPreGst > 0 && (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                                  Profit: +₹{grossProfitVal.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                            <input 
                              type="number" 
                              step="any"
                              value={editingProduct.margin_percentage !== undefined ? editingProduct.margin_percentage : ""}
                              onChange={e => {
                                const margin = e.target.value ? Number(e.target.value) : 0;
                                const cost = Number(editingProduct.base_cost || 0);
                                const newPreGst = cost > 0 ? Math.round(cost + (cost * (margin / 100))) : (editingProduct.unit_price || 0);
                                setEditingProduct({
                                  ...editingProduct,
                                  margin_percentage: margin,
                                  unit_price: newPreGst
                                });
                              }}
                              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-mono font-bold"
                              placeholder="15"
                            />
                          </div>
                        </div>

                        {/* Financial Audit Summary Bar */}
                        <div className="mt-3 p-3.5 bg-background rounded-xl border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-4">
                            <div>
                              <span className="text-muted-foreground">Pre-GST Selling: </span>
                              <span className="font-bold font-mono text-foreground">₹{derivedPreGstSelling.toLocaleString('en-IN')}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">GST ({currentGstRate}%): </span>
                              <span className="font-bold font-mono text-foreground">₹{gstAmountSelling.toLocaleString('en-IN')}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">GST Paid MRP: </span>
                              <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">₹{derivedGstPaidSelling.toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Gross Profit: </span>
                            <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                              ₹{grossProfitVal.toLocaleString('en-IN')} ({grossProfitPct}%)
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Cable Loose Per-Meter Cost */}
                      {editingProduct.category === "cable" && (
                        <div className="space-y-1.5 p-5 bg-background rounded-xl border border-border">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">
                            Loose Per-Meter Cost (₹) 
                            <span className="text-[10px] ml-2 text-primary lowercase capitalize">Overrides auto-derive</span>
                          </label>
                          <input 
                            type="number" 
                            placeholder="e.g. 15 (Optional)"
                            value={editingProduct.per_meter_cost !== undefined ? editingProduct.per_meter_cost : ""}
                            onChange={e => setEditingProduct({...editingProduct, per_meter_cost: e.target.value ? Number(e.target.value) : undefined})}
                            className="flex h-10 w-full md:w-1/3 rounded-md border border-input bg-card px-3 py-2 text-sm font-mono"
                          />
                        </div>
                      )}

                      {/* Pack / Bundle Loose Per-Piece Cost (Mirrors Cable Loose Per-Meter Cost) */}
                      {(["connector", "camera_mount", "accessories", "others"].includes(editingProduct.category || "") || Number(editingProduct.pack_size || 0) > 1) && (
                        <div className="space-y-2 p-5 bg-background rounded-xl border border-border">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">
                            Loose Per-Piece Cost (₹)
                            <span className="text-[10px] ml-2 text-primary lowercase capitalize">Overrides auto-derive from Pack Size</span>
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <input
                              type="number"
                              placeholder="e.g. 5 (Optional)"
                              value={editingProduct.per_piece_cost !== undefined ? editingProduct.per_piece_cost : ""}
                              onChange={e => setEditingProduct({ ...editingProduct, per_piece_cost: e.target.value ? Number(e.target.value) : undefined })}
                              className="flex h-10 w-full md:w-1/3 rounded-md border border-input bg-card px-3 py-2 text-sm font-mono"
                            />
                            {Number(editingProduct.pack_size || 0) > 1 && (
                              <span className="text-xs text-muted-foreground font-mono">
                                Pack Size: {editingProduct.pack_size} pcs · Auto Per-Piece: ₹{Math.max(1, Math.round(Number(editingProduct.unit_price || 0) / Number(editingProduct.pack_size || 1)))} Ex-GST / ₹{Math.max(1, Math.round((Number(editingProduct.unit_price || 0) * 1.18) / Number(editingProduct.pack_size || 1)))} GST-Paid
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    {/* Dynamic Margin Slabs (Cable Only) */}
                      {editingProduct.category === "cable" && (
                        <div className="p-6 bg-card border border-border rounded-2xl mb-6 mt-6">
                          <div className="flex items-center justify-between mb-4">
                            <div>
                              <h4 className="text-sm font-semibold text-foreground">Dynamic Margin Slabs</h4>
                              <p className="text-xs text-muted-foreground mt-0.5 font-medium">Add extra margin % for short cable runs.</p>
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!editingProduct.enable_margin_slabs}
                                onChange={e => setEditingProduct({...editingProduct, enable_margin_slabs: e.target.checked})}
                                className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                              />
                              <span className="text-sm font-semibold">Enable</span>
                            </label>
                          </div>
                          
                          {editingProduct.enable_margin_slabs && (
                            <div className="space-y-3">
                              {(editingProduct.margin_slabs || []).map((slab, i) => (
                                <div key={i} className="flex gap-3 items-end">
                                  <div className="flex-1 space-y-1.5">
                                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Up to (Meters)</label>
                                    <input
                                      type="number"
                                      value={slab.max_meters || ""}
                                      onChange={e => {
                                        const newSlabs = [...(editingProduct.margin_slabs || [])];
                                        newSlabs[i] = { ...slab, max_meters: Number(e.target.value) };
                                        setEditingProduct({ ...editingProduct, margin_slabs: newSlabs });
                                      }}
                                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <div className="flex-1 space-y-1.5">
                                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Add Margin (%)</label>
                                    <input
                                      type="number"
                                      value={slab.margin_modifier || ""}
                                      onChange={e => {
                                        const newSlabs = [...(editingProduct.margin_slabs || [])];
                                        newSlabs[i] = { ...slab, margin_modifier: Number(e.target.value) };
                                        setEditingProduct({ ...editingProduct, margin_slabs: newSlabs });
                                      }}
                                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const newSlabs = (editingProduct.margin_slabs || []).filter((_, idx) => idx !== i);
                                      setEditingProduct({ ...editingProduct, margin_slabs: newSlabs });
                                    }}
                                    className="h-10 w-10 flex items-center justify-center rounded-md border border-red-200 text-red-500 hover:bg-red-50 shrink-0"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                              
                              <button
                                type="button"
                                onClick={() => {
                                  const newSlabs = [...(editingProduct.margin_slabs || []), { max_meters: 5, margin_modifier: 120 }];
                                  setEditingProduct({ ...editingProduct, margin_slabs: newSlabs });
                                }}
                                className="text-sm font-semibold text-primary hover:underline mt-2 inline-block"
                              >
                                + Add Slab
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    {/* Bulk Volume Logic */}
                    <div className="p-6 bg-card border border-border rounded-2xl">
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-foreground">Volume Discounts</h4>
                        <p className="text-xs text-muted-foreground mt-0.5 font-medium">Apply automated discounts for large scale deployments</p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Threshold (Count)</label>
                          <input 
                            type="number" 
                            value={editingProduct.bulk_discount_threshold || ""}
                            onChange={e => setEditingProduct({...editingProduct, bulk_discount_threshold: e.target.value ? Number(e.target.value) : undefined})}
                            placeholder="e.g. 8"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider ml-1">Bulk Unit Price (₹)</label>
                            <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100/80 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                              GST Paid
                            </span>
                          </div>
                          <input 
                            type="number" 
                            value={editingProduct.bulk_unit_price || ""}
                            onChange={e => setEditingProduct({...editingProduct, bulk_unit_price: e.target.value ? Number(e.target.value) : undefined})}
                            placeholder="Discounted price"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>

                    {editingProduct.id && (
                      <LockInExposureBanner
                        targetType="product"
                        productId={editingProduct.id}
                        newUnitCost={Number(editingProduct.base_cost ?? 0)}
                        newUnitSell={derivedPreGstSelling}
                        priceStorageBasis={editingProduct.price_storage_basis || "ex_gst"}
                        gstRate={currentGstRate}
                        enabled={Boolean(editingProduct.id)}
                      />
                    )}

                    {(() => {
                      const looseInfo = resolveLooseUnitInfo(editingProduct);
                      if (looseInfo.kind === "none") return null;
                      const synced = computeSyncedLooseRates(editingProduct);
                      const unitLbl = looseInfo.unitLabel;
                      const derivedCost = looseInfo.kind === "cable" ? synced.cost_per_meter || 0 : synced.per_piece_cost || 0;
                      const derivedSell = looseInfo.kind === "cable" ? synced.per_meter_price || 0 : synced.per_piece_price || 0;
                      const isManual = Boolean((editingProduct as any).manual_loose_rate_override);
                      return (
                        <div className="bg-indigo-50/60 dark:bg-indigo-950/20 rounded-2xl p-5 border border-indigo-200 dark:border-indigo-800/50 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-foreground">
                                Loose ({unitLbl}) Margin &amp; Auto-Synced Rate ({looseInfo.divisor}{looseInfo.kind === "cable" ? "m roll" : " pcs pack"})
                              </h4>
                              <p className="text-xs text-muted-foreground">
                                Separate margin % for open/loose {looseInfo.kind === "cable" ? "per-meter" : "per-piece"} billing (independent of full bundle margin).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...editingProduct,
                                  manual_loose_rate_override: !isManual,
                                } as any)
                              }
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer ${
                                isManual
                                  ? "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200"
                                  : "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200"
                              }`}
                            >
                              {isManual ? "🔒 Manual Loose Rate" : "✓ Auto from Loose Margin %"}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div className="space-y-1">
                              <label className="font-semibold text-muted-foreground uppercase text-[10px]">
                                Loose {unitLbl} Margin %
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={(editingProduct as any).loose_margin_percentage ?? ""}
                                placeholder={String(editingProduct.margin_percentage ?? 20)}
                                onChange={(e) =>
                                  setEditingProduct({
                                    ...editingProduct,
                                    loose_margin_percentage: e.target.value === "" ? undefined : Number(e.target.value),
                                  } as any)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-mono"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="font-semibold text-muted-foreground uppercase text-[10px]">
                                Derived Cost ({unitLbl} Ex-GST)
                              </label>
                              <div className="h-9 px-3 rounded-md border border-border bg-muted/40 flex items-center font-mono font-bold">
                                ₹{derivedCost.toLocaleString("en-IN")} {unitLbl}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="font-semibold text-muted-foreground uppercase text-[10px]">
                                Loose Selling ({unitLbl} Ex-GST)
                              </label>
                              {isManual ? (
                                <input
                                  type="number"
                                  value={
                                    looseInfo.kind === "cable"
                                      ? (editingProduct as any).per_meter_price ?? derivedSell
                                      : (editingProduct as any).per_piece_price ?? derivedSell
                                  }
                                  onChange={(e) =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      ...(looseInfo.kind === "cable"
                                        ? { per_meter_price: Number(e.target.value || 0) }
                                        : { per_piece_price: Number(e.target.value || 0) }),
                                    } as any)
                                  }
                                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-mono font-bold"
                                />
                              ) : (
                                <div className="h-9 px-3 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between font-mono font-black text-emerald-700 dark:text-emerald-300">
                                  <span>₹{derivedSell.toLocaleString("en-IN")} {unitLbl}</span>
                                  <span className="text-[10px] font-semibold">GST: ₹{Math.round(derivedSell * (1 + currentGstRate / 100))}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  );
                })()}

                {/* â”€â”€ TAB 4: MARKETING â”€â”€ */}
                {activeTab === "marketing" && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">

                    {/* Treat as Optional Addon */}
                    <div className="p-6 bg-purple-500/10 border border-purple-500/20 rounded-2xl">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <h4 className="text-sm font-semibold text-purple-700">Treat as Optional Addon</h4>
                          <p className="text-xs font-medium text-purple-700/70 mt-0.5">Exclude from standard core system and show in the 'Optional Upgrades' step.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={!!editingProduct.is_addon} onChange={e => setEditingProduct({...editingProduct, is_addon: e.target.checked})} className="sr-only peer" />
                          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-500"></div>
                        </label>
                      </div>
                    </div>

                    {/* Quotation Eligibility */}
                    <div className="p-6 bg-green-500/10 border border-green-500/20 rounded-2xl">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <h4 className="text-sm font-semibold text-green-700">Quotation Eligible</h4>
                          <p className="text-xs font-medium text-green-700/70 mt-0.5">Include this product in customer quotes. Must be ON for the engine to select it.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={editingProduct.is_quotation_eligible !== false} onChange={e => setEditingProduct({...editingProduct, is_quotation_eligible: e.target.checked})} className="sr-only peer" />
                          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                        </label>
                      </div>
                    </div>

                    {/* Stock Status */}
                    <div className="p-6 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-blue-700">Stock Status</h4>
                        <p className="text-xs font-medium text-blue-700/70 mt-0.5">Explicitly mark availability. <b>Note:</b> Both Guided Setup and Custom Build will still allow out of stock items as long as the product is marked Active (Vendor Drop-ship).</p>
                      </div>
                      <select
                        value={(editingProduct as any).stock_status || "in_stock"}
                        onChange={e => setEditingProduct({...editingProduct, stock_status: e.target.value as any})}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="in_stock">✅ In Stock</option>
                        <option value="low_stock">⚠️ Low Stock</option>
                        <option value="out_of_stock">❌ Out of Stock</option>
                        <option value="on_order">🚚 On Order (Incoming)</option>
                        <option value="discontinued">🗑️ Discontinued</option>
                      </select>
                    </div>

                    {/* Silent Margin Boost */}
                    <div className="p-6 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h4 className="text-sm font-semibold text-amber-600">Silent Margin Boost</h4>
                          <p className="text-xs font-medium text-amber-600/70 mt-0.5">Force the engine to recommend this product.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={!!editingProduct.is_focus_product} onChange={e => setEditingProduct({...editingProduct, is_focus_product: e.target.checked})} className="sr-only peer" />
                          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                        </label>
                      </div>

                      {editingProduct.is_focus_product && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-amber-500/20">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-amber-600/80 uppercase tracking-wider ml-1">Boost Priority (1-100)</label>
                            <input 
                              type="number" 
                              value={editingProduct.focus_boost_priority || ""}
                              onChange={e => setEditingProduct({...editingProduct, focus_boost_priority: e.target.value ? Number(e.target.value) : undefined})}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              placeholder="e.g. 90"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-amber-600/80 uppercase tracking-wider ml-1">Boost Expiry Date</label>
                            <input 
                              type="date"
                              value={(editingProduct as any).focus_active_until ? new Date((editingProduct as any).focus_active_until).toISOString().split("T")[0] : ""}
                              onChange={e => setEditingProduct({...editingProduct, focus_active_until: e.target.value ? new Date(e.target.value).toISOString() : undefined} as any)}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </div>
                          <div className="space-y-1.5 md:col-span-2">
                            <label className="text-xs font-semibold text-amber-600/80 uppercase tracking-wider ml-1">Internal Reason</label>
                            <input 
                              type="text" 
                              value={editingProduct.focus_reason || ""}
                              onChange={e => setEditingProduct({...editingProduct, focus_reason: e.target.value})}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              placeholder="e.g. Overstocked inventory"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

              </form>
            </div>
            
            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-border bg-card flex justify-end gap-3 shrink-0">
              {editingProduct.id && (
                <button
                  type="button"
                  onClick={() => {
                    const prod = editingProduct as Product;
                    setIsModalOpen(false);
                    handleDeleteProduct(prod);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 bg-destructive/10 text-destructive hover:bg-destructive/20 rounded-full text-sm font-semibold transition-colors mr-auto"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2 text-sm font-semibold text-muted-foreground hover:bg-secondary rounded-full transition-colors"
              >
                Cancel
              </button>
                              {editingProduct.id && (
                  <button
                    type="button"
                    onClick={() => handleDuplicate(editingProduct as Product)}
                    className="flex items-center gap-2 px-5 py-2 border border-border text-foreground hover:bg-secondary rounded-full text-sm font-semibold transition-colors"
                  >
                    Duplicate as New
                  </button>
                )}
                <button type="submit" form="product-form"
                disabled={isSaving}
                className="flex items-center gap-2 px-6 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-full text-sm font-semibold shadow-sm disabled:opacity-50 transition-colors"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {isSaving ? "Saving..." : "Save Product"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}













