"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Brain,
  Check,
  ChevronDown,
  Info,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  BUILTIN_SPEC_BRAIN,
  CANONICAL_CUSTOMER_FEATURES,
  findSpecEntry,
  getRemainingSpecsByNature,
  SPEC_NATURE_META,
  SPEC_USAGE_OPTIONS,
  suggestSpecBrainDetails,
  SpecKnowledgeEntry,
  SpecNature,
  SpecUsageScope,
  SYSTEM_CATEGORY_OPTIONS,
} from "@/lib/vendor/spec-brain";

interface SpecBadgePickerProps {
  value: string[];
  onChange: (nextSpecs: string[]) => void;
  category?: string;
  knowledge?: SpecKnowledgeEntry[];
  onKnowledgeUpdated?: (entries: SpecKnowledgeEntry[]) => void;
  label?: string;
  helperBadges?: React.ReactNode;
  compact?: boolean;
  allowBrainEdit?: boolean;
}

const IMPACT_TEMPLATES: { label: string; text: string; nature: SpecNature; related: string[] }[] = [
  {
    label: "Night Vision / Color Variant",
    text: "Enables full-color night capture for this camera; customer sees it under Color Night Vision filter. No change to DVR/NVR or cable topology.",
    nature: "imaging",
    related: ["cctv_camera"],
  },
  {
    label: "IP / PoE Power Rule",
    text: "Requires PoE Switch or PoE NVR with CAT6 cable & RJ45 connectors; do not pair with 12V SMPS or 3+1 coaxial cable.",
    nature: "transmission",
    related: ["recorder", "power_device", "cable", "connector"],
  },
  {
    label: "HD Analog Topology Rule",
    text: "Pairs strictly with HD DVR, 12V SMPS, BNC/DC connectors, and 3+1 or CAT6 cable (never NVR or PoE switch).",
    nature: "transmission",
    related: ["recorder", "power_device", "cable", "connector"],
  },
  {
    label: "Wireless + MicroSD Rule",
    text: "Standalone wireless device requiring dedicated MicroSD storage per camera (no DVR/NVR needed) and local power adapter.",
    nature: "storage_power",
    related: ["storage", "network"],
  },
];

