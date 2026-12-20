"use client";

import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeftRight, Check, Copy, MessageCircle, QrCode, X } from "lucide-react";
import { toast } from "sonner";
import { ContinueOnWhatsAppSheet } from "./ContinueOnWhatsAppSheet";

interface ContinuitySyncBarProps {
  leadId: string;
  customerName?: string | null;
  phone?: string | null;
  cameraSummary: string;
  techLabel: string;
  pincode?: string | null;
  language?: string;
  syncCodeFromUrl?: string | null;
  wizardAnswers: Record<string, any>;
}

export function ContinuitySyncBar({
  leadId,
  customerName,
  phone,
  cameraSummary,
  techLabel,
  pincode,
  language = "en",
  syncCodeFromUrl,
  wizardAnswers,
}: ContinuitySyncBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? window.location.href
      : `https://cctvquotation.com/quote/${leadId}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Quote link copied!");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  return (
    <>
      <div className="w-full bg-[#EFF6FF] dark:bg-blue-950/25 border-b border-[#BFDBFE] dark:border-blue-900/60">
        <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0057D9] dark:text-blue-300 whitespace-nowrap">
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              {syncCodeFromUrl
                ? `Resumed from WhatsApp (#${syncCodeFromUrl.toUpperCase()})`
                : "Progress Synced · Web ↔ WhatsApp"}
            </span>
            <div className="hidden sm:flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-white dark:bg-[#121721] border border-[#BFDBFE] dark:border-blue-900 text-[#0F172A] dark:text-zinc-200 font-medium whitespace-nowrap">
                {cameraSummary}
              </span>
              <span className="px-2 py-0.5 rounded bg-white dark:bg-[#121721] border border-[#BFDBFE] dark:border-blue-900 text-[#0F172A] dark:text-zinc-200 font-medium whitespace-nowrap">
                {techLabel}
              </span>
              {pincode && (
                <span className="px-2 py-0.5 rounded bg-white dark:bg-[#121721] border border-[#BFDBFE] dark:border-blue-900 text-[#0F172A] dark:text-zinc-200 font-mono font-medium whitespace-nowrap">
                  PIN {pincode}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1 text-[#0F7B4D] dark:text-emerald-300 font-semibold whitespace-nowrap">
              <Check className="w-3.5 h-3.5" /> Auto-saved
            </span>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="h-8 px-3 rounded-lg border border-[#0F7B4D]/40 bg-white dark:bg-[#121721] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[#0F7B4D] dark:text-emerald-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Continue on WhatsApp
            </button>
            <button
              type="button"
              onClick={handleCopyShare}
              className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-[#121721] hover:bg-[#F7F8FA] dark:hover:bg-zinc-900 text-[#0F172A] dark:text-white font-semibold items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0F7B4D]" /> : <Copy className="w-3.5 h-3.5" />}
              Copy Link
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              aria-label="Scan QR to open on phone"
              className="hidden md:inline-flex h-8 w-8 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-[#121721] hover:bg-[#F7F8FA] dark:hover:bg-zinc-900 text-[#0057D9] dark:text-blue-300 items-center justify-center cursor-pointer"
              title="Scan QR to open on phone"
            >
              <QrCode className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {qrOpen && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-xs bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-2xl p-5 text-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A] dark:text-white">Scan on Phone</span>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="inline-block p-3 bg-white rounded-xl border border-[#E2E6ED]">
              <QRCodeSVG value={shareUrl} size={156} level="M" />
            </div>
            <p className="text-xs text-[#64748B] dark:text-zinc-400">
              Open this exact Brand &amp; Resolution quotation on your phone without losing progress.
            </p>
          </div>
        </div>
      )}

      <ContinueOnWhatsAppSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        webStep={6}
        webPath="catalog"
        wizardAnswers={wizardAnswers}
        leadId={leadId}
        customerName={customerName}
        phone={phone}
        language={language}
        initialSyncCode={syncCodeFromUrl || null}
      />
    </>
  );
}
