"use client";

import { useState } from "react";
import { QuoteSnapshot } from "@/types";
import { useTranslation } from "@/hooks/useTranslation";
import { getTodayIST, isPastDateIST } from "@/lib/date-utils";
import { toast } from "sonner";

export default function LeadIntelligencePanel({ 
  lead, 
  onUpdate 
}: { 
  lead: QuoteSnapshot, 
  onUpdate: () => void 
}) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  
  // Local state
  const [intentScore, setIntentScore] = useState(lead.intentScore || "Cold");
  
  const initialInstallationType = (() => {
    if (lead.installationType) return lead.installationType;
    const raw = String(
      (lead as any).installation_type || 
      lead.wizard_answers?.installation_type || 
      (lead as any).requirementSnapshot?.installation_type || 
      ""
    ).toLowerCase();
    if (raw.includes("addon") || raw.includes("expansion") || raw.includes("जोड़ना")) return "Addon";
    if (raw.includes("upgrade") || raw.includes("replacement")) return "Upgrade";
    if (raw.includes("repair") || raw.includes("service")) return "Repair";
    return "New";
  })();

  const [installationType, setInstallationType] = useState(initialInstallationType);
  const [expectedClosingDate, setExpectedClosingDate] = useState(lead.expectedClosingDate || "");
  const [probabilityPercent, setProbabilityPercent] = useState(lead.probabilityPercent || 0);
  const [expectedValue, setExpectedValue] = useState(
    lead.expectedValue || lead.pricingSnapshot?.finalPrice || lead.pricingSnapshot?.total_payable || 0
  );

  const handleSave = async () => {
    if (expectedClosingDate && isPastDateIST(expectedClosingDate)) {
      toast.error("Expected closing date cannot be in the past.");
      return;
    }
    setSaving(true);
    try {
      await fetch(`/api/crm/quotes/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intentScore,
          installationType,
          expectedClosingDate,
          probabilityPercent,
          expectedValue
        })
      });
      onUpdate();
    } catch (err) {
      console.error(err);
    }
    setSaving(false);
  };

  return (
    <div className="bg-card rounded-xl shadow-xs border border-border p-5">
      <h3 className="font-bold text-base text-foreground mb-4 border-b border-border pb-2.5 leading-snug">{t("adm_intel_title", "Lead Intelligence")}</h3>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">{t("adm_intel_intent", "Intent Score")}</label>
          <select 
            value={intentScore} 
            onChange={(e) => setIntentScore(e.target.value as any)}
            className="w-full h-9 px-2.5 border border-border bg-background text-foreground rounded-lg text-sm"
          >
            <option value="Cold">{t("adm_intel_cold", "Cold")}</option>
            <option value="Warm">{t("adm_intel_warm", "Warm")}</option>
            <option value="Hot">{t("adm_intel_hot", "Hot")}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">{t("adm_intel_prob", "Probability (%)")}</label>
          <input 
            type="number" 
            min="0" max="100"
            value={probabilityPercent} 
            onChange={(e) => setProbabilityPercent(Number(e.target.value))}
            className="w-full h-9 px-2.5 border border-border bg-background text-foreground rounded-lg text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">{t("adm_intel_inst_type", "Installation Type")}</label>
          <select 
            value={installationType} 
            onChange={(e) => setInstallationType(e.target.value as any)}
            className="w-full h-9 px-2.5 border border-border bg-background text-foreground rounded-lg text-sm"
          >
            <option value="New">{t("adm_intel_new_inst", "New Installation")}</option>
            <option value="Addon">{t("adm_intel_addon", "Add-on to Existing System")}</option>
            <option value="Upgrade">{t("adm_intel_upgrade", "Replace / Upgrade Old Setup")}</option>
            <option value="Repair">{t("adm_intel_repair", "Service & Repair")}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">{t("adm_intel_exp_close", "Expected Closing")}</label>
          <input 
            type="date" 
            min={getTodayIST()}
            value={expectedClosingDate} 
            onChange={(e) => setExpectedClosingDate(e.target.value)}
            className="w-full h-9 px-2.5 border border-border bg-background text-foreground rounded-lg text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-muted-foreground mb-1">{t("adm_intel_exp_amt", "Expected Pipeline Amount (₹)")}</label>
          <input 
            type="number" 
            value={expectedValue} 
            onChange={(e) => setExpectedValue(Number(e.target.value))}
            className="w-full h-9 px-2.5 border border-border bg-background rounded-lg font-bold text-foreground tabular-nums text-sm"
          />
        </div>
      </div>
      
      <button 
        onClick={handleSave} 
        disabled={saving}
        className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 whitespace-normal leading-snug transition-colors"
      >
        {saving ? t("adm_intel_saving", "Saving...") : t("adm_intel_save_btn", "Update Intelligence")}
      </button>
    </div>
  );
}
