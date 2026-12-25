"use client";

import { useState } from "react";
import {
  Users, MapPin, Plus, Trash2, Save, ShieldCheck, UserPlus, Globe, Search,
  Loader2, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, Check, Pencil,
  X, Map as MapIcon, CircleDot, Hexagon, Maximize2, Minimize2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FieldTerritoryEditor } from "@/components/admin/team/FieldTerritoryEditor";
import { DEFAULT_WORKING_HOURS } from "@/lib/geo/field-dispatch";

export interface EditAgentModalProps {
  handleUpdateSalesperson: any;
  zones: any;
  isSaving: any;
  editingSalesperson: any;
  setEditingSalesperson: any;
}

export function EditAgentModal(props: EditAgentModalProps) {
  const { zones, isSaving, editingSalesperson, setEditingSalesperson, handleUpdateSalesperson } = props;
  const [showTerritoryEditor, setShowTerritoryEditor] = useState(false);
  return (
    <>
      {editingSalesperson && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setEditingSalesperson(null)} />
          <div className="relative bg-card w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl p-6 shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-xl font-semibold text-foreground tracking-tight">Edit Agent Information</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Update salesperson credentials, base pin, working hours, and discount limits.
                </p>
              </div>
              <Badge className="bg-[#0F7B4D]/10 text-[#0F7B4D] border border-[#0F7B4D]/30 text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3 mr-1" /> In-House Staff Only
              </Badge>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Full Name</label>
                <Input 
                  type="text" 
                  value={editingSalesperson.name || ""} 
                  onChange={e => setEditingSalesperson((prev: any) => prev ? ({ ...prev, name: e.target.value }) : null)}
                  placeholder="e.g. Vikas Kumar Sharma"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Mobile (WhatsApp for OTP)</label>
                <Input 
                  type="tel" 
                  value={editingSalesperson.mobile_number || ""} 
                  onChange={e => setEditingSalesperson((prev: any) => prev ? ({ ...prev, mobile_number: e.target.value }) : null)}
                  placeholder="e.g. 9876543210"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Google Email (for 1-Click Google Sign-In)</label>
                <Input 
                  type="email" 
                  value={editingSalesperson.email || ""} 
                  onChange={e => setEditingSalesperson((prev: any) => prev ? ({ ...prev, email: e.target.value }) : null)}
                  placeholder="e.g. agent@gmail.com"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Max Discount % (Optional)</label>
                <Input 
                  type="number" 
                  min="0"
                  max="100"
                  value={editingSalesperson.max_discount_approval_percent ?? ""} 
                  onChange={e => setEditingSalesperson((prev: any) => prev ? ({ ...prev, max_discount_approval_percent: parseFloat(e.target.value) || 0 }) : null)}
                  placeholder="e.g. 10"
                />
                <p className="text-[10px] text-muted-foreground mt-1">Maximum discount this salesperson can approve in the Manual Quote Builder.</p>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Account Status</label>
                <div className="flex gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setEditingSalesperson((prev: any) => prev ? ({ ...prev, is_active: true }) : null)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      editingSalesperson.is_active 
                        ? 'bg-success/15 border-success text-success shadow-sm' 
                        : 'bg-secondary border-border text-muted-foreground hover:bg-secondary/80'
                    }`}
                  >
                    Online / Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSalesperson((prev: any) => prev ? ({ ...prev, is_active: false }) : null)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      !editingSalesperson.is_active 
                        ? 'bg-destructive/15 border-destructive text-destructive shadow-sm' 
                        : 'bg-secondary border-border text-muted-foreground hover:bg-secondary/80'
                    }`}
                  >
                    Offline / Deactivated
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                  Optional Reusable Zone Presets <span className="text-[11px] font-normal text-muted-foreground lowercase">(optional)</span>
                </label>
                {zones.length === 0 ? (
                  <div className="p-3 bg-muted/40 rounded-xl border border-dashed border-border text-xs text-muted-foreground mt-2">
                    No zone presets saved yet. Leave blank for unrestricted city-wide access, or pin a personal base location below.
                  </div>
                ) : (
                  <>
                    <p className="text-[11px] text-muted-foreground mt-1 mb-2">
                      Select presets to restrict this agent, or leave unselected for unrestricted access across all territories.
                    </p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {zones.map((z: any) => {
                        const isSelected = editingSalesperson.assigned_zone_ids?.includes(z.id!);
                        return (
                          <button 
                            key={z.id}
                            type="button"
                            onClick={() => {
                              const current = editingSalesperson.assigned_zone_ids || [];
                              if (isSelected) {
                                setEditingSalesperson((prev: any) => prev ? ({ ...prev, assigned_zone_ids: current.filter((id: any) => id !== z.id) }) : null);
                              } else {
                                setEditingSalesperson((prev: any) => prev ? ({ ...prev, assigned_zone_ids: [...current, z.id!] }) : null);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all border ${isSelected ? 'bg-primary border-primary text-primary-foreground shadow-sm' : 'bg-secondary border-border text-muted-foreground hover:bg-secondary/80'}`}
                          >
                            {z.name}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Optional Personal Base Pin, 2-Ring Radius & Working Hours */}
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setShowTerritoryEditor((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-foreground hover:text-primary cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0057D9]" />
                    Personal Base Pin, Radius &amp; Daytime Working Hours
                    {editingSalesperson.territory?.base_coordinates?.lat && (
                      <Badge variant="outline" className="text-[9px] ml-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                        Pinned
                      </Badge>
                    )}
                  </span>
                  {showTerritoryEditor ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showTerritoryEditor && (
                  <div className="mt-3">
                    <FieldTerritoryEditor
                      mode="salesperson"
                      pinColor="#6D28D9"
                      territory={editingSalesperson.territory || {}}
                      onTerritoryChange={(t) =>
                        setEditingSalesperson((prev: any) => (prev ? { ...prev, territory: t } : null))
                      }
                      workingHours={editingSalesperson.working_hours || DEFAULT_WORKING_HOURS}
                      onWorkingHoursChange={(wh) =>
                        setEditingSalesperson((prev: any) => (prev ? { ...prev, working_hours: wh } : null))
                      }
                      dailyCapacity={editingSalesperson.daily_capacity ?? null}
                      onDailyCapacityChange={(c) =>
                        setEditingSalesperson((prev: any) => (prev ? { ...prev, daily_capacity: c } : null))
                      }
                      availabilityStatus={editingSalesperson.availability_status || "available"}
                      onAvailabilityStatusChange={(st) =>
                        setEditingSalesperson((prev: any) => (prev ? { ...prev, availability_status: st } : null))
                      }
                      selectedPincodes={editingSalesperson.assigned_pincodes || []}
                      onSelectedPincodesChange={(pins) =>
                        setEditingSalesperson((prev: any) =>
                          prev
                            ? {
                                ...prev,
                                assigned_pincodes: pins,
                                territory: {
                                  ...(prev.territory || {}),
                                  allowed_pincodes: pins,
                                  coverage_type:
                                    prev.territory?.base_coordinates?.lat && pins.length > 0
                                      ? "hybrid"
                                      : prev.territory?.base_coordinates?.lat
                                      ? "radius"
                                      : "pincodes",
                                },
                              }
                            : null
                        )
                      }
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  onClick={handleUpdateSalesperson}
                  disabled={isSaving}
                  className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-sm active:scale-95"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
                </button>
                <button 
                  onClick={() => setEditingSalesperson(null)}
                  className="px-6 bg-secondary text-secondary-foreground font-semibold text-sm rounded-xl hover:bg-secondary/80 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
