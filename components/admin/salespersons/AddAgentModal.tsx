"use client";

import { useState } from "react";
import { Users, MapPin, Plus, Trash2, Save, ShieldCheck, UserPlus, Globe, Search,
  Loader2, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, Check, Pencil,
  X, Map as MapIcon, CircleDot, Hexagon, Maximize2, Minimize2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FieldTerritoryEditor } from "@/components/admin/team/FieldTerritoryEditor";
import { DEFAULT_WORKING_HOURS } from "@/lib/geo/field-dispatch";

export interface AddAgentModalProps {
  handleAddSalesperson: any;
  zones: any;
  isSaving: any;
  showAddSalesperson: any;
  setShowAddSalesperson: any;
  newSalesperson: any;
  setNewSalesperson: any;
}

export function AddAgentModal(props: AddAgentModalProps) {
  const { zones, isSaving, showAddSalesperson, setShowAddSalesperson, newSalesperson, setNewSalesperson, handleAddSalesperson } = props;
  const [showTerritoryEditor, setShowTerritoryEditor] = useState(false);
  return (
    <>
      {showAddSalesperson && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setShowAddSalesperson(false)} />
          <div className="relative bg-card w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl p-6 shadow-lg border border-border animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-xl font-semibold text-foreground tracking-tight">Deploy New Agent</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Sales team appointments are strictly internal company staff.</p>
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
                  value={newSalesperson.name || ""} 
                  onChange={e => setNewSalesperson((prev: any) => ({...prev, name: e.target.value}))}
                  placeholder="e.g. Rahul Sharma"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Mobile (WhatsApp for OTP)</label>
                <Input 
                  type="tel" 
                  value={newSalesperson.mobile_number || ""} 
                  onChange={e => setNewSalesperson((prev: any) => ({...prev, mobile_number: e.target.value}))}
                  placeholder="10-digit mobile"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Google Email (for 1-Click Google Sign-In)</label>
                <Input 
                  type="email" 
                  value={newSalesperson.email || ""} 
                  onChange={e => setNewSalesperson((prev: any) => ({...prev, email: e.target.value}))}
                  placeholder="agent@gmail.com"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Max Discount % (Optional)</label>
                <Input 
                  type="number" 
                  min="0"
                  max="100"
                  value={newSalesperson.max_discount_approval_percent || ""} 
                  onChange={e => setNewSalesperson((prev: any) => ({...prev, max_discount_approval_percent: parseFloat(e.target.value) || 0}))}
                  placeholder="e.g. 10"
                />
                <p className="text-[10px] text-muted-foreground mt-1">Maximum discount this salesperson can approve in the Manual Quote Builder.</p>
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
                    const isSelected = newSalesperson.assigned_zone_ids?.includes(z.id!);
                    return (
                      <button 
                        key={z.id}
                        type="button"
                        onClick={() => {
                          const current = newSalesperson.assigned_zone_ids || [];
                          if (isSelected) {
                            setNewSalesperson((prev: any) => ({...prev, assigned_zone_ids: current.filter((id: any) => id !== z.id)}));
                          } else {
                            setNewSalesperson((prev: any) => ({...prev, assigned_zone_ids: [...current, z.id!]}));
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
                    Personal Base Pin, Radius &amp; Daytime Working Hours (Optional)
                  </span>
                  {showTerritoryEditor ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showTerritoryEditor && (
                  <div className="mt-3">
                    <FieldTerritoryEditor
                      mode="salesperson"
                      pinColor="#6D28D9"
                      territory={newSalesperson.territory || {}}
                      onTerritoryChange={(t) => setNewSalesperson((prev: any) => ({ ...prev, territory: t }))}
                      workingHours={newSalesperson.working_hours || DEFAULT_WORKING_HOURS}
                      onWorkingHoursChange={(wh) => setNewSalesperson((prev: any) => ({ ...prev, working_hours: wh }))}
                      dailyCapacity={newSalesperson.daily_capacity ?? null}
                      onDailyCapacityChange={(c) => setNewSalesperson((prev: any) => ({ ...prev, daily_capacity: c }))}
                      availabilityStatus={newSalesperson.availability_status || "available"}
                      onAvailabilityStatusChange={(st) => setNewSalesperson((prev: any) => ({ ...prev, availability_status: st }))}
                      selectedPincodes={newSalesperson.assigned_pincodes || []}
                      onSelectedPincodesChange={(pins) => setNewSalesperson((prev: any) => ({ ...prev, assigned_pincodes: pins }))}
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  onClick={handleAddSalesperson}
                  disabled={isSaving}
                  className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-sm active:scale-95"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Deploy Agent
                </button>
                <button 
                  onClick={() => setShowAddSalesperson(false)}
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
