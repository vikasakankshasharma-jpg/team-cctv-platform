"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { toast } from "sonner";
import { FolderTree, Inbox, Play, CheckCircle2, XCircle, RefreshCw, Trash2, CheckSquare, Square, Plus, Settings, ChevronLeft, ChevronRight, ShieldAlert, AlertTriangle, Check, RotateCcw, ExternalLink, X, Copy, Upload, Search } from "lucide-react";
import type { VendorCategory, StagedProduct, Vendor, VendorSyncSettings, VendorSyncRunRecord } from "@/types";
import { guessCategory, guessBrand, guessTechnologies, guessResolution, guessChannels, guessRackUHeight, guessCableLength, guessVoltage, guessAmperage, guessWattage } from "@/lib/vendor/ai-parser";
import { classifyCCTVProduct } from "@/lib/vendor/cctv-domain-filter";
import { buildVendorLiveCheckUrl, isDirectVendorProductUrl, resolveVendorSyncPricing } from "@/lib/vendor/vendor-url";
import { getCanonicalSupplierKey, getCanonicalSupplierLabel } from "@/lib/vendor/pid-matcher";
import { computeSyncedLooseRates, resolveLooseUnitInfo } from "@/lib/vendor/loose-rate-sync";
import { getRegisteredCanonicalBrands } from "@/lib/brand-utils";
import { BrandSelector } from "@/components/admin/BrandSelector";
import { SpecBadgePicker } from "@/components/admin/SpecBadgePicker";
import { LockInExposureBanner } from "@/components/admin/LockInExposureBanner";
import { BUILTIN_SPEC_BRAIN, type SpecKnowledgeEntry } from "@/lib/vendor/spec-brain";
import { useTranslation } from "@/hooks/useTranslation";

