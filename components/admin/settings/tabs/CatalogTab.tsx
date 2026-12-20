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


export function CatalogTab({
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
          {/* Section: Brand Display Tabs */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Brand Tabs Display</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Control which brands are shown as tabs and in what order</p>
            </div>
          </div>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Visible Brands (Comma Separated)</label>
              <textarea 
                name="brandTabsText" 
                value={brandTabsText} 
                onChange={(e) => setBrandTabsText(e.target.value)}
                placeholder="all, budget, cpplus, hikvision, dahua"
                className="w-full h-16 bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm shadow-sm font-mono" 
              />
              <p className="text-[10px] text-muted-foreground ml-1">
                Enter exact brand keys (e.g. <code>all, budget, cpplus, hikvision, dahua, prama, trueview, secureye</code>). 
                Any brand NOT in this list will be completely hidden from the front-end tabs, even if products exist in the database.
              </p>
            </div>
          </div>
        </div>

        {/* Section: Brand Tier Management */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Brand Tier Management</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Control Profits & Display Names</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Budget Tier */}
            <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-muted-foreground animate-pulse" />
                <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Economy Multiplier (0.85x)</h3>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Label Prefix</label>
                <input 
                  type="text" 
                  name="tier_budget_label"
                  value={formData.tier_budget_label}
                  onChange={handleChange}
                  placeholder="VALUE:"
                  className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 outline-none transition-all font-medium text-xs shadow-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Multiplier <span className="text-primary">(0.85 = -15%)</span></label>
                <input 
                  type="number" 
                  step="0.01"
                  name="tier_budget_multiplier"
                  value={formData.tier_budget_multiplier}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-lg px-3 py-2 outline-none transition-all font-semibold text-sm shadow-sm"
                />
              </div>
            </div>

            {/* Recommended Tier */}
            <div className="space-y-4 p-5 rounded-xl bg-primary/5 border border-primary/20">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <h3 className="text-[11px] font-semibold text-primary uppercase tracking-wider">Standard Baseline (1.0x)</h3>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-primary/70 uppercase tracking-wider ml-1">Label Prefix</label>
                <input 
                  type="text" 
                  name="tier_recommended_label"
                  value={formData.tier_recommended_label}
                  onChange={handleChange}
                  placeholder="PROFESSIONAL:"
                  className="w-full bg-background border border-primary/20 text-foreground rounded-lg px-3 py-2 outline-none transition-all font-medium text-xs shadow-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-primary/70 uppercase tracking-wider ml-1">Multiplier <span className="text-muted-foreground">(1.0 = Base)</span></label>
                <input 
                  type="number" 
                  step="0.01"
                  name="tier_recommended_multiplier"
                  value={formData.tier_recommended_multiplier}
                  onChange={handleChange}
                  className="w-full bg-background border border-primary/20 text-foreground rounded-lg px-3 py-2 outline-none transition-all font-semibold text-sm shadow-sm"
                />
              </div>
            </div>

            {/* Premium Tier */}
            <div className="space-y-4 p-5 rounded-xl bg-indigo-500/5 border border-indigo-500/20">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                <h3 className="text-[11px] font-semibold text-indigo-500 uppercase tracking-wider">High-Resolution Multiplier</h3>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-indigo-500/70 uppercase tracking-wider ml-1">Label Prefix</label>
                <input 
                  type="text" 
                  name="tier_premium_label"
                  value={formData.tier_premium_label}
                  onChange={handleChange}
                  placeholder="ELITE:"
                  className="w-full bg-background border border-indigo-500/20 text-foreground rounded-lg px-3 py-2 outline-none transition-all font-medium text-xs shadow-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-indigo-500/70 uppercase tracking-wider ml-1">Multiplier <span className="text-primary">(1.25 = +25%)</span></label>
                <input 
                  type="number" 
                  step="0.01"
                  name="tier_premium_multiplier"
                  value={formData.tier_premium_multiplier}
                  onChange={handleChange}
                  className="w-full bg-background border border-indigo-500/20 text-foreground rounded-lg px-3 py-2 outline-none transition-all font-semibold text-sm shadow-sm"
                />
              </div>
            </div>
          </div>
        </div>
        </div>
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Section: Wireless & Smart Wi-Fi System Controls */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all space-y-6">
          <div className="flex items-center gap-3 pb-6 border-b border-border/80">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Wireless & Smart CCTV Controls</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">
                Manage MicroSD sizing, H.265 bitrates, and wireless installation labor rates
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Pro Fitting Charge (/Cam)</label>
              <div className="relative">
                <input 
                  type="number"
                  name="labor_wireless_pro_per_camera"
                  value={formData.labor_wireless_pro_per_camera ?? 349}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Doorstep wall-mount, power wire concealment & app pairing</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">2MP Daily GB (Continuous)</label>
              <input 
                type="number"
                step="0.5"
                name="bitrate_daily_gb_2mp"
                value={formData.bitrate_daily_gb_2mp ?? 8.0}
                onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm"
              />
              <p className="text-[10px] text-muted-foreground">GB written in 24 hours @ 1080p H.265</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">3MP / 4MP Daily GB (Continuous)</label>
              <input 
                type="number"
                step="0.5"
                name="bitrate_daily_gb_4mp"
                value={formData.bitrate_daily_gb_4mp ?? 14.0}
                onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm"
              />
              <p className="text-[10px] text-muted-foreground">GB written in 24 hours @ 2K H.265</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">5MP / 8MP Daily GB (Continuous)</label>
              <input 
                type="number"
                step="0.5"
                name="bitrate_daily_gb_8mp"
                value={formData.bitrate_daily_gb_8mp ?? 22.0}
                onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm"
              />
              <p className="text-[10px] text-muted-foreground">GB written in 24 hours @ 4K/Dual-Lens H.265</p>
            </div>
          </div>
        </div>
        </div>
    </>
  );
}
