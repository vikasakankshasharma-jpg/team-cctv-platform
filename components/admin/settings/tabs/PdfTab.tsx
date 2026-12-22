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


export function PdfTab({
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
          {/* Section: High-Fidelity Logic (PDF Alignment) */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-warning/20 transition-all">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center text-warning border border-warning/20">
              <Ruler className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">Technical Logic Alignment</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Real PDF Matching Parameters</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Max System Cameras</label>
              <input 
                type="number" name="max_supported_cameras" value={formData.max_supported_cameras} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Labor IP (/Cam)</label>
              <input 
                type="number" name="labor_ip_per_camera" value={formData.labor_ip_per_camera} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Labor HD (/Cam)</label>
              <input 
                type="number" name="labor_hd_per_camera" value={formData.labor_hd_per_camera} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Quote Validity (Days)</label>
              <input 
                type="number" name="quote_validity_days" value={formData.quote_validity_days} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
              <p className="text-[10px] text-muted-foreground ml-1">Recommended: 3 days during volatile HDD/RAM pricing so stale PDFs expire automatically.</p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Cable: IP Copper</label>
              <input 
                type="number" name="cable_copper_coated_ip" value={formData.cable_copper_coated_ip} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Cable: HD Copper</label>
              <input 
                type="number" name="cable_copper_coated_hd" value={formData.cable_copper_coated_hd} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Cable: Pure Copper</label>
              <input 
                type="number" name="cable_pure_copper" value={formData.cable_pure_copper} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Connector: RJ45 (Per Piece)</label>
              <input 
                type="number" name="connector_rj45_cost" value={formData.connector_rj45_cost} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Connector: BNC/DC (Per Set)</label>
              <input 
                type="number" name="connector_bnc_dc_cost" value={formData.connector_bnc_dc_cost} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Cable Overage (/mtr)</label>
              <input 
                type="number" name="cable_overage_per_mtr" value={formData.cable_overage_per_mtr} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Site Visit Charge (₹)</label>
              <input 
                type="number" name="visit_charge" value={formData.visit_charge ?? 500} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Min Order for Free Site Visit (₹)</label>
              <input 
                type="number" name="min_amount_for_free_survey" value={formData.min_amount_for_free_survey ?? 15000} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Paid Service Call Charge (₹)</label>
              <input 
                type="number" name="paid_service_visit_charge" value={formData.paid_service_visit_charge ?? 500} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Min Order for Free Service Call (₹)</label>
              <input 
                type="number" name="paid_service_min_free_amount" value={formData.paid_service_min_free_amount ?? 15000} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2 flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.adjust_visit_fee_on_order ?? true}
                  onChange={(e) => setFormData((prev: any) => ({ ...prev, adjust_visit_fee_on_order: e.target.checked }))}
                  className="w-4 h-4 rounded"
                />
                Adjust ₹{formData.visit_charge ?? 500} Visit Fee in Final ₹{Number(formData.min_amount_for_free_survey ?? 15000).toLocaleString("en-IN")}+ Order
              </label>
            </div>
            <div className="md:col-span-2 lg:col-span-4 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Small-Order Surcharge Governance</h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Applies identically on Catalog Cards, Instant Review, Final Quotation, PDF &amp; Razorpay checkout (₹0.00 drift).
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  Below ₹{Number(formData.min_amount_for_free_survey ?? 15000).toLocaleString("en-IN")} · Max ₹{formData.visit_charge ?? 500}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-background/80 border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.small_order_surcharge_enabled ?? true}
                    onChange={(e) => setFormData((prev: any) => ({ ...prev, small_order_surcharge_enabled: e.target.checked }))}
                    className="w-4 h-4 rounded mt-0.5 shrink-0"
                  />
                  <span className="text-xs leading-snug">
                    <strong className="block text-foreground">Enable Small-Order Surcharge</strong>
                    <span className="text-[11px] text-muted-foreground">Auto-charge below the minimum order threshold.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-background/80 border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.cap_surcharge_at_shortfall ?? true}
                    onChange={(e) => setFormData((prev: any) => ({ ...prev, cap_surcharge_at_shortfall: e.target.checked }))}
                    className="w-4 h-4 rounded mt-0.5 shrink-0"
                  />
                  <span className="text-xs leading-snug">
                    <strong className="block text-foreground">Cap at Shortfall (Recommended)</strong>
                    <span className="text-[11px] text-muted-foreground">E.g. ₹14,800 pays ₹200 (₹15,000), never ₹15,300.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-background/80 border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.waive_surcharge_for_wireless_diy ?? true}
                    onChange={(e) => setFormData((prev: any) => ({ ...prev, waive_surcharge_for_wireless_diy: e.target.checked }))}
                    className="w-4 h-4 rounded mt-0.5 shrink-0"
                  />
                  <span className="text-xs leading-snug">
                    <strong className="block text-foreground">Waive for Wireless DIY</strong>
                    <span className="text-[11px] text-muted-foreground">₹0 surcharge when no engineer visit is booked.</span>
                  </span>
                </label>
              </div>
            </div>
            <div className="space-y-2 md:col-span-2 lg:col-span-4">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Hub Coverage Pincodes (Free Site Survey Zone) - Comma Separated</label>
              <textarea 
                name="affordablePincodesText" 
                value={affordablePincodesText} 
                onChange={(e) => setAffordablePincodesText(e.target.value)}
                placeholder="302001, 302002, 302003, 302012"
                className="w-full h-16 bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium text-sm shadow-sm font-mono" 
              />
              <p className="text-[10px] text-muted-foreground">Governs Site Visit hub eligibility only. Use Geo-Pricing Rules for explicit pincode/city travel fees.</p>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">AMC 1 Year (%)</label>
              <input 
                type="number" name="amc_1yr_pct" value={formData.amc_1yr_pct} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">AMC 2 Year (%)</label>
              <input 
                type="number" name="amc_2yr_pct" value={formData.amc_2yr_pct} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">AMC 3 Year (%)</label>
              <input 
                type="number" name="amc_3yr_pct" value={formData.amc_3yr_pct} onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-warning/20 outline-none transition-all font-medium" 
              />
            </div>
          </div>
        </div>
        </div>
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Section: PDF Generation */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
            <Settings2 className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-semibold text-foreground tracking-tight">PDF Quotation Generator</h2>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Customize Downloadable Quotations</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-8 items-start">
          <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
            <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">PDF Header Logo</h3>
            <div className="space-y-2">
              <input 
                type="text" 
                name="pdf_logo_url"
                value={formData.pdf_logo_url || ""}
                onChange={handleChange}
                placeholder="/logo-horizontal.jpg (Recommended) or leave blank"
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all text-xs font-mono shadow-sm" 
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, pdf_logo_url: "/logo-horizontal.jpg" }))}
                  className="px-2.5 py-1 rounded-lg bg-background border border-border text-[10px] font-semibold text-primary hover:bg-primary/10 transition-all cursor-pointer"
                >
                  Set Horizontal Banner
                </button>
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, pdf_logo_url: "/logo-square.jpg" }))}
                  className="px-2.5 py-1 rounded-lg bg-background border border-border text-[10px] font-semibold text-foreground hover:bg-secondary transition-all cursor-pointer"
                >
                  Set Square Logo
                </button>
              </div>
              <p className="text-[10px] font-medium text-muted-foreground italic">Prints at top-left of every generated PDF Quotation & Invoice.</p>
            </div>
          </div>

          <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
            <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Bank Details</h3>
            <div className="space-y-2">
              <textarea 
                name="bank_details"
                value={formData.bank_details || ""}
                onChange={handleChange}
                placeholder="A/c Name: TEAM CCTV\nA/c No: 5020...\nIFSC: HDFC...\nUPI ID: teamcctv@okhdfc"
                rows={5}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/20 outline-none font-mono text-xs leading-relaxed whitespace-pre-wrap transition-all shadow-sm"
              />
              <p className="text-[10px] font-medium text-muted-foreground italic">Printed on TAX INVOICE for payment collection.</p>
            </div>
          </div>
          
          <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
            <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Terms & Conditions</h3>
            <div className="space-y-2">
              <textarea 
                name="pdf_terms"
                value={formData.pdf_terms || ""}
                onChange={handleChange}
                placeholder="1. Estimate only (not a Tax Invoice); valid for 3 days...\n2. 1-Year AMC included..."
                rows={5}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/20 outline-none font-mono text-xs leading-relaxed whitespace-pre-wrap transition-all shadow-sm"
              />
              <p className="text-[10px] font-medium text-muted-foreground italic">This text prints at the footer of every generated PDF</p>
            </div>
          </div>
        </div>
        </div>
        </div>
    </>
  );
}