export default function VendorImportClient() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"discovery" | "staging">("discovery");
  const htmlInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  
  const [categories, setCategories] = useState<VendorCategory[]>([]);
  const [stagedProducts, setStagedProducts] = useState<StagedProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [progress, setProgress] = useState({ status: 'idle', current: 0, total: 0, staged: 0, updated: 0 });
  const [overrideCategory, setOverrideCategory] = useState<VendorCategory | "">("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [registeredBrands, setRegisteredBrands] = useState<string[]>(() => getRegisteredCanonicalBrands());
  const [specKnowledge, setSpecKnowledge] = useState<SpecKnowledgeEntry[]>(() => BUILTIN_SPEC_BRAIN);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorPrefix, setNewVendorPrefix] = useState("");
  const [newVendorDomain, setNewVendorDomain] = useState("");
  const [newVendorExtractor, setNewVendorExtractor] = useState<"megajaipur" | "generic_auto">("generic_auto");
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [editVendorDomain, setEditVendorDomain] = useState("");
  const [editVendorPreset, setEditVendorPreset] = useState<"megajaipur" | "generic_auto">("generic_auto");
  const [isUpdatingVendor, setIsUpdatingVendor] = useState(false);
  const [stagingVendorFilter, setStagingVendorFilter] = useState<string>("all");
  const [stagingCategoryFilter, setStagingCategoryFilter] = useState<VendorCategory | "all">("all");
  const [stagingBrandFilter, setStagingBrandFilter] = useState<string>("all");
  const [stagingStockFilter, setStagingStockFilter] = useState<"all" | "in_stock" | "out_of_stock">("all");
  const [stagingSearchQuery, setStagingSearchQuery] = useState("");
  const [stagingQuickFilter, setStagingQuickFilter] = useState<"all" | "link_suggestions" | "new_discoveries" | "low_margin" | "price_changed" | "missing_brand">("all");
  const [copiedPidKey, setCopiedPidKey] = useState<string | null>(null);
  const [priceSourceMode, setPriceSourceMode] = useState<"retail_prelogin" | "wholesale_postlogin">("retail_prelogin");
  const [filterProjectModels, setFilterProjectModels] = useState<boolean>(true);
  const [syncMode, setSyncMode] = useState<"all" | "new_only" | "updates_only">("all");
  const [matchBy, setMatchBy] = useState<"auto" | "vendor_id" | "internal_sku" | "title">("auto");
  const stopSyncRef = useRef(false);
  const [isRescanning, setIsRescanning] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  // Live Sync Rules & History State
  const [syncSettings, setSyncSettings] = useState<VendorSyncSettings | null>(null);
  const [savedSyncSettings, setSavedSyncSettings] = useState<VendorSyncSettings | null>(null);
  const [syncRuns, setSyncRuns] = useState<VendorSyncRunRecord[]>([]);
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isRefreshingPanel, setIsRefreshingPanel] = useState(false);
  const [lastRefreshedLabel, setLastRefreshedLabel] = useState<string>("");
  const [selectedRun, setSelectedRun] = useState<VendorSyncRunRecord | null>(null);
  const [isRunDetailsOpen, setIsRunDetailsOpen] = useState(false);
  const [runDetailsQuery, setRunDetailsQuery] = useState("");
  const [runDetailsFilter, setRunDetailsFilter] = useState<"all" | "drops" | "hikes" | "pending">("all");

  useEffect(() => {
    if (!isRunDetailsOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsRunDetailsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isRunDetailsOpen]);
  const [liveBrowserJsonText, setLiveBrowserJsonText] = useState("");
  const [isApplyingLiveBrowserJson, setIsApplyingLiveBrowserJson] = useState(false);
  const [isCopyingExtractor, setIsCopyingExtractor] = useState(false);
  const [isFullLiveSync, setIsFullLiveSync] = useState(false);
  const [companionDiscoveryMode, setCompanionDiscoveryMode] = useState<"full_discovery" | "fast_pids">("full_discovery");
  const [companionVendorId, setCompanionVendorId] = useState<string>("");
  const [catalogProductsForLink, setCatalogProductsForLink] = useState<Array<{ id: string; display_name: string; internal_sku?: string; model_code?: string }>>([]);
  const [linkTargetByStagedId, setLinkTargetByStagedId] = useState<Record<string, string>>({});
  const [linkingStagedId, setLinkingStagedId] = useState<string | null>(null);
  const liveJsonFileRef = useRef<HTMLInputElement>(null);

  const hasUnsavedScheduleChanges = useMemo(() => {
    if (!syncSettings || !savedSyncSettings) return false;
    return (
      (syncSettings.drift_threshold_percent ?? 5) !== (savedSyncSettings.drift_threshold_percent ?? 5) ||
      (syncSettings.auto_apply_safe_updates ?? true) !== (savedSyncSettings.auto_apply_safe_updates ?? true) ||
      (syncSettings.auto_deactivate_missing_zero_stock ?? true) !== (savedSyncSettings.auto_deactivate_missing_zero_stock ?? true) ||
      (syncSettings.missing_review_only ?? true) !== (savedSyncSettings.missing_review_only ?? true) ||
      (syncSettings.price_source_mode || "retail_public") !== (savedSyncSettings.price_source_mode || "retail_public") ||
      (syncSettings.source_gst_mode || "gst_paid") !== (savedSyncSettings.source_gst_mode || "gst_paid") ||
      (syncSettings.source_price_role || "customer_selling") !== (savedSyncSettings.source_price_role || "customer_selling")
    );
  }, [syncSettings, savedSyncSettings]);

  const hasUnsavedRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  const lastVisibilityRefreshRef = useRef(0);

  const fetchRegisteredBrands = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/brands", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.brands)) {
        setRegisteredBrands(data.brands);
      }
    } catch {
      // Keep built-in canonical brands fallback
    }
  }, []);

  const fetchSpecKnowledge = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/vendor/spec-knowledge", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.entries)) {
        setSpecKnowledge(data.entries);
      }
    } catch {
      // Keep built-in System Brain baseline
    }
  }, []);

  const handleAutoFillMissingBrands = () => {
    let filledCount = 0;
    const updated = stagedProducts.map((p) => {
      const cur = (p.brand || "").trim().toLowerCase();
      if (!cur || cur === "unknown") {
        const guessed = guessBrand(p.raw_title, registeredBrands);
        if (guessed) {
          filledCount++;
          return { ...p, brand: guessed };
        }
      }
      return p;
    });
    setStagedProducts(updated);
    if (filledCount > 0) {
      toast.success(`Auto-detected brands for ${filledCount} staged item(s).`);
    } else {
      toast.info("No additional known brands matched automatically; use the Brand dropdown or '+ Add New Brand'.");
    }
  };

  useEffect(() => {
    fetchRegisteredBrands();
    fetchSpecKnowledge();
  }, [fetchRegisteredBrands, fetchSpecKnowledge]);

  useEffect(() => {
    hasUnsavedRef.current = hasUnsavedScheduleChanges;
  }, [hasUnsavedScheduleChanges]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const matchesStagedFacets = useCallback(
    (
      p: StagedProduct,
      omit?: "vendor" | "category" | "brand" | "stock" | "quick"
    ) => {
      if (omit !== "vendor" && stagingVendorFilter !== "all") {
        const matchedVendor = vendors.find((v) => v.id === p.vendor_id);
        const key = getCanonicalSupplierKey(p.vendor_id || "default_mcw", p.vendor_name || matchedVendor?.name);
        if (key !== stagingVendorFilter) return false;
      }
      if (omit !== "category" && stagingCategoryFilter !== "all") {
        if (p.category !== stagingCategoryFilter) return false;
      }
      if (omit !== "brand") {
        if (stagingBrandFilter === "__missing__") {
          if (p.brand && p.brand.trim().toLowerCase() !== "unknown") return false;
        } else if (stagingBrandFilter !== "all") {
          if ((p.brand || "").trim().toLowerCase() !== stagingBrandFilter) return false;
        }
      }
      if (omit !== "stock") {
        if (stagingStockFilter === "in_stock" && p.in_stock === false) return false;
        if (stagingStockFilter === "out_of_stock" && p.in_stock !== false) return false;
      }
      if (omit !== "quick") {
        if (stagingQuickFilter === "link_suggestions" && !p.suggested_product_id) return false;
        if (stagingQuickFilter === "new_discoveries") {
          const ts: any = p.updated_at || p.created_at;
          const ms = typeof ts?.toMillis === "function"
            ? ts.toMillis()
            : typeof ts?._seconds === "number"
            ? ts._seconds * 1000
            : ts
            ? new Date(ts).getTime()
            : 0;
          if (!Boolean(p.ai_reasoning?.includes("Verified Live")) && !(Number.isFinite(ms) && ms >= Date.now() - 48 * 3600 * 1000)) {
            return false;
          }
        }
        if (stagingQuickFilter === "low_margin" && Number(p.margin_percentage ?? 20) >= 20) return false;
        if (stagingQuickFilter === "price_changed" && !p.has_significant_price_drift && p.previous_unit_price === undefined) return false;
        if (stagingQuickFilter === "missing_brand" && p.brand && p.brand.trim().toLowerCase() !== "unknown") return false;
      }
      if (stagingSearchQuery.trim() !== "") {
        const q = stagingSearchQuery.toLowerCase();
        const hit =
          p.raw_title.toLowerCase().includes(q) ||
          (p.vendor_product_id && p.vendor_product_id.toLowerCase().includes(q)) ||
          (p.model_code && p.model_code.toLowerCase().includes(q)) ||
          (p.vendor_name && p.vendor_name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    },
    [stagingVendorFilter, stagingCategoryFilter, stagingBrandFilter, stagingStockFilter, stagingQuickFilter, stagingSearchQuery]
  );

  const stagedBrandOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    let missingCount = 0;
    let total = 0;
    for (const p of stagedProducts) {
      if (!matchesStagedFacets(p, "brand")) continue;
      total++;
      const b = (p.brand || "").trim();
      if (!b || b.toLowerCase() === "unknown") {
        missingCount++;
        continue;
      }
      const key = b.toLowerCase();
      const prev = counts.get(key);
      counts.set(key, { label: prev?.label || b, count: (prev?.count || 0) + 1 });
    }
    const list = Array.from(counts.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return { list, missingCount, total };
  }, [stagedProducts, matchesStagedFacets]);

  const stagedVendorOptions = useMemo(() => {
    const counts = new Map<string, { id: string; label: string; count: number }>();
    let total = 0;
    stagedProducts.forEach((p) => {
      if (!matchesStagedFacets(p, "vendor")) return;
      total++;
      const rawId = String(p.vendor_id || "default_mcw").trim();
      const matchedVendor = vendors.find((v) => v.id === rawId);
      const rawName = p.vendor_name || matchedVendor?.name;
      const key = getCanonicalSupplierKey(rawId, rawName);
      const label = getCanonicalSupplierLabel(rawId, rawName);
      const cur = counts.get(key) || { id: key, label, count: 0 };
      cur.count += 1;
      counts.set(key, cur);
    });
    return {
      total,
      list: Array.from(counts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    };
  }, [stagedProducts, vendors, matchesStagedFacets]);

  const stagedCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    stagedProducts.forEach((p) => {
      if (!matchesStagedFacets(p, "category")) return;
      total++;
      const c = p.category || "unidentified";
      counts.set(c, (counts.get(c) || 0) + 1);
    });
    return { total, counts };
  }, [stagedProducts, matchesStagedFacets]);

  const stagedStockCounts = useMemo(() => {
    let total = 0;
    let inStock = 0;
    let outOfStock = 0;
    stagedProducts.forEach((p) => {
      if (!matchesStagedFacets(p, "stock")) return;
      total++;
      if (p.in_stock === false) outOfStock++;
      else inStock++;
    });
    return { total, inStock, outOfStock };
  }, [stagedProducts, matchesStagedFacets]);

  const stagedQuickCounts = useMemo(() => {
    let all = 0;
    let linkSuggestions = 0;
    let lowMargin = 0;
    let priceChanged = 0;
    let missingBrand = 0;
    stagedProducts.forEach((p) => {
      if (!matchesStagedFacets(p, "quick")) return;
      all++;
      if (p.suggested_product_id) linkSuggestions++;
      if (Number(p.margin_percentage ?? 20) < 20) lowMargin++;
      if (p.has_significant_price_drift || p.previous_unit_price !== undefined) priceChanged++;
      if (!p.brand || p.brand.trim().toLowerCase() === "unknown") missingBrand++;
    });
    return { all, linkSuggestions, lowMargin, priceChanged, missingBrand };
  }, [stagedProducts, matchesStagedFacets]);

  const filteredStagedProducts = useMemo(() => {
    return stagedProducts.filter((p) => matchesStagedFacets(p));
  }, [stagedProducts, matchesStagedFacets]);

  useEffect(() => {
    setCurrentPage(1);
  }, [stagingVendorFilter, stagingCategoryFilter, stagingBrandFilter, stagingStockFilter, stagingQuickFilter, stagingSearchQuery]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredStagedProducts.slice(start, start + itemsPerPage);
  }, [filteredStagedProducts, currentPage]);

  const totalPages = Math.max(1, Math.ceil(filteredStagedProducts.length / itemsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [stagingCategoryFilter, stagingSearchQuery]);

  const stampRefreshedTime = useCallback(() => {
    try {
      setLastRefreshedLabel(
        new Date().toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
    } catch {
      // Ignore formatting errors
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchVendors();
    fetchSyncSettings({ preserveDraft: hasUnsavedRef.current });
    if (activeTab === "staging" && catalogProductsForLink.length === 0) {
      fetch(`/api/admin/products?_t=${Date.now()}`, { cache: "no-store" })
        .then(r => r.json())
        .then(d => {
          if (Array.isArray(d?.products)) {
            setCatalogProductsForLink(
              d.products.map((p: any) => ({
                id: p.id,
                display_name: p.display_name || p.technical_name || p.id,
                internal_sku: p.internal_sku || p.sku || "",
                model_code: p.model_code || "",
              }))
            );
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);


  const scanFilesFromEntry = async (entry: any): Promise<File[]> => {
    if (entry.isFile) {
      return new Promise((resolve) => {
        entry.file((file: File) => resolve([file]), () => resolve([]));
      });
    } else if (entry.isDirectory) {
      const dirReader = entry.createReader();
      return new Promise((resolve) => {
        dirReader.readEntries(async (entries: any[]) => {
          const nested = await Promise.all(entries.map((e: any) => scanFilesFromEntry(e)));
          resolve(nested.flat());
        }, () => resolve([]));
      });
    }
    return [];
  };

  const fetchStagedCount = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/vendor/staged-products", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.products)) {
        setStagedProducts(data.products);
      }
    } catch {
      // Non-blocking background count sync
    }
  }, []);

  const handleDismissRunRecommendation = async (rec: { pid?: string; title: string }) => {
    const pid = (rec.pid || "").toUpperCase();
    try {
      const res = await fetch("/api/admin/vendor/dismiss-recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorProductId: pid || undefined,
          title: rec.title,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Recommendation dismissed permanently.");
        if (pid) {
          setSyncSettings((prev) =>
            prev
              ? {
                  ...prev,
                  dismissed_vendor_pids: Array.from(
                    new Set([...(prev.dismissed_vendor_pids || []), pid])
                  ),
                }
              : prev
          );
          setStagedProducts((prev) =>
            prev.filter((p) => (p.vendor_product_id || "").toUpperCase() !== pid)
          );
        }
      } else {
        toast.error(data.error || "Failed to dismiss recommendation");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to dismiss recommendation");
    }
  };

  const fetchSyncSettings = async (options?: { preserveDraft?: boolean }) => {
    setIsLoadingSettings(true);
    try {
      const [settingsRes, runsRes] = await Promise.all([
        fetch("/api/admin/vendor/sync-settings", { cache: "no-store" }),
        fetch("/api/admin/vendor/sync-runs", { cache: "no-store" })
      ]);
      const settingsData = await settingsRes.json();
      const runsData = await runsRes.json();
      if (settingsData.success && settingsData.settings) {
        setSavedSyncSettings(settingsData.settings);
        if (!options?.preserveDraft) {
          setSyncSettings(settingsData.settings);
        } else {
          setSyncSettings(prev => prev ? {
            ...prev,
            enabled: settingsData.settings.enabled,
            dismissed_vendor_pids: settingsData.settings.dismissed_vendor_pids,
            last_run_at: settingsData.settings.last_run_at,
            last_run_status: settingsData.settings.last_run_status,
            last_run_summary: settingsData.settings.last_run_summary,
          } : settingsData.settings);
        }
      }
      if (runsData.success) {
        setSyncRuns(runsData.runs || []);
        if (runsData.runs && runsData.runs.length > 0) {
          setSelectedRun(runsData.runs[0]);
        }
      }
      stampRefreshedTime();
    } catch (err) {
      console.error("Failed to load sync settings or runs", err);
    } finally {
      setIsLoadingSettings(false);
    }
  };

  const handleSaveSyncSettings = async () => {
    if (!syncSettings) return;
    setIsSavingSettings(true);
    try {
      const res = await fetch("/api/admin/vendor/sync-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(syncSettings)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Sync rules & preferences saved.");
        setSyncSettings(data.settings);
        setSavedSyncSettings(data.settings);
      } else {
        toast.error(data.error || "Failed to save settings");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleRefreshPanel = useCallback(async (silent = false) => {
    if (isRefreshingPanel) return;
    setIsRefreshingPanel(true);
    try {
      const preserveDraft = hasUnsavedRef.current;
      await Promise.all([
        fetchVendors(),
        fetchRegisteredBrands(),
        fetchSpecKnowledge(),
        fetchSyncSettings({ preserveDraft }),
        (async () => {
          const [catRes, stagRes] = await Promise.all([
            fetch("/api/admin/vendor/categories", { cache: "no-store" }),
            fetch("/api/admin/vendor/staged-products", { cache: "no-store" }),
          ]);
          const catData = await catRes.json();
          const stagData = await stagRes.json();
          if (catData.success) setCategories(catData.categories || []);
          if (stagData.success) setStagedProducts(stagData.products || []);
        })(),
      ]);
      stampRefreshedTime();
      if (!silent) {
        if (preserveDraft) {
          toast.info("Panel refreshed. Unsaved preference changes kept — click Save Preferences to apply.");
        } else {
          toast.success("Vendor panel refreshed with latest database state.");
        }
      }
    } catch (err: any) {
      if (!silent) {
        toast.error(err?.message || "Failed to refresh panel");
      }
    } finally {
      setIsRefreshingPanel(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRefreshingPanel, stampRefreshedTime]);

  // Listen for Global Topbar Master Refresh & Window Focus
  useEffect(() => {
    const onMasterRefresh = () => {
      handleRefreshPanel(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastVisibilityRefreshRef.current > 12000) {
          lastVisibilityRefreshRef.current = now;
          handleRefreshPanel(true);
        }
      }
    };

    window.addEventListener("admin:master-refresh", onMasterRefresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("admin:master-refresh", onMasterRefresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [handleRefreshPanel]);

  const handleCopyBrowserExtractor = async () => {
    setIsCopyingExtractor(true);
    const activeVendor = vendors.find((v) => v.id === companionVendorId);
    const activeVendorId = activeVendor?.id || "";
    const activeVendorName = activeVendor?.name || "Mega Compu World";
    const targetDomain = (activeVendor?.website_domain || "").trim().toLowerCase() || (
      activeVendor?.name?.toLowerCase().includes("mega") || !activeVendor ? "megajaipur.com" : ""
    );
    const extractorPreset: "megajaipur" | "generic_auto" =
      activeVendor?.extractor_preset ||
      (targetDomain.includes("megajaipur.com") || activeVendorName.toLowerCase().includes("mega") ? "megajaipur" : "generic_auto");

    const toastId = toast.loading(`Building live extractor for ${activeVendorName}...`);
    try {
      const [prodRes, stagedRes] = await Promise.all([
        fetch(`/api/admin/products?_t=${Date.now()}`, { cache: "no-store" }),
        fetch(`/api/admin/vendor/staged-products?_t=${Date.now()}`, { cache: "no-store" }),
      ]);
      const [prodJson, stagedJson] = await Promise.all([prodRes.json(), stagedRes.json()]);
      if (Array.isArray(prodJson.products)) {
        setCatalogProductsForLink(
          prodJson.products.map((p: any) => ({
            id: p.id,
            display_name: p.display_name || p.technical_name || p.id,
            internal_sku: p.internal_sku || p.sku || "",
            model_code: p.model_code || "",
          }))
        );
      }

      const isMcw = extractorPreset === "megajaipur";
      const pids: string[] = Array.from(
        new Set<string>([
          ...(prodJson.products || []).map((p: any) => {
            if (activeVendorId && p.vendor_offers?.[activeVendorId]?.vendor_pid) {
              return String(p.vendor_offers[activeVendorId].vendor_pid).trim().toUpperCase();
            }
            if (!activeVendorId || isMcw || p.vendor_id === activeVendorId) {
              return String(p.vendor_product_id || p.vendor_pid || "").trim().toUpperCase();
            }
            return "";
          }),
          ...(stagedJson.products || [])
            .filter((p: any) => !activeVendorId || p.vendor_id === activeVendorId || (isMcw && !p.vendor_id))
            .map((p: any) => String(p.vendor_product_id || "").trim().toUpperCase()),
        ].filter(Boolean))
      );

      if (extractorPreset === "megajaipur" && pids.length === 0) {
        toast.error("No catalog items have Vendor PIDs assigned for this vendor yet.", { id: toastId });
        return;
      }

      const categoryPaths = extractorPreset === "megajaipur" && companionDiscoveryMode === "full_discovery" ? [
        "/data-storage/surveillance-hard-disk?sort=price-low",
        "/data-storage/sd-%2Dmicro-sd-cards?f=227&sort=price-low",
        "/security/hd-camera-dvr?sort=price-low",
        "/security/hd-dvr?sort=price-low",
        "/security/ip-camera?sort=price-low",
        "/security/ip-nvr?sort=price-low",
        "/security/ptz-pt-4g-wifi-camera?sort=price-low",
        "/networking/poe-switch?f=629%2C630%2C631&sort=price-low",
        "/security/power-supply-adapter?f=714%2C715%2C716&sort=price-low",
        "/cables2/31-cctv-cables?sort=price-low",
        "/cables2/lan-cables-cat6?f=821%2C672%2C674&sort=price-low",
        "/networking/point-to-point-p2p?sort=price-low",
        "/security/rack-and-accessories-security?f=657%2C659%2C660%2C661%2C662&sort=price-low",
        "/accessories-cctv-%2Dnetworking?f=1069%2C1062%2C1068&sort=price-low",
        "/display/led-monitor?f=1151%2C1162%2C997&sort=price-low",
      ] : [];

      const extractorScript = extractorPreset === "generic_auto"
        ? `(async () => {
  const expectedDomain = ${JSON.stringify(targetDomain)};
  if (expectedDomain && !location.hostname.toLowerCase().includes(expectedDomain)) {
    if (!confirm('You are on ' + location.hostname + ' (expected ' + expectedDomain + '). Extract products from this page anyway?')) return;
  }
  const byKey = new Map();
  let vendorLoggedIn = !/You are not logged in|Sign In|Log In/i.test(document.querySelector('header, nav, .top-bar')?.innerText || '');
  const old = document.getElementById('team-live-sync-pill'); if (old) old.remove();
  const pill = document.createElement('div');
  pill.id = 'team-live-sync-pill';
  pill.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;background:#0f172a;color:#fff;padding:14px 18px;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,0.35);font-family:system-ui,sans-serif;font-size:13px;max-width:360px;border:1px solid #334155;';
  document.body.appendChild(pill);
  function addItem(it) {
    if (!it.title || (it.unit_price <= 0 && it.in_stock)) return;
    const k = it.pid ? ('PID:' + it.pid) : ('T:' + it.title.toLowerCase());
    if (!byKey.has(k)) byKey.set(k, it);
  }
  // 1. Parse JSON-LD schema.org Product entries on the page
  for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const data = JSON.parse(s.textContent || '{}');
      const arr = Array.isArray(data) ? data : (data['@graph'] || [data]);
      for (const node of arr) {
        if (node && node['@type'] === 'Product' && node.name) {
          const offer = Array.isArray(node.offers) ? node.offers[0] : (node.offers || {});
          const price = parseFloat(String(offer.price || 0).replace(/,/g, '')) || 0;
          const avail = String(offer.availability || '').toLowerCase();
          const inStock = !avail.includes('outofstock');
          const pid = String(node.sku || node.productID || node.mpn || '').trim().toUpperCase();
          addItem({ pid: pid || undefined, vendor_product_id: pid || undefined, title: String(node.name).trim(), unit_price: price, in_stock: inStock, product_url: offer.url || node.url || location.href, image_url: Array.isArray(node.image) ? node.image[0] : (node.image || ''), sourceUrl: location.href });
        }
      }
    } catch {}
  }
  // 2. Parse visible product cards across WooCommerce / Shopify / OpenCart / Custom grids
  const cards = Array.from(document.querySelectorAll('.pcard, .product-thumb, .product-card, .product-item, .product-grid-item, li.product, [data-product-id], [data-product_id]'));
  for (const c of cards) {
    const txt = c.textContent || '';
    const pidAttr = c.getAttribute('data-product-id') || c.getAttribute('data-product_id') || c.getAttribute('data-sku') || '';
    const pidMatch = txt.match(/(?:PID|SKU|Model|Code)\\s*[:#-]\\s*([A-Za-z0-9._-]{3,})/i);
    const pid = (pidAttr || (pidMatch ? pidMatch[1] : '')).trim().toUpperCase();
    const titleEl = c.querySelector('.pcard-title a, h2, h3, h4, .woocommerce-loop-product__title, .product-title, .card__heading, a[title]');
    const title = (titleEl?.getAttribute('aria-label') || titleEl?.getAttribute('title') || titleEl?.textContent || '').trim();
    const priceTxt = (c.querySelector('.pcard-price, .price, .amount, .product-price, .money')?.textContent || txt);
    const pm = priceTxt.match(/(?:₹|Rs\\.?|INR)\\s*([\\d,]+(?:\\.\\d+)?)/i);
    const price = pm ? Math.round(parseFloat(pm[1].replace(/,/g, ''))) : 0;
    const inStock = !/out of stock|sold out|unavailable|inquire/i.test(txt);
    const href = c.querySelector('a[href]')?.getAttribute('href') || '';
    const productUrl = href && !href.startsWith('#') ? new URL(href, location.origin).toString() : location.href;
    const imgUrl = c.querySelector('img')?.getAttribute('src') || c.querySelector('img')?.getAttribute('data-src') || '';
    addItem({ pid: pid || undefined, vendor_product_id: pid || undefined, title, unit_price: price, in_stock: inStock, product_url: productUrl, image_url: imgUrl, sourceUrl: location.href });
  }
  const results = Array.from(byKey.values());
  const out = JSON.stringify({ meta: { vendor_id: ${JSON.stringify(activeVendorId)}, vendor_name: ${JSON.stringify(activeVendorName)}, vendor_logged_in: vendorLoggedIn, mode: 'generic_page', extracted_count: results.length, scanned_at: new Date().toISOString() }, products: results });
  let autoCopied = false;
  try { await navigator.clipboard.writeText(out); autoCopied = true; } catch {}
  pill.style.borderColor = '#10b981';
  pill.innerHTML = '<div style="font-weight:700;color:#34d399;margin-bottom:4px;">✓ ' + ${JSON.stringify(activeVendorName)} + ': Extracted ' + results.length + ' Items</div>'
    + '<div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">' + (autoCopied ? 'Copied to clipboard! Return to Admin and click Paste & Sync.' : 'Click Copy below, then return to Admin and click Paste & Sync.') + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
    + '<button id="team-copy-btn" style="background:#059669;color:#fff;border:none;padding:7px 12px;border-radius:8px;font-weight:700;cursor:pointer;">Copy ' + results.length + ' Live Items</button>'
    + '<button id="team-dl-btn" style="background:#334155;color:#fff;border:none;padding:7px 10px;border-radius:8px;font-weight:600;cursor:pointer;">Download JSON</button>'
    + '<button id="team-close-btn" style="background:transparent;color:#94a3b8;border:none;padding:7px 6px;cursor:pointer;">✕</button>'
    + '</div>';
  document.getElementById('team-copy-btn')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(out);
    const btn = document.getElementById('team-copy-btn');
    if (btn) btn.textContent = '✓ Copied! Go to Admin';
  });
  document.getElementById('team-dl-btn')?.addEventListener('click', () => {
    const blob = new Blob([out], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vendor_live_' + Date.now() + '.json';
    a.click();
  });
  document.getElementById('team-close-btn')?.addEventListener('click', () => pill.remove());
})();`
        : `(async () => {
  if (!location.hostname.includes('megajaipur.com')) { alert('Please open https://megajaipur.com first, then run this script in DevTools Console.'); return; }
  const pids = ${JSON.stringify(pids)};
  const categories = ${JSON.stringify(categoryPaths)};
  const isFullDiscovery = categories.length > 0;
  const byKey = new Map();
  let failedRequests = 0;
  let vendorLoggedIn = !/You are not logged in/i.test(document.body?.innerText || '');
  const old = document.getElementById('team-live-sync-pill'); if (old) old.remove();
  const pill = document.createElement('div');
  pill.id = 'team-live-sync-pill';
  pill.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;background:#0f172a;color:#fff;padding:14px 18px;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,0.35);font-family:system-ui,sans-serif;font-size:13px;max-width:360px;border:1px solid #334155;';
  pill.innerHTML = '<div style="font-weight:700;margin-bottom:4px;">TEAM Live Vendor Sync ' + (vendorLoggedIn ? '· Dealer Logged In ✓' : '· Public Mode') + '</div><div id="team-sync-msg">Starting...</div>';
  document.body.appendChild(pill);
  const msgEl = document.getElementById('team-sync-msg');
  function extractCards(doc, sourceUrl) {
    const cards = Array.from(doc.querySelectorAll('.pcard, .product-thumb'));
    const out = [];
    for (const c of cards) {
      const pidNodeTxt = c.querySelector('.pcard-pid, .pcard-meta')?.textContent || '';
      const txt = c.textContent || '';
      const pm = (pidNodeTxt || txt).match(/PID:\\s*([A-Za-z0-9]+?)(?=\\s*Item|\\s|<|$)/i);
      const cardPid = pm ? pm[1].toUpperCase() : '';
      const title = c.querySelector('.pcard-title a, a.pcard-img')?.getAttribute('aria-label') || c.querySelector('.pcard-title, h3, h2, a.pcard-name')?.textContent?.trim() || '';
      const pTxt = c.querySelector('.pcard-price, .pcard-price-row, .price')?.textContent?.trim() || txt;
      const pmPrice = pTxt.match(/₹\\s*([\\d,]+)/);
      const price = pmPrice ? parseFloat(pmPrice[1].replace(/,/g, '')) : 0;
      const stockTxt = (c.querySelector('.pcard-stock-inline')?.textContent || txt).toLowerCase();
      const inStock = !(stockTxt.includes('out of stock') || stockTxt.includes('sold out'));
      const href = c.querySelector('a.pcard-img, .pcard-title a, a.pcard-name, .name a, a[href]')?.getAttribute('href') || '';
      const productUrl = href && !href.startsWith('#') ? new URL(href, location.origin).toString() : undefined;
      const imgUrl = c.querySelector('img')?.getAttribute('src') || '';
      if (title && (price > 0 || !inStock)) {
        out.push({ pid: cardPid || undefined, vendor_product_id: cardPid || undefined, title, unit_price: price, in_stock: inStock, product_url: productUrl, image_url: imgUrl, sourceUrl });
      }
    }
    return out;
  }
  if (isFullDiscovery) {
    for (let ci = 0; ci < categories.length; ci++) {
      const catPath = categories[ci];
      for (let pg = 1; pg <= 5; pg++) {
        try {
          const u = catPath + (catPath.includes('?') ? '&' : '?') + (pg > 1 ? 'page=' + pg + '&' : '') + '_cb=' + Date.now();
          const r = await fetch(u, { credentials: 'same-origin' });
          if (!r.ok) { failedRequests++; break; }
          const html = await r.text();
          if (pg === 1 && ci === 0) vendorLoggedIn = !/You are not logged in/i.test(html);
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const items = extractCards(doc, location.origin + catPath);
          if (items.length === 0) break;
          let added = 0;
          for (const it of items) {
            const k = it.pid ? ('PID:' + it.pid) : ('T:' + it.title.toLowerCase());
            if (!byKey.has(k)) { byKey.set(k, it); added++; }
          }
          if (msgEl) msgEl.textContent = 'Scanning category ' + (ci + 1) + '/' + categories.length + ' (P' + pg + ') · ' + byKey.size + ' found...';
          if (added === 0) break;
        } catch (e) { failedRequests++; console.warn('Cat scan failed', catPath, pg, e); break; }
        await new Promise(res => setTimeout(res, 50));
      }
    }
  }
  const remainingPids = pids.filter(pid => !byKey.has('PID:' + pid));
  let cursor = 0, completed = 0;
  async function worker() {
    while (cursor < remainingPids.length) {
      const pid = remainingPids[cursor++];
      try {
        const r = await fetch('/search?q=' + encodeURIComponent(pid) + '&_cb=' + Date.now(), { credentials: 'same-origin' });
        if (!r.ok) { failedRequests++; completed++; continue; }
        const html = await r.text();
        if (completed === 0 && !isFullDiscovery) vendorLoggedIn = !/You are not logged in/i.test(html);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const items = extractCards(doc, location.origin + '/search?q=' + encodeURIComponent(pid));
        let foundPid = false;
        for (const it of items) {
          if (it.pid === pid) { byKey.set('PID:' + pid, it); foundPid = true; break; }
        }
        if (!foundPid) {
          const bodyTxt = doc.body?.innerText || '';
          const hasPid = new RegExp('PID:\\\\s*' + pid + '\\\\b', 'i').test(bodyTxt);
          const singlePriceMatch = (doc.querySelector('.price, .product-price, h2.price, .pcard-price')?.textContent || '').match(/₹\\s*([\\d,]+)/);
          const singleTitle = doc.querySelector('h1, .product-title, .pcard-title')?.textContent?.trim() || '';
          const singlePrice = singlePriceMatch ? parseFloat(singlePriceMatch[1].replace(/,/g, '')) : 0;
          if (hasPid && singleTitle && singlePrice > 0) {
            const inStockSingle = !/out of stock|sold out/i.test(bodyTxt);
            byKey.set('PID:' + pid, { pid, vendor_product_id: pid, title: singleTitle, unit_price: singlePrice, in_stock: inStockSingle, product_url: r.url || undefined, sourceUrl: location.origin + '/search?q=' + encodeURIComponent(pid) });
          }
        }
      } catch (e) { failedRequests++; console.warn('Failed PID', pid, e); }
      completed++;
      if (msgEl && (completed % 5 === 0 || completed === remainingPids.length)) {
        msgEl.textContent = 'Checking remaining PIDs ' + completed + '/' + remainingPids.length + ' · Total: ' + byKey.size;
      }
      await new Promise(res => setTimeout(res, 40));
    }
  }
  if (remainingPids.length > 0) await Promise.all([worker(), worker(), worker(), worker()]);
  const results = Array.from(byKey.values());
  const out = JSON.stringify({ meta: { vendor_id: ${JSON.stringify(activeVendorId)}, vendor_name: ${JSON.stringify(activeVendorName)}, vendor_logged_in: vendorLoggedIn, mode: isFullDiscovery ? 'full_discovery' : 'fast_pids', extracted_count: results.length, failed_requests: failedRequests, scanned_at: new Date().toISOString() }, products: results });
  let autoCopied = false;
  try { await navigator.clipboard.writeText(out); autoCopied = true; } catch {}
  pill.style.borderColor = '#10b981';
  pill.innerHTML = '<div style="font-weight:700;color:#34d399;margin-bottom:4px;">✓ Extracted ' + results.length + ' Live Items (' + (vendorLoggedIn ? 'Dealer Logged In ✓' : 'Public Prices') + ')</div>'
    + '<div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">' + (autoCopied ? 'Copied to clipboard! Return to Admin and click 2. Paste from Clipboard & Sync.' : 'Click Copy below, then return to Admin and click 2. Paste from Clipboard & Sync.') + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
    + '<button id="team-copy-btn" style="background:#059669;color:#fff;border:none;padding:7px 12px;border-radius:8px;font-weight:700;cursor:pointer;">Copy ' + results.length + ' Live Items</button>'
    + '<button id="team-dl-btn" style="background:#334155;color:#fff;border:none;padding:7px 10px;border-radius:8px;font-weight:600;cursor:pointer;">Download JSON</button>'
    + '<button id="team-close-btn" style="background:transparent;color:#94a3b8;border:none;padding:7px 6px;cursor:pointer;">✕</button>'
    + '</div>';
  document.getElementById('team-copy-btn')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(out);
    const btn = document.getElementById('team-copy-btn');
    if (btn) btn.textContent = '✓ Copied! Go to Admin';
  });
  document.getElementById('team-dl-btn')?.addEventListener('click', () => {
    const blob = new Blob([out], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'megacompu_live_' + Date.now() + '.json';
    a.click();
  });
  document.getElementById('team-close-btn')?.addEventListener('click', () => pill.remove());
  console.log('[TEAM Live Sync] Done:', results.length, 'items ready. Logged in:', vendorLoggedIn);
})();`;

      await navigator.clipboard.writeText(extractorScript);
      toast.success(
        `Copied ${extractorPreset === "generic_auto" ? "Universal Vendor" : "MegaJaipur"} extractor for ${activeVendorName}! Paste in Console (F12) on ${targetDomain || "your vendor tab"}.`,
        { id: toastId, duration: 8000 }
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to prepare extractor script", { id: toastId });
    } finally {
      setIsCopyingExtractor(false);
    }
  };

  const handleApplyLiveBrowserJson = async (overrideText?: string) => {
    const raw = (overrideText ?? liveBrowserJsonText).trim();
    if (!raw) {
      toast.error("Paste the JSON array extracted from megajaipur.com first.");
      return;
    }
    let parsed: any[];
    let meta: any = null;
    try {
      const json = JSON.parse(raw);
      meta = !Array.isArray(json) ? json?.meta : null;
      parsed = Array.isArray(json) ? json : (Array.isArray(json?.products) ? json.products : []);
    } catch {
      toast.error("Invalid JSON format. Make sure you pasted the complete output from the extractor.");
      return;
    }
    if (parsed.length === 0) {
      toast.error("No products found in pasted JSON.");
      return;
    }

    const expectsDealerLogin =
      syncSettings?.price_source_mode === "dealer_b2b" ||
      syncSettings?.source_price_role === "purchase_cost";
    if (expectsDealerLogin && meta?.vendor_logged_in === false) {
      const proceed = window.confirm(
        "⚠️ Dealer Session Not Logged In!\n\nYour Admin Source Price Interpretation is set to Dealer (B2B) / Our Cost, but megajaipur.com was NOT logged in when this JSON was extracted.\n\nSyncing public retail prices as Dealer Cost will miscalculate your margins. Please log in to your Dealer account on megajaipur.com first.\n\nClick Cancel to abort, or OK to force-sync anyway."
      );
      if (!proceed) return;
    }

    const effectiveVendorId = meta?.vendor_id || companionVendorId || undefined;
    const activeVendor = vendors.find((v) => v.id === effectiveVendorId);
    const effectiveVendorName = meta?.vendor_name || activeVendor?.name || undefined;
    const crawlHadFailures = Number(meta?.failed_requests || 0) > 0;
    const effectiveFullCrawl = !crawlHadFailures && (meta?.mode === "full_discovery" ? true : isFullLiveSync);
    setIsApplyingLiveBrowserJson(true);
    const toastId = toast.loading(`Applying ${parsed.length} live items${effectiveVendorName ? ` from ${effectiveVendorName}` : ""}...`);
    try {
      const res = await fetch("/api/cron/vendor-cctv-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer manual-admin-trigger",
          "x-manual-admin-trigger": "1",
          "x-force-run": "1",
        },
        body: JSON.stringify({
          products: parsed,
          feed_source: "live_browser",
          is_full_crawl: effectiveFullCrawl,
          crawl_had_failures: crawlHadFailures,
          vendor_id: effectiveVendorId,
          vendor_name: effectiveVendorName,
          source_gst_mode: activeVendor?.source_gst_mode || syncSettings?.source_gst_mode || "gst_paid",
          source_price_role: activeVendor?.source_price_role || syncSettings?.source_price_role || "customer_selling",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `Synced ${parsed.length} live items!`, { id: toastId, duration: 8000 });
        setLiveBrowserJsonText("");
        fetchSyncSettings({ preserveDraft: hasUnsavedRef.current });
        fetchData();
      } else {
        toast.error(data.error || "Live JSON sync failed", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Live JSON sync failed", { id: toastId });
    } finally {
      setIsApplyingLiveBrowserJson(false);
    }
  };

  const handleDismissRecommendation = async (product: StagedProduct) => {
    if (!window.confirm(`Permanently dismiss "${product.raw_title}"?\n\nThis will remove it from recommendations and prevent it from ever showing again in future Live Sync or HTML imports.`)) return;
    try {
      const res = await fetch("/api/admin/vendor/dismiss-recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stagedId: product.id,
          vendorProductId: product.vendor_product_id,
          title: product.raw_title
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Product dismissed permanently.");
        setStagedProducts(stagedProducts.filter(p => p.id !== product.id));
      } else {
        toast.error(data.error || "Failed to dismiss product");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to dismiss product");
    }
  };

  const handleRestorePid = async (pid: string) => {
    try {
      const res = await fetch("/api/admin/vendor/dismiss-recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorProductId: pid,
          action: "restore"
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `Unblocked PID: ${pid}`);
        if (syncSettings) {
          setSyncSettings({
            ...syncSettings,
            dismissed_vendor_pids: (syncSettings.dismissed_vendor_pids || []).filter(p => p !== pid)
          });
        }
      } else {
        toast.error(data.error || "Failed to restore product");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to restore product");
    }
  };

  const fetchVendors = async () => {
    try {
      const res = await fetch("/api/admin/vendor/vendors");
      const json = await res.json();
      if (json.success) {
        const list: Vendor[] = json.data?.vendors || [];
        setVendors(list);
        setSelectedVendorId((prev: string) => {
          if (prev) return prev;
          const def = list.find((v: Vendor) => (v as any).is_default || v.name?.toLowerCase().includes("mega"));
          const chosen = def ? def.id : (list[0]?.id || "");
          return chosen || "";
        });
        setCompanionVendorId((prev: string) => {
          if (prev) return prev;
          const def = list.find((v: Vendor) => (v as any).is_default || v.name?.toLowerCase().includes("mega"));
          return (def ? def.id : list[0]?.id) || "";
        });
      }
    } catch (error) {
      console.error("Failed to fetch vendors", error);
    }
  };

  const categoryOptions: { value: VendorCategory; label: string }[] = [
    { value: "cctv_camera", label: t("adm_cat_opt_cam") },
    { value: "recorder", label: t("adm_cat_opt_rec") },
    { value: "storage", label: t("adm_cat_opt_stor") },
    { value: "connector", label: t("adm_cat_opt_conn") },
    { value: "cable", label: t("adm_cat_opt_cab") },
    { value: "hdmi_cable", label: t("adm_cat_opt_hdmi") },
    { value: "power_device", label: t("adm_cat_opt_pwr") },
    { value: "display", label: t("adm_cat_opt_disp") },
    { value: "camera_mount", label: t("adm_cat_opt_mnt") },
    { value: "rack", label: t("adm_cat_opt_rack") },
    { value: "network", label: t("adm_cat_opt_net") },
    { value: "accessories", label: t("adm_cat_opt_acc") },
    { value: "others", label: t("adm_cat_opt_oth") },
  ];

  const handleAddVendor = async () => {
    if (!newVendorName || !newVendorPrefix) {
      toast.error(t("adm_vi_err_req"));
      return;
    }
    try {
      const res = await fetch("/api/admin/vendor/vendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newVendorName,
          prefix: newVendorPrefix,
          website_domain: newVendorDomain || undefined,
          extractor_preset: newVendorExtractor,
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(t("adm_vi_ok_add"));
        setNewVendorName("");
        setNewVendorPrefix("");
        setNewVendorDomain("");
        setNewVendorExtractor("generic_auto");
        setIsVendorModalOpen(false);
        fetchVendors();
      } else {
        toast.error(data.error?.message || t("adm_vi_err_add"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_gen"));
    }
  };

  const handleDeleteVendor = async (id: string) => {
    if (!confirm(t("adm_vi_cfm_del"))) return;
    try {
      const res = await fetch(`/api/admin/vendor/vendors/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        toast.success(t("adm_vi_ok_del"));
        fetchVendors();
        if (selectedVendorId === id) setSelectedVendorId("");
      } else {
        toast.error(data.error?.message || t("adm_vi_err_del"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_gen"));
    }
  };

  const handleUpdateVendor = async (id: string) => {
    setIsUpdatingVendor(true);
    try {
      const res = await fetch("/api/admin/vendor/vendors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          website_domain: editVendorDomain.trim(),
          extractor_preset: editVendorPreset,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Vendor website settings updated");
        setEditingVendorId(null);
        fetchVendors();
      } else {
        toast.error(data.error?.message || "Failed to update vendor");
      }
    } catch {
      toast.error("Failed to update vendor");
    } finally {
      setIsUpdatingVendor(false);
    }
  };

  const handleUpload = async (htmlFiles: File[], allFiles: File[] = []) => {
    if (!htmlFiles.length) {
      toast.error(t("adm_vi_err_nohtml"));
      return;
    }
    
    let targetVendorId: string = selectedVendorId || "";
    if (!targetVendorId) {
      const isMega = htmlFiles.some(f => f.name.toLowerCase().includes("mega") || f.name.toLowerCase().includes("compu")) ||
                     allFiles.some(f => f.name.toLowerCase().includes("mega"));
      const mega = vendors.find(v => v.name?.toLowerCase().includes("mega") || (v as any).prefix === "MCW");
      if (isMega && mega && mega.id) {
        targetVendorId = mega.id;
        setSelectedVendorId(mega.id);
        toast.info("Auto-detected Vendor: " + mega.name);
      }
    }

    if (!targetVendorId) {
      toast.error(t("adm_vi_err_selv", "Please select a vendor first."));
      return;
    }
    const vendor = vendors.find(v => v.id === targetVendorId);
    if (!vendor) return;
    
    let filesToProcess = htmlFiles;
    
    if (!filesToProcess.length) {
        toast.error(t("adm_vi_err_nohtml2"));
        return;
    }

    stopSyncRef.current = false;
    setProgress({ status: 'parsing', current: 0, total: 0, staged: 0, updated: 0 });
    
    try {
      const extractedProducts: any[] = [];
      let totalToParse = 0;
      const htmlDocs: { doc: Document }[] = [];

      for (const file of filesToProcess) {
        const text = await file.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');
        htmlDocs.push({ doc });
        totalToParse += doc.querySelectorAll('.pcard, .product-thumb').length;
      }

      setProgress({ status: 'parsing', current: 0, total: totalToParse, staged: 0, updated: 0 });

      let currentCount = 0;
      for (const { doc } of htmlDocs) {
        const cards = Array.from(doc.querySelectorAll('.pcard, .product-thumb'));
        
        for (let i = 0; i < cards.length; i++) {
          const el = cards[i];
          const textContent = el.textContent || "";
          
          // Title extraction: supports modern Mega .pcard (aria-label/title) and legacy .product-thumb (.name a)
          const title = el.querySelector('a.pcard-img')?.getAttribute('aria-label')
            || el.querySelector('a.pcard-img')?.getAttribute('title')
            || el.querySelector('.pcard-title, h3, h2, a.pcard-name')?.textContent?.trim()
            || el.querySelector('.name a')?.textContent?.trim();
          if (!title) continue;

          // Vendor Product ID: supports modern PID: P8762, glued PID: P101Item CD:, and legacy product_id=
          let vendorProductId = "";
          const pidMatch = textContent.match(/PID:\s*([A-Za-z0-9]+?)(?=\s*Item|\s|<|$)/i);
          if (pidMatch) {
            vendorProductId = pidMatch[1].toUpperCase();
          } else {
            const linkEl = el.querySelector('a[href*="product_id="], .name a');
            if (linkEl) {
              const href = linkEl.getAttribute('href') || "";
              const match = href.match(/product_id=(\d+)/);
              if (match) vendorProductId = match[1];
            }
          }

          // Direct Product Page URL (preserved for Check Live Price ↗ links)
          let productUrl = "";
          const prodLinkEl = el.querySelector('a.pcard-img, a.pcard-name, .name a, a[href]');
          const rawHref = prodLinkEl?.getAttribute('href') || "";
          if (rawHref && !rawHref.startsWith('#') && !rawHref.startsWith('javascript:')) {
            if (rawHref.startsWith('http://') || rawHref.startsWith('https://')) {
              productUrl = rawHref;
            } else if (rawHref.startsWith('/')) {
              productUrl = `https://megajaipur.com${rawHref}`;
            }
          }

          // Price extraction: supports .pcard-price, .pcard-price-row, .price, or regex in text
          let priceText = el.querySelector('.pcard-price, .pcard-price-row, .price')?.textContent?.trim() || textContent;
          let priceMatches = priceText.match(/₹\s*([\d,]+)/);
          let baseCost = 0;
          if (priceMatches && priceMatches[1]) {
              baseCost = parseFloat(priceMatches[1].replace(/,/g, ''));
          }

          let imgUrl = "";
          const imgEl = el.querySelector('.product-img img') || el.querySelector('.image img') || el.querySelector('img');
          if (imgEl) {
              const src = imgEl.getAttribute('src') || "";
              let localFilename = "";
              if (src && !src.startsWith('http') && !src.startsWith('data:')) {
                  localFilename = src.split('/').pop() || "";
              }
              
              const matchedFile = allFiles.find(f => f.name === localFilename || (f.webkitRelativePath && src && f.webkitRelativePath.endsWith(src.replace('./', ''))));
              
              if (matchedFile) {
                  try {
                      const buffer = await matchedFile.arrayBuffer();
                      let binary = '';
                      const bytes = new Uint8Array(buffer);
                      for (let i = 0; i < bytes.byteLength; i++) {
                          binary += String.fromCharCode(bytes[i]);
                      }
                      imgUrl = `data:${matchedFile.type};base64,${btoa(binary)}`;
                  } catch (e) {
                      console.error("Failed to read local image", e);
                  }
              }

              if (!imgUrl) {
                  const possibleUrls: string[] = [];
                  const srcset = imgEl.getAttribute('srcset') || imgEl.getAttribute('data-srcset') || "";
                  srcset.split(',').forEach((part: string) => {
                     const url = part.trim().split(' ')[0];
                     if (url) possibleUrls.push(url);
                  });
                  possibleUrls.push(imgEl.getAttribute('data-src') || "");
                  possibleUrls.push(src);
                  
                  const validUrl = possibleUrls.find(u => u && u.startsWith('http'));
                  if (validUrl) {
                      imgUrl = validUrl;
                  } else {
                      const fallback = possibleUrls.find(u => u && !u.startsWith('data:image/gif'));
                      if (fallback) imgUrl = fallback;
                  }
              }
          }

          const textContentLower = textContent.toLowerCase();
          const inStock = !(textContentLower.includes("out of stock") || textContentLower.includes("sold out"));

          // Filter out zero-price & project models automatically
          const titleLower = title.toLowerCase();
          const isProjectModel = titleLower.includes("project");
          const isZeroPrice = baseCost <= 0;
          if (filterProjectModels && (isProjectModel || isZeroPrice)) {
            continue;
          }

          const cctvClassification = classifyCCTVProduct(title, "", overrideCategory || undefined);
          const finalCategory = (overrideCategory || (cctvClassification.is_cctv_eligible ? cctvClassification.category : guessCategory(title))) as VendorCategory;
          extractedProducts.push({
            title,
            baseCost,
            imgUrl,
            ...(productUrl ? { productUrl } : {}),
            category: finalCategory,
            inStock,
            vendorProductId,
            isCctvEligible: cctvClassification.is_cctv_eligible,
          });
          currentCount++;

          if (currentCount % 25 === 0) {
              setProgress({ status: 'parsing', current: currentCount, total: totalToParse, staged: 0, updated: 0 });
              await new Promise(r => setTimeout(r, 15)); 
          }
        }
      }

      setProgress({ status: 'parsing', current: totalToParse, total: totalToParse, staged: 0, updated: 0 });
      await new Promise(r => setTimeout(r, 100)); 

      setProgress({ status: 'syncing', current: 0, total: extractedProducts.length, staged: 0, updated: 0 });

      let stagedCount = 0;
      let updatedCount = 0;
      let totalParsed = extractedProducts.length;
      let syncFailed = false;
      let errorMessage = "";

      const CHUNK_SIZE = 1; // Extremely safe chunk size; 100% guarantees no timeouts or rate limits
      for (let i = 0; i < extractedProducts.length; i += CHUNK_SIZE) {
         if (stopSyncRef.current) {
             toast.info(t("adm_vi_sync_canc"));
             break;
         }
         
         const chunk = extractedProducts.slice(i, i + CHUNK_SIZE);
         const res = await fetch("/api/admin/vendor/sync-json", {
           method: "POST",
           headers: { "Content-Type": "application/json" },
           body: JSON.stringify({ 
              products: chunk, 
              overrideCategory: overrideCategory || undefined,
              vendorId: vendor.id,
              vendorName: vendor.name,
              vendorPrefix: vendor.prefix,
              syncMode,
              matchBy,
              priceSourceMode,
              filterProjectModels
           })
         });
         
         const data = await res.json();
         if (data.success) {
           stagedCount += data.data?.stagedCount || 0;
           updatedCount += data.data?.updatedCount || 0;
         } else {
           syncFailed = true;
           errorMessage = data.error?.message || data.message || t("adm_vi_err_chunk");
           break;
         }
         
         setProgress({ status: 'syncing', current: Math.min(i + CHUNK_SIZE, extractedProducts.length), total: extractedProducts.length, staged: stagedCount, updated: updatedCount });
      }
      
      if (!syncFailed) {
        toast.success(t("adm_vi_ok_sync", { total: String(totalParsed), staged: String(stagedCount), updated: String(updatedCount) }));
        fetchData(); // Refresh staging area data
        setActiveTab("staging");
      } else {
        toast.error(errorMessage);
      }
    } catch (err) {
      toast.error(t("adm_vi_err_up"));
      console.error(err);
    } finally {
      setProgress({ status: 'idle', current: 0, total: 0, staged: 0, updated: 0 });
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [catRes, stagRes] = await Promise.all([
        fetch("/api/admin/vendor/categories", { cache: "no-store" }),
        fetch("/api/admin/vendor/staged-products", { cache: "no-store" }),
      ]);
      const catData = await catRes.json();
      const stagData = await stagRes.json();
      if (catData.success) setCategories(catData.categories || []);
      if (stagData.success) setStagedProducts(stagData.products || []);
    } catch (err) {
      toast.error(t("adm_vi_err_load"));
    } finally {
      setIsLoading(false);
    }
  };


  const handleApproveAllSafe = async () => {
    const safeItems = stagedProducts.filter(p => !p.has_significant_price_drift);
    if (safeItems.length === 0) {
      toast.info("No zero-drift items pending approval.");
      return;
    }
    if (!confirm(`Approve all ${safeItems.length} verified zero-drift items into the live catalog?`)) return;

    setIsLoading(true);
    try {
      for (const item of safeItems) {
        await fetch("/api/admin/vendor/staged-products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, action: "approve", updatedProduct: item, forceApprove: true })
        });
      }
      toast.success(`Successfully approved ${safeItems.length} safe products to live catalog!`);
      await fetchData();
    } catch (e) {
      toast.error("Failed to approve safe products");
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async (product: StagedProduct, forceApprove = false) => {
    try {
      const res = await fetch("/api/admin/vendor/staged-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, action: "approve", updatedProduct: product, forceApprove })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(t("adm_vi_ok_app"));
        setStagedProducts(stagedProducts.filter(p => p.id !== product.id));
      } else if (data.isDuplicateWarning) {
        if (window.confirm(t("adm_vi_cfm_dup", { err: String(data.error || "") }))) {
            handleApprove(product, true);
        }
      } else {
        toast.error(data.error || t("adm_vi_err_app"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_app"));
    }
  };

  const handleReject = async (id: string) => {
    try {
      const res = await fetch("/api/admin/vendor/staged-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "reject" })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(t("adm_vi_ok_rej"));
        setStagedProducts(stagedProducts.filter(p => p.id !== id));
      } else {
        toast.error(data.error || t("adm_vi_err_rej"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_rej"));
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm(t("adm_vi_cfm_clr"))) return;
    try {
      const res = await fetch("/api/admin/vendor/staged-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_all" })
      });
      if (res.ok) {
        toast.success(t("adm_vi_ok_clr"));
        setStagedProducts([]);
        setSelectedIds(new Set());
      } else {
        toast.error(t("adm_vi_err_clr"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_gen"));
    }
  };

  const handleToggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const handleSelectAll = () => {
    const visibleIds = paginatedProducts.map(p => p.id!);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.has(id));

    if (allVisibleSelected) {
      const newSet = new Set(selectedIds);
      visibleIds.forEach(id => newSet.delete(id));
      setSelectedIds(newSet);
    } else {
      const newSet = new Set(selectedIds);
      visibleIds.forEach(id => newSet.add(id));
      setSelectedIds(newSet);
    }
  };

  const handleBulkReject = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(t("adm_vi_cfm_brej", { count: String(selectedIds.size) }))) return;
    try {
      const res = await fetch("/api/admin/vendor/staged-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds), action: "bulk_reject" })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(t("adm_vi_ok_brej", { count: String(selectedIds.size) }));
        setStagedProducts(stagedProducts.filter(p => !selectedIds.has(p.id!)));
        setSelectedIds(new Set());
      } else {
        toast.error(data.error || t("adm_vi_err_brej"));
      }
    } catch (err) {
      toast.error(t("adm_vi_err_brej"));
    }
  };

  const handleRescan = async (type: "internal_match" | "deep_ai") => {
    const selectedProducts = stagedProducts.filter(p => selectedIds.has(p.id!));
    if (selectedProducts.length === 0) return;
    
    const isDeepAI = type === "deep_ai";
    if (isDeepAI && !window.confirm(t("adm_vi_cfm_deep", { count: String(selectedProducts.length) }))) return;
    
    setIsRescanning(true);
    toast.info(t("adm_vi_run_scan", { mode: isDeepAI ? t("adm_vi_mode_deep") : t("adm_vi_mode_fast"), count: String(selectedProducts.length) }));
    
    let successCount = 0;
    let newStaged = [...stagedProducts];
    
    for (const prod of selectedProducts) {
        try {
            const res = await fetch("/api/admin/vendor/rescan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    raw_title: prod.raw_title,
                    image_url: prod.image_url,
                    action: type
                })
            });
            const data = await res.json();
            if (data.success && data.data) {
                const updatedData = data.data;
                newStaged = newStaged.map(p => {
                    if (p.id === prod.id) {
                        return {
                            ...p,
                            category: updatedData.category && updatedData.category !== "unidentified" && updatedData.category !== "others" ? updatedData.category : p.category,
                            brand: updatedData.brand || p.brand,
                            technologies: updatedData.technologies?.length ? updatedData.technologies : p.technologies,
                            resolution_mp: updatedData.resolution_mp || p.resolution_mp,
                            channels: updatedData.channels || p.channels,
                            rack_u_height: updatedData.rack_u_height || p.rack_u_height,
                            cable_length_m: updatedData.cable_length_m || p.cable_length_m,
                            power_voltage_v: updatedData.power_voltage_v || p.power_voltage_v,
                            power_amperage_a: updatedData.power_amperage_a || p.power_amperage_a,
                            power_wattage_w: updatedData.power_wattage_w || p.power_wattage_w,
                            ai_confidence_score: updatedData.confidence_score,
                            ai_reasoning: updatedData.ai_reasoning
                        };
                    }
                    return p;
                });
                successCount++;
            }
        } catch (e) {
            console.error("Rescan failed for product", prod.id, e);
        }
    }
    
    setStagedProducts(newStaged);
    setIsRescanning(false);
    toast.success(t("adm_vi_ok_rescan", { ok: String(successCount), total: String(selectedProducts.length) }));
  };

  return (
    <div className="bg-background min-h-screen pb-24">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 py-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <FolderTree className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight whitespace-normal leading-snug">{t("adm_vi_title")}</h1>
              <p className="text-sm text-muted-foreground whitespace-normal leading-snug">{t("adm_vi_sub")}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {lastRefreshedLabel && (
              <span className="text-xs text-muted-foreground font-mono bg-muted/40 px-2.5 py-1.5 rounded-lg border border-border/70">
                Updated: {lastRefreshedLabel} IST
              </span>
            )}
            <button
              type="button"
              onClick={() => handleRefreshPanel(false)}
              disabled={isRefreshingPanel}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground shadow-sm transition-all disabled:opacity-50"
              title="Refresh Staging, Vendors, Sync Settings & History from Database"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-500 ${isRefreshingPanel ? "animate-spin" : ""}`} />
              {isRefreshingPanel ? "Refreshing..." : "Refresh Panel"}
            </button>
          </div>
        </div>

        <div className="max-w-[1600px] mx-auto px-6 flex gap-8 flex-wrap">
          <button
            onClick={() => setActiveTab("discovery")}
            className={`pb-4 text-sm font-medium border-b-2 transition-colors whitespace-normal leading-snug ${activeTab === "discovery" ? "border-indigo-500 text-indigo-500" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            Live Sync &amp; HTML Import
          </button>
          <button
            onClick={() => setActiveTab("staging")}
            className={`pb-4 text-sm font-medium border-b-2 transition-colors whitespace-normal leading-snug flex items-center gap-2 ${activeTab === "staging" ? "border-indigo-500 text-indigo-500" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            <span>{t("adm_vi_tab_stag", { count: String(stagedProducts.length) })}</span>
            {stagedProducts.some(p => p.has_significant_price_drift) && (
              <span className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold px-1.5 py-0.5 rounded-full flex items-center gap-1 border border-amber-500/30">
                <AlertTriangle className="w-2.5 h-2.5" /> Drift Alert
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 space-y-6">
        {isLoading ? (
          <div className="text-center text-muted-foreground py-10 md:py-20">{t("loading")}</div>
        ) : activeTab === "discovery" ? (
          <div className="space-y-6">
            {/* Live Browser Companion Sync (Cloudflare-Safe · 100% Real-Time) */}
            <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.03] shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                    Live Browser Companion Sync (Cloudflare-Safe · ₹0 Cost)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    When Cloudflare blocks serverless cloud crawlers, run the extractor from your already-open{" "}
                    <span className="font-mono text-foreground">megajaipur.com</span> browser tab (where you pass Cloudflare normally) to sync 100% of your catalog PIDs in real time (~8 sec).
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={companionVendorId}
                    onChange={(e) => setCompanionVendorId(e.target.value)}
                    aria-label="Select Vendor for Live Companion Sync"
                    className="bg-background border border-emerald-500/40 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  >
                    {vendors.length === 0 && <option value="">Mega Compu World (Default)</option>}
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.website_domain || (v.name?.toLowerCase().includes("mega") ? "megajaipur.com" : "Universal")})
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex rounded-xl border bg-background p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setCompanionDiscoveryMode("full_discovery")}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                        companionDiscoveryMode === "full_discovery"
                          ? "bg-emerald-600 text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      🔍 Full 15-Cat Discovery (~25s)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompanionDiscoveryMode("fast_pids")}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                        companionDiscoveryMode === "fast_pids"
                          ? "bg-emerald-600 text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      ⚡ Known PIDs Only (~8s)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBrowserExtractor}
                    disabled={isCopyingExtractor}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {isCopyingExtractor ? "Preparing..." : "1. Copy Extractor Script"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const clip = await navigator.clipboard.readText();
                        setLiveBrowserJsonText(clip);
                        const trimmed = clip.trim();
                        if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
                          await handleApplyLiveBrowserJson(clip);
                        } else {
                          toast.info("Clipboard does not look like live JSON — click 'Copy Live Items' in the megajaipur.com green widget first, or upload the downloaded .json file.");
                        }
                      } catch {
                        toast.info("Paste JSON into the box below or upload the downloaded .json file.");
                      }
                    }}
                    disabled={isApplyingLiveBrowserJson}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isApplyingLiveBrowserJson ? "Applying..." : "2. Paste from Clipboard & Sync"}
                  </button>
                  <input
                    ref={liveJsonFileRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      const txt = await file.text();
                      setLiveBrowserJsonText(txt);
                      await handleApplyLiveBrowserJson(txt);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => liveJsonFileRef.current?.click()}
                    disabled={isApplyingLiveBrowserJson}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold hover:bg-muted transition-colors disabled:opacity-50"
                    title="Upload megacompu_live_*.json file downloaded by the extractor"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload .json
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                <textarea
                  value={liveBrowserJsonText}
                  onChange={(e) => setLiveBrowserJsonText(e.target.value)}
                  rows={2}
                  placeholder='Paste JSON extracted from megajaipur.com Console (F12 -> Console -> Paste Step 1 script -> Wait for Alert) or use "2. Paste from Clipboard & Sync"...'
                  className="lg:col-span-9 w-full bg-background border rounded-xl p-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <div className="lg:col-span-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyLiveBrowserJson()}
                    disabled={isApplyingLiveBrowserJson || !liveBrowserJsonText.trim()}
                    className="w-full px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-40"
                  >
                    {isApplyingLiveBrowserJson ? "Syncing..." : "Sync Pasted JSON"}
                  </button>
                  <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isFullLiveSync}
                      onChange={(e) => setIsFullLiveSync(e.target.checked)}
                      className="rounded border-border h-3.5 w-3.5"
                    />
                    Treat as full catalog crawl
                  </label>
                </div>
              </div>
            </div>

            {/* Sync Rules & Source Price Interpretation */}
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
                <div>
                  <h3 className="text-lg font-bold flex items-center gap-2.5 flex-wrap">
                    <span>Sync Rules &amp; Source Price Interpretation</span>
                    {hasUnsavedScheduleChanges && (
                      <span className="text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                        Unsaved changes — click Save Preferences
                      </span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Configure how incoming vendor prices (Live Browser Sync &amp; HTML Upload) map to Dealer Cost, GST, and drift thresholds.
                  </p>
                </div>
                <button
                  onClick={handleSaveSyncSettings}
                  disabled={isSavingSettings}
                  className={`flex items-center gap-2 px-5 py-2 rounded-xl text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-50 ${
                    hasUnsavedScheduleChanges
                      ? "bg-amber-600 hover:bg-amber-700 ring-2 ring-amber-400/50"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  <Check className="w-4 h-4" />
                  {isSavingSettings ? "Saving..." : hasUnsavedScheduleChanges ? "Save Preferences *" : "Save Preferences"}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Drift Threshold & Stock Guardrails (4 cols) */}
                <div className="lg:col-span-4 p-4 rounded-xl border bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold">Drift &amp; Auto-Approval</label>
                    <div className="flex items-center gap-1 text-sm font-bold text-indigo-500">
                      ±
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={syncSettings?.drift_threshold_percent ?? 5}
                        onChange={e => {
                          const v = parseInt(e.target.value, 10);
                          setSyncSettings(s => s ? { ...s, drift_threshold_percent: Number.isFinite(v) ? Math.max(1, Math.min(100, v)) : 5 } : s);
                        }}
                        className="w-16 bg-background border rounded px-2 py-0.5 text-sm font-bold text-center"
                      />
                      %
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.auto_apply_safe_updates ?? true}
                      onChange={e => setSyncSettings(s => s ? { ...s, auto_apply_safe_updates: e.target.checked } : s)}
                      className="rounded border-border text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Auto-apply safe price updates (≤ {syncSettings?.drift_threshold_percent ?? 5}%)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.missing_review_only ?? true}
                      onChange={e => setSyncSettings(s => s ? { ...s, missing_review_only: e.target.checked } : s)}
                      className="rounded border-border text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Review-Only Mode: Flag missing SKUs instead of auto-deactivating (Recommended)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.auto_deactivate_missing_zero_stock ?? true}
                      onChange={e => setSyncSettings(s => s ? { ...s, auto_deactivate_missing_zero_stock: e.target.checked } : s)}
                      className="rounded border-border text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Check vendor-missing SKUs (stock = 0)</span>
                  </label>
                  <p className="text-[11px] text-muted-foreground">
                    SKUs with stock in hand (&gt; 0) stay active. With Review-Only ON, missing 0-stock SKUs stay Active with a ⚠️ Missing Review badge instead of silently deactivating.
                  </p>
                </div>

                {/* Source Price Interpretation (8 cols) */}
                <div className="lg:col-span-8 p-4 rounded-xl border bg-muted/20 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold">Source Price Interpretation</h4>
                    <p className="text-xs text-muted-foreground">
                      Configure whether incoming vendor feed prices are Public Retail vs Dealer B2B, Pre-GST vs 18% GST-Paid, and Customer Price vs Our Cost.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Source Audience */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pricing Source Mode</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, price_source_mode: "retail_public" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.price_source_mode || "retail_public") === "retail_public"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Retail (Public)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, price_source_mode: "dealer_b2b" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.price_source_mode === "dealer_b2b"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Dealer (B2B)
                      </button>
                    </div>
                  </div>

                  {/* Source Tax Basis */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Source GST Basis</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, source_gst_mode: "pre_gst" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.source_gst_mode || "gst_paid") === "pre_gst"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Pre-GST (Ex-GST)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, source_gst_mode: "gst_paid" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.source_gst_mode === "gst_paid"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        GST-Paid (18% Inc.)
                      </button>
                    </div>
                  </div>

                  {/* Source Price Role */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Source Price Meaning</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, source_price_role: "customer_selling" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.source_price_role || "customer_selling") === "customer_selling"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Customer Price
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings(s => s ? { ...s, source_price_role: "purchase_cost" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.source_price_role === "purchase_cost"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Our Cost
                      </button>
                    </div>
                  </div>
                </div>

                {(() => {
                  const preview = resolveVendorSyncPricing({
                    rawPrice: 2415,
                    gstRate: 18,
                    marginPercent: 15,
                    sourceGstMode: syncSettings?.source_gst_mode || "gst_paid",
                    sourcePriceRole: syncSettings?.source_price_role || "customer_selling",
                  });
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-background/80 border text-xs">
                      <span className="text-muted-foreground font-medium">
                        Live Math Preview (if vendor shows <strong>₹2,415</strong> @ 15% margin, 18% GST):
                      </span>
                      <div className="flex items-center gap-3 flex-wrap font-mono font-semibold">
                        <span className="text-muted-foreground">
                          Dealer Ex-GST: ₹{preview.base_cost.toLocaleString("en-IN")} (GST-Paid: ₹{Math.round(preview.base_cost * 1.18).toLocaleString("en-IN")})
                        </span>
                        <span className="text-foreground">Retail Ex-GST: ₹{preview.unit_price.toLocaleString("en-IN")}</span>
                        <span className="text-emerald-600 dark:text-emerald-400">Retail GST-Paid: ₹{preview.customer_gst_paid.toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  );
                })()}
                </div>
              </div>
            </div>

          <div className="border rounded-2xl p-5 md:p-6 bg-card shadow-sm">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-border/70 flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <h3 className="font-bold text-lg tracking-tight text-foreground">{t("adm_vi_up_title", "Upload Vendor Data (HTML)")}</h3>
                <span className="text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> CCTV Domain Filter Active
                </span>
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>Jaipur Wholesale Standard</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>18% GST Compliant</span>
              </div>
            </div>

            {/* Split Screen Dashboard: Controls on Left, Dropzone on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              
              {/* LEFT COLUMN: Configuration Controls (7 Cols) */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-4 bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/70">
                <div className="space-y-4">
                  
                  {/* Row 1: Select Vendor & Pricing Mode */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Vendor Selector */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1">
                          {t("adm_vi_sel_v", "Vendor")} <span className="text-destructive">*</span>
                        </label>
                        <button 
                          onClick={() => setIsVendorModalOpen(true)}
                          className="text-[11px] text-indigo-500 hover:text-indigo-600 font-semibold flex items-center gap-0.5"
                        >
                          <Settings className="w-3 h-3 shrink-0" /> {t("adm_vi_mng_v", "Manage")}
                        </button>
                      </div>
                      <select 
                        value={selectedVendorId}
                        onChange={(e) => setSelectedVendorId(e.target.value)}
                        className="w-full bg-background border border-border/80 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs font-semibold shadow-sm outline-none cursor-pointer"
                      >
                        <option value="">{t("adm_vi_sel_v_ph", "-- Select Vendor --")}</option>
                        {vendors.map(v => (
                          <option key={v.id} value={v.id}>{v.name} ({v.prefix})</option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Prefixes item SKUs automatically.
                      </p>
                    </div>

                    {/* Pricing Source Mode Toggle */}
                    <div>
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block mb-1.5">
                        Pricing Source Mode
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-background rounded-lg border border-border/80">
                        <button
                          type="button"
                          onClick={() => setPriceSourceMode("retail_prelogin")}
                          className={`py-1.5 px-2 rounded text-[11px] font-bold transition-all ${
                            priceSourceMode === "retail_prelogin"
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          🏷️ Retail (Public)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPriceSourceMode("wholesale_postlogin")}
                          className={`py-1.5 px-2 rounded text-[11px] font-bold transition-all ${
                            priceSourceMode === "wholesale_postlogin"
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          💼 Dealer (B2B)
                        </button>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {priceSourceMode === "retail_prelogin" 
                          ? "Pre-login price is customer retail; derives dealer cost backward."
                          : "Post-login price is raw dealer cost; computes retail forward with margin."}
                      </p>
                    </div>
                  </div>

                  {/* Row 2: Target Category & Sync Mode */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Target Category */}
                    <div>
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block mb-1.5">
                        {t("adm_vi_tgt_cat", "Category Filter (Optional)")}
                      </label>
                      <select 
                        value={overrideCategory}
                        onChange={(e) => setOverrideCategory(e.target.value as VendorCategory | "")}
                        className="w-full bg-background border border-border/80 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs font-semibold shadow-sm outline-none cursor-pointer"
                      >
                        <option value="">{t("adm_vi_ai_auto", "-- Let AI Decide Automatically --")}</option>
                        {categoryOptions.map(c => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Restricts AI extraction to a specific line.
                      </p>
                    </div>

                    {/* Sync Mode */}
                    <div>
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block mb-1.5">
                        {t("adm_vi_sync_mode", "Sync Mode")}
                      </label>
                      <select 
                        value={syncMode}
                        onChange={(e) => setSyncMode(e.target.value as "all" | "new_only" | "updates_only")}
                        className="w-full bg-background border border-border/80 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs font-semibold shadow-sm outline-none cursor-pointer"
                      >
                        <option value="all">{t("adm_vi_sm_all", "Add New & Update Existing")}</option>
                        <option value="new_only">{t("adm_vi_sm_new", "New Products Only")}</option>
                        <option value="updates_only">{t("adm_vi_sm_upd", "Price Updates Only")}</option>
                      </select>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Controls whether to add new SKUs, update prices, or both.
                      </p>
                    </div>
                  </div>

                  {/* Row 3: Match By & Project Model Shield */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    {/* Match By */}
                    <div>
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block mb-1.5">
                        {t("adm_vi_match_by", "Match Products By")}
                      </label>
                      <select 
                        value={matchBy}
                        onChange={(e) => setMatchBy(e.target.value as any)}
                        className="w-full bg-background border border-border/80 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs font-semibold shadow-sm outline-none cursor-pointer"
                      >
                        <option value="auto">{t("adm_vi_mb_auto", "Auto (Vendor ID -> Internal SKU)")}</option>
                        <option value="vendor_id">{t("adm_vi_mb_vid", "Vendor ID (PID: P8762)")}</option>
                        <option value="internal_sku">{t("adm_vi_mb_sku", "Internal SKU")}</option>
                        <option value="title">{t("adm_vi_mb_title", "Exact Hardware Title")}</option>
                      </select>
                    </div>

                    {/* Project Model Rejection Shield */}
                    <div>
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block mb-1.5">
                        Project & Tender Shield
                      </label>
                      <button
                        type="button"
                        onClick={() => setFilterProjectModels(!filterProjectModels)}
                        className={`w-full py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors ${
                          filterProjectModels 
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                            : "bg-background border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        <span>🛡️ Auto-Skip Project & ₹0 Items</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          filterProjectModels ? "bg-emerald-200 text-emerald-900" : "bg-muted text-muted-foreground"
                        }`}>
                          {filterProjectModels ? "ON" : "OFF"}
                        </span>
                      </button>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Protects catalog from unfulfillable tender items.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Prominent Dropzone & Upload Station (5 Cols) */}
              <div className="lg:col-span-5 flex flex-col justify-center">
                <div 
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-all h-full flex flex-col items-center justify-center min-h-[260px] ${
                    progress.status !== 'idle' 
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10" 
                      : "border-indigo-300/80 dark:border-indigo-800 hover:border-indigo-500 bg-gradient-to-b from-indigo-50/30 to-background dark:from-indigo-950/20"
                  }`}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={async (e) => {
                    e.preventDefault(); e.stopPropagation();
                    if (progress.status !== 'idle') return;

                    let allFiles: File[] = [];
                    const items = e.dataTransfer.items;
                    if (items && items.length > 0 && (items[0] as any).webkitGetAsEntry) {
                      const entries = Array.from(items)
                        .map((item: any) => item.webkitGetAsEntry())
                        .filter(Boolean);
                      const nested = await Promise.all(entries.map((ent: any) => scanFilesFromEntry(ent)));
                      allFiles = nested.flat();
                    }
                    if (allFiles.length === 0) {
                      allFiles = Array.from(e.dataTransfer.files);
                    }

                    const htmlFiles = allFiles.filter(f => f.name.toLowerCase().endsWith('.html'));
                    if (htmlFiles.length === 0) {
                      toast.error(t("adm_vi_err_drop", "Please drop HTML files or a folder containing HTML exports."));
                    } else {
                      await handleUpload(htmlFiles, allFiles);
                    }
                  }}
                >
                  <input 
                    ref={htmlInputRef}
                    type="file" 
                    id="html-upload" 
                    accept=".html"
                    multiple 
                    className="hidden" 
                    onChange={async (e) => {
                      if (e.target.files?.length) {
                        const allFiles = Array.from(e.target.files);
                        const htmlFiles = allFiles.filter(f => f.name.toLowerCase().endsWith('.html'));
                        if (htmlFiles.length === 0) {
                          toast.error(t("adm_vi_err_self"));
                          if (htmlInputRef.current) htmlInputRef.current.value = '';
                        } else {
                          await handleUpload(htmlFiles, allFiles);
                        }
                      }
                    }}
                  />
                  <input 
                    ref={folderInputRef}
                    type="file" 
                    id="folder-upload" 
                    {...{webkitdirectory: "true", directory: "true", multiple: true} as any}
                    className="hidden" 
                    onChange={async (e) => {
                      if (e.target.files?.length) {
                        const allFiles = Array.from(e.target.files);
                        const htmlFiles = allFiles.filter(f => f.name.toLowerCase().endsWith('.html'));
                        if (htmlFiles.length === 0) {
                          toast.error(t("adm_vi_err_fold"));
                          if (folderInputRef.current) folderInputRef.current.value = '';
                        } else {
                          await handleUpload(htmlFiles, allFiles);
                        }
                      }
                    }}
                  />
                  
                  {progress.status !== 'idle' ? (
                    <div className="flex flex-col items-center gap-4 w-full max-w-sm mx-auto">
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-3">
                          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
                          <div className="text-left">
                            <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                              {progress.status === 'parsing' ? "Parsing items from HTML..." : "Syncing to Database..."}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                              {progress.status === 'parsing' 
                                ? t("adm_vi_prg_parse_d", { cur: String(progress.current), tot: String(progress.total) }) 
                                : t("adm_vi_prg_sync_d", { cur: String(progress.current), tot: String(progress.total), pct: String(Math.round((progress.current / Math.max(1, progress.total)) * 100)), staged: String(progress.staged), updated: String(progress.updated) })}
                            </p>
                          </div>
                        </div>
                        <button 
                          onClick={() => { stopSyncRef.current = true; }} 
                          className="px-2.5 py-1 bg-destructive/10 text-destructive text-xs font-semibold rounded hover:bg-destructive/20 transition-colors shrink-0"
                        >
                          {t("cancel")}
                        </button>
                      </div>
                      
                      {/* Progress Bar */}
                      {progress.total > 0 && (
                        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-indigo-600 transition-all duration-100 ease-out"
                            style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2.5 text-center">
                      <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mb-1">
                        <Inbox className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-foreground">
                        Drag & Drop Vendor HTML or Folder
                      </p>
                      <p className="text-xs text-muted-foreground max-w-xs leading-relaxed mb-3">
                        Drop downloaded folder (e.g. Megacompuworld) or individual category HTML exports.
                      </p>
                      <div className="flex justify-center gap-2.5 flex-wrap">
                        <button 
                          type="button" 
                          onClick={() => folderInputRef.current?.click()} 
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                        >
                          <FolderTree className="w-3.5 h-3.5" />
                          Browse Entire Folder
                        </button>
                        <button 
                          type="button" 
                          onClick={() => htmlInputRef.current?.click()} 
                          className="px-3 py-2 bg-muted hover:bg-muted/80 text-foreground border border-border rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Browse Files
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
            {/* Past Sync Runs History Table */}
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold">Execution History & Audit Trail</h3>
                  <p className="text-sm text-muted-foreground">Review recent Live Browser Sync and HTML import runs, updated items, unchanged inventory, and new CCTV recommendations.</p>
                </div>
                <div className="flex items-center gap-2">
                  {syncRuns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const headers = ["Run Date (IST)", "Trigger", "Feed Source", "Source Mode", "GST Basis", "Status", "Evaluated", "Updated", "Exact Matches", "Recommendations", "Deactivated (0 Stock)", "Kept (In Stock)"];
                        const rows = syncRuns.map(r => [
                          `"${new Date(r.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}"`,
                          r.trigger_type || "cron",
                          r.feed_source || "static_snapshot",
                          r.price_source_mode || syncSettings?.price_source_mode || "retail_public",
                          r.source_gst_mode || syncSettings?.source_gst_mode || "gst_paid",
                          r.status,
                          r.summary?.total_evaluated ?? 0,
                          r.updated_items?.length ?? 0,
                          r.summary?.exact_matches ?? 0,
                          r.summary?.new_recommendations ?? (r.recommended_items?.length ?? 0),
                          r.summary?.deactivated_zero_stock ?? 0,
                          r.summary?.kept_active_in_stock ?? 0,
                        ].join(","));
                        const csv = [headers.join(","), ...rows].join("\n");
                        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `vendor-sync-history-${new Date().toISOString().slice(0, 10)}.csv`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-1.5 border rounded-lg hover:bg-muted text-xs font-semibold transition-colors"
                      title="Export visible sync history to CSV for offline archive"
                    >
                      Export CSV
                    </button>
                  )}
                  <button
                    onClick={() => fetchSyncSettings({ preserveDraft: hasUnsavedRef.current })}
                    className="p-2 border rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    title="Refresh Run History"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {syncRuns.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground bg-muted/20 rounded-xl border border-dashed">
                  No sync runs recorded yet. Use Live Browser Companion Sync or Upload Vendor HTML above.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b bg-muted/30 text-xs font-semibold text-muted-foreground">
                        <th className="p-3">Run Date (IST)</th>
                        <th className="p-3">Trigger</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-center">Items Checked</th>
                        <th className="p-3 text-center">Price Updates</th>
                        <th className="p-3 text-center">Unchanged</th>
                        <th className="p-3 text-center">Recommendations</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {syncRuns.map(run => (
                        <tr key={run.id} className={`hover:bg-muted/10 transition-colors ${selectedRun?.id === run.id ? "bg-indigo-500/5 font-medium" : ""}`}>
                          <td className="p-3 whitespace-nowrap">
                            {new Date(run.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </td>
                          <td className="p-3 capitalize">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded text-xs font-mono bg-muted border">
                                {run.trigger_type ? run.trigger_type.replace('_', ' ') : 'cron'}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                run.feed_source === "live_browser"
                                  ? "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                                  : "bg-amber-500/15 text-amber-600 border border-amber-500/30"
                              }`}>
                                {run.feed_source === "live_browser" ? "LIVE" : "CACHED"}
                              </span>
                            </div>
                          </td>
                          <td className="p-3">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                              run.status === "success" ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/30" :
                              run.status === "warning" ? "bg-amber-500/10 text-amber-600 border border-amber-500/30" :
                              "bg-red-500/10 text-red-600 border border-red-500/30"
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                run.status === "success" ? "bg-emerald-500" :
                                run.status === "warning" ? "bg-amber-500" : "bg-red-500"
                              }`} />
                              {run.status.toUpperCase()}
                            </span>
                          </td>
                          <td className="p-3 text-center font-mono">{run.summary?.total_evaluated ?? 0}</td>
                          <td className="p-3 text-center font-mono text-indigo-500 font-bold">{run.updated_items?.length ?? 0}</td>
                          <td className="p-3 text-center font-mono text-muted-foreground">{run.summary?.exact_matches ?? 0}</td>
                          <td className="p-3 text-center font-mono text-emerald-600 font-bold">{run.summary?.new_recommendations ?? (run.recommended_items?.length ?? 0)}</td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRun(run);
                                setIsRunDetailsOpen(true);
                              }}
                              className="px-3 py-1 rounded border text-xs font-medium hover:bg-indigo-500/10 hover:text-indigo-600 hover:border-indigo-500/40 transition-colors cursor-pointer"
                            >
                              Inspect Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Dismissed / Blacklisted Products Manager */}
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold">Dismissed Recommendation Blacklist</h3>
                  <p className="text-sm text-muted-foreground">
                    Products permanently hidden from recommendation. They will never appear in staging or Live Sync recommendations.
                  </p>
                </div>
              </div>

              {(!syncSettings?.dismissed_vendor_pids || syncSettings.dismissed_vendor_pids.length === 0) ? (
                <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-xl border border-dashed text-xs">
                  No products have been blacklisted yet. When viewing Staging products, click "Dismiss & Never Show" to block any SKU permanently.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {syncSettings.dismissed_vendor_pids.map((pid) => (
                    <div key={pid} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-muted/40 text-xs font-mono">
                      <span className="font-bold text-foreground">{pid}</span>
                      <button
                        onClick={() => handleRestorePid(pid)}
                        className="text-indigo-500 hover:text-indigo-600 font-sans hover:underline ml-1"
                        title="Allow this product to be recommended again"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
             {stagedProducts.length > 0 && (
                 <div className="flex justify-between items-center gap-4 flex-wrap bg-muted/30 p-4 rounded-xl border border-dashed">
                     <div className="flex items-center gap-4 flex-wrap">
                         <button onClick={handleSelectAll} className="flex items-center gap-2 text-sm font-medium hover:text-indigo-500 transition-colors">
                            {selectedIds.size === filteredStagedProducts.length && filteredStagedProducts.length > 0 ? <CheckSquare className="w-5 h-5 text-indigo-500 shrink-0" /> : <Square className="w-5 h-5 text-muted-foreground shrink-0" />}
                            {t("adm_cat_sel_all")}
                         </button>
                         
                         {/* Filter Dropdown */}
                         <div className="flex items-center flex-wrap sm:ml-4 sm:border-l sm:pl-4 border-border/50 gap-4">
                             <input
                               type="text"
                               placeholder={t("adm_vi_search_ph")}
                               value={stagingSearchQuery}
                               onChange={(e) => setStagingSearchQuery(e.target.value)}
                               className="bg-background border rounded px-3 py-1.5 text-sm w-48 focus:outline-none focus:border-indigo-500"
                             />
                             {stagedVendorOptions.list.length > 0 && (
                               <select
                                 value={stagingVendorFilter}
                                 onChange={(e) => setStagingVendorFilter(e.target.value)}
                                 className="bg-background border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                                 aria-label="Filter by Vendor"
                               >
                                 <option value="all">All Vendors ({stagedVendorOptions.total})</option>
                                 {stagedVendorOptions.list.map(v => (
                                   <option key={v.id} value={v.id}>{v.label} ({v.count})</option>
                                 ))}
                               </select>
                             )}
                             <select
                               value={stagingCategoryFilter}
                               onChange={(e) => setStagingCategoryFilter(e.target.value as VendorCategory | "all")}
                               className="bg-background border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                             >
                                <option value="all">{t("adm_vi_all_cats", { count: String(stagedCategoryCounts.total) })}</option>
                                {categoryOptions.map(c => (
                                  <option key={c.value} value={c.value}>{c.label} ({stagedCategoryCounts.counts.get(c.value) || 0})</option>
                                ))}
                                <option value="unidentified">{t("adm_cat_opt_unid")} ({stagedCategoryCounts.counts.get("unidentified") || 0})</option>
                             </select>
                             <select
                               value={stagingBrandFilter}
                               onChange={(e) => setStagingBrandFilter(e.target.value)}
                               className="bg-background border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                               aria-label="Filter by Brand"
                             >
                               <option value="all">All Brands ({stagedBrandOptions.total})</option>
                               {stagedBrandOptions.list.map(b => (
                                 <option key={b.key} value={b.key}>{b.label} ({b.count})</option>
                               ))}
                               {stagedBrandOptions.missingCount > 0 && (
                                 <option value="__missing__">Missing Brand ({stagedBrandOptions.missingCount})</option>
                               )}
                             </select>
                             <select
                               value={stagingStockFilter}
                               onChange={(e) => setStagingStockFilter(e.target.value as "all" | "in_stock" | "out_of_stock")}
                               className="bg-background border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                               aria-label="Filter by Stock"
                             >
                               <option value="all">All Stock ({stagedStockCounts.total})</option>
                               <option value="in_stock">In Stock ({stagedStockCounts.inStock})</option>
                               <option value="out_of_stock">Out of Stock ({stagedStockCounts.outOfStock})</option>
                             </select>
                         </div>
                         <div className="flex items-center gap-1.5 flex-wrap">
                             {([
                               { key: "all", label: `All (${stagedQuickCounts.all})` },
                                { key: "link_suggestions", label: `🔗 Link Suggestions (${stagedQuickCounts.linkSuggestions})` },
                                { key: "new_discoveries", label: `🆕 New Discoveries` },
                               { key: "low_margin", label: `Margin < 20% (${stagedQuickCounts.lowMargin})` },
                               { key: "price_changed", label: `Price Drift (${stagedQuickCounts.priceChanged})` },
                               { key: "missing_brand", label: `Missing Brand (${stagedQuickCounts.missingBrand})` },
                             ] as const).map((pill) => (
                               <button
                                 key={pill.key}
                                 type="button"
                                 onClick={() => setStagingQuickFilter(pill.key)}
                                 className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                   stagingQuickFilter === pill.key
                                     ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                     : "bg-background text-muted-foreground border-border hover:text-foreground"
                                 }`}
                               >
                                 {pill.label}
                               </button>
                             ))}
                         </div>
                         {stagedProducts.some(p => !p.brand || p.brand.trim().toLowerCase() === "unknown") && (
                             <button
                               type="button"
                               onClick={handleAutoFillMissingBrands}
                               className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 text-xs font-semibold transition-colors"
                             >
                               <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                               Auto-Fill Missing Brands ({stagedProducts.filter(p => !p.brand || p.brand.trim().toLowerCase() === "unknown").length})
                             </button>
                         )}
                         {selectedIds.size > 0 && (
                             <button onClick={handleBulkReject} className="flex items-center gap-2 px-4 py-2 bg-destructive/10 text-destructive rounded-lg text-sm font-medium hover:bg-destructive/20 transition-colors">
                                 <Trash2 className="w-4 h-4 shrink-0" /> {t("adm_vi_rej_sel", { count: String(selectedIds.size) })}
                             </button>
                         )}
                         {selectedIds.size > 0 && (
                             <div className="flex gap-2 flex-wrap">
                               <button 
                                 onClick={() => handleRescan("internal_match")} 
                                 disabled={isRescanning}
                                 className="flex items-center gap-2 px-4 py-2 border border-emerald-500/30 text-emerald-500 rounded-lg text-sm font-medium hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
                               >
                                   <RefreshCw className={`w-4 h-4 shrink-0 ${isRescanning ? 'animate-spin' : ''}`} /> 
                                   {t("adm_vi_btn_fast")}
                               </button>
                               <button 
                                 onClick={() => handleRescan("deep_ai")} 
                                 disabled={isRescanning}
                                 className="flex items-center gap-2 px-4 py-2 border border-indigo-500/30 text-indigo-400 rounded-lg text-sm font-medium hover:bg-indigo-500/10 transition-colors disabled:opacity-50"
                               >
                                   <Play className="w-4 h-4 shrink-0" /> 
                                   {t("adm_vi_btn_deep_inet")}
                               </button>
                             </div>
                          )}
                     </div>
                     <button onClick={handleClearAll} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-destructive/50 text-destructive hover:bg-destructive/10 text-sm font-medium transition-colors">
                         <XCircle className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_disc")}
                     </button>
                 </div>
             )}

             {stagedProducts.length > 0 && (() => {
               const isDealerB2BMode =
                 (syncSettings?.price_source_mode || "retail_public") === "dealer_b2b" ||
                 syncSettings?.source_price_role === "purchase_cost";
               return (
                 <div
                   className={`px-4 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                     isDealerB2BMode
                       ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                       : "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                   }`}
                 >
                   {isDealerB2BMode ? (
                     <span>
                       <strong>⚠️ Dealer B2B Sync Guard:</strong> Auto-Sync treats feed prices as your <strong>Dealer Cost</strong>. Clicking <em>Live PID / Check Live ↗</em> in a logged-out browser shows MegaCompuWorld public <strong>Retail GST-Paid</strong> instead — sign in as a dealer in that tab to compare B2B rates.
                     </span>
                   ) : (
                     <span>
                       <strong>✓ Retail Web Sync Guard (18% GST Compare):</strong> Match the green <strong>Retail GST-Paid</strong> pill directly against <em>Live PID / Check Live ↗</em> (public MegaCompuWorld price). <strong>Dealer GST-Paid</strong> reflects your purchase cost + 18% GST.
                     </span>
                   )}
                 </div>
               );
             })()}
             
             <div className="grid grid-cols-1 gap-6">
             {stagedProducts.length === 0 ? (
                 <div className="text-center py-10 md:py-20 text-muted-foreground bg-muted/30 rounded-xl border border-dashed">
                    {t("adm_vi_empty_stag")}
                 </div>
               ) : paginatedProducts.length === 0 ? (
                 <div className="text-center py-10 md:py-20 text-muted-foreground bg-muted/30 rounded-xl border border-dashed">
                    {t("adm_vi_empty_filt")}
                 </div>
               ) : (
                   paginatedProducts.map(product => {
                       const isSelected = selectedIds.has(product.id!);
                       return (
                       <div key={product.id} className={`border rounded-xl p-6 flex flex-col md:flex-row gap-6 transition-colors ${isSelected ? "border-indigo-500 bg-indigo-500/5 shadow-sm" : "bg-card"}`}>
                          <div className="flex items-center justify-center">
                             <button onClick={() => handleToggleSelect(product.id!)} className="p-2 -m-2 hover:opacity-80 transition-opacity">
                                 {isSelected ? <CheckSquare className="w-6 h-6 text-indigo-500" /> : <Square className="w-6 h-6 text-muted-foreground" />}
                             </button>
                          </div>
                          <div className="w-32 h-32 bg-muted rounded-lg flex-shrink-0 flex items-center justify-center overflow-hidden relative">
                           {product.in_stock === false && (
                               <div className="absolute top-1 right-1 bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded font-bold shadow-sm z-10">
                                   {t("adm_vi_oos_badge")}
                               </div>
                           )}
                           {product.image_url ? (
                               <img src={product.image_url} alt="Product" className="w-full h-full object-cover" />
                           ) : (
                               <Inbox className="w-8 h-8 text-muted-foreground/50" />
                           )}
                        </div>
                        <div className="flex-1 space-y-4">
                           <div>
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <span className="text-xs font-semibold text-indigo-500 uppercase tracking-wider">{t("adm_vi_ai_sug")}</span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                                  Vendor: {product.vendor_name || vendors.find(v => v.id === product.vendor_id)?.name || "Mega Compu World"}
                                </span>
                                {product.model_code && (
                                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                                    Model: {product.model_code}
                                  </span>
                                )}
                              </div>
                              <input 
                                 type="text" 
                                 value={product.raw_title} 
                                 onChange={e => {
                                      const newTitle = e.target.value;
                                      setStagedProducts(stagedProducts.map(p => {
                                          if (p.id === product.id) {
                                              return {
                                                  ...p,
                                                  raw_title: newTitle,
                                                  category: (guessCategory(newTitle) as VendorCategory) || p.category,
                                                  brand: guessBrand(newTitle) || p.brand,
                                                  technologies: guessTechnologies(newTitle, specKnowledge, p.category),
                                                  resolution_mp: guessResolution(newTitle) || p.resolution_mp,
                                                  channels: guessChannels(newTitle) || p.channels,
                                                  rack_u_height: guessRackUHeight(newTitle) || p.rack_u_height,
                                                  cable_length_m: guessCableLength(newTitle) || p.cable_length_m,
                                                  power_voltage_v: guessVoltage(newTitle) || p.power_voltage_v,
                                                  power_amperage_a: guessAmperage(newTitle) || p.power_amperage_a,
                                                  power_wattage_w: guessWattage(newTitle) || p.power_wattage_w
                                              };
                                          }
                                          return p;
                                      }));
                                  }}
                                 className="font-bold text-lg w-full bg-transparent border-b border-transparent hover:border-border focus:border-indigo-500 focus:outline-none py-0.5 transition-colors"
                              />
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <p className="text-sm text-muted-foreground whitespace-nowrap">{t("adm_vi_v_sku")}</p>
                                <input
                                   type="text"
                                   value={product.vendor_product_id || ""}
                                   placeholder={t("adm_vi_v_sku_ph")}
                                   onChange={e => {
                                      const newSku = e.target.value;
                                      setStagedProducts(stagedProducts.map(p => 
                                          p.id === product.id ? { ...p, vendor_product_id: newSku } : p
                                      ));
                                   }}
                                   className="text-sm bg-transparent border-b border-transparent hover:border-border focus:border-indigo-500 focus:outline-none py-0.5 transition-colors w-full max-w-[200px]"
                                />
                              </div>
                              
                              {product.ai_confidence_score !== undefined && (
                                <div className="mt-3 bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-3">
                                  <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                                    <span className="text-xs font-bold text-indigo-400">{t("adm_vi_ai_reas")}</span>
                                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${product.ai_confidence_score >= 90 ? 'bg-emerald-500/20 text-emerald-500' : product.ai_confidence_score >= 60 ? 'bg-amber-500/20 text-amber-500' : 'bg-red-500/20 text-red-500'}`}>
                                      {t("adm_vi_conf_pct", { score: String(product.ai_confidence_score) })}
                                    </span>
                                  </div>
                                  <p className="text-xs text-indigo-300 leading-relaxed">{product.ai_reasoning}</p>
                                </div>
                              )}
                           </div>

                           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 p-4 bg-muted/30 rounded-lg border">
                              <div className="lg:col-span-2">
                                 <label className="text-xs text-muted-foreground block mb-1">{t("adm_cat_category")}</label>
                                 <select 
                                   value={product.category}
                                   onChange={(e) => setStagedProducts(stagedProducts.map(p => p.id === product.id ? {...p, category: e.target.value as any} : p))}
                                   className="w-full bg-background border rounded px-2 py-1 text-sm"
                                 >
                                    {categoryOptions.map(c => (
                                      <option key={c.value} value={c.value}>{c.label}</option>
                                    ))}
                                 </select>
                              </div>
                              <div className="lg:col-span-2">
                                 <label className="text-xs text-muted-foreground block mb-1">{t("adm_cat_brand")}</label>
                                 <BrandSelector
                                    value={product.brand || ""}
                                    brands={registeredBrands}
                                    placeholder={t("adm_cat_unknown", "Unknown / Select")}
                                    onBrandAdded={(b) =>
                                      setRegisteredBrands((prev) =>
                                        Array.from(new Set([...prev, b])).sort((a, b2) => a.localeCompare(b2))
                                      )
                                    }
                                    onChange={(newBrand) =>
                                      setStagedProducts(
                                        stagedProducts.map((p) =>
                                          p.id === product.id ? { ...p, brand: newBrand } : p
                                        )
                                      )
                                    }
                                 />
                              </div>
                              {(() => {
                                const marginPct = Number(product.margin_percentage ?? 20);
                                const dealerExGst = Number.isFinite(Number(product.base_cost)) ? Number(product.base_cost) : 0;
                                const retailExGst =
                                  Number.isFinite(Number(product.unit_price)) && Number(product.unit_price) > 0
                                    ? Number(product.unit_price)
                                    : Math.round(dealerExGst * (1 + marginPct / 100));
                                const dealerGstPaid = Math.round(dealerExGst * 1.18);
                                const retailGstPaid = Math.round(retailExGst * 1.18);
                                const isDealerSource =
                                  (syncSettings?.price_source_mode || "retail_public") === "dealer_b2b" ||
                                  syncSettings?.source_price_role === "purchase_cost";
                                const isGstPaidSync = (syncSettings?.source_gst_mode || "gst_paid") === "gst_paid";
                                const isVerifiedLiveCard = Boolean(product.ai_reasoning?.includes("Verified Live"));
                                const liveCompareAmount = isDealerSource
                                  ? isGstPaidSync
                                    ? dealerGstPaid
                                    : dealerExGst
                                  : isGstPaidSync
                                  ? retailGstPaid
                                  : retailExGst;
                                const liveCompareLabel = `${isDealerSource ? "Dealer" : "Retail"} ${isGstPaidSync ? "GST-Paid" : "Ex-GST"}`;
                                const liveUrl = buildVendorLiveCheckUrl(product);
                                const isDirect = liveUrl ? isDirectVendorProductUrl(product) : false;

                                return (
                                  <div className="sm:col-span-2 lg:col-span-4 rounded-lg border bg-background/80 p-2.5 space-y-2">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                                          isDealerSource
                                            ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                            : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                                        }`}
                                        title="Matches your active Source Price Interpretation setting"
                                      >
                                        <span>
                                          {isVerifiedLiveCard ? "Live Verified" : "Vendor Price"} ({liveCompareLabel}):
                                        </span>
                                        <span className="font-mono">₹{liveCompareAmount.toLocaleString("en-IN")}</span>
                                        {product.in_stock === false && (
                                          <span className="text-[10px] font-bold text-red-600 dark:text-red-400">· Out of Stock</span>
                                        )}
                                      </span>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {product.vendor_product_id && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const pidText = String(product.vendor_product_id || "").trim();
                                              if (!pidText) return;
                                              navigator.clipboard?.writeText(pidText);
                                              setCopiedPidKey(product.id || pidText);
                                              toast.success(`Copied PID: ${pidText}`);
                                              setTimeout(() => setCopiedPidKey((cur) => (cur === (product.id || pidText) ? null : cur)), 1600);
                                            }}
                                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border bg-background text-foreground/80 border-border hover:bg-muted transition-colors"
                                            title="Copy Vendor PID"
                                          >
                                            {copiedPidKey === (product.id || product.vendor_product_id) ? (
                                              <>
                                                <Check className="w-2.5 h-2.5 text-emerald-600" />
                                                <span className="text-emerald-600">Copied</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-2.5 h-2.5" />
                                                <span>Copy PID</span>
                                              </>
                                            )}
                                          </button>
                                        )}
                                        {liveUrl && (
                                          <a
                                            href={liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                              const fresh = buildVendorLiveCheckUrl(product, Date.now());
                                              if (fresh) e.currentTarget.href = fresh;
                                            }}
                                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors"
                                            title={
                                              isDealerSource
                                                ? "Public MegaCompuWorld price unless logged in as a dealer in browser (cache-busted)"
                                                : isDirect
                                                ? "Open direct MegaCompuWorld product page (cache-busted)"
                                                : "Search MegaCompuWorld by Vendor PID (cache-busted)"
                                            }
                                          >
                                            <span>{isDirect ? "Check Live" : "Live PID"}{isDealerSource ? " (Public)" : ""}</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                      <div>
                                        <label className="text-[10px] font-medium text-muted-foreground block mb-1">
                                          Dealer (Ex-GST)
                                        </label>
                                        <div className="flex items-center gap-1 font-medium text-sm">
                                          <span>₹</span>
                                          <input
                                            type="number"
                                            value={Number.isNaN(dealerExGst) ? "" : dealerExGst}
                                            onChange={(e) => {
                                              const nextCost = Number.isFinite(parseFloat(e.target.value)) ? parseFloat(e.target.value) : 0;
                                              setStagedProducts(
                                                stagedProducts.map((p) =>
                                                  p.id === product.id
                                                    ? {
                                                        ...p,
                                                        base_cost: nextCost,
                                                        unit_price: Math.round(nextCost * (1 + Number(p.margin_percentage ?? 20) / 100)),
                                                      }
                                                    : p
                                                )
                                              );
                                            }}
                                            className="w-full bg-background border rounded px-1.5 py-1 text-xs sm:text-sm font-mono"
                                          />
                                        </div>
                                        <div
                                          className={`mt-1 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                            isDealerSource
                                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
                                          }`}
                                          title="Dealer Purchase Price inclusive of 18% GST"
                                        >
                                          <span>GST Paid: ₹{dealerGstPaid.toLocaleString("en-IN")}</span>
                                        </div>
                                      </div>

                                      <div>
                                        <label className="text-[10px] font-medium text-muted-foreground block mb-1">
                                          Margin %
                                        </label>
                                        <div className="flex items-center gap-1 font-medium text-sm">
                                          <input
                                            type="number"
                                            step="0.5"
                                            value={Number.isNaN(marginPct) ? "" : marginPct}
                                            onChange={(e) => {
                                              const nextMargin = Number.isFinite(parseFloat(e.target.value)) ? parseFloat(e.target.value) : 0;
                                              setStagedProducts(
                                                stagedProducts.map((p) => {
                                                  if (p.id !== product.id) return p;
                                                  const cost = Number(p.base_cost || 0);
                                                  return {
                                                    ...p,
                                                    margin_percentage: nextMargin,
                                                    unit_price: cost > 0 ? Math.round(cost * (1 + nextMargin / 100)) : p.unit_price,
                                                  };
                                                })
                                              );
                                            }}
                                            className={`w-full bg-background border rounded px-1.5 py-1 text-xs sm:text-sm font-mono text-center ${
                                              marginPct < 15 ? "border-amber-500 text-amber-700 dark:text-amber-300" : ""
                                            }`}
                                          />
                                          <span className="text-xs text-muted-foreground">%</span>
                                        </div>
                                        <div className="mt-1 text-[10px] text-muted-foreground font-mono text-center">
                                          +₹{Math.max(0, retailExGst - dealerExGst).toLocaleString("en-IN")}
                                        </div>
                                      </div>

                                      <div>
                                        <label className="text-[10px] font-medium text-muted-foreground block mb-1">
                                          Retail (Ex-GST)
                                        </label>
                                        <div className="flex items-center gap-1 font-medium text-sm">
                                          <span>₹</span>
                                          <input
                                            type="number"
                                            value={Number.isNaN(retailExGst) ? "" : retailExGst}
                                            onChange={(e) => {
                                              const nextRetail = Number.isFinite(parseFloat(e.target.value)) ? parseFloat(e.target.value) : 0;
                                              setStagedProducts(
                                                stagedProducts.map((p) => {
                                                  if (p.id !== product.id) return p;
                                                  const cost = Number(p.base_cost || 0);
                                                  const nextMargin =
                                                    cost > 0 ? Math.round(((nextRetail - cost) / cost) * 1000) / 10 : Number(p.margin_percentage ?? 20);
                                                  return {
                                                    ...p,
                                                    unit_price: nextRetail,
                                                    margin_percentage: nextMargin,
                                                  };
                                                })
                                              );
                                            }}
                                            className="w-full bg-background border rounded px-1.5 py-1 text-xs sm:text-sm font-mono"
                                          />
                                        </div>
                                        <div
                                          className={`mt-1 inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                            !isDealerSource
                                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                                              : "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border-blue-300 dark:border-blue-700"
                                          }`}
                                          title="Public Retail Selling Price inclusive of 18% GST"
                                        >
                                          <span>GST Paid: ₹{retailGstPaid.toLocaleString("en-IN")}</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                              <div className="lg:col-span-2">
                                 <label className="text-xs text-muted-foreground block mb-1">{t("adm_cat_status")}</label>
                                 <button 
                                   onClick={() => setStagedProducts(stagedProducts.map(p => p.id === product.id ? {...p, in_stock: p.in_stock === false ? true : false} : p))}
                                   className={`w-full text-left px-2 py-1 rounded border text-sm font-medium transition-colors ${product.in_stock !== false ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' : 'bg-destructive/10 text-destructive border-destructive/30'}`}
                                 >
                                   {product.in_stock !== false ? t("adm_vi_in_stock") : t("adm_vi_out_stock")}
                                 </button>
                              </div>
                              {(product.matched_product_id || (product as any).linked_product_id) && (
                                <div className="sm:col-span-2 lg:col-span-12">
                                  <LockInExposureBanner
                                    targetType="product"
                                    productId={String(product.matched_product_id || (product as any).linked_product_id)}
                                    newUnitCost={Number(product.base_cost ?? 0)}
                                    newUnitSell={Number(product.unit_price ?? 0)}
                                    priceStorageBasis="ex_gst"
                                    gstRate={18}
                                    compact
                                  />
                                </div>
                              )}
                              {(() => {
                                const looseInfo = resolveLooseUnitInfo(product);
                                if (looseInfo.kind === "none") return null;
                                const synced = computeSyncedLooseRates(product);
                                const unitLbl = looseInfo.unitLabel;
                                const lCost = looseInfo.kind === "cable" ? synced.cost_per_meter || 0 : synced.per_piece_cost || 0;
                                const lSell = looseInfo.kind === "cable" ? synced.per_meter_price || 0 : synced.per_piece_price || 0;
                                return (
                                  <div className="sm:col-span-2 lg:col-span-12 p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-indigo-900 dark:text-indigo-200">
                                        Loose ({unitLbl}) Rate ({looseInfo.divisor}{looseInfo.kind === "cable" ? "m" : " pcs"}):
                                      </span>
                                      <span className="font-mono">Cost ₹{lCost}{unitLbl}</span>
                                      <span>→</span>
                                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                                        Sell ₹{lSell}{unitLbl} (GST: ₹{Math.round(lSell * 1.18)})
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <label className="text-[10px] font-semibold text-muted-foreground">Loose Margin %:</label>
                                      <input
                                        type="number"
                                        step="0.5"
                                        value={(product as any).loose_margin_percentage ?? ""}
                                        placeholder={String(product.margin_percentage ?? 20)}
                                        onChange={(e) => {
                                          const val = e.target.value === "" ? undefined : Number(e.target.value);
                                          setStagedProducts(
                                            stagedProducts.map((p) =>
                                              p.id === product.id ? ({ ...p, loose_margin_percentage: val } as any) : p
                                            )
                                          );
                                        }}
                                        className="w-16 bg-background border rounded px-1.5 py-0.5 text-xs font-mono text-center"
                                      />
                                    </div>
                                  </div>
                                );
                              })()}
                              <div className="sm:col-span-2 lg:col-span-4">
                                 <SpecBadgePicker
                                   value={product.technologies || []}
                                   category={product.category}
                                   knowledge={specKnowledge}
                                   onKnowledgeUpdated={(entries) => setSpecKnowledge(entries)}
                                   label={t("adm_vi_specs_lbl").replace(/\s*\(Comma separated\)/i, "")}
                                   compact
                                   helperBadges={
                                     <>
                                       {product.resolution_mp && (
                                         <span className="text-[11px] text-amber-500 font-semibold">
                                           {t("adm_vi_res_short", { mp: String(product.resolution_mp) })}
                                         </span>
                                       )}
                                       {product.channels && (
                                         <span className="text-[11px] text-blue-500 font-semibold">
                                           {t("adm_vi_ch_short", { ch: String(product.channels) })}
                                         </span>
                                       )}
                                     </>
                                   }
                                   onChange={(nextSpecs) => {
                                     setStagedProducts((prev) =>
                                       prev.map((p) =>
                                         p.id === product.id
                                           ? { ...p, _raw_specs: undefined, technologies: nextSpecs }
                                           : p
                                       )
                                     );
                                     if (product.id) {
                                       fetch("/api/admin/vendor/staged-products", {
                                         method: "POST",
                                         headers: { "Content-Type": "application/json" },
                                         body: JSON.stringify({
                                           id: product.id,
                                           action: "update_specs",
                                           technologies: nextSpecs,
                                         }),
                                       }).catch(() => {});
                                     }
                                   }}
                                 />
                              </div>
                           </div>
                           
                           {/* Multi-Vendor First-Time Supplier Link (Requires Admin Approval) */}
                           <div className={`rounded-xl border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                             product.suggested_product_id
                               ? "bg-indigo-500/10 border-indigo-500/40"
                               : "bg-muted/20 border-border/70"
                           }`}>
                             <div className="min-w-0 flex-1 space-y-1">
                               <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 flex-wrap">
                                 <span>🔗 {product.suggested_product_id ? (product.suggested_match_reason || "Suggested Existing Product Match") : "Link to Existing Product (Multi-Vendor Procurement)"}</span>
                                 {product.vendor_name && (
                                   <span className="px-1.5 py-0.5 rounded bg-background border text-[10px] font-mono text-foreground">
                                     Vendor: {product.vendor_name}
                                   </span>
                                 )}
                               </div>
                               <select
                                 value={linkTargetByStagedId[product.id!] ?? product.suggested_product_id ?? ""}
                                 onChange={(e) => setLinkTargetByStagedId(prev => ({ ...prev, [product.id!]: e.target.value }))}
                                 className="w-full bg-background border rounded-lg px-2.5 py-1.5 text-xs font-medium"
                                 aria-label="Select existing product to link supplier"
                               >
                                 <option value="">-- Choose Existing Product Master Item --</option>
                                 {product.suggested_product_id && !catalogProductsForLink.some(cp => cp.id === product.suggested_product_id) && (
                                   <option value={product.suggested_product_id}>
                                     ★ {product.suggested_product_name || product.suggested_product_id} {product.suggested_product_sku ? `(${product.suggested_product_sku})` : ""}
                                   </option>
                                 )}
                                 {catalogProductsForLink.map((cp) => (
                                   <option key={cp.id} value={cp.id}>
                                     {cp.id === product.suggested_product_id ? "★ " : ""}{cp.display_name}{cp.internal_sku ? ` (${cp.internal_sku})` : ""}
                                   </option>
                                 ))}
                               </select>
                             </div>
                             <button
                               type="button"
                               disabled={linkingStagedId === product.id || !(linkTargetByStagedId[product.id!] ?? product.suggested_product_id)}
                               onClick={async () => {
                                 const targetId = linkTargetByStagedId[product.id!] ?? product.suggested_product_id;
                                 if (!targetId) return;
                                 setLinkingStagedId(product.id!);
                                 const tid = toast.loading("Linking vendor offer to existing Product Master item...");
                                 try {
                                   const res = await fetch("/api/admin/vendor/staged-products", {
                                     method: "POST",
                                     headers: { "Content-Type": "application/json" },
                                     body: JSON.stringify({
                                       id: product.id,
                                       action: "link_existing",
                                       targetProductId: targetId,
                                       updatedProduct: product,
                                     }),
                                   });
                                   const data = await res.json();
                                   if (res.ok && data.success) {
                                     toast.success("Vendor linked! Future syncs will match this vendor's ID automatically.", { id: tid });
                                     setStagedProducts(stagedProducts.filter(p => p.id !== product.id));
                                   } else {
                                     toast.error(data.error || "Failed to link vendor", { id: tid });
                                   }
                                 } catch (err: any) {
                                   toast.error(err?.message || "Failed to link vendor", { id: tid });
                                 } finally {
                                   setLinkingStagedId(null);
                                 }
                               }}
                               className="shrink-0 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-40"
                             >
                               {linkingStagedId === product.id ? "Linking..." : "✅ Link Vendor to Product"}
                             </button>
                           </div>

                           <div className="flex justify-end gap-3 flex-wrap pt-2">
                              <button onClick={async () => {
                                  try {
                                      const toastId = toast.loading(t("adm_vi_ldg_fast"));
                                      const res = await fetch("/api/admin/vendor/rescan", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ raw_title: product.raw_title, image_url: product.image_url, action: "internal_match" })
                                      });
                                      const data = await res.json();
                                      
                                      if (res.ok && data.success) {
                                          setStagedProducts(stagedProducts.map(p => {
                                              if (p.id === product.id) {
                                                  return {
                                                      ...p,
                                                      category: data.data.category && data.data.category !== "unidentified" ? data.data.category : p.category,
                                                      brand: data.data.brand || p.brand,
                                                      technologies: data.data.technologies?.length ? data.data.technologies : p.technologies,
                                                      resolution_mp: data.data.resolution_mp || p.resolution_mp,
                                                      channels: data.data.channels || p.channels,
                                                      rack_u_height: data.data.rack_u_height || p.rack_u_height,
                                                      cable_length_m: data.data.cable_length_m || p.cable_length_m,
                                                      power_voltage_v: data.data.power_voltage_v || p.power_voltage_v,
                                                      power_amperage_a: data.data.power_amperage_a || p.power_amperage_a,
                                                      power_wattage_w: data.data.power_wattage_w || p.power_wattage_w,
                                                      ai_confidence_score: data.data.confidence_score,
                                                      ai_reasoning: data.data.ai_reasoning
                                                  };
                                              }
                                              return p;
                                          }));
                                          toast.success(t("adm_vi_ok_fast"), { id: toastId });
                                      } else {
                                          toast.error(data.error || t("adm_vi_err_match"), { id: toastId });
                                      }
                                  } catch (err) {
                                      toast.error(t("adm_vi_err_rescan"));
                                  }
                              }} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 text-sm font-medium transition-colors">
                                  <RefreshCw className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_fast_s")}
                              </button>

                              <button onClick={async () => {
                                  if (!window.confirm(t("adm_vi_cfm_deep1"))) return;
                                  try {
                                      const toastId = toast.loading(t("adm_vi_ldg_deep"));
                                      const res = await fetch("/api/admin/vendor/rescan", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ raw_title: product.raw_title, image_url: product.image_url, action: "deep_ai" })
                                      });
                                      const data = await res.json();
                                      
                                      if (res.ok && data.success) {
                                          setStagedProducts(stagedProducts.map(p => {
                                              if (p.id === product.id) {
                                                  return {
                                                      ...p,
                                                      category: data.data.category && data.data.category !== "unidentified" ? data.data.category : p.category,
                                                      brand: data.data.brand || p.brand,
                                                      technologies: data.data.technologies?.length ? data.data.technologies : p.technologies,
                                                      resolution_mp: data.data.resolution_mp || p.resolution_mp,
                                                      channels: data.data.channels || p.channels,
                                                      rack_u_height: data.data.rack_u_height || p.rack_u_height,
                                                      cable_length_m: data.data.cable_length_m || p.cable_length_m,
                                                      power_voltage_v: data.data.power_voltage_v || p.power_voltage_v,
                                                      power_amperage_a: data.data.power_amperage_a || p.power_amperage_a,
                                                      power_wattage_w: data.data.power_wattage_w || p.power_wattage_w,
                                                      ai_confidence_score: data.data.confidence_score,
                                                      ai_reasoning: data.data.ai_reasoning
                                                  };
                                              }
                                              return p;
                                          }));
                                          toast.success(t("adm_vi_ok_deep"), { id: toastId });
                                      } else {
                                          toast.error(data.error || t("adm_vi_err_scan"), { id: toastId });
                                      }
                                  } catch (err) {
                                      toast.error(t("adm_vi_err_rescan"));
                                  }
                              }} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10 text-sm font-medium transition-colors">
                                  <Play className="w-4 h-4 shrink-0" /> {t("adm_vi_mode_deep")}
                              </button>
                              <button 
                                onClick={() => handleDismissRecommendation(product)} 
                                title="Permanently dismiss and never recommend again in future auto-sync runs"
                                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/30 text-amber-500 hover:bg-amber-500/10 text-sm font-medium transition-colors"
                              >
                                <ShieldAlert className="w-4 h-4 shrink-0" /> Dismiss & Never Show
                              </button>
                              <button onClick={() => handleReject(product.id!)} className="flex items-center gap-2 px-4 py-2 rounded-lg border hover:bg-destructive/10 hover:text-destructive text-sm font-medium transition-colors">
                                  <XCircle className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_rej")}
                              </button>
                              <button onClick={() => handleApprove(product)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 text-sm font-medium transition-colors">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_app")}
                              </button>
                           </div>
                        </div>
                     </div>
                   );
                 })
             )}
             </div>

             {/* Pagination Controls */}
             {totalPages > 1 && (
               <div className="flex items-center justify-between gap-4 flex-wrap bg-muted/30 p-4 rounded-xl border border-dashed mt-4">
                 <div className="text-sm text-muted-foreground">
                   {t("adm_vi_pag_show", { from: String(((currentPage - 1) * itemsPerPage) + 1), to: String(Math.min(currentPage * itemsPerPage, filteredStagedProducts.length)), total: String(filteredStagedProducts.length) })}
                 </div>
                 <div className="flex items-center gap-2">
                   <button
                     onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                     disabled={currentPage === 1}
                     className="p-2 rounded-lg border bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                   >
                     <ChevronLeft className="w-4 h-4" />
                   </button>
                   <div className="text-sm font-medium px-4">
                     {t("adm_vi_pag_page", { cur: String(currentPage), tot: String(totalPages) })}
                   </div>
                   <button
                     onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                     disabled={currentPage === totalPages}
                     className="p-2 rounded-lg border bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                   >
                     <ChevronRight className="w-4 h-4" />
                   </button>
                 </div>
               </div>
             )}
          </div>
        )}
      </main>

              {/* Selected Run Details Modal */}
              {isRunDetailsOpen && selectedRun && (() => {
                const q = runDetailsQuery.trim().toLowerCase();
                const allUpdated = selectedRun.updated_items || [];
                const filteredUpdated = allUpdated.filter((item) => {
                  const oldGst = item.old_gst_paid ?? Math.round((item.old_price || 0) * 1.18);
                  const newGst = item.new_gst_paid ?? Math.round((item.new_price || 0) * 1.18);
                  const signedPct =
                    typeof item.signed_drift_percent === "number"
                      ? item.signed_drift_percent
                      : newGst < oldGst
                      ? -Math.abs(item.drift_percent || 0)
                      : newGst > oldGst
                      ? Math.abs(item.drift_percent || 0)
                      : 0;
                  const isPending =
                    item.auto_applied === false ||
                    item.drift_status === "HIGH_DRIFT_ADMIN_APPROVAL";

                  if (runDetailsFilter === "drops" && signedPct >= 0) return false;
                  if (runDetailsFilter === "hikes" && signedPct <= 0) return false;
                  if (runDetailsFilter === "pending" && !isPending) return false;
                  if (!q) return true;
                  return [item.title, item.pid, item.id]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes(q);
                });

                const allRecommended = selectedRun.recommended_items || [];
                const filteredRecommended = allRecommended.filter((rec) => {
                  if (!q) return true;
                  return [rec.title, rec.pid, rec.category]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes(q);
                });

                return (
                <div
                  className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-sm p-3 sm:p-4"
                  onClick={() => setIsRunDetailsOpen(false)}
                >
                  <div className="min-h-full flex items-center justify-center py-4 sm:py-6">
                    <div
                      className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b bg-muted/20">
                        <div className="min-w-0">
                          <h4 className="font-bold text-base">
                            Run Details — {new Date(selectedRun.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </h4>
                          <p className="text-xs text-muted-foreground font-mono mt-0.5 leading-relaxed">
                            Completed in {selectedRun.completed_at ? `${Math.round((new Date(selectedRun.completed_at).getTime() - new Date(selectedRun.started_at).getTime()) / 1000)}s` : "—"} · Evaluated {selectedRun.summary?.total_evaluated ?? 0} · Updated {allUpdated.length} · Exact {selectedRun.summary?.exact_matches ?? 0} · Locked {selectedRun.summary?.locked_skipped ?? 0} · Deactivated (0 Stock) {selectedRun.summary?.deactivated_zero_stock ?? 0} · Kept (In Stock) {selectedRun.summary?.kept_active_in_stock ?? 0}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsRunDetailsOpen(false)}
                          className="p-2 rounded-lg border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer"
                          title="Close Run Details"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* In-Modal Search & Drift Filter Bar */}
                      <div className="px-5 sm:px-6 py-3 border-b bg-background/80 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={runDetailsQuery}
                            onChange={(e) => setRunDetailsQuery(e.target.value)}
                            placeholder="Search product name, PID, or category..."
                            className="w-full h-8 pl-8 pr-7 rounded-lg border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/20"
                          />
                          {runDetailsQuery && (
                            <button
                              type="button"
                              onClick={() => setRunDetailsQuery("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label="Clear search"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          {([
                            { id: "all", label: "All" },
                            { id: "drops", label: "Price Drops ↓" },
                            { id: "hikes", label: "Price Hikes ↑" },
                            { id: "pending", label: "Pending Review" },
                          ] as const).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setRunDetailsFilter(f.id)}
                              className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                                runDetailsFilter === f.id
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-background hover:bg-muted text-muted-foreground border-border"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                        {/* Updated Products List */}
                        <div className="p-3 rounded-xl border bg-background space-y-2.5 flex flex-col">
                          <p className="text-xs font-bold text-indigo-500 uppercase tracking-wider">
                            Updated Products ({filteredUpdated.length}{filteredUpdated.length !== allUpdated.length ? ` / ${allUpdated.length}` : ""})
                          </p>
                          {filteredUpdated.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-4">
                              {allUpdated.length === 0
                                ? "No price drifts detected during this run."
                                : "No updated products match your current filter."}
                            </p>
                          ) : (
                            <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                              {filteredUpdated.map((item, idx) => {
                                const liveUrl = buildVendorLiveCheckUrl({ vendor_product_id: item.pid });
                                const oldGstPaid = item.old_gst_paid ?? Math.round((item.old_price || 0) * 1.18);
                                const newGstPaid = item.new_gst_paid ?? Math.round((item.new_price || 0) * 1.18);
                                const dealerGstPaid =
                                  item.new_base_cost_gst_paid ??
                                  (item.new_base_cost !== undefined ? Math.round(item.new_base_cost * 1.18) : undefined);
                                const oldDealerGstPaid = item.old_base_cost_gst_paid;

                                // True signed percentage change from price direction (never show '+' on price drops)
                                const absPct = Math.abs(item.drift_percent || 0);
                                const signedPct =
                                  typeof item.signed_drift_percent === "number"
                                    ? item.signed_drift_percent
                                    : newGstPaid < oldGstPaid
                                    ? -absPct
                                    : newGstPaid > oldGstPaid
                                    ? absPct
                                    : 0;

                                // Gross Profit Margin on new GST-Paid prices
                                const grossProfit =
                                  dealerGstPaid !== undefined && newGstPaid > 0
                                    ? newGstPaid - dealerGstPaid
                                    : undefined;
                                const marginPct =
                                  grossProfit !== undefined && newGstPaid > 0
                                    ? Math.round((grossProfit / newGstPaid) * 1000) / 10
                                    : undefined;
                                const isPendingReview =
                                  item.auto_applied === false ||
                                  (item.auto_applied === undefined && item.drift_status === "HIGH_DRIFT_ADMIN_APPROVAL");

                                return (
                                  <div key={idx} className="p-2.5 rounded-lg bg-muted/30 border text-xs flex justify-between items-start gap-2.5">
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <p className="font-semibold line-clamp-2 leading-snug" title={item.title || item.pid || item.id}>
                                        {item.title || item.pid || item.id}
                                      </p>
                                      <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[10.5px] text-muted-foreground font-mono">
                                        {item.pid && <span>PID: {item.pid}</span>}
                                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                          Retail GST-Paid: ₹{oldGstPaid.toLocaleString("en-IN")} → ₹{newGstPaid.toLocaleString("en-IN")}
                                        </span>
                                        <span>
                                          Ex-GST: ₹{Number(item.old_price || 0).toLocaleString("en-IN")} → ₹{Number(item.new_price || 0).toLocaleString("en-IN")}
                                        </span>
                                        {dealerGstPaid !== undefined && (
                                          <span className="text-foreground/85">
                                            Dealer GST-Paid:{" "}
                                            {oldDealerGstPaid && oldDealerGstPaid !== dealerGstPaid
                                              ? `₹${oldDealerGstPaid.toLocaleString("en-IN")} → ₹${dealerGstPaid.toLocaleString("en-IN")}`
                                              : `₹${dealerGstPaid.toLocaleString("en-IN")}`}
                                          </span>
                                        )}
                                        {grossProfit !== undefined && marginPct !== undefined && (
                                          <span
                                            className={`px-1.5 py-0.5 rounded font-bold ${
                                              marginPct >= 15
                                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                                : marginPct >= 8
                                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                            }`}
                                          >
                                            Margin: ₹{grossProfit.toLocaleString("en-IN")} ({marginPct.toFixed(1)}%)
                                          </span>
                                        )}
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-sans text-[10px] font-semibold ${
                                            isPendingReview
                                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                          }`}
                                        >
                                          {isPendingReview ? "Pending Review" : "Auto-Applied"}
                                        </span>
                                        {liveUrl && (
                                          <a
                                            href={liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                              const fresh = buildVendorLiveCheckUrl({ vendor_product_id: item.pid }, Date.now());
                                              if (fresh) e.currentTarget.href = fresh;
                                            }}
                                            className="inline-flex items-center gap-0.5 font-sans font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                                          >
                                            <span>Live PID</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                    <span
                                      className={`font-mono text-xs font-bold shrink-0 px-2 py-0.5 rounded-md ${
                                        signedPct < 0
                                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                          : signedPct > 0
                                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                          : "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                                      }`}
                                    >
                                      {signedPct < 0
                                        ? `${signedPct.toFixed(1)}% ↓`
                                        : signedPct > 0
                                        ? `+${signedPct.toFixed(1)}% ↑`
                                        : "Stock"}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Recommended Products */}
                        <div className="p-3 rounded-xl border bg-background space-y-2.5 flex flex-col">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                              Recommended Genuine CCTV Products ({filteredRecommended.length}{filteredRecommended.length !== allRecommended.length ? ` / ${allRecommended.length}` : ""})
                            </p>
                            {allRecommended.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsRunDetailsOpen(false);
                                  setStagingSearchQuery(runDetailsQuery);
                                  setActiveTab("staging");
                                }}
                                className="text-[11px] font-semibold text-indigo-500 hover:text-indigo-600 hover:underline cursor-pointer"
                              >
                                Open Staging ({stagedProducts.length}) →
                              </button>
                            )}
                          </div>
                          {filteredRecommended.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-4">
                              {allRecommended.length === 0
                                ? "All vendor CCTV products are already active in inventory."
                                : "No recommended products match your search."}
                            </p>
                          ) : (
                            <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                              {filteredRecommended.map((rec, idx) => {
                                const recPid = (rec.pid || "").toUpperCase();
                                const isBlacklisted = Boolean(
                                  recPid &&
                                    syncSettings?.dismissed_vendor_pids?.some(
                                      (p) => p.toUpperCase() === recPid
                                    )
                                );
                                const liveUrl = buildVendorLiveCheckUrl({ vendor_product_id: rec.pid });
                                const fallbackResolved = resolveVendorSyncPricing({
                                  rawPrice: Number(rec.price || 0),
                                  gstRate: 18,
                                  marginPercent: 20,
                                  sourceGstMode: selectedRun.source_gst_mode || syncSettings?.source_gst_mode || "pre_gst",
                                  sourcePriceRole: selectedRun.source_price_role || syncSettings?.source_price_role || "customer_selling",
                                });
                                const retailPreGst = rec.retail_pre_gst ?? fallbackResolved.unit_price;
                                const retailGstPaid = rec.retail_gst_paid ?? fallbackResolved.customer_gst_paid;
                                const dealerBase = rec.dealer_base_cost ?? fallbackResolved.base_cost;
                                const dealerGstPaid = rec.dealer_gst_paid ?? Math.round(dealerBase * 1.18);
                                const recMargin = retailGstPaid > 0 ? Math.round(((retailGstPaid - dealerGstPaid) / retailGstPaid) * 1000) / 10 : 0;

                                return (
                                  <div key={idx} className="p-2.5 rounded-lg bg-muted/30 border text-xs flex justify-between items-start gap-2.5">
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <p className="font-semibold line-clamp-2 leading-snug" title={rec.title}>
                                        {rec.title}
                                      </p>
                                      <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[10.5px] text-muted-foreground font-mono">
                                        <span>PID: {rec.pid || "—"} · <span className="uppercase">{rec.category}</span></span>
                                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                          Retail GST-Paid: ₹{retailGstPaid.toLocaleString("en-IN")} (Ex: ₹{retailPreGst.toLocaleString("en-IN")})
                                        </span>
                                        <span className="text-foreground/85">
                                          Dealer GST-Paid: ₹{dealerGstPaid.toLocaleString("en-IN")} (Ex: ₹{dealerBase.toLocaleString("en-IN")})
                                        </span>
                                        {retailGstPaid > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold">
                                            Est. Margin: {recMargin.toFixed(1)}%
                                          </span>
                                        )}
                                        {liveUrl && (
                                          <a
                                            href={liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                              const fresh = buildVendorLiveCheckUrl({ vendor_product_id: rec.pid }, Date.now());
                                              if (fresh) e.currentTarget.href = fresh;
                                            }}
                                            className="inline-flex items-center gap-0.5 font-sans font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                                          >
                                            <span>Live PID</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsRunDetailsOpen(false);
                                          setStagingSearchQuery(rec.pid || rec.title);
                                          setActiveTab("staging");
                                        }}
                                        className="px-2.5 py-1 rounded border border-indigo-500/30 text-indigo-500 hover:bg-indigo-500/10 text-[10.5px] font-semibold cursor-pointer"
                                        title="Inspect & approve this item in Staging Area"
                                      >
                                        Review
                                      </button>
                                      {isBlacklisted ? (
                                        <span className="px-2 py-1 rounded bg-muted text-muted-foreground text-[10px] font-mono">
                                          Blocked
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleDismissRunRecommendation(rec)}
                                          className="px-2.5 py-1 rounded border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-[10.5px] font-semibold cursor-pointer"
                                          title="Blacklist permanently so this item is never recommended again"
                                        >
                                          Dismiss
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Footer Bar */}
                      <div className="px-5 sm:px-6 py-3.5 border-t bg-muted/20 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground">
                          Showing {filteredUpdated.length} updated &amp; {filteredRecommended.length} recommended items (top 50 preview · full queue in Staging).
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsRunDetailsOpen(false);
                              setStagingSearchQuery("");
                              setActiveTab("staging");
                            }}
                            className="px-3.5 py-1.5 rounded-lg border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Open Full Staging ({stagedProducts.length}) →
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsRunDetailsOpen(false)}
                            className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                );
              })()}

      {/* Vendor Management Modal */}
      {isVendorModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="font-semibold text-lg">{t("adm_vi_mng_v")}</h3>
              <button onClick={() => setIsVendorModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {/* Add New Vendor Form */}
              <div className="bg-muted/30 p-4 rounded-lg border space-y-3">
                <h4 className="text-sm font-medium">{t("adm_vi_add_v")}</h4>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <input 
                      type="text" 
                      placeholder={t("adm_vi_v_name_ph")}
                      value={newVendorName}
                      onChange={e => setNewVendorName(e.target.value)}
                      className="w-full bg-background border rounded px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="w-24">
                    <input 
                      type="text" 
                      placeholder={t("adm_vi_v_pref_ph")}
                      value={newVendorPrefix}
                      onChange={e => setNewVendorPrefix(e.target.value.toUpperCase())}
                      className="w-full bg-background border rounded px-3 py-2 text-sm uppercase"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Website domain (e.g. megajaipur.com)"
                    value={newVendorDomain}
                    onChange={e => {
                      const val = e.target.value;
                      setNewVendorDomain(val);
                      if (val.toLowerCase().includes("megajaipur")) setNewVendorExtractor("megajaipur");
                    }}
                    className="flex-1 bg-background border rounded px-3 py-2 text-xs font-mono"
                  />
                  <select
                    value={newVendorExtractor}
                    onChange={e => setNewVendorExtractor(e.target.value as "megajaipur" | "generic_auto")}
                    className="bg-background border rounded px-2.5 py-2 text-xs font-semibold"
                    aria-label="Extractor Preset"
                  >
                    <option value="generic_auto">Universal Auto</option>
                    <option value="megajaipur">MegaJaipur</option>
                  </select>
                </div>
                <button 
                  onClick={handleAddVendor}
                  className="w-full bg-indigo-500 text-white rounded py-2 text-sm font-medium hover:bg-indigo-600 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_add_v")}
                </button>
              </div>

              {/* Vendor List */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-muted-foreground">{t("adm_vi_exist_v")}</h4>
                {vendors.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">{t("adm_vi_no_v")}</p>
                ) : (
                  vendors.map(v => (
                    <div key={v.id} className="p-3 bg-card border rounded-lg space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <div>
                          <p className="font-medium text-sm">{v.name}</p>
                          <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                            <span>{t("adm_vi_pref_lbl")} <span className="font-mono bg-muted px-1 rounded">{v.prefix}</span></span>
                            {v.website_domain && <span className="font-mono text-[11px] text-indigo-500">{v.website_domain}</span>}
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted">
                              {v.extractor_preset === "megajaipur" ? "MegaJaipur" : "Universal Auto"}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingVendorId === v.id) {
                                setEditingVendorId(null);
                              } else {
                                setEditingVendorId(v.id!);
                                setEditVendorDomain(v.website_domain || "");
                                setEditVendorPreset(v.extractor_preset === "megajaipur" ? "megajaipur" : "generic_auto");
                              }
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded border hover:bg-muted transition-colors"
                          >
                            {editingVendorId === v.id ? "Cancel" : "Edit"}
                          </button>
                          <button 
                            onClick={() => handleDeleteVendor(v.id!)}
                            className="p-2 text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title={t("adm_vi_del_v_tit")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {editingVendorId === v.id && (
                        <div className="pt-2 border-t flex items-center gap-2 flex-wrap">
                          <input
                            type="text"
                            placeholder="Website domain (e.g. vendor.com)"
                            value={editVendorDomain}
                            onChange={(e) => setEditVendorDomain(e.target.value)}
                            className="flex-1 min-w-[140px] bg-background border rounded px-2.5 py-1.5 text-xs font-mono"
                          />
                          <select
                            value={editVendorPreset}
                            onChange={(e) => setEditVendorPreset(e.target.value as "megajaipur" | "generic_auto")}
                            className="bg-background border rounded px-2 py-1.5 text-xs font-semibold"
                          >
                            <option value="generic_auto">Universal Auto</option>
                            <option value="megajaipur">MegaJaipur</option>
                          </select>
                          <button
                            type="button"
                            disabled={isUpdatingVendor}
                            onClick={() => handleUpdateVendor(v.id!)}
                            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {isUpdatingVendor ? "Saving..." : "Save"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
