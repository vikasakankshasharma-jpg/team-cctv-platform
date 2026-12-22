"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Save, Loader2, CheckCircle2, ChevronDown } from "lucide-react";
import type { AppSettings } from "@/types";
import { updateSettings } from "@/app/actions/settings";
import { toast } from "sonner";
import { ActiveSessionsCard } from "@/components/admin/ActiveSessionsCard";
import { QuickLockSecurityCard } from "@/components/admin/QuickLockSecurityCard";
import { SETTINGS_TABS } from "@/components/admin/settings/settings-tabs";
import { CompanyTab } from "@/components/admin/settings/tabs/CompanyTab";
import { PricingTab } from "@/components/admin/settings/tabs/PricingTab";
import { CatalogTab } from "@/components/admin/settings/tabs/CatalogTab";
import { PdfTab } from "@/components/admin/settings/tabs/PdfTab";
import { SlaTab } from "@/components/admin/settings/tabs/SlaTab";
import { CommunicationsTab } from "@/components/admin/settings/tabs/CommunicationsTab";
import { SystemTab } from "@/components/admin/settings/tabs/SystemTab";

export { SETTINGS_TABS };

interface SettingsFormProps {
  initialSettings: AppSettings;
}

export function SettingsForm({ initialSettings }: SettingsFormProps) {
  const [formData, setFormData] = useState<AppSettings>({
    ...initialSettings,
    company_name: initialSettings.company_name ?? "TEAM CCTV",
    company_legal_name: initialSettings.company_legal_name ?? initialSettings.company_name ?? "TEAM CCTV",
    company_tagline: initialSettings.company_tagline ?? "Premium Security Solutions",
    company_logo_url: (initialSettings.company_logo_url && !initialSettings.company_logo_url.startsWith("C:") && !initialSettings.company_logo_url.includes("\\"))
      ? initialSettings.company_logo_url
      : "/logo-horizontal.jpg",
    pdf_logo_url: (initialSettings.pdf_logo_url && !initialSettings.pdf_logo_url.startsWith("C:") && !initialSettings.pdf_logo_url.includes("\\"))
      ? initialSettings.pdf_logo_url
      : "/logo-horizontal.jpg",
    company_address_line1: initialSettings.company_address_line1 ?? "",
    company_address_line2: initialSettings.company_address_line2 ?? "",
    company_city: initialSettings.company_city ?? "Jaipur",
    company_state: initialSettings.company_state ?? "Rajasthan",
    company_state_code: initialSettings.company_state_code ?? "08",
    company_pincode: initialSettings.company_pincode ?? "302001",
    company_gstin: initialSettings.company_gstin ?? "",
    company_pan: initialSettings.company_pan ?? "",
    company_phone: initialSettings.company_phone ?? "+91 97726 99395",
    company_email: initialSettings.company_email ?? "support@cctvquotation.com",
    company_website: initialSettings.company_website ?? "cctvquotation.com",
    bank_name: initialSettings.bank_name ?? "HDFC Bank",
    bank_account_name: initialSettings.bank_account_name ?? "TEAM CCTV SOLUTIONS",
    bank_account_no: initialSettings.bank_account_no ?? "50200062325372",
    bank_ifsc: initialSettings.bank_ifsc ?? "HDFC0001844",
    bank_branch: initialSettings.bank_branch ?? "Jaipur",
    bank_upi_id: initialSettings.bank_upi_id ?? "teamcctv@okhdfc",
    authorized_signatory_label: initialSettings.authorized_signatory_label ?? "Authorised Signatory — TEAM CCTV",
    jurisdiction_city: initialSettings.jurisdiction_city ?? "Jaipur",
    margin_hdd: initialSettings.margin_hdd ?? 5,
    margin_hdd_budget: initialSettings.margin_hdd_budget ?? 10,
    margin_cctv_camera: initialSettings.margin_cctv_camera ?? 15,
    margin_cctv_camera_budget: initialSettings.margin_cctv_camera_budget ?? 30,
    margin_recorder: initialSettings.margin_recorder ?? 15,
    margin_junction_box: initialSettings.margin_junction_box ?? 50,
    margin_connectors: initialSettings.margin_connectors ?? 50,
    margin_hdmi_cable: initialSettings.margin_hdmi_cable ?? 20,
    margin_rack: initialSettings.margin_rack ?? 30,
    margin_power_supply: initialSettings.margin_power_supply ?? 25,
    labor_hd_per_camera: initialSettings.labor_hd_per_camera ?? initialSettings.labor_full_installation_rate ?? 400,
    labor_full_installation_rate: initialSettings.labor_full_installation_rate ?? initialSettings.labor_hd_per_camera ?? 400,
    labor_ip_per_camera: initialSettings.labor_ip_per_camera ?? 500,
    labor_wireless_pro_per_camera: initialSettings.labor_wireless_pro_per_camera ?? 349,
    conduit_cost_per_meter: initialSettings.conduit_cost_per_meter ?? 20,
    labor_hd_fitting_only: initialSettings.labor_hd_fitting_only ?? 200,
    labor_ip_fitting_only: initialSettings.labor_ip_fitting_only ?? 300,
    labor_no_cabling_visit_charge: initialSettings.labor_no_cabling_visit_charge ?? 500,
    labor_no_cabling_small_job_threshold: initialSettings.labor_no_cabling_small_job_threshold ?? 2,
    labor_no_cabling_small_job_rate: initialSettings.labor_no_cabling_small_job_rate ?? 500,
    cost_labor_hd_per_camera: initialSettings.cost_labor_hd_per_camera ?? 250,
    cost_labor_ip_per_camera: initialSettings.cost_labor_ip_per_camera ?? 300,
    cost_labor_wireless_per_camera: initialSettings.cost_labor_wireless_per_camera ?? 200,
    cost_labor_hd_fitting_only: initialSettings.cost_labor_hd_fitting_only ?? 120,
    cost_labor_ip_fitting_only: initialSettings.cost_labor_ip_fitting_only ?? 180,
    cost_labor_visit_charge: initialSettings.cost_labor_visit_charge ?? 300,
    cost_labor_small_job_rate: initialSettings.cost_labor_small_job_rate ?? 350,
    cost_conduit_per_meter: initialSettings.cost_conduit_per_meter ?? 12,
    visit_charge: initialSettings.visit_charge ?? 500,
    min_amount_for_free_survey: initialSettings.min_amount_for_free_survey ?? 15000,
    small_order_surcharge_enabled: initialSettings.small_order_surcharge_enabled ?? true,
    cap_surcharge_at_shortfall: initialSettings.cap_surcharge_at_shortfall ?? true,
    waive_surcharge_for_wireless_diy: initialSettings.waive_surcharge_for_wireless_diy ?? true,
    paid_service_visit_charge: initialSettings.paid_service_visit_charge ?? 500,
    paid_service_min_free_amount: initialSettings.paid_service_min_free_amount ?? 15000,
    adjust_visit_fee_on_order: initialSettings.adjust_visit_fee_on_order ?? true,
    high_reach_fee: initialSettings.high_reach_fee ?? initialSettings.site_preparation?.ladderArrangementFee ?? 500,
    minimum_margin_threshold: initialSettings.minimum_margin_threshold ?? 15,
    site_preparation: {
      ladderArrangementFee: initialSettings.site_preparation?.ladderArrangementFee ?? initialSettings.high_reach_fee ?? 500,
      marbleLaborSurcharge: initialSettings.site_preparation?.marbleLaborSurcharge ?? 400,
      metalInstallationSurcharge: initialSettings.site_preparation?.metalInstallationSurcharge ?? 200,
      furnishedSiteSurcharge: initialSettings.site_preparation?.furnishedSiteSurcharge ?? 300,
      heavyWallDrillingSurcharge: initialSettings.site_preparation?.heavyWallDrillingSurcharge ?? 600,
    },
    tds_194c_individual_rate: initialSettings.tds_194c_individual_rate ?? 1,
    tds_194c_firm_rate: initialSettings.tds_194c_firm_rate ?? 2,
    tds_194c_single_threshold: initialSettings.tds_194c_single_threshold ?? 30000,
    tds_194c_annual_threshold: initialSettings.tds_194c_annual_threshold ?? 100000,
    tds_194h_rate: initialSettings.tds_194h_rate ?? 5,
    tds_194h_annual_threshold: initialSettings.tds_194h_annual_threshold ?? 15000,
    tds_penal_rate: initialSettings.tds_penal_rate ?? 20,
    default_sla_operating_hours: initialSettings.default_sla_operating_hours || {
      start_time: "10:00",
      end_time: "18:00",
      days_off: [0] // Sunday
    }
  });
  const [apiKeysText, setApiKeysText] = useState<string>(
    initialSettings.gemini_api_keys ? initialSettings.gemini_api_keys.join("\n") : ""
  );
  const [affordablePincodesText, setAffordablePincodesText] = useState<string>(
    initialSettings.affordable_pincodes ? initialSettings.affordable_pincodes.join(", ") : ""
  );
  const [brandTabsText, setBrandTabsText] = useState<string>(
    initialSettings.brand_tabs_order ? initialSettings.brand_tabs_order.join(", ") : "all, budget, cpplus, hikvision, dahua"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab");
  const validTabIds = SETTINGS_TABS.map(t => t.id);
  const initialTab = paramTab && validTabIds.includes(paramTab) ? paramTab : "company";
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tabId);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setShowSuccess(false);
    
    try {
      const payload = { ...formData };
      
      // Parse the local text state into the array before saving
      payload.gemini_api_keys = apiKeysText
        .split("\n")
        .map(k => k.trim())
        .filter(k => k.length > 0);

      payload.affordable_pincodes = affordablePincodesText
        .split(",")
        .map(p => p.trim())
        .filter(p => p.length > 0);
        
      payload.brand_tabs_order = brandTabsText
        .split(",")
        .map(p => p.trim().toLowerCase())
        .filter(p => p.length > 0);
        
      await updateSettings(payload);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (error) {
      console.error("Failed to update settings:", error);
      toast.error("Error saving settings. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const parsedVal = (name === 'company_gstin' || name === 'company_pan' || name === 'bank_ifsc')
      ? value.toUpperCase() 
      : (type === 'number' ? Number(value) : value);

    setFormData(prev => {
      const updated = {
        ...prev,
        [name]: parsedVal
      };
      // Synchronize HD full wiring rate across both keys
      if (name === 'labor_hd_per_camera') {
        updated.labor_full_installation_rate = Number(value);
      } else if (name === 'labor_full_installation_rate') {
        updated.labor_hd_per_camera = Number(value);
      }
      return updated;
    });
  };

  const handleSlaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      default_sla_operating_hours: {
        ...prev.default_sla_operating_hours!,
        [name]: value
      }
    }));
  };

  const handleSitePrepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const num = Number(value) || 0;
    setFormData(prev => ({
      ...prev,
      high_reach_fee: name === 'ladderArrangementFee' ? num : prev.high_reach_fee,
      site_preparation: {
        ...(prev.site_preparation || {}),
        [name]: num
      }
    }));
  };

  const toggleDayOff = (dayIndex: number) => {
    setFormData(prev => {
      const days = prev.default_sla_operating_hours?.days_off || [];
      const newDays = days.includes(dayIndex) 
        ? days.filter(d => d !== dayIndex) 
        : [...days, dayIndex];
      return {
        ...prev,
        default_sla_operating_hours: {
          ...prev.default_sla_operating_hours!,
          days_off: newDays
        }
      };
    });
  };

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const tabProps = {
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
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 animate-in fade-in duration-700 pb-28">
      
      {/* ── Settings Category Navigation Bar ── */}
      <div className="bg-card/90 backdrop-blur-md border border-border rounded-2xl p-2 sticky top-16 md:top-4 z-20 shadow-xs">
        {/* Mobile Dropdown Selector (visible on small mobile screens < 640px) */}
        <div className="sm:hidden mb-2 px-1">
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
            Configuration Category
          </label>
          <div className="relative">
            <select
              value={activeTab}
              onChange={(e) => handleTabChange(e.target.value)}
              className="w-full bg-background border border-border text-foreground font-semibold text-xs rounded-xl px-3 py-2.5 outline-none cursor-pointer appearance-none pr-8"
            >
              {SETTINGS_TABS.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Tab Strip — Wraps cleanly on desktop so all 8 tabs stay visible with zero cut-off */}
        <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible no-scrollbar py-1 px-1">
          {SETTINGS_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer min-h-[38px] border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>


      {activeTab === "company" && <CompanyTab {...tabProps} />}
      {activeTab === "pricing" && <PricingTab {...tabProps} />}
      {activeTab === "catalog" && <CatalogTab {...tabProps} />}
      {activeTab === "sla" && <SlaTab {...tabProps} />}
      {activeTab === "pdf" && <PdfTab {...tabProps} />}
      {activeTab === "communications" && <CommunicationsTab {...tabProps} />}
      {activeTab === "system" && <SystemTab {...tabProps} />}
      {activeTab === "security" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <QuickLockSecurityCard />
          <ActiveSessionsCard />
        </div>
      )}

      {/* Clean Docked Save Bar (No floating overlap) */}
      <div className="mt-6 rounded-xl bg-card border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
          <span className="truncate">
            <strong className="text-foreground font-semibold">
              {SETTINGS_TABS.find(t => t.id === activeTab)?.label}
            </strong>
            <span className="hidden sm:inline"> — Synced with live quotation engine</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {showSuccess && (
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-semibold bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Saved</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground px-4 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer min-h-[40px]"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{isSubmitting ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>
      </div>

    </form>
  );
}
