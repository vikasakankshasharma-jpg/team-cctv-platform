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


export function SystemTab({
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
          {/* Section: AI & Enrichment */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
            <Zap className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-semibold text-foreground tracking-tight">AI & Enrichment Settings</h2>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Gemini API Keys & AI Limits</p>
          </div>
        </div>

        <div className="space-y-4 p-5 rounded-xl bg-secondary/30 border border-border">
          <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Gemini API Keys (For Auto-Rotation)</h3>
          <div className="space-y-2">
            <textarea 
              name="gemini_api_keys"
              value={apiKeysText}
              onChange={(e) => setApiKeysText(e.target.value)}
              placeholder="Paste one API key per line..."
              rows={4}
              className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/20 outline-none font-mono text-xs leading-relaxed whitespace-pre-wrap transition-all shadow-sm"
            />
            <p className="text-[10px] font-medium text-muted-foreground italic">If the AI enricher hits a rate limit, it will automatically switch to the next key. Add 3-4 free tier keys from Google AI Studio.</p>
          </div>
        </div>
      </div>

        {/* Section: System Infrastructure & Caching */}
        <div className="bg-card border border-border rounded-2xl p-6 md:p-8 shadow-sm group hover:border-primary/20 transition-all space-y-6">
          <div className="flex items-center gap-3 pb-6 border-b border-border/80">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground tracking-tight">System Infrastructure & Caching</h2>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Performance TTL & Authentication Gateways</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cache Performance (TTL)</label>
              <div className="relative">
                <input 
                  required
                  type="number" 
                  name="pricing_cache_ttl_seconds"
                  value={formData.pricing_cache_ttl_seconds}
                  onChange={handleChange}
                  className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm shadow-sm" 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">Seconds</span>
              </div>
              <p className="text-[10px] text-muted-foreground">How long saved prices stay ready before refreshing from the database.</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Primary OTP Gateway</label>
              <select
                name="otp_provider"
                value={formData.otp_provider}
                onChange={handleChange}
                className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-medium text-sm shadow-sm cursor-pointer"
              >
                <option value="firebase_phone">Firebase Phone Authentication (Default)</option>
              </select>
              <p className="text-[10px] text-muted-foreground">Provider used for lead verification and login OTPs.</p>
            </div>
          </div>
        </div>
        </div>
    </>
  );
}
