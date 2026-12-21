"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { Hub } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlusCircle, Search, X, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { emitAdminSync } from "@/lib/admin/sync-bus";

const UnifiedMap = dynamic(() => import("@/components/maps/UnifiedMap"), { ssr: false });

interface HubFormState {
  id?: string;
  name: string;
  manager_name: string;
  city_name: string;
  mobile_number: string;
  email: string;
  pincode_coverage: string;
  latitude: string;
  longitude: string;
  stock_capacity: string;
  is_active: boolean;
}

const EMPTY_FORM: HubFormState = {
  name: "",
  manager_name: "",
  city_name: "",
  mobile_number: "",
  email: "",
  pincode_coverage: "",
  latitude: "26.9124",
  longitude: "75.7873",
  stock_capacity: "200",
  is_active: true,
};

export function HubsClient({ data }: { data: Hub[] }) {
  const [hubs, setHubs] = useState<Hub[]>(data);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<HubFormState>(EMPTY_FORM);

  const filtered = hubs.filter((h) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return `${h.name || ""} ${h.manager_name || ""} ${(h as any).city_name || ""} ${(h.pincode_coverage || []).join(" ")}`
      .toLowerCase()
      .includes(q);
  });

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (hub: Hub) => {
    setForm({
      id: hub.id,
      name: hub.name || "",
      manager_name: hub.manager_name || "",
      city_name: (hub as any).city_name || (hub as any).city || "",
      mobile_number: hub.mobile_number || "",
      email: (hub as any).email || "",
      pincode_coverage: (hub.pincode_coverage || []).join(", "),
      latitude: String((hub as any).latitude ?? "26.9124"),
      longitude: String((hub as any).longitude ?? "75.7873"),
      stock_capacity: String((hub as any).stock_capacity ?? "200"),
      is_active: hub.is_active !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pincodes = form.pincode_coverage
      .split(/[,\s]+/)
      .map((p) => p.replace(/\D/g, ""))
      .filter((p) => p.length === 6);

    if (pincodes.length === 0) {
      toast.error("Enter at least one valid 6-digit pincode.");
      return;
    }

    const payload = {
      ...(form.id ? { id: form.id } : {}),
      name: form.name.trim(),
      manager_name: form.manager_name.trim(),
      city_name: form.city_name.trim(),
      mobile_number: form.mobile_number.trim(),
      email: form.email.trim() || null,
      pincode_coverage: Array.from(new Set(pincodes)),
      latitude: Number(form.latitude) || 26.9124,
      longitude: Number(form.longitude) || 75.7873,
      stock_capacity: Number(form.stock_capacity) || 0,
      ...(form.id ? { is_active: form.is_active } : {}),
    };

    setSaving(true);
    try {
      const res = await fetch("/api/admin/hubs", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(Array.isArray(json.error) ? json.error[0]?.message || "Validation error" : json.error || "Save failed");
        return;
      }

      if (form.id) {
        setHubs((prev) => prev.map((h) => (h.id === form.id ? { ...h, ...json } : h)));
        toast.success(`Updated ${payload.name}`);
      } else {
        setHubs((prev) => [json, ...prev]);
        toast.success(`Onboarded ${payload.name}`);
      }
      emitAdminSync(["territories", "inventory"]);
      setModalOpen(false);
    } catch {
      toast.error("Network error saving hub.");
    } finally {
      setSaving(false);
    }
  };

  const activeCount = hubs.filter((h) => h.is_active !== false).length;
  const totalPincodes = new Set(hubs.flatMap((h) => h.pincode_coverage || [])).size;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Active Hubs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{activeCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Covered Pincodes</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400 mt-1">{totalPincodes}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Total Registered</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{hubs.length}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
          <Input
            placeholder="Search hubs, managers, city, pincode..."
            className="pl-9 bg-[var(--surface)] border-[var(--border2)] h-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={openCreate} className="w-full sm:w-auto gap-2 h-10 bg-[#0057D9] hover:bg-[#0044AD] text-white font-semibold">
          <PlusCircle className="w-4 h-4" />
          Onboard New Hub
        </Button>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
            No City Hubs found.
          </div>
        ) : (
          filtered.map((hub) => (
            <div key={hub.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-[var(--text)]">{hub.name}</div>
                  <div className="text-xs text-[var(--muted)]">{hub.manager_name} · {hub.mobile_number}</div>
                </div>
                <Badge
                  variant="outline"
                  className={
                    hub.is_active !== false
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                  }
                >
                  {hub.is_active !== false ? "Active" : "Inactive"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1 pt-2 border-t border-[var(--border)] items-center justify-between">
                <div className="flex flex-wrap gap-1">
                  {hub.pincode_coverage?.slice(0, 4).map((pin) => (
                    <Badge key={pin} variant="secondary" className="text-[10px] font-mono">{pin}</Badge>
                  ))}
                  {(hub.pincode_coverage?.length || 0) > 4 && (
                    <Badge variant="outline" className="text-[10px]">+{hub.pincode_coverage.length - 4}</Badge>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={() => openEdit(hub)} className="h-9 text-xs font-semibold">
                  Manage
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--surface)]">
        <Table>
          <TableHeader className="bg-[var(--surface2)]/70">
            <TableRow className="border-[var(--border)] hover:bg-transparent">
              <TableHead>Hub Name</TableHead>
              <TableHead>Manager</TableHead>
              <TableHead>Pincode Coverage</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="border-[var(--border)]">
                <TableCell colSpan={5} className="text-center py-8 text-[var(--muted)]">
                  No City Hubs found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((hub) => (
                <TableRow key={hub.id} className="border-[var(--border)] hover:bg-[var(--surface2)]/40">
                  <TableCell>
                    <div className="font-semibold text-[var(--text)]">{hub.name}</div>
                    {(hub as any).city_name && (
                      <div className="text-xs text-[var(--muted)] flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" /> {(hub as any).city_name}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium text-[var(--text)]">{hub.manager_name}</div>
                    <div className="text-xs font-mono text-[var(--muted)]">{hub.mobile_number}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {hub.pincode_coverage?.slice(0, 4).map((pin) => (
                        <Badge key={pin} variant="secondary" className="text-[10px] font-mono bg-[#EFF6FF] text-[#0057D9] border border-[#0057D9]/20 dark:bg-blue-950/40 dark:text-blue-300">
                          {pin}
                        </Badge>
                      ))}
                      {(hub.pincode_coverage?.length || 0) > 4 && (
                        <Badge variant="outline" className="text-[10px] font-mono">+{hub.pincode_coverage.length - 4}</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        hub.is_active !== false
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                      }
                    >
                      {hub.is_active !== false ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => openEdit(hub)} className="h-8 text-xs font-semibold">
                      Manage
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Hub Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--text)]">
                {form.id ? "Manage City Hub" : "Onboard New City Hub"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface2)] text-[var(--muted)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text)] mb-1">Hub Name *</label>
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Jaipur Central Distribution Hub"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">City *</label>
                  <Input
                    required
                    value={form.city_name}
                    onChange={(e) => setForm({ ...form, city_name: e.target.value })}
                    placeholder="Jaipur"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">Manager Name *</label>
                  <Input
                    required
                    value={form.manager_name}
                    onChange={(e) => setForm({ ...form, manager_name: e.target.value })}
                    placeholder="Full name"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">Mobile (10 digits) *</label>
                  <Input
                    required
                    value={form.mobile_number}
                    onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                    placeholder="9829012345"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">Stock Capacity</label>
                  <Input
                    type="number"
                    min={0}
                    value={form.stock_capacity}
                    onChange={(e) => setForm({ ...form, stock_capacity: e.target.value })}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[var(--text)] mb-1">Serviceable Pincodes (comma-separated) *</label>
                  <textarea
                    required
                    rows={3}
                    value={form.pincode_coverage}
                    onChange={(e) => setForm({ ...form, pincode_coverage: e.target.value })}
                    placeholder="302001, 302002, 302012, 302015"
                    className="w-full rounded-lg border border-[var(--border2)] bg-[var(--bg)] p-2.5 font-mono text-xs outline-none focus:border-[#0057D9]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-[var(--text)]">Hub Pin Location (click or drag pin)</label>
                    <span className="font-mono text-[10px] text-[var(--muted)]">
                      {(Number(form.latitude) || 26.9124).toFixed(5)}°N, {(Number(form.longitude) || 75.7873).toFixed(5)}°E
                    </span>
                  </div>
                  <div className="h-[190px] w-full rounded-xl overflow-hidden border border-[var(--border2)]">
                    <UnifiedMap
                      center={{
                        lat: Number(form.latitude) || 26.9124,
                        lng: Number(form.longitude) || 75.7873,
                      }}
                      zoom={13}
                      height="190px"
                      onMapClick={(lat, lng) =>
                        setForm((prev) => ({
                          ...prev,
                          latitude: lat.toFixed(6),
                          longitude: lng.toFixed(6),
                        }))
                      }
                      markers={[
                        {
                          id: "hub-pin",
                          lat: Number(form.latitude) || 26.9124,
                          lng: Number(form.longitude) || 75.7873,
                          color: "#0057D9",
                          draggable: true,
                          onDragEnd: (lat, lng) =>
                            setForm((prev) => ({
                              ...prev,
                              latitude: lat.toFixed(6),
                              longitude: lng.toFixed(6),
                            })),
                        },
                      ]}
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">Latitude</label>
                  <Input
                    type="number"
                    step="any"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">Longitude</label>
                  <Input
                    type="number"
                    step="any"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    className="font-mono"
                  />
                </div>
                {form.id && (
                  <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="rounded border-[var(--border2)]"
                    />
                    <span className="font-semibold text-[var(--text)]">Hub is Active (accepts live orders &amp; dispatch)</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="bg-[#0057D9] hover:bg-[#0044AD] text-white font-semibold">
                  {saving && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                  {form.id ? "Save Changes" : "Onboard Hub"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