export function SpecBadgePicker({
  value = [],
  onChange,
  category,
  knowledge = BUILTIN_SPEC_BRAIN,
  onKnowledgeUpdated,
  label = "Specifications",
  helperBadges,
  compact = false,
  allowBrainEdit = true,
}: SpecBadgePickerProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showOtherCats, setShowOtherCats] = useState(false);
  const [brainModalOpen, setBrainModalOpen] = useState(false);
  const [inspectingEntry, setInspectingEntry] = useState<SpecKnowledgeEntry | null>(null);
  const [savingBrain, setSavingBrain] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Teach New Badge / Edit Brain Form state
  const [formSpecName, setFormSpecName] = useState("");
  const [formNature, setFormNature] = useState<SpecNature>("imaging");
  const [formCategories, setFormCategories] = useState<string[]>([
    category || "cctv_camera",
  ]);
  const [formAliases, setFormAliases] = useState("");
  const [formMapsToFeature, setFormMapsToFeature] = useState("");
  const [formWhereUsed, setFormWhereUsed] = useState<SpecUsageScope[]>([
    "auto_detect",
    "pricing_engine",
    "customer_catalog",
    "installer_bom",
  ]);
  const [formRelatedCategories, setFormRelatedCategories] = useState<string[]>([]);
  const [formProductImpact, setFormProductImpact] = useState("");
  const [formTooltipEn, setFormTooltipEn] = useState("");
  const [formTooltipHi, setFormTooltipHi] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [dropdownOpen]);

  const cleanSpecs = useMemo(
    () =>
      Array.from(
        new Set((value || []).map((s) => String(s || "").trim()).filter(Boolean))
      ),
    [value]
  );

  const { recommended, otherCategoryItems } = useMemo(
    () => getRemainingSpecsByNature(cleanSpecs, category, knowledge),
    [cleanSpecs, category, knowledge]
  );

  const searchLower = search.trim().toLowerCase();

  const filteredRecommended = useMemo(() => {
    if (!searchLower) return recommended;
    return recommended
      .map((grp) => ({
        ...grp,
        items: grp.items.filter(
          (item) =>
            item.spec_name.toLowerCase().includes(searchLower) ||
            item.aliases.some((a) => a.toLowerCase().includes(searchLower)) ||
            item.product_impact.toLowerCase().includes(searchLower)
        ),
      }))
      .filter((grp) => grp.items.length > 0);
  }, [recommended, searchLower]);

  const filteredOther = useMemo(() => {
    if (!searchLower) return otherCategoryItems;
    return otherCategoryItems.filter(
      (item) =>
        item.spec_name.toLowerCase().includes(searchLower) ||
        item.aliases.some((a) => a.toLowerCase().includes(searchLower))
    );
  }, [otherCategoryItems, searchLower]);

  const exactExistsInSelected = cleanSpecs.some(
    (s) => s.toLowerCase() === searchLower
  );

  const handleAddBadge = (specName: string) => {
    const clean = specName.trim();
    if (!clean) return;
    if (cleanSpecs.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    onChange([...cleanSpecs, clean]);
    setSearch("");
  };

  const handleRemoveBadge = (specName: string) => {
    onChange(
      cleanSpecs.filter((s) => s.toLowerCase() !== specName.trim().toLowerCase())
    );
  };

  const openTeachModal = (prefillName?: string, existingEntry?: SpecKnowledgeEntry) => {
    if (existingEntry) {
      setInspectingEntry(existingEntry);
      setFormSpecName(existingEntry.spec_name);
      setFormNature(existingEntry.nature);
      setFormCategories(
        existingEntry.categories?.length
          ? existingEntry.categories
          : [category || "cctv_camera"]
      );
      setFormAliases((existingEntry.aliases || []).join(", "));
      setFormMapsToFeature(existingEntry.maps_to_feature || "");
      setFormWhereUsed(
        existingEntry.where_used?.length
          ? existingEntry.where_used
          : ["auto_detect", "customer_catalog"]
      );
      setFormRelatedCategories(existingEntry.related_categories || []);
      setFormProductImpact(existingEntry.product_impact || "");
      setFormTooltipEn(existingEntry.customer_tooltip_en || "");
      setFormTooltipHi(existingEntry.customer_tooltip_hi || "");
    } else {
      const candidate = (prefillName ?? search).trim();
      setInspectingEntry(null);
      setFormSpecName(candidate);
      if (candidate) {
        const suggested = suggestSpecBrainDetails(candidate, category || "cctv_camera");
        setFormNature(suggested.nature);
        setFormCategories(suggested.categories);
        setFormAliases(suggested.aliases.join(", "));
        setFormMapsToFeature(suggested.maps_to_feature);
        setFormWhereUsed(suggested.where_used);
        setFormRelatedCategories(suggested.related_categories);
        setFormProductImpact(suggested.product_impact);
        setFormTooltipEn(suggested.customer_tooltip_en);
        setFormTooltipHi(suggested.customer_tooltip_hi);
      } else {
        setFormNature("imaging");
        setFormCategories(category ? [category] : ["cctv_camera"]);
        setFormAliases("");
        setFormMapsToFeature("");
        setFormWhereUsed([
          "auto_detect",
          "pricing_engine",
          "customer_catalog",
          "installer_bom",
        ]);
        setFormRelatedCategories([]);
        setFormProductImpact("");
        setFormTooltipEn("");
        setFormTooltipHi("");
      }
    }
    setDropdownOpen(false);
    setBrainModalOpen(true);
  };

  const toggleArrItem = <T extends string>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const handleSaveNewBadgeBrain = async (e: React.FormEvent) => {
    e.preventDefault();
    const specName = formSpecName.trim();
    if (!specName) {
      toast.error("Please enter the Badge / Specification name.");
      return;
    }
    if (!formProductImpact.trim()) {
      toast.error(
        "Please describe what this badge means for related products & system topology."
      );
      return;
    }

    setSavingBrain(true);
    try {
      const res = await fetch("/api/admin/vendor/spec-knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: inspectingEntry?.id,
          spec_name: specName,
          nature: formNature,
          categories: formCategories.length > 0 ? formCategories : ["cctv_camera"],
          aliases: formAliases
            .split(",")
            .map((a) => a.trim().toLowerCase())
            .filter(Boolean),
          maps_to_feature: formMapsToFeature,
          where_used: formWhereUsed,
          related_categories: formRelatedCategories,
          product_impact: formProductImpact.trim(),
          customer_tooltip_en: formTooltipEn.trim() || undefined,
          customer_tooltip_hi: formTooltipHi.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to teach System Brain.");
        return;
      }

      if (Array.isArray(data.entries) && onKnowledgeUpdated) {
        onKnowledgeUpdated(data.entries);
      }

      const savedName = data.entry?.spec_name || specName;
      if (!cleanSpecs.some((s) => s.toLowerCase() === savedName.toLowerCase())) {
        onChange([...cleanSpecs, savedName]);
      }

      toast.success(
        inspectingEntry
          ? `System Brain updated for "${savedName}"`
          : `"${savedName}" learned by System Brain & added to product!`
      );
      setBrainModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Network error saving System Brain rule");
    } finally {
      setSavingBrain(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
          <Tag className="w-3 h-3 text-indigo-500" />
          <span>{label}</span>
          <span className="text-[10px] text-muted-foreground/70">
            ({cleanSpecs.length})
          </span>
        </span>
        <div className="flex items-center gap-2 flex-wrap">{helperBadges}</div>
      </div>

      {/* Active Badges + Add Dropdown Trigger Box */}
      <div
        className={`w-full rounded-lg border border-border bg-background/90 ${
          compact ? "p-1.5" : "p-2"
        } flex flex-wrap items-center gap-1.5 min-h-[38px] focus-within:border-indigo-500/60 transition-colors`}
      >
        {cleanSpecs.length === 0 && (
          <span className="text-[11px] text-muted-foreground/70 px-1">
            No specs added yet — pick from remaining badges below
          </span>
        )}

        {cleanSpecs.map((spec) => {
          const entry = findSpecEntry(spec, knowledge);
          const meta = SPEC_NATURE_META[entry?.nature || "other"];
          const titleHint = entry
            ? `[${meta.label}] ${entry.product_impact}${
                entry.maps_to_feature ? ` • Maps to "${entry.maps_to_feature}"` : ""
              }`
            : `Custom spec "${spec}" — click info icon to teach System Brain`;

          return (
            <span
              key={spec}
              title={titleHint}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold transition-all ${meta.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
              <span className="leading-tight">{spec}</span>
              {allowBrainEdit && (
                <button
                  type="button"
                  onClick={() =>
                    openTeachModal(
                      spec,
                      entry || {
                        id: spec.toLowerCase().replace(/[^a-z0-9]/g, "_"),
                        spec_name: spec,
                        nature: "other",
                        categories: category ? [category] : ["cctv_camera"],
                        aliases: [spec.toLowerCase()],
                        where_used: ["auto_detect", "customer_catalog"],
                        product_impact: "",
                      }
                    )
                  }
                  className="opacity-65 hover:opacity-100 transition-opacity ml-0.5"
                  title={
                    entry
                      ? `View / Edit "${spec}" in System Brain`
                      : `Teach System Brain what "${spec}" means`
                  }
                  aria-label={`Brain info for ${spec}`}
                >
                  {entry ? (
                    <Info className="w-3 h-3" />
                  ) : (
                    <Brain className="w-3 h-3 text-amber-500" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRemoveBadge(spec)}
                className="opacity-70 hover:opacity-100 hover:text-destructive transition-colors ml-0.5"
                title={`Remove ${spec}`}
                aria-label={`Remove ${spec}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}

        {/* Remaining Specs Dropdown Trigger */}
        <button
          type="button"
          onClick={() => setDropdownOpen((o) => !o)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-indigo-500/45 bg-indigo-500/5 hover:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Add Badge</span>
          <ChevronDown
            className={`w-3 h-3 transition-transform ${
              dropdownOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Dropdown Popover: Remaining Related Badges + Teach New Badge */}
      {dropdownOpen && (
        <div className="absolute left-0 z-50 mt-1.5 rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden min-w-[320px] sm:w-[390px] max-w-[92vw]">
          {/* Search Input */}
          <div className="p-2 border-b border-border bg-muted/30 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search remaining badges or type new..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Teach New Badge CTA (Always reachable) */}
          {allowBrainEdit && (
            <button
              type="button"
              onClick={() => openTeachModal(search)}
              className="w-full px-3 py-2 text-left bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-transparent hover:from-indigo-500/20 hover:via-purple-500/15 border-b border-border flex items-center justify-between gap-2 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Brain className="w-4 h-4 text-indigo-500 shrink-0" />
                <div className="truncate">
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-300 truncate">
                    {search.trim() && !exactExistsInSelected
                      ? `+ Teach New Badge: "${search.trim()}"`
                      : "+ Teach New Badge to System Brain"}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    Define Nature, Where Used & Related Product Impact
                  </div>
                </div>
              </div>
              <Sparkles className="w-3.5 h-3.5 text-purple-500 shrink-0" />
            </button>
          )}

          {/* Grouped Remaining Badges List */}
          <div className="max-h-64 overflow-y-auto p-2 space-y-2.5">
            {filteredRecommended.length === 0 && filteredOther.length === 0 && (
              <div className="text-center py-4 text-xs text-muted-foreground">
                No matching remaining badges found. Click{" "}
                <strong className="text-indigo-500">Teach New Badge</strong> above
                to create it!
              </div>
            )}

            {filteredRecommended.map((group) => {
              const meta = SPEC_NATURE_META[group.nature];
              return (
                <div key={group.nature} className="space-y-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                    <span className="text-[9px] text-muted-foreground/70">
                      {meta.labelHi}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleAddBadge(item.spec_name)}
                        title={item.product_impact}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium hover:brightness-95 dark:hover:brightness-110 transition-all cursor-pointer ${meta.badgeClass}`}
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>{item.spec_name}</span>
                        {item.maps_to_feature && (
                          <span className="text-[9px] opacity-65">
                            →{item.maps_to_feature}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {filteredOther.length > 0 && (
              <div className="pt-1 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setShowOtherCats((v) => !v)}
                  className="text-[10px] font-semibold text-muted-foreground hover:text-foreground flex items-center gap-1 px-1 py-0.5"
                >
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${
                      showOtherCats || searchLower ? "rotate-180" : ""
                    }`}
                  />
                  <span>
                    Other Category Badges ({filteredOther.length})
                  </span>
                </button>
                {(showOtherCats || !!searchLower) && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {filteredOther.map((item) => {
                      const meta = SPEC_NATURE_META[item.nature];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddBadge(item.spec_name)}
                          title={`${item.product_impact} (Categories: ${item.categories.join(", ")})`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-muted/40 hover:bg-muted text-[11px] text-foreground transition-colors cursor-pointer"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          <span>{item.spec_name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teach New Badge / Edit System Brain Modal (Centered & Scroll-Safe Portal) */}
      {brainModalOpen &&
        mounted &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
            <div className="bg-card text-card-foreground border border-border rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-500/10 via-purple-500/5 to-transparent shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Brain className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base truncate">
                      {inspectingEntry
                        ? `System Brain Rule: ${inspectingEntry.spec_name}`
                        : "Teach New Badge to System Brain"}
                    </h3>
                    <p className="text-[11px] text-muted-foreground truncate">
                      नया स्पेसिफिकेशन बैज, उसकी प्रकृति, उपयोग और जुड़े प्रोडक्ट्स पर असर सेट करें (₹0 Cost)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBrainModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form
                onSubmit={handleSaveNewBadgeBrain}
                className="flex-1 overflow-y-auto p-5 space-y-5"
              >
                {/* 1. Badge Name + Customer Feature Mapping */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-foreground block">
                        1. Badge Name *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!formSpecName.trim()) {
                            toast.error("First enter a Badge Name to auto-suggest details.");
                            return;
                          }
                          const s = suggestSpecBrainDetails(formSpecName, category || "cctv_camera");
                          setFormNature(s.nature);
                          setFormCategories(s.categories);
                          setFormAliases(s.aliases.join(", "));
                          setFormMapsToFeature(s.maps_to_feature);
                          setFormWhereUsed(s.where_used);
                          setFormRelatedCategories(s.related_categories);
                          setFormProductImpact(s.product_impact);
                          setFormTooltipEn(s.customer_tooltip_en);
                          setFormTooltipHi(s.customer_tooltip_hi);
                          toast.success("Auto-suggested System Brain details!");
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 border border-indigo-500/30 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Auto-Fill Details</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={formSpecName}
                      onChange={(e) => setFormSpecName(e.target.value)}
                      placeholder="e.g. Pole Mount, ANPR, DarkFighter, PoE+"
                      className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm font-semibold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-foreground block">
                      2. Customer Filter Mapping (अगर लागू हो)
                    </label>
                    <select
                      value={formMapsToFeature}
                      onChange={(e) => setFormMapsToFeature(e.target.value)}
                      className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium"
                    >
                      {CANONICAL_CUSTOMER_FEATURES.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 3. Nature / Group */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-foreground block">
                    3. Badge Nature (यह किस तरह की विशेषता है?) *
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.values(SPEC_NATURE_META) as typeof SPEC_NATURE_META[SpecNature][]).map(
                      (meta) => {
                        const active = formNature === meta.id;
                        return (
                          <button
                            key={meta.id}
                            type="button"
                            onClick={() => setFormNature(meta.id)}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500"
                                : "border-border hover:bg-muted/50"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                              />
                              <span className="text-[11px] font-bold truncate">
                                {meta.label}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                              {meta.labelHi}
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* 4. Applicable Categories */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-foreground block">
                    4. किन प्रोडक्ट कैटेगरी पर लागू होगा? (Categories)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SYSTEM_CATEGORY_OPTIONS.map((cat) => {
                      const active = formCategories.includes(cat.value);
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          onClick={() =>
                            setFormCategories((prev) =>
                              toggleArrItem(prev, cat.value)
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-background text-muted-foreground border-border hover:text-foreground"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5. Where System Brain Will Use It */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-foreground block">
                    5. Where It Will Use (सिस्टम ब्रेन इसका उपयोग कहाँ करेगा?)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SPEC_USAGE_OPTIONS.map((u) => {
                      const checked = formWhereUsed.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? "bg-emerald-500/8 border-emerald-500/40"
                              : "border-border hover:bg-muted/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setFormWhereUsed((prev) => toggleArrItem(prev, u.id))
                            }
                            className="mt-0.5 accent-emerald-600"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold">{u.label}</div>
                            <div className="text-[10px] text-muted-foreground leading-snug">
                              {u.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Zero-Cost Auto-Detect Aliases */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground block">
                    6. Title Match Keywords / Aliases (₹0 Auto-Detect के लिए, comma-separated)
                  </label>
                  <input
                    type="text"
                    value={formAliases}
                    onChange={(e) => setFormAliases(e.target.value)}
                    placeholder="e.g. smart hybrid light, hybrid night, dual illumination"
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-mono"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    अगली बार वेंडर लिस्ट में इनमें से कोई भी शब्द दिखते ही सिस्टम बिना AI खर्च किए अपने-आप यह बैज जोड़ देगा।
                  </p>
                </div>

                {/* 7. What This Means for Related Products */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold text-foreground">
                      7. What This Means to Related Products & Topology *
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {IMPACT_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => {
                            setFormProductImpact(tpl.text);
                            setFormNature(tpl.nature);
                            setFormRelatedCategories(tpl.related);
                          }}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-muted hover:bg-indigo-500/15 text-muted-foreground hover:text-indigo-600 transition-colors cursor-pointer"
                        >
                          + {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={formProductImpact}
                    onChange={(e) => setFormProductImpact(e.target.value)}
                    placeholder="e.g. Requires PoE Switch & CAT6 cable instead of 12V SMPS; OR Enables night color recording on HD cameras without changing DVR."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs leading-relaxed"
                  />
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-muted-foreground block">
                      जुड़े हुए हार्डवेयर जिन पर असर पड़ेगा (Related Products Affected):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SYSTEM_CATEGORY_OPTIONS.filter((c) => c.value !== "all").map(
                        (cat) => {
                          const active = formRelatedCategories.includes(cat.value);
                          return (
                            <button
                              key={cat.value}
                              type="button"
                              onClick={() =>
                                setFormRelatedCategories((prev) =>
                                  toggleArrItem(prev, cat.value)
                                )
                              }
                              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer ${
                                active
                                  ? "bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300"
                                  : "border-border text-muted-foreground"
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>

                {/* 8. Optional Layman Customer Guide Description */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-border/70">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted-foreground block">
                      Customer Layman Hint (English — Optional)
                    </label>
                    <input
                      type="text"
                      value={formTooltipEn}
                      onChange={(e) => setFormTooltipEn(e.target.value)}
                      placeholder="e.g. Records full-color video at night"
                      className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted-foreground block">
                      ग्राहक सरल भाषा (Hindi — Optional)
                    </label>
                    <input
                      type="text"
                      value={formTooltipHi}
                      onChange={(e) => setFormTooltipHi(e.target.value)}
                      placeholder="जैसे: रात में भी रंगीन वीडियो रिकॉर्ड करता है"
                      className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
                    />
                  </div>
                </div>
              </form>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-border bg-muted/30 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBrainModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingBrain}
                  onClick={handleSaveNewBadgeBrain}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {savingBrain
                      ? "Saving to Brain..."
                      : "Save to System Brain & Apply Badge"}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
