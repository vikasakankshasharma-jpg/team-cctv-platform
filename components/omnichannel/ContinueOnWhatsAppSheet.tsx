"use client";

import React, { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeftRight,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { isMobileDevice, getWhatsAppAppUrl, getWhatsAppUniversalUrl, OTP_WHATSAPP_SENDER_NUMBER } from "@/lib/whatsapp";
import { extractErrorMessage } from "@/lib/utils";
import { webStepToMapping } from "@/lib/omnichannel/step-map";

const LANG_OPTIONS = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "gu", label: "ગુજરાતી (Gujarati)" },
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "bn", label: "বাংলা (Bengali)" },
  { code: "ml", label: "മലയാളം (Malayalam)" },
  { code: "pa", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "or", label: "ଓଡ଼ିଆ (Odia)" },
];

export interface ContinueOnWhatsAppSheetProps {
  open: boolean;
  onClose: () => void;
  webStep: number;
  webPath: "wizard" | "catalog" | "review";
  wizardAnswers: Record<string, any>;
  leadId?: string | null;
  quoteId?: string | null;
  customerName?: string | null;
  phone?: string | null;
  language?: string;
  onLanguageChange?: (code: string) => void;
  /** Optional pre-created sync code if already synced this session */
  initialSyncCode?: string | null;
}

