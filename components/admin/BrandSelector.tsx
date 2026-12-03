"use client";

import { useState, useMemo } from "react";
import { toast } from "sonner";
import { Check, Plus, X } from "lucide-react";

interface BrandSelectorProps {
  value: string;
  onChange: (brand: string) => void;
  brands: string[];
  onBrandAdded?: (brand: string) => void;
  placeholder?: string;
  className?: string;
}

const ADD_NEW_SENTINEL = "__ADD_NEW_BRAND__";

export function BrandSelector({
  value,
  onChange,
  brands,
  onBrandAdded,
  placeholder = "-- Select Brand --",
  className = "w-full bg-background border rounded px-2 py-1 text-sm",
}: BrandSelectorProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const options = useMemo(() => {
    const set = new Set<string>(brands);
    const trimmedVal = (value || "").trim();
    if (trimmedVal && trimmedVal.toLowerCase() !== "unknown") {
      set.add(trimmedVal);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [brands, value]);

  const normalizedValue =
    value && value.trim().toLowerCase() !== "unknown" ? value.trim() : "";

  const handleSaveNewBrand = async () => {
    const trimmed = newBrandName.trim();
    if (trimmed.length < 2) {
      toast.error("Brand name must be at least 2 characters.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to add brand");
        return;
      }
      const canonical = data.brand || trimmed;
      toast.success(data.message || `Added brand "${canonical}"`);
      onBrandAdded?.(canonical);
      onChange(canonical);
      setNewBrandName("");
      setIsAdding(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to add brand");
    } finally {
      setIsSaving(false);
    }
  };

  if (isAdding) {
    return (
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={newBrandName}
          onChange={(e) => setNewBrandName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSaveNewBrand();
            } else if (e.key === "Escape") {
              setIsAdding(false);
              setNewBrandName("");
            }
          }}
          placeholder="New brand name..."
          autoFocus
          disabled={isSaving}
          className="w-full min-w-[90px] bg-background border border-indigo-500 rounded px-2 py-1 text-sm focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSaveNewBrand}
          disabled={isSaving}
          title="Save & Register Brand"
          className="p-1.5 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setIsAdding(false);
            setNewBrandName("");
          }}
          disabled={isSaving}
          title="Cancel"
          className="p-1.5 rounded border hover:bg-muted text-muted-foreground shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <select
        value={normalizedValue}
        onChange={(e) => {
          const val = e.target.value;
          if (val === ADD_NEW_SENTINEL) {
            setIsAdding(true);
            return;
          }
          onChange(val);
        }}
        className={className}
      >
        <option value="">{placeholder}</option>
        {options.map((brand) => (
          <option key={brand} value={brand}>
            {brand}
          </option>
        ))}
        <option value={ADD_NEW_SENTINEL}>+ Add New Brand...</option>
      </select>
      <button
        type="button"
        onClick={() => setIsAdding(true)}
        title="Add New Brand"
        className="p-1.5 rounded border bg-background hover:bg-muted text-indigo-500 shrink-0"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
