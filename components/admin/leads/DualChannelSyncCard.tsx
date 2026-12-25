"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  Check,
  Globe,
  Loader2,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getFriendlyBotStateLabel,
  normalizeIndianPhoneClient,
} from "@/lib/omnichannel/step-map";
import { extractErrorMessage, formatPincodeSafe } from "@/lib/utils";
import { Timestamp } from "@/components/shared/Timestamp";

interface DualChannelSyncCardProps {
  lead: Record<string, any>;
  isPaid: boolean;
  hasSiteVisit: boolean;
  onSynced?: () => void;
}

export function DualChannelSyncCard({
  lead,
  isPaid,
  hasSiteVisit,
  onSynced,
}: DualChannelSyncCardProps) {
  const [pushing, setPushing] = useState(false);
  const [copying, setCopying] = useState(false);

  const canonicalPhone = normalizeIndianPhoneClient(
    lead?.mobile_number || lead?.customer_mobile || lead?.billing_details?.phone || ""
  );
  const wz = lead?.wizard_answers || {};
  const waState = lead?.last_bot_state || null;
  const hasQuote = Boolean(
    lead?.latest_quote_id || lead?.last_quote_id || lead?.quoteId || Number(lead?.total_payable || 0) > 0
  );
  const hasWa = Boolean(
    waState ||
      lead?.last_whatsapp_at ||
      lead?.linked_whatsapp_phone ||
      lead?.channel === "whatsapp" ||
      (Array.isArray(lead?.channels_used) && lead.channels_used.includes("whatsapp"))
  );

  const camCount =
    Number(lead?.camera_count || wz?.camera_count || 0) ||
    Number(wz?.outdoor_camera_count || 0) +
      Number(wz?.indoor_camera_count || 0) +
      Number(wz?.wifi_camera_count || 0);
  const tech = String(
    lead?.technology_choice || wz?.technology_choice || wz?.technology_preference || wz?.technology || "—"
  );
  const storageDays = Number(wz?.recording_days || wz?.storage_days || 0);
  const pin = formatPincodeSafe(lead?.address?.pincode || wz?.lead_pincode || wz?.pincode);

  const steps = [
    { label: "Web Wizard", done: lead?.channel !== "whatsapp" || hasQuote, active: false },
    { label: "Quote Catalog", done: hasQuote, active: !hasQuote && !hasWa },
    { label: "WhatsApp Bot", done: hasWa && hasSiteVisit, active: hasWa && !isPaid && !hasSiteVisit },
    { label: "Site Survey", done: hasSiteVisit || isPaid, active: !hasSiteVisit && hasQuote && !hasWa && !isPaid },
    { label: "₹500 Token", done: isPaid, active: false },
    { label: "Installation", done: lead?.install_status === "completed", active: isPaid && lead?.install_status !== "completed" },
  ];

  const handlePushWebToBot = async () => {
    if (!canonicalPhone) {
      toast.error("No valid mobile number attached to this lead.");
      return;
    }
    setPushing(true);
    try {
      const res = await fetch("/api/admin/omnichannel/handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "push_web_to_bot",
          leadId: lead.leadId || lead.id,
          waPhone: canonicalPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      toast.success("Website specs pushed to WhatsApp Bot session.");
      onSynced?.();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setPushing(false);
    }
  };

  const handleCopyResume = async () => {
    setCopying(true);
    try {
      const res = await fetch("/api/admin/omnichannel/handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_resume_link",
          leadId: lead.leadId || lead.id,
          waPhone: canonicalPhone || null,
          toChannel: "web",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.resumeUrl) {
        toast.error(extractErrorMessage(data));
        return;
      }
      await navigator.clipboard?.writeText(data.resumeUrl).catch(() => {});
      toast.success(`Web resume link copied (#${data.code})`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] overflow-hidden">
      {/* 6-Step Unified Dual-Channel Stepper */}
      <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#0B0E14] overflow-x-auto">
        <div className="flex items-center justify-between gap-2 min-w-[620px]">
          {steps.map((st, idx) => (
            <div key={st.label} className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  st.done
                    ? "bg-[#0057D9] text-white"
                    : st.active
                      ? "bg-emerald-50 border-2 border-[#0F7B4D] text-[#0F7B4D] dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500"
                }`}
              >
                {st.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
              </span>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  st.done
                    ? "text-[#0F172A] dark:text-white"
                    : st.active
                      ? "text-[#0F7B4D] dark:text-emerald-300"
                      : "text-[#64748B] dark:text-zinc-500"
                }`}
              >
                {st.label}
              </span>
              {idx < steps.length - 1 && (
                <div className="w-5 h-px bg-[#CBD2DF] dark:bg-zinc-700" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Dual-Channel Side-by-Side Reconciliation */}
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4 text-[#0057D9]" />
              Dual-Channel Session Reconciliation
            </h3>
            <p className="text-[11px] font-mono text-[#64748B] dark:text-zinc-400">
              Canonical key: {canonicalPhone || "Pending mobile"}
              {lead?.last_sync_code ? ` · Sync #${lead.last_sync_code}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={copying}
              onClick={handleCopyResume}
              className="h-8 px-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {copying ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              Send Web Quote Link
            </Button>
            {canonicalPhone && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pushing}
                  onClick={handlePushWebToBot}
                  className="h-8 px-2.5 text-xs font-semibold whitespace-nowrap"
                >
                  {pushing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 mr-1 text-[#0F7B4D]" />
                  )}
                  Push Web Specs → Bot
                </Button>
                <Link href={`/admin/whatsapp?phone=${canonicalPhone}`}>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-2.5 text-xs font-semibold bg-[#0F7B4D] hover:bg-[#0B613C] text-white whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 mr-1" />
                    Open Chat
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {/* Website Snapshot */}
          <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 border-t-2 border-t-[#0057D9] p-3 space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-[#0057D9] dark:text-blue-400">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Website Session
              </span>
              <span className="text-[10px] font-mono text-[#64748B]">
                v{Number(lead?.state_version || 1)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 gap-x-3 text-[11px] pt-1">
              <span className="text-[#64748B]">Cameras</span>
              <span className="font-semibold text-[#0F172A] dark:text-white text-right">
                {camCount > 0 ? `${camCount} Cameras` : "—"}
              </span>
              <span className="text-[#64748B]">Technology</span>
              <span className="font-semibold text-[#0F172A] dark:text-white text-right">{tech}</span>
              <span className="text-[#64748B]">Storage</span>
              <span className="font-semibold text-[#0F172A] dark:text-white text-right">
                {storageDays > 0 ? `${storageDays} Days` : "—"}
              </span>
              <span className="text-[#64748B]">Pincode</span>
              <span className="font-mono font-semibold text-[#0F172A] dark:text-white text-right">
                {pin || "—"}
              </span>
              <span className="text-[#64748B]">Last Web Update</span>
              <span className="font-mono text-[10px] font-semibold text-[#0F172A] dark:text-white text-right">
                <Timestamp
                  value={lead?.updated_at || lead?.updatedAt || lead?.created_at || lead?.createdAt}
                  mode="compact"
                  fallback="—"
                />
              </span>
            </div>
          </div>

          {/* WhatsApp Bot Session */}
          <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 border-t-2 border-t-[#0F7B4D] p-3 space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-[#0F7B4D] dark:text-emerald-400">
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Bot Session
              </span>
              <span className="text-[10px] font-semibold uppercase text-[#64748B]">
                {String(lead?.preferred_language || "en")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 gap-x-3 text-[11px] pt-1">
              <span className="text-[#64748B]">Bot Step</span>
              <span className="font-semibold text-[#0F172A] dark:text-white text-right truncate">
                {waState ? getFriendlyBotStateLabel(waState) : "Not started"}
              </span>
              <span className="text-[#64748B]">Raw State</span>
              <span className="font-mono text-[10px] text-[#64748B] text-right truncate">
                {waState || "—"}
              </span>
              <span className="text-[#64748B]">Last WA Touch</span>
              <span className="font-mono text-[10px] font-semibold text-[#0F172A] dark:text-white text-right">
                {lead?.last_whatsapp_at ? (
                  <Timestamp value={lead.last_whatsapp_at} mode="compact" fallback="Active" />
                ) : (
                  "None yet"
                )}
              </span>
              <span className="text-[#64748B]">Auto-Sync</span>
              <span className="font-semibold text-[#0F7B4D] dark:text-emerald-400 text-right">
                Enabled ✓
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
