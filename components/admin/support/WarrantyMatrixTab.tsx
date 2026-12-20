"use client";

import { useEffect, useState, useMemo } from "react";
import { ShieldCheck, Search, Loader2, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

interface WarrantyMatrixRow {
  id: string;
  sku: string;
  name: string;
  brand?: string;
  category: string;
  isSerialized: boolean;
  supplierWarrantyMonths: number;
  customerWarrantyMonths: number;
  installationWarrantyDays: number;
  customerWarrantyType: string;
  warrantyStartsFrom: string;
}

export function WarrantyMatrixTab() {
  const [rows, setRows] = useState<WarrantyMatrixRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  useEffect(() => {
    fetch("/api/admin/warranty-matrix")
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          setRows(json.data);
        } else {
          setError(json.message || "Failed to load warranty matrix");
        }
      })
      .catch(() => setError("Network error while loading warranty matrix"))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(rows.map((r) => r.category).filter(Boolean))).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (!q) return true;
      return `${r.name} ${r.sku} ${r.brand || ""} ${r.category}`.toLowerCase().includes(q);
    });
  }, [rows, search, categoryFilter]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0057D9]" />
        Loading hardware warranty matrix...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-4 flex items-center gap-2.5 text-sm text-red-700 dark:text-red-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const coveredCount = rows.filter((r) => r.customerWarrantyMonths > 0).length;
  const serializedCount = rows.filter((r) => r.isSerialized).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Catalog SKUs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{rows.length}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Manufacturer Warranty</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">{coveredCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 col-span-2 md:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Serialized Tracking</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400 mt-1">{serializedCount}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, model, brand, or category..."
            className="pl-9 bg-[var(--surface)] border-[var(--border2)] h-10"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 px-3 rounded-lg border border-[var(--border2)] bg-[var(--surface)] text-xs font-medium text-[var(--text)]"
        >
          <option value="all">All Categories ({rows.length})</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {filtered.slice(0, 80).map((r) => (
          <div key={r.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text)] truncate">{r.name}</div>
                <div className="text-[11px] font-mono text-[var(--muted)]">{r.sku} · {r.category}</div>
              </div>
              <Badge variant="outline" className={r.customerWarrantyMonths > 0 ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"}>
                {r.customerWarrantyMonths > 0 ? `${r.customerWarrantyMonths} mo` : "Unset"}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border)] text-[11px]">
              <div>
                <div className="text-[var(--muted)]">Supplier</div>
                <div className="font-mono font-semibold text-[var(--text)]">{r.supplierWarrantyMonths}m</div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Type</div>
                <div className="font-medium text-[var(--text)] truncate">{r.customerWarrantyType}</div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Serial</div>
                <div className="font-medium text-[var(--text)]">{r.isSerialized ? "Required" : "Optional"}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2.5 px-4">SKU / Model</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">Supplier (mo)</th>
                <th className="py-2.5 px-3 text-right">Manufacturer (mo)</th>
                <th className="py-2.5 px-3">Policy Type</th>
                <th className="py-2.5 px-3">Serial Tracked</th>
                <th className="py-2.5 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[12.5px]">
              {filtered.slice(0, 150).map((r) => (
                <tr key={r.id} className="hover:bg-[var(--surface2)]/50 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-[var(--text)]">{r.name}</div>
                    <div className="text-[11px] font-mono text-[var(--muted)]">{r.sku}</div>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--muted)]">{r.category}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.supplierWarrantyMonths}</td>
                  <td className="py-2.5 px-3 text-right">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums ${r.customerWarrantyMonths > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
                      {r.customerWarrantyMonths > 0 ? `${r.customerWarrantyMonths} mo` : "—"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--muted)] text-xs">{r.customerWarrantyType}</td>
                  <td className="py-2.5 px-3">
                    {r.isSerialized ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" /> Yes
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--dim)]">No</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <Link
                      href={`/admin/products?edit=${encodeURIComponent(r.id)}`}
                      className="text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline"
                    >
                      Configure
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
