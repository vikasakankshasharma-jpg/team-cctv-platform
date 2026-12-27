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


export function PricingTab({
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
      <div className="mb-4 rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="text-xs text-blue-950 dark:text-blue-200">
          <span className="font-semibold">Looking for global markups, quotation matrices, or geo-surge rules?</span>{" "}
          <span className="text-blue-800/80 dark:text-blue-300/80">Use the live simulator and waterfall editor in Pricing &amp; Rules Studio.</span>
        </div>
        <Link
          href="/admin/pricing"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline shrink-0 whitespace-nowrap"
        >
          Open Pricing Studio <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Section: Pricing & Taxes */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-success/20 transition-all">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center text-success border border-success/20">
              <BadgePercent className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Pricing Engine</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Taxation & Global Rates</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">GST Compliance (%)</label>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  name="gst_rate"
                  value={formData.gst_rate}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Global Wire Rate</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">₹</span>
                <input 
                  required
                  type="number" 
                  name="wire_cost_per_meter"
                  value={formData.wire_cost_per_meter}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl pl-8 pr-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground text-[10px] font-medium uppercase tracking-wider">/ m</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Def. Cable / Cam</label>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  name="default_cable_length_per_camera"
                  value={formData.default_cable_length_per_camera || 20}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground text-[10px] font-medium uppercase tracking-wider">m</span>
              </div>
            </div>

            {/* SERVICES PRICING, COST & MARGIN MATRIX */}
            <div className="sm:col-span-2 lg:col-span-3 mt-2 pt-6 border-t border-border/70 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-4 rounded-xl border border-emerald-500/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shadow-sm">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground tracking-tight flex items-center gap-2">
                      Services Pricing, Cost & Margin Matrix
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                        Live Margin Engine
                      </span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Configure Customer Selling Rates and Technician Payouts. Real-time Gross Margin (%) and Profit (₹) automatically feed Quotation Analytics & Deal Desks.
                    </p>
                  </div>
                </div>
              </div>

              {/* Group 1: Turnkey Installation Services */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      1. Turnkey CCTV Installation (Wiring + Termination + Mounting + Testing)
                    </h4>
                  </div>
                  <span className="text-[10px] font-medium text-muted-foreground hidden sm:inline">
                    End-to-end full cabling installation
                  </span>
                </div>

                <div className="border border-border/80 rounded-xl overflow-hidden bg-card divide-y divide-border/60">
                  {/* Row: HD Turnkey */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        HD Camera Turnkey Installation
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Coaxial cabling, BNC/DC crimping, camera mounting, DVR angle focusing
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_hd_per_camera"
                            value={formData.labor_hd_per_camera ?? formData.labor_full_installation_rate ?? 400}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_hd_per_camera"
                            value={formData.cost_labor_hd_per_camera ?? 250}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_hd_per_camera ?? formData.labor_full_installation_rate ?? 400} 
                          cost={formData.cost_labor_hd_per_camera ?? 250} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: IP Turnkey */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        IP Camera Turnkey Installation
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Cat6 network cabling, RJ45 crimping, PoE testing, IP configuration & NVR bind
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_ip_per_camera"
                            value={formData.labor_ip_per_camera ?? 500}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_ip_per_camera"
                            value={formData.cost_labor_ip_per_camera ?? 300}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_ip_per_camera ?? 500} 
                          cost={formData.cost_labor_ip_per_camera ?? 300} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: Wireless Setup */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        Wireless / Wi-Fi Smart Camera Setup
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Doorstep bracket mounting, power cord routing, Wi-Fi pairing & mobile app setup
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_wireless_pro_per_camera"
                            value={formData.labor_wireless_pro_per_camera ?? 349}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_wireless_per_camera"
                            value={formData.cost_labor_wireless_per_camera ?? 200}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_wireless_pro_per_camera ?? 349} 
                          cost={formData.cost_labor_wireless_per_camera ?? 200} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: Conduit Laying */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        PVC Conduit / Casing-Capping Laying
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Surface pipe fixing, bends, saddles, fasteners & wire enclosure per running meter
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="conduit_cost_per_meter"
                            value={formData.conduit_cost_per_meter ?? 20}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ mtr</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_conduit_per_meter"
                            value={formData.cost_conduit_per_meter ?? 12}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ mtr</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.conduit_cost_per_meter ?? 20} 
                          cost={formData.cost_conduit_per_meter ?? 12} 
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Group 2: Fitting-Only Services */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      2. Fitting-Only Services (Site Already Cabled / No Cabling Required)
                    </h4>
                  </div>
                  <span className="text-[10px] font-medium text-muted-foreground hidden sm:inline">
                    Applies when cables pre-exist; small job threshold guarantees technician earnings
                  </span>
                </div>

                <div className="border border-border/80 rounded-xl overflow-hidden bg-card divide-y divide-border/60">
                  {/* Row: HD Fitting */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        HD Camera Fitting Only
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Mounting & connector termination on existing cables (camera count &gt; threshold)
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_hd_fitting_only"
                            value={formData.labor_hd_fitting_only ?? 200}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_hd_fitting_only"
                            value={formData.cost_labor_hd_fitting_only ?? 120}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_hd_fitting_only ?? 200} 
                          cost={formData.cost_labor_hd_fitting_only ?? 120} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: IP Fitting */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        IP Camera Fitting & Crimping Only
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Mounting, RJ45 re-crimping & PoE connection on existing Cat6 wiring
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_ip_fitting_only"
                            value={formData.labor_ip_fitting_only ?? 300}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_ip_fitting_only"
                            value={formData.cost_labor_ip_fitting_only ?? 180}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_ip_fitting_only ?? 300} 
                          cost={formData.cost_labor_ip_fitting_only ?? 180} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: Visit / Mobilization Charge */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        Site Visit & Mobilization Fee
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Covers travel, fuel & technician dispatch for fitting-only site visits
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_no_cabling_visit_charge"
                            value={formData.labor_no_cabling_visit_charge ?? 500}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">Flat</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_visit_charge"
                            value={formData.cost_labor_visit_charge ?? 300}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">Flat</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_no_cabling_visit_charge ?? 500} 
                          cost={formData.cost_labor_visit_charge ?? 300} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row: Small Job Flat Rate */}
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                    <div className="space-y-0.5 min-w-[220px]">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        Small Job Minimum Guarantee Rate
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          ≤ {formData.labor_no_cabling_small_job_threshold ?? 2} Cams
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                        <span>Threshold:</span>
                        <input
                          type="number"
                          name="labor_no_cabling_small_job_threshold"
                          value={formData.labor_no_cabling_small_job_threshold ?? 2}
                          onChange={handleChange}
                          className="w-14 bg-background border border-border text-foreground rounded px-1.5 py-0.5 text-[11px] font-semibold text-center"
                        />
                        <span>cams (replaces visit fee with flat per-camera minimum)</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="labor_no_cabling_small_job_rate"
                            value={formData.labor_no_cabling_small_job_rate ?? 500}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tech Cost:</span>
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                          <input 
                            type="number"
                            name="cost_labor_small_job_rate"
                            value={formData.cost_labor_small_job_rate ?? 350}
                            onChange={handleChange}
                            className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 outline-none text-xs font-semibold shadow-sm font-mono"
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-medium">/ cam</span>
                      </div>

                      <div className="min-w-[130px] flex justify-end">
                        <ServiceMarginBadge 
                          price={formData.labor_no_cabling_small_job_rate ?? 500} 
                          cost={formData.cost_labor_small_job_rate ?? 350} 
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <LockInExposureBanner
                  targetType="service"
                  serviceUpdates={{
                    visit_charge: Number(formData.visit_charge ?? 500),
                    travel_fee_payout_percent: Number(formData.travel_fee_payout_percent ?? 85),
                    labor_hd_per_camera: Number(formData.labor_hd_per_camera ?? 400),
                    cost_labor_hd_per_camera: Number(formData.cost_labor_hd_per_camera ?? 250),
                    labor_ip_per_camera: Number(formData.labor_ip_per_camera ?? 500),
                    cost_labor_ip_per_camera: Number(formData.cost_labor_ip_per_camera ?? 300),
                    labor_wireless_per_camera: Number(formData.labor_wireless_pro_per_camera ?? 350),
                    cost_labor_wireless_per_camera: Number(formData.cost_labor_wireless_per_camera ?? 200),
                    labor_no_cabling_visit_charge: Number(formData.labor_no_cabling_visit_charge ?? 500),
                    cost_labor_visit_charge: Number(formData.cost_labor_visit_charge ?? 300),
                  }}
                />
              </div>

              {/* Group 3: Site Difficulty Surcharges (0% Margin Pass-Through) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      3. Site Preparation & Difficulty Surcharges (0% Margin Pass-Through)
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                    Mandated ₹0 Margin Markup (100% Reimbursed to Field Technician)
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Master rates for physical site preparation challenges identified by installer/surveyor. 100% of collected surcharge is disbursed as technician payout.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* Ladder / Scaffolding */}
                  <div className="p-3 bg-muted/20 border border-border/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Ladder / Scaffolding Fee</span>
                      <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        0% Pass-Through
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                        <input 
                          required
                          type="number" 
                          name="ladderArrangementFee"
                          value={formData.site_preparation?.ladderArrangementFee ?? 500}
                          onChange={handleSitePrepChange}
                          className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-amber-500/20 outline-none text-xs font-semibold shadow-sm font-mono" 
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-medium">Flat / Site</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex justify-between">
                      <span>Tech Payout:</span>
                      <span className="font-mono font-semibold text-foreground">₹{formData.site_preparation?.ladderArrangementFee ?? 500}</span>
                    </div>
                  </div>

                  {/* Marble / Stone Drilling */}
                  <div className="p-3 bg-muted/20 border border-border/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Marble / Stone Drilling</span>
                      <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        0% Pass-Through
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                        <input 
                          required
                          type="number" 
                          name="marbleLaborSurcharge"
                          value={formData.site_preparation?.marbleLaborSurcharge ?? 400}
                          onChange={handleSitePrepChange}
                          className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-amber-500/20 outline-none text-xs font-semibold shadow-sm font-mono" 
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-medium">Flat / Site</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex justify-between">
                      <span>Tech Payout:</span>
                      <span className="font-mono font-semibold text-foreground">₹{formData.site_preparation?.marbleLaborSurcharge ?? 400}</span>
                    </div>
                  </div>

                  {/* Metal / Pole Installation */}
                  <div className="p-3 bg-muted/20 border border-border/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Metal / Pole Installation</span>
                      <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        0% Pass-Through
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                        <input 
                          required
                          type="number" 
                          name="metalInstallationSurcharge"
                          value={formData.site_preparation?.metalInstallationSurcharge ?? 200}
                          onChange={handleSitePrepChange}
                          className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-amber-500/20 outline-none text-xs font-semibold shadow-sm font-mono" 
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-medium">Flat / Site</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex justify-between">
                      <span>Tech Payout:</span>
                      <span className="font-mono font-semibold text-foreground">₹{formData.site_preparation?.metalInstallationSurcharge ?? 200}</span>
                    </div>
                  </div>

                  {/* Furnished Site Care */}
                  <div className="p-3 bg-muted/20 border border-border/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Furnished Site Care</span>
                      <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        0% Pass-Through
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                        <input 
                          required
                          type="number" 
                          name="furnishedSiteSurcharge"
                          value={formData.site_preparation?.furnishedSiteSurcharge ?? 300}
                          onChange={handleSitePrepChange}
                          className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-amber-500/20 outline-none text-xs font-semibold shadow-sm font-mono" 
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-medium">Flat / Site</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex justify-between">
                      <span>Tech Payout:</span>
                      <span className="font-mono font-semibold text-foreground">₹{formData.site_preparation?.furnishedSiteSurcharge ?? 300}</span>
                    </div>
                  </div>

                  {/* Heavy Wall Drilling */}
                  <div className="p-3 bg-muted/20 border border-border/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Heavy Wall Drilling</span>
                      <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        0% Pass-Through
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-xs">₹</span>
                        <input 
                          required
                          type="number" 
                          name="heavyWallDrillingSurcharge"
                          value={formData.site_preparation?.heavyWallDrillingSurcharge ?? 600}
                          onChange={handleSitePrepChange}
                          className="w-full bg-background border border-border text-foreground rounded-lg pl-6 pr-2 py-1.5 focus:ring-2 focus:ring-amber-500/20 outline-none text-xs font-semibold shadow-sm font-mono" 
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-medium">Flat / Site</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex justify-between">
                      <span>Tech Payout:</span>
                      <span className="font-mono font-semibold text-foreground">₹{formData.site_preparation?.heavyWallDrillingSurcharge ?? 600}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* NEW: Referral System */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Promoter Commission</label>
              <div className="relative">
                <input 
                 required
                  type="number" 
                  name="promoter_commission_percent"
                  value={formData.promoter_commission_percent || 2}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Customer Referral Discount</label>
              <div className="relative">
                <input 
                 required
                  type="number" 
                  name="customer_referral_discount_percent"
                  value={formData.customer_referral_discount_percent || 3}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
            </div>

            {/* Profit Waterfall Overhead & AMC Fulfillment Reserves */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">AMC Fulfillment Cost Reserve</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  name="amc_fulfillment_cost_percent"
                  value={formData.amc_fulfillment_cost_percent ?? 35}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Visit & support cost % on Paid/Free AMC (counted in Services)</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Payment Gateway MDR (+GST)</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  name="payment_gateway_fee_percent"
                  value={formData.payment_gateway_fee_percent ?? 2.36}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Razorpay / online PG fee fallback (2% + 18% GST = 2.36%)</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">1st-Yr Warranty Visit Reserve</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="20"
                  name="warranty_reserve_percent"
                  value={formData.warranty_reserve_percent ?? 2}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Hardware onsite RMA / service revisit reserve %</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Job Consumables & Local Porter</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  name="logistics_consumables_per_job"
                  value={formData.logistics_consumables_per_job ?? 150}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">₹</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Fasteners, tape, local conveyance reserve per installed job</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Technician Travel Payout Share</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="100"
                  name="travel_fee_payout_percent"
                  value={formData.travel_fee_payout_percent ?? 85}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-success/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">% of travel fee paid out to engineer</p>
            </div>

          </div>
        </div>

        {/* Section: EMI & Financing Controls */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground tracking-tight">EMI &amp; Financing Controls</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">
                Single source of truth for Razorpay EMI eligibility, bank rates &amp; No-Cost offers
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.emi_enabled !== false}
                onChange={(e) => setFormData((prev) => ({ ...prev, emi_enabled: e.target.checked }))}
                className="w-4 h-4 rounded border-border accent-primary"
              />
              <span>Show EMI Options</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Indicative Bank Rate (p.a.)</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="36"
                  name="emi_annual_interest_rate"
                  value={formData.emi_annual_interest_rate ?? 14}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Reducing-balance rate used in estimates (default 14%)</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Limited EMI Min Order</label>
              <div className="relative">
                <input
                  type="number"
                  min="500"
                  step="100"
                  name="emi_limited_min_amount"
                  value={formData.emi_limited_min_amount ?? 1000}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">₹</span>
              </div>
              <p className="text-[10px] text-muted-foreground">HDFC/Axio minimum; orders below hide EMI (default ₹1,000)</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Standard EMI Min Order</label>
              <div className="relative">
                <input
                  type="number"
                  min="1000"
                  step="500"
                  name="emi_min_order_amount"
                  value={formData.emi_min_order_amount ?? 3000}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">₹</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Multi-bank Axis/SBI/Kotak threshold (default ₹3,000)</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">No-Cost EMI Min Order</label>
              <div className="relative">
                <input
                  type="number"
                  min="1000"
                  step="500"
                  name="no_cost_emi_min_amount"
                  value={formData.no_cost_emi_min_amount ?? 5000}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium shadow-sm"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">₹</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Matches Razorpay Offer min amount (default ₹5,000)</p>
            </div>
          </div>

          <div className="mt-5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-start gap-2.5 text-xs text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.no_cost_emi_enabled === true}
                onChange={(e) => setFormData((prev) => ({ ...prev, no_cost_emi_enabled: e.target.checked }))}
                className="w-4 h-4 mt-0.5 rounded border-border accent-amber-600 shrink-0"
              />
              <span>
                <strong className="font-semibold">Advertise &ldquo;No-Cost EMI&rdquo; (3 &amp; 6 Months)</strong>
                <span className="block text-[11px] text-muted-foreground mt-0.5">
                  Enable ONLY after creating matching No-Cost EMI subvention offers in your Razorpay Dashboard. Merchant absorbs bank interest (~2.3%&ndash;5%) plus PG MDR.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Section: Component Margins & Hardware Markups (%) */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                <BadgePercent className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground tracking-tight">Hardware & Component Margins (%)</h2>
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Editable Quotation Engine Markups per Hardware Category & Brand</p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Margin Engine
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* HDD Standard */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Hard Disk Drive (HDD)</label>
                <span className="text-[10px] uppercase font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded">Standard</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_hdd"
                  value={formData.margin_hdd ?? 5}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Standard surveillance drives (WD Purple, Seagate SkyHawk)</p>
            </div>

            {/* HDD Budget */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Budget Brand HDD</label>
                <span className="text-[10px] uppercase font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded">Budget</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_hdd_budget"
                  value={formData.margin_hdd_budget ?? 10}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Entry-level / budget drives (Consistent, Zebronics, etc.)</p>
            </div>

            {/* CCTV Camera Standard */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">CCTV Cameras</label>
                <span className="text-[10px] uppercase font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded">Standard</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_cctv_camera"
                  value={formData.margin_cctv_camera ?? 15}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Mainstream camera brands (CP Plus, Hikvision, Dahua)</p>
            </div>

            {/* CCTV Camera Budget */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Budget Brand CCTV</label>
                <span className="text-[10px] uppercase font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded">Budget</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_cctv_camera_budget"
                  value={formData.margin_cctv_camera_budget ?? 30}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">White-label / budget cameras or entry-level HD packages</p>
            </div>

            {/* Recorders */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Recorders (DVR / NVR)</label>
                <span className="text-[10px] uppercase font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded">Core</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_recorder"
                  value={formData.margin_recorder ?? 15}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">4/8/16/32 Channel DVRs and NVRs</p>
            </div>

            {/* Junction PVC Box */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Junction PVC Box</label>
                <span className="text-[10px] uppercase font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">Accessory</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_junction_box"
                  value={formData.margin_junction_box ?? 50}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Weatherproof PVC Camera Junction Boxes</p>
            </div>

            {/* Connectors */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Connectors (BNC / DC / RJ45)</label>
                <span className="text-[10px] uppercase font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">Accessory</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_connectors"
                  value={formData.margin_connectors ?? 50}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Copper BNC, DC Pins, and RJ45 modular plugs</p>
            </div>

            {/* HDMI Cable */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">HDMI Cable</label>
                <span className="text-[10px] uppercase font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">Cabling</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_hdmi_cable"
                  value={formData.margin_hdmi_cable ?? 20}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Display interconnect cables (1.5m, 3m, 5m 4K HDMI)</p>
            </div>

            {/* Rack */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Server / DVR Rack</label>
                <span className="text-[10px] uppercase font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">Infrastructure</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_rack"
                  value={formData.margin_rack ?? 30}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">Wall-mount 2U, 4U, 6U DVR and networking racks</p>
            </div>

            {/* MicroSD Surveillance Cards */}
            <div className="space-y-2 p-4 rounded-xl bg-secondary/30 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">MicroSD Surveillance Cards</label>
                <span className="text-[10px] uppercase font-bold text-blue-500 bg-blue-500/10 px-2 py-0.5 rounded">Wireless Storage</span>
              </div>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  step="0.5"
                  name="margin_microsd"
                  value={formData.margin_microsd ?? 20}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-semibold text-base shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">%</span>
              </div>
              <p className="text-[10px] text-muted-foreground">High-Endurance MicroSD (SanDisk, WD Purple for Wi-Fi cameras)</p>
            </div>
          </div>
        </div>
        </div>
    </>
  );
}
