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


export function CommunicationsTab({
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
          {/* Section: Communications */}
          <div className="bg-card border border-border rounded-2xl p-4 md:p-8 shadow-sm group hover:border-primary/20 transition-all">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-semibold text-foreground tracking-tight">WhatsApp Orchestration</h2>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">Automated Lead Communication Template</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-5 gap-8 items-start">
          <div className="lg:col-span-3 space-y-2">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider ml-1">Dynamic Message Payload</label>
            <textarea 
              required
              name="whatsapp_template"
              value={formData.whatsapp_template}
              onChange={handleChange}
              rows={8}
              className="w-full bg-background border border-border text-foreground rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/20 outline-none font-mono text-sm leading-relaxed whitespace-pre-wrap transition-all shadow-sm"
            />
          </div>
          
          <div className="lg:col-span-2 bg-secondary/30 border border-border p-6 rounded-xl space-y-6">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-primary uppercase tracking-wider ml-1">Admin Notification Mobile</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">+91</span>
                <input 
                  type="text" 
                  name="admin_notification_phone"
                  value={formData.admin_notification_phone || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, admin_notification_phone: e.target.value.replace(/\D/g, "") }))}
                  placeholder="97726 99395"
                  className="w-full bg-background border border-border text-foreground rounded-lg pl-10 pr-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all text-sm font-medium shadow-sm" 
                />
              </div>
              <p className="text-[10px] font-medium text-muted-foreground italic">Receives real-time alerts for new leads & bookings</p>
            </div>

            <h3 className="text-[11px] font-semibold text-primary uppercase tracking-wider pt-2">Available Injection Tokens</h3>
            <div className="grid gap-2">
              {[
                { token: "{{customer_name}}", desc: "Lead full name" },
                { token: "{{company_name}}", desc: "Defined brand name" },
                { token: "{{total_amount}}", desc: "Final payable quote" },
                { token: "{{pdf_url}}", desc: "Dynamic cloud PDF link" }
              ].map((item) => (
                <div key={item.token} className="flex items-center justify-between p-2 rounded-lg bg-background border border-border group/token shadow-sm">
                  <code className="text-xs font-semibold text-foreground group-hover/token:text-primary transition-colors tracking-wider">{item.token}</code>
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
        </div>
    </>
  );
}
