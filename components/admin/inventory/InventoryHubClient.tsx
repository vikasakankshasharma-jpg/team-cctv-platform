"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import {
  Database,
  ShoppingCart,
  Store,
  History,
  Barcode,
  RefreshCw,
  AlertTriangle,
  Search,
  CheckCircle2,
  Building2,
  Loader2,
} from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { VendorsTab } from "@/components/admin/logistics/VendorsTab";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { emitAdminSync, useAdminSyncListener } from "@/lib/admin/sync-bus";

interface InventoryHubClientProps {
  initialHubs: { id: string; name: string; city_name?: string }[];
  defaultTab?: string;
}

export function InventoryHubClient({
  initialHubs,
  defaultTab = "stock",
}: InventoryHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  const [hubs, setHubs] = useState(initialHubs);
  const [selectedHub, setSelectedHub] = useState("all");
  const [inventory, setInventory] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Serial lookup state (real /api/inventory/serials)
  const [serialQuery, setSerialQuery] = useState("");
  const [serialJobId, setSerialJobId] = useState("");
  const [serialResult, setSerialResult] = useState<any>(null);
  const [serialError, setSerialError] = useState<string | null>(null);
  const [serialLoading, setSerialLoading] = useState(false);

  // Reconciliation state (real /api/inventory/reconcile)
  const [reconcileResult, setReconcileResult] = useState<any>(null);
  const [reconcileLoading, setReconcileLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, poRes, ledRes, excRes, hubRes] = await Promise.all([
        fetch("/api/inventory").then((r) => r.json()).catch(() => ({})),
        fetch("/api/inventory/purchase").then((r) => r.json()).catch(() => ({})),
        fetch("/api/inventory/ledger").then((r) => r.json()).catch(() => ({})),
        fetch("/api/inventory/exceptions").then((r) => r.json()).catch(() => ({})),
        fetch("/api/admin/hubs").then((r) => r.json()).catch(() => null),
      ]);
      if (invRes?.success && Array.isArray(invRes.data)) setInventory(invRes.data);
      if (poRes?.success && Array.isArray(poRes.data)) setPos(poRes.data);
      if (ledRes?.success && Array.isArray(ledRes.data)) setLedger(ledRes.data);
      if (excRes?.success && Array.isArray(excRes.data)) setExceptions(excRes.data);
      if (Array.isArray(hubRes)) setHubs(hubRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useAdminSyncListener(["inventory", "territories"], loadAll);

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedHub !== "all" && item.hubId && item.hubId !== selectedHub) return false;
      if (!q) return true;
      return `${item.displayName || ""} ${item.name || ""} ${item.id || ""} ${item.sku || ""} ${item.category || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [inventory, search, selectedHub]);

  const lowStockCount = inventory.filter((i) => Number(i.availableQty || 0) <= Number(i.minStockLevel ?? 5)).length;
  const totalValue = inventory.reduce(
    (sum, i) => sum + Number(i.availableQty || 0) * Number(i.unitCost || i.base_cost || 0),
    0
  );
  const openPoCount = pos.filter((p) => !["RECEIVED", "CLOSED", "CANCELLED"].includes(String(p.status || "").toUpperCase())).length;

  const handleReceivePO = async (poId: string, items: any[]) => {
    const receivedItems = (items || [])
      .map((i) => ({ skuId: i.skuId, qty: Number(i.orderedQty || 0) - Number(i.receivedQty || 0) }))
      .filter((i) => i.qty > 0);
    if (receivedItems.length === 0) {
      toast.info("No pending quantities left to receive.");
      return;
    }
    try {
      const res = await fetch(`/api/inventory/purchase/${poId}/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receivedItems }),
      });
      const data = await res.json();
      if (data.success !== false) {
        toast.success(`PO ${poId} received into live stock.`);
        emitAdminSync(["inventory"]);
        loadAll();
      } else {
        toast.error(data.message || data.error || "Failed to receive PO");
      }
    } catch {
      toast.error("Network error receiving PO");
    }
  };

  const handleSerialLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialQuery.trim()) return;
    setSerialLoading(true);
    setSerialError(null);
    setSerialResult(null);
    try {
      const qs = new URLSearchParams({ serialNumber: serialQuery.trim() });
      if (serialJobId.trim()) qs.set("jobId", serialJobId.trim());
      const res = await fetch(`/api/inventory/serials?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setSerialResult(json.data);
      } else {
        setSerialError(json.message || "Serial number not found or unavailable.");
      }
    } catch {
      setSerialError("Network error while checking serial asset.");
    } finally {
      setSerialLoading(false);
    }
  };

  const handleRunReconcile = async () => {
    setReconcileLoading(true);
    try {
      const res = await fetch("/api/inventory/reconcile");
      const json = await res.json();
      if (json.success) {
        setReconcileResult(json);
        if (json.issuesFound === 0) {
          toast.success(`All ${json.skusChecked} SKUs reconciled cleanly with ₹0 drift.`);
        } else {
          toast.warning(`Found ${json.issuesFound} stock mismatch(es) vs immutable ledger.`);
        }
      } else {
        toast.error(json.message || "Reconciliation failed");
      }
    } catch {
      toast.error("Network error during reconciliation");
    } finally {
      setReconcileLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Total SKUs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{inventory.length}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Low Stock Alerts</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">{lowStockCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Stock Value</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">
            ₹{Math.round(totalValue).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Open POs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400 mt-1">{openPoCount}</div>
        </div>
      </div>

      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "stock", label: "Stock Levels", icon: Database, badge: lowStockCount || undefined, badgeTone: "amber" },
          { id: "po", label: "Purchase Orders", icon: ShoppingCart, badge: openPoCount || undefined },
          { id: "vendors", label: "Vendors", icon: Store },
          { id: "ledger", label: "Stock Ledger", icon: History },
          { id: "serials", label: "Serials & RMA", icon: Barcode },
          { id: "reconcile", label: "Reconciliation", icon: RefreshCw },
          { id: "exceptions", label: "Exceptions", icon: AlertTriangle, badge: exceptions.length || undefined, badgeTone: "crimson" },
        ]}
      />

      {loading && activeTab !== "vendors" && activeTab !== "serials" && activeTab !== "reconcile" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0057D9]" />
          Loading warehouse telemetry...
        </div>
      ) : activeTab === "vendors" ? (
        <VendorsTab />
      ) : activeTab === "po" ? (
        <div className="space-y-3">
          {pos.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--muted)]">
              No purchase orders recorded yet.
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      <th className="py-2.5 px-4">PO ID</th>
                      <th className="py-2.5 px-3">Vendor</th>
                      <th className="py-2.5 px-3">Items</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Created</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {pos.map((po) => (
                      <tr key={po.id} className="hover:bg-[var(--surface2)]/50">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[var(--text)]">{po.id}</td>
                        <td className="py-2.5 px-3 text-[var(--text)]">{po.vendorName || po.vendorId || "—"}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{po.items?.length || 0} line(s)</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="outline" className="text-[11px]">{po.status || "OPEN"}</Badge>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-[var(--muted)]">
                          {po.createdAt ? format(new Date(po.createdAt), "dd MMM yyyy") : "—"}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {String(po.status || "").toUpperCase() !== "RECEIVED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleReceivePO(po.id, po.items || [])}
                              className="h-8 text-xs font-semibold"
                            >
                              Receive All
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === "ledger" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-4">Reference / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[var(--muted)]">
                      No stock movements recorded yet.
                    </td>
                  </tr>
                ) : (
                  ledger.map((e, i) => (
                    <tr key={e.id || i} className="hover:bg-[var(--surface2)]/50">
                      <td className="py-2.5 px-4 font-mono text-xs text-[var(--muted)] whitespace-nowrap">
                        {e.timestamp ? format(new Date(e.timestamp), "dd MMM, HH:mm") : "—"}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--text)]">{e.skuId || "—"}</td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className="text-[10.5px] font-mono">{e.type}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">{e.quantity}</td>
                      <td className="py-2.5 px-4 text-xs text-[var(--muted)]">{e.referenceId || e.note || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === "serials" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 max-w-2xl">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)]">Serial Asset &amp; BOM Compatibility Lookup</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Verify serial number stock status and optionally validate it against a job&apos;s BOM before dispatch.
            </p>
          </div>
          <form onSubmit={handleSerialLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Input
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              placeholder="Serial number (e.g. SN-...)"
              className="sm:col-span-2 bg-[var(--bg)] font-mono"
            />
            <Input
              value={serialJobId}
              onChange={(e) => setSerialJobId(e.target.value)}
              placeholder="Optional Job ID"
              className="bg-[var(--bg)] font-mono"
            />
            <Button type="submit" disabled={serialLoading} className="sm:col-span-3 h-10 bg-[#0057D9] hover:bg-[#0044AD] text-white font-semibold">
              {serialLoading ? "Checking..." : "Verify Serial Asset"}
            </Button>
          </form>

          {serialError && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              {serialError}
            </div>
          )}

          {serialResult && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" /> Verified Asset Ready
              </div>
              <div className="font-mono text-[var(--text)]">Serial: <strong>{serialResult.serialNumber}</strong></div>
              <div className="text-[var(--text)]">Product: {serialResult.productName || serialResult.skuId}</div>
              <div className="text-[var(--muted)]">Status: {serialResult.status}</div>
            </div>
          )}
        </div>
      ) : activeTab === "reconcile" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Ledger-to-Master Stock Reconciliation</h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Cross-checks live inventory balances against the immutable stock movement ledger to catch drift.
              </p>
            </div>
            <Button
              onClick={handleRunReconcile}
              disabled={reconcileLoading}
              className="h-10 bg-[#0057D9] hover:bg-[#0044AD] text-white font-semibold shrink-0"
            >
              {reconcileLoading ? "Reconciling..." : "Run Reconciliation Audit"}
            </Button>
          </div>

          {reconcileResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <span className="px-2.5 py-1 rounded bg-[var(--surface2)] border border-[var(--border)]">
                  SKUs Checked: <strong>{reconcileResult.skusChecked}</strong>
                </span>
                <span
                  className={`px-2.5 py-1 rounded border ${
                    reconcileResult.issuesFound === 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  Discrepancies: <strong>{reconcileResult.issuesFound}</strong>
                </span>
              </div>

              {reconcileResult.issues?.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[var(--surface2)] text-[10.5px] uppercase text-[var(--muted)]">
                      <tr>
                        <th className="py-2 px-3">SKU</th>
                        <th className="py-2 px-3 text-right">Master Avail</th>
                        <th className="py-2 px-3 text-right">Ledger Avail</th>
                        <th className="py-2 px-3 text-right">Master Reserved</th>
                        <th className="py-2 px-3 text-right">Ledger Reserved</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] font-mono">
                      {reconcileResult.issues.map((iss: any) => (
                        <tr key={iss.skuId}>
                          <td className="py-2 px-3 font-semibold">{iss.displayName || iss.skuId}</td>
                          <td className="py-2 px-3 text-right">{iss.masterAvailable}</td>
                          <td className="py-2 px-3 text-right text-amber-700">{iss.ledgerAvailable}</td>
                          <td className="py-2 px-3 text-right">{iss.masterReserved}</td>
                          <td className="py-2 px-3 text-right text-amber-700">{iss.ledgerReserved}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      ) : activeTab === "exceptions" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {exceptions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--muted)] flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              Zero pending inventory audit exceptions.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {exceptions.map((ex, i) => (
                <div key={ex.id || i} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">{ex.skuId || ex.title || "Stock Exception"}</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">{ex.reason || ex.description || "Pending audit verification"}</div>
                  </div>
                  <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">{ex.status || "PENDING_AUDIT"}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* DEFAULT: STOCK LEVELS TAB */
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, model name, or category..."
                className="pl-9 bg-[var(--surface)] border-[var(--border2)] h-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 h-10 rounded-lg border border-[var(--border2)] bg-[var(--surface)]">
                <Building2 className="w-4 h-4 text-[var(--muted)] shrink-0" />
                <select
                  value={selectedHub}
                  onChange={(e) => setSelectedHub(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[var(--text)] outline-none pr-1"
                >
                  <option value="all">All Live Hubs ({hubs.length})</option>
                  {hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button variant="outline" size="sm" onClick={loadAll} className="h-10 text-xs font-semibold">
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    <th className="py-2.5 px-4">SKU / Model</th>
                    <th className="py-2.5 px-3 text-right">Available</th>
                    <th className="py-2.5 px-3 text-right">Reserved</th>
                    <th className="py-2.5 px-3 text-right">Min Level</th>
                    <th className="py-2.5 px-3 text-right">Unit Cost</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[var(--muted)]">
                        No warehouse stock items match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStock.map((item) => {
                      const avail = Number(item.availableQty || 0);
                      const min = Number(item.minStockLevel ?? 5);
                      const status = avail <= 0 ? "Out of Stock" : avail <= min ? "Low Stock" : "In Stock";
                      const badgeCls =
                        avail <= 0
                          ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300"
                          : avail <= min
                          ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300";
                      return (
                        <tr key={item.id} className="hover:bg-[var(--surface2)]/50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[var(--text)]">{item.displayName || item.name || item.id}</div>
                            <div className="text-[11px] font-mono text-[var(--muted)]">{item.sku || item.id}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{avail}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--muted)]">{Number(item.reservedQty || 0)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--muted)]">{min}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            ₹{Number(item.unitCost || item.base_cost || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant="outline" className={`text-[10.5px] ${badgeCls}`}>{status}</Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
