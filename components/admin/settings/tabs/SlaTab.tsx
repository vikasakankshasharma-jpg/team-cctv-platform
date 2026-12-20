"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Save, Settings2, Image as ImageIcon, Loader2, CheckCircle2,
  BadgePercent, Ruler, HardHat, MessageSquare, Zap, Building2,
  MapPin, Receipt, Phone, Globe, Landmark, ShieldCheck, Eye,
  Wifi, Wrench, Sparkles, TrendingUp, AlertTriangle, Clock,
  Package, ChevronDown, ArrowUpRight,
} from "lucide-react";
import { LockInExposureBanner } from "@/components/admin/LockInExposureBanner";
import { ServiceMarginBadge } from "@/components/admin/settings/ServiceMarginBadge";
import type { SettingsTabProps } from "./types";


export function SlaTab({
  formData,
  setFormData,
  handleChange,
  handleSlaChange,
  handleSitePrepChange,
  toggleDayOff,
  days: DAYS,
  apiKeysText,
  setApiKeysText,
  affordablePincodesText,
  setAffordablePincodesText,
  brandTabsText,
  setBrandTabsText,
}: SettingsTabProps) {
  return (
    <>
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Section: Service Level Agreements (SLA) */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-destructive/20 transition-all">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center text-destructive border border-destructive/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Service Level Agreements (SLA)</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Global Franchise Operating Hours</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
              <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Business Hours (24H Format)</h3>
              <div className="flex items-center gap-4">
                <div className="flex-1 space-y-1.5">
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Opening Time</label>
                  <input 
                    type="time" 
                    name="start_time"
                    value={formData.default_sla_operating_hours?.start_time || "10:00"}
                    onChange={handleSlaChange}
                    className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 outline-none transition-all font-medium text-sm shadow-sm"
                  />
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Closing Time</label>
                  <input 
                    type="time" 
                    name="end_time"
                    value={formData.default_sla_operating_hours?.end_time || "18:00"}
                    onChange={handleSlaChange}
                    className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 outline-none transition-all font-medium text-sm shadow-sm"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
              <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Weekly Days Off</h3>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day, idx) => {
                  const isOff = formData.default_sla_operating_hours?.days_off.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDayOff(idx)}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-all border ${
                        isOff 
                          ? 'bg-destructive/10 text-destructive border-destructive/20' 
                          : 'bg-background text-muted-foreground border-border hover:border-muted-foreground/50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
        </div>
        </div>

        {/* Section: Operational Mode & Emergency Kill Switch */}
        <div className="lg:col-span-2 bg-card border-2 border-primary/30 rounded-2xl p-4 md:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">System Operational Mode & Kill Switch</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Emergency Controls for Public Launch</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl bg-secondary/30 border border-border">
              <label className="text-xs font-bold uppercase tracking-wider block mb-2">System Mode</label>
              <select
                name="system_mode"
                value={formData.system_mode || "LIVE"}
                onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 text-sm font-semibold outline-none"
              >
                <option value="LIVE">🟢 LIVE (All public customer flows active)</option>
                <option value="MAINTENANCE">🟡 MAINTENANCE (Public site displays maintenance notice)</option>
              </select>
              <p className="text-[11px] text-muted-foreground mt-2">Switch to Maintenance to pause public intake during upgrades.</p>
            </div>

            <div className="p-5 rounded-xl bg-secondary/30 border border-border">
              <label className="text-xs font-bold uppercase tracking-wider block mb-2">Payments Gateway Switch</label>
              <select
                name="payments_enabled"
                value={formData.payments_enabled !== false ? "true" : "false"}
                onChange={(e) => setFormData(prev => ({ ...prev, payments_enabled: e.target.value === "true" }))}
                className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 text-sm font-semibold outline-none"
              >
                <option value="true">🟢 PAYMENTS ENABLED (Checkout & online advance active)</option>
                <option value="false">🔴 PAYMENTS DISABLED (Quotes generated & saved; online payment paused)</option>
              </select>
              <p className="text-[11px] text-muted-foreground mt-2">Allows quotation generation to continue while disabling online transactions.</p>
            </div>
          </div>
        </div>
        </div>
    </>
  );
}