export function ContinueOnWhatsAppSheet({
  open,
  onClose,
  webStep,
  webPath,
  wizardAnswers,
  leadId,
  quoteId,
  customerName,
  phone,
  language = "en",
  onLanguageChange,
  initialSyncCode = null,
}: ContinueOnWhatsAppSheetProps) {
  const [phoneInput, setPhoneInput] = useState(
    String(phone || "").replace(/\D/g, "").slice(-10)
  );
  const [selectedLang, setSelectedLang] = useState(language || "en");
  const [creating, setCreating] = useState(false);
  const [syncCode, setSyncCode] = useState<string | null>(initialSyncCode);
  const [resumeUrl, setResumeUrl] = useState<string | null>(null);
  const [waAppUrl, setWaAppUrl] = useState<string>("");
  const [waUniversalUrl, setWaUniversalUrl] = useState<string>("");
  const [preservedPct, setPreservedPct] = useState<number>(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const createdKeyRef = useRef<string | null>(initialSyncCode ? "initial" : null);
  const inFlightRef = useRef<Promise<{
    code: string;
    resumeUrl: string;
    waAppUrl: string;
    waUniversalUrl: string;
  } | null> | null>(null);

  useEffect(() => {
    setSelectedLang(language || "en");
  }, [language]);

  useEffect(() => {
    const clean = String(phone || "").replace(/\D/g, "").slice(-10);
    if (clean) setPhoneInput(clean);
  }, [phone]);

  // Body scroll lock only — NEVER write a Firestore handoff doc just from opening the sheet.
  // Handoff codes are created lazily only when the customer explicitly clicks an action.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const clean10 = phoneInput.replace(/\D/g, "").slice(-10);
  const isPhoneValid = /^[6-9]\d{9}$/.test(clean10);
  const requestKey = `${webStep}|${webPath}|${leadId || ""}|${quoteId || ""}|${isPhoneValid ? clean10 : ""}|${selectedLang}`;

  const ensureHandoffCode = async (): Promise<{
    code: string;
    resumeUrl: string;
    waAppUrl: string;
    waUniversalUrl: string;
  } | null> => {
    if (syncCode && (createdKeyRef.current === requestKey || createdKeyRef.current === "initial")) {
      return {
        code: syncCode,
        resumeUrl: resumeUrl || `https://cctvquotation.com/r/${syncCode}`,
        waAppUrl: waAppUrl || getWhatsAppAppUrl(OTP_WHATSAPP_SENDER_NUMBER, `RESUME ${syncCode}`),
        waUniversalUrl:
          waUniversalUrl || getWhatsAppUniversalUrl(OTP_WHATSAPP_SENDER_NUMBER, `RESUME ${syncCode}`),
      };
    }
    if (inFlightRef.current) return inFlightRef.current;

    const promise = (async () => {
      setCreating(true);
      try {
        const res = await fetch("/api/omnichannel/handoff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fromChannel: "web",
            toChannel: "whatsapp",
            phone: isPhoneValid ? `91${clean10}` : null,
            leadId: leadId || null,
            quoteId: quoteId || null,
            customerName: customerName || null,
            language: selectedLang,
            webStep,
            webPath,
            wizardAnswers,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setSyncCode(data.code);
          setResumeUrl(data.resumeUrl);
          setWaAppUrl(data.waAppUrl);
          setWaUniversalUrl(data.waUniversalUrl);
          setPreservedPct(Number(data.fieldsPreservedPct || 0));
          createdKeyRef.current = requestKey;
          return {
            code: data.code,
            resumeUrl: data.resumeUrl,
            waAppUrl: data.waAppUrl,
            waUniversalUrl: data.waUniversalUrl,
          };
        }
        toast.error(extractErrorMessage(data));
        return null;
      } catch (err) {
        toast.error(extractErrorMessage(err));
        return null;
      } finally {
        setCreating(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  };

  const mapping = webStepToMapping(webStep, webPath);
  const outCount = Number(wizardAnswers?.outdoor_camera_count || 0);
  const inCount = Number(wizardAnswers?.indoor_camera_count || 0);
  const wifiCount = Number(wizardAnswers?.wifi_camera_count || 0);
  const totalCount =
    Number(wizardAnswers?.camera_count || 0) || outCount + inCount + wifiCount;
  const tech = String(
    wizardAnswers?.technology_preference ||
      wizardAnswers?.technology ||
      wizardAnswers?.technology_choice ||
      "HD"
  );
  const propType = String(wizardAnswers?.property_type || "Home / Flat");

  const hasReadyCode = Boolean(syncCode && (createdKeyRef.current === requestKey || createdKeyRef.current === "initial"));
  const effectiveCode = syncCode || "SYNC";
  const effectiveAppUrl =
    waAppUrl ||
    getWhatsAppAppUrl(OTP_WHATSAPP_SENDER_NUMBER, `RESUME ${effectiveCode}`);
  const effectiveUniversalUrl =
    waUniversalUrl ||
    getWhatsAppUniversalUrl(OTP_WHATSAPP_SENDER_NUMBER, `RESUME ${effectiveCode}`);
  const effectiveResumeUrl =
    resumeUrl || `https://cctvquotation.com/r/${effectiveCode}`;

  const handleCopy = async (which: "code" | "link") => {
    const ensured = await ensureHandoffCode();
    if (!ensured) return;
    const text = which === "code" ? ensured.code : ensured.resumeUrl;
    try {
      await navigator.clipboard.writeText(text);
      if (which === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      toast.success(which === "code" ? `Copied #${ensured.code}` : "Copied resume link");
    } catch {
      toast.error("Could not copy automatically.");
    }
  };

  const handleToggleQr = async () => {
    if (showQr) {
      setShowQr(false);
      return;
    }
    const ensured = await ensureHandoffCode();
    if (ensured) setShowQr(true);
  };

  const handleLaunchClick = () => {
    const isMob = isMobileDevice();
    // Native synchronous protocol launch is handled by <a>; only fallback if app doesn't take focus
    if (!isMob) return;
    let opened = false;
    const mark = () => {
      opened = true;
    };
    window.addEventListener("blur", mark, { once: true });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) mark();
      },
      { once: true }
    );
    setTimeout(() => {
      window.removeEventListener("blur", mark);
      if (!opened && !document.hidden) {
        window.open(effectiveUniversalUrl, "_blank", "noopener,noreferrer");
      }
    }, 1600);
  };

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-transfer-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3 pb-3 border-b border-[#E2E6ED] dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[#0F7B4D] dark:text-emerald-300 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4" />
              </span>
              <h2
                id="wa-transfer-title"
                className="text-base font-bold text-[#0F172A] dark:text-white tracking-tight"
              >
                Continue on WhatsApp
              </h2>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <ShieldCheck className="w-3 h-3" /> Progress Saved
              </span>
              <span className="text-xs text-[#64748B] dark:text-zinc-400">
                Zero re-typing on WhatsApp
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transfer dialog"
            className="w-9 h-9 rounded-lg border border-[#E2E6ED] dark:border-zinc-700 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
            Pick up right at <strong className="text-[#0F172A] dark:text-white">{mapping.label}</strong> on WhatsApp in your language — all selections stay synced.
          </p>

          {/* Saved Journey Snapshot */}
          <div className="rounded-xl bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCopy("code")}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-60"
              >
                <span className="text-[#64748B] dark:text-zinc-400">SYNC CODE</span>
                <span>•</span>
                {creating ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#0057D9]" />
                ) : hasReadyCode ? (
                  <span className="text-[#0057D9] dark:text-blue-400">#{effectiveCode}</span>
                ) : (
                  <span className="text-[#64748B] dark:text-zinc-400">Created on tap</span>
                )}
                {copiedCode ? (
                  <Check className="w-3 h-3 text-[#0F7B4D]" />
                ) : (
                  <Copy className="w-3 h-3 text-[#64748B]" />
                )}
              </button>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                {hasReadyCode ? `${preservedPct}% Saved` : "Ready to sync"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-[#E2E6ED] dark:border-zinc-800">
              <div>
                <div className="text-[10px] text-[#64748B] dark:text-zinc-400 font-medium">Property</div>
                <div className="font-semibold text-[#0F172A] dark:text-white capitalize truncate">
                  {propType.replace(/_/g, " ")}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748B] dark:text-zinc-400 font-medium">Cameras</div>
                <div className="font-semibold text-[#0F172A] dark:text-white font-mono">
                  {totalCount > 0 ? `${totalCount} (${outCount} Out · ${inCount} In)` : "Not set yet"}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748B] dark:text-zinc-400 font-medium">Setup</div>
                <div className="font-semibold text-[#0F172A] dark:text-white truncate">{tech}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748B] dark:text-zinc-400 font-medium">Current Step</div>
                <div className="font-semibold text-[#0057D9] dark:text-blue-400 truncate">
                  {mapping.shortLabel}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile & Language */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-white">
              Your WhatsApp number (optional)
            </label>
            <div className="flex items-center h-11 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-[#0B0E14] px-3 gap-2">
              <span className="text-xs font-mono font-semibold text-[#64748B]">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="98765 43210"
                className="flex-1 bg-transparent outline-none text-sm font-mono text-[#0F172A] dark:text-white placeholder:text-zinc-400"
              />
              {isPhoneValid && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F7B4D] dark:text-emerald-300 whitespace-nowrap">
                  <Check className="w-3.5 h-3.5" /> Valid
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-zinc-400">
              <span>Chat language (11 Indian languages)</span>
              <select
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value);
                  onLanguageChange?.(e.target.value);
                }}
                aria-label="WhatsApp language"
                className="h-8 px-2 rounded-md border border-[#E2E6ED] dark:border-zinc-700 bg-white dark:bg-[#0B0E14] text-xs font-semibold text-[#0F172A] dark:text-white"
              >
                {LANG_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2.5 pt-1">
            {hasReadyCode ? (
              <a
                href={isMobileDevice() ? effectiveAppUrl : effectiveUniversalUrl}
                target={isMobileDevice() ? undefined : "_blank"}
                rel="noreferrer"
                onClick={handleLaunchClick}
                className="w-full h-12 rounded-lg bg-[#0F7B4D] hover:bg-[#0B613C] text-white flex flex-col items-center justify-center transition-colors"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold leading-tight">
                  <MessageCircle className="w-4 h-4" />
                  Open WhatsApp at {mapping.shortLabel} →
                </span>
                <span className="text-[10px] font-mono opacity-90">
                  Pre-filled: RESUME {effectiveCode}
                </span>
              </a>
            ) : (
              <button
                type="button"
                disabled={creating}
                onClick={() => void ensureHandoffCode()}
                className="w-full h-12 rounded-lg bg-[#0F7B4D] hover:bg-[#0B613C] disabled:opacity-60 text-white flex flex-col items-center justify-center transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold leading-tight">
                  {creating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MessageCircle className="w-4 h-4" />
                  )}
                  {creating ? "Creating your sync link..." : "Create WhatsApp Sync Link →"}
                </span>
                <span className="text-[10px] opacity-90">
                  No WhatsApp record saved until you tap here
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCopy("link")}
                className="h-11 px-3 rounded-lg border border-[#E2E6ED] dark:border-zinc-700 bg-white dark:bg-[#0B0E14] hover:bg-[#F7F8FA] dark:hover:bg-zinc-900 text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0F7B4D]" /> : <Copy className="w-3.5 h-3.5" />}
                {hasReadyCode ? `Copy Link (#${effectiveCode})` : "Copy Resume Link"}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleToggleQr()}
                className="h-11 px-3 rounded-lg border border-[#E2E6ED] dark:border-zinc-700 bg-white dark:bg-[#0B0E14] hover:bg-[#F7F8FA] dark:hover:bg-zinc-900 text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5 text-[#0057D9]" />
                {showQr ? "Hide QR" : "Scan on Phone"}
              </button>
            </div>

            {showQr && syncCode && (
              <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#0B0E14] p-4 flex items-center gap-4">
                <div className="p-2 bg-white rounded-lg border border-[#E2E6ED] shrink-0">
                  <QRCodeSVG value={effectiveUniversalUrl} size={88} level="M" />
                </div>
                <div className="text-xs text-[#475569] dark:text-zinc-300 space-y-1">
                  <div className="font-semibold text-[#0F172A] dark:text-white">
                    Scan with your phone camera
                  </div>
                  <p className="leading-relaxed">
                    Opens WhatsApp immediately with code <span className="font-mono font-semibold">#{effectiveCode}</span> ready to send.
                  </p>
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-center text-[#64748B] dark:text-zinc-400 leading-relaxed pb-1">
            Switching back to Website later keeps every WhatsApp reply synced automatically. Link valid 7 days.
          </p>
        </div>
      </div>
    </div>
  );
}
