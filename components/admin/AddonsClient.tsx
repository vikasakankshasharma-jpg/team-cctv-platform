"use client";

import { useState } from "react";
import { Plus, Pencil, Trash, Blocks } from "lucide-react";
import type { Addon } from "@/types";
import { AddonModal } from "./AddonModal";
import { PageHeader } from "./PageHeader";
import { createAddon, updateAddon, deleteAddon } from "@/app/actions/addons";
import { toast } from "sonner";

interface AddonsClientProps {
  initialAddons: (Addon & { technical_name?: string })[];
}

export function AddonsClient({ initialAddons }: AddonsClientProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAddon, setEditingAddon] = useState<(Addon & { technical_name?: string }) | null>(null);

  const handleCreateNew = () => {
    setEditingAddon(null);
    setIsModalOpen(true);
  };

  const handleEdit = (addon: Addon) => {
    setEditingAddon(addon);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete ${name}?`)) return;
    try {
      await deleteAddon(id);
      toast.success(`${name} deleted successfully`);
    } catch (error) {
      console.error("Failed to delete addon:", error);
      toast.error("Failed to delete addon");
    }
  };

  const handleSave = async (data: any) => {
    if (editingAddon?.id) {
      await updateAddon(editingAddon.id, data as any);
    } else {
      await createAddon(data as any);
    }
    setIsModalOpen(false);
  };

  return (
    <>
      <PageHeader
        icon={Blocks}
        title="Add-ons Manager"
        description="Configure optional or mandatory hardware upgrades for the pricing engine."
        badge={`${initialAddons.length} Items`}
        action={
          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg font-semibold text-xs transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Add-on
          </button>
        }
      />

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {initialAddons.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <Blocks className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">No Add-ons Yet</p>
            <p className="text-xs text-muted-foreground mt-1">Create your first add-on to begin.</p>
          </div>
        ) : (
          initialAddons.map((item) => {
            const gstPaid = Math.round(((item.price || item.unit_price || 0)) * (1 + (item.gst_rate ?? 18) / 100));
            return (
              <div key={item.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-foreground">{item.display_name}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {item.category && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 uppercase">{item.category}</span>
                      )}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-secondary text-muted-foreground border border-border">
                        HSN: {item.hsn_code || (item.category === "service" ? "9987" : "8525")}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-sm tabular-nums text-foreground">₹{gstPaid.toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-muted-foreground">GST Paid</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                      item.is_active
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                        : "bg-secondary text-muted-foreground border-border"
                    }`}>
                      {item.is_active ? "Active" : "Disabled"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {item.unit_multiplier === "camera_count" ? "Per Camera" : "Fixed"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => handleEdit(item)} className="h-9 w-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-primary" title="Edit">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => item.id && handleDelete(item.id, item.display_name)} className="h-9 w-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-destructive" title="Delete">
                      <Trash className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[11px] tracking-wider font-semibold">
              <tr>
                <th className="px-4 py-3">Add-on Name</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-center">Pricing Type</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {initialAddons.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-14 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center">
                        <Blocks className="w-6 h-6 text-muted-foreground" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-foreground font-bold text-base">No Add-ons Yet</p>
                        <p className="text-muted-foreground text-xs">Create your first hardware or service add-on to begin.</p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                initialAddons.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30 transition-colors group/row">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground text-sm leading-snug group-hover/row:text-primary transition-colors">{item.display_name}</div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {item.category && (
                          <span className="inline-flex items-center bg-primary/10 text-primary px-2 py-0.5 rounded text-[10px] font-semibold uppercase border border-primary/20">
                            {item.category}
                          </span>
                        )}
                        {item.category === "storage" && item.storage_type && (
                          <span className="inline-flex items-center bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded text-[10px] font-semibold uppercase border border-purple-200 dark:border-purple-800">
                            {item.storage_type}
                          </span>
                        )}
                        {item.hsn_code ? (
                          <span className="inline-flex items-center bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded text-[10px] font-mono font-semibold border border-emerald-200 dark:border-emerald-800">
                            HSN: {item.hsn_code}
                          </span>
                        ) : (
                          <span className="inline-flex items-center bg-secondary text-muted-foreground px-2 py-0.5 rounded text-[10px] font-mono border border-border">
                            HSN/SAC: {item.category === "service" ? "9987" : "8525"}
                          </span>
                        )}
                        {item.technical_name && (
                          <span className="text-[11px] text-muted-foreground font-mono">
                            • {item.technical_name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <div className="flex flex-col items-end">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-foreground text-sm">
                            ₹{Math.round(((item.price || item.unit_price || 0)) * (1 + (item.gst_rate ?? 18) / 100)).toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                            GST Paid
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground font-mono mt-0.5">
                          Base: ₹{(item.price || item.unit_price || 0).toLocaleString('en-IN')} ({item.gst_rate ?? 18}%)
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {item.unit_multiplier === "camera_count" ? (
                        <span className="inline-flex items-center bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-md text-[11px] font-semibold">
                          Per Camera
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs font-medium">Fixed Price</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {item.is_active ? (
                        <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 bg-secondary text-muted-foreground px-2.5 py-1 rounded-md text-[11px] font-semibold border border-border">
                          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                          Disabled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleEdit(item)}
                          className="w-8 h-8 rounded-lg bg-background border border-border text-muted-foreground hover:text-primary hover:border-primary/40 flex items-center justify-center transition-colors"
                          title="Edit Add-on"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => item.id && handleDelete(item.id, item.display_name)}
                          className="w-8 h-8 rounded-lg bg-background border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 flex items-center justify-center transition-colors"
                          title="Delete Add-on"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddonModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        addon={editingAddon}
        onSave={handleSave}
      />
    </>
  );
}

