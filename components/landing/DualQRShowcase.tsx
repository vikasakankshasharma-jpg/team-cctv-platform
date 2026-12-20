"use client";

import { useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";

const WEBSITE_WIZARD_URL = "https://cctvquotation.com/wizard";
const WHATSAPP_JOURNEY_URL = "https://cctvquotation.com/wa/HOME";

export function DualQRShowcase() {
  const { t } = useTranslation();
  const [copiedKey, setCopiedKey] = useState<"web" | "wa" | null>(null);

  const handleCopy = async (key: "web" | "wa", url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      toast.success(`${label} link copied`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Unable to copy link automatically");
    }
  };

  return (
    <section
      id="quick-qr-start"
      className="px-4 sm:px-6 py-10 bg-white/80 dark:bg-slate-950/60 border-y border-slate-200/80 dark:border-white/10 transition-colors"
    >
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-7">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-xs font-semibold mb-2.5">
            <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{t("dual_qr_badge", "Website Builder & WhatsApp Bot")}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t("dual_qr_heading", "Start Your Free CCTV Quotation — On Website or WhatsApp")}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            {t("dual_qr_subheading", "Compare verified brands side-by-side online or get a 3-step PDF rate card on WhatsApp — 18% GST-Paid transparent rates on both.")}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Card 1: Website Instant Quotation */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-xs">
            <div className="hidden md:flex shrink-0 bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex-col items-center">
              <QRCodeSVG value={WEBSITE_WIZARD_URL} size={136} level="M" includeMargin={false} />
              <span className="mt-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-600">
                {t("dual_qr_scan_web", "Scan on Phone")}
              </span>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0 w-full">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-semibold">
                <Globe className="w-3.5 h-3.5" />
                <span>{t("dual_qr_web_badge", "Website Quote Builder")}</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {t("dual_qr_web_title", "Interactive Website Quotation")}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t("dual_qr_web_desc", "Compare genuine brands (CP Plus, Hikvision, Dahua, Prama, Trueview) side-by-side and download an instant GST-paid PDF.")}
              </p>

              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate bg-white dark:bg-black/30 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-white/10">
                cctvquotation.com/wizard
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <Link
                  href="/wizard"
                  className="px-4 py-2.5 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <span>{t("dual_qr_start_web", "Start on Website")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => handleCopy("web", WEBSITE_WIZARD_URL, "Website Quote")}
                  className="px-3 py-2.5 min-h-[44px] rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-white/15 transition-colors"
                >
                  {copiedKey === "web" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t("dual_qr_copied", "Copied")}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t("dual_qr_copy", "Copy Link")}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: WhatsApp Bot Instant Quotation */}
          <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-xs">
            <div className="hidden md:flex shrink-0 bg-white p-3 rounded-xl border border-emerald-200 shadow-xs flex-col items-center">
              <QRCodeSVG value={WHATSAPP_JOURNEY_URL} size={136} level="M" includeMargin={false} />
              <span className="mt-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                {t("dual_qr_scan_wa", "Scan on WhatsApp")}
              </span>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0 w-full">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t("dual_qr_wa_badge", "WhatsApp Quote Bot (+91 99825 49315)")}</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {t("dual_qr_wa_title", "Start Quotation on WhatsApp")}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t("dual_qr_wa_desc", "Answer 3 simple questions in 11 Indian languages (English, Hindi, Tamil, Telugu, Marathi & more) to receive an official WhatsApp PDF quote.")}
              </p>

              <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 truncate bg-white dark:bg-black/30 px-2.5 py-1.5 rounded-lg border border-emerald-200/80 dark:border-emerald-500/20">
                cctvquotation.com/wa/HOME
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <a
                  href="/wa/HOME"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 min-h-[44px] rounded-lg bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t("dual_qr_start_wa", "Start on WhatsApp")}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy("wa", WHATSAPP_JOURNEY_URL, "WhatsApp Bot")}
                  className="px-3 py-2.5 min-h-[44px] rounded-lg bg-white dark:bg-white/10 border border-emerald-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-white/15 transition-colors"
                >
                  {copiedKey === "wa" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t("dual_qr_copied", "Copied")}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t("dual_qr_copy", "Copy Link")}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
