"use client";

import React from "react";
import { X, CheckCircle2, Smartphone, Wrench, ShieldCheck, MapPin, Sparkles } from "lucide-react";

interface SiteVisitPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  includeSiteVisit: boolean;
  onToggleSiteVisit: (include: boolean) => void;
  minFreeAmount?: number;
  visitCharge?: number;
  pincode?: string;
  isOutOfCoverage?: boolean;
}

export function SiteVisitPolicyModal({
  isOpen,
  onClose,
  includeSiteVisit,
  onToggleSiteVisit,
  minFreeAmount = 15000,
  visitCharge = 500,
  pincode,
  isOutOfCoverage = false,
}: SiteVisitPolicyModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] bg-white dark:bg-zinc-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50 to-emerald-50/70 dark:from-blue-950/40 dark:to-emerald-950/30">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0" />
              <span>फ्री और पेड साइट विज़िट के नियम</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              पूरी पारदर्शिता — ताकि आपको हमेशा सही कीमत और सही सलाह मिले
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/90 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-left">
          {/* Scenario 1: Free Site Visit */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>1. ₹{minFreeAmount.toLocaleString("en-IN")}+ ऑर्डर पर 100% फ्री साइट विज़िट</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                ₹0 चार्ज
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-800/90 dark:text-emerald-300 leading-relaxed">
              यदि आपका कुल सेटअप या अपग्रेड ₹{minFreeAmount.toLocaleString("en-IN")} या उससे अधिक है, तो हमारे कवरेज एरिया में इंजीनियर की साइट विज़िट और सर्वे बिल्कुल <strong>फ्री</strong> है।
            </p>
          </div>

          {/* Scenario 2: WhatsApp Free Guidance */}
          <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                <span>2. ₹{minFreeAmount.toLocaleString("en-IN")} से कम: WhatsApp पर फ्री सलाह</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-600 text-white shrink-0">
                फ्री सलाह
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-blue-800/90 dark:text-blue-300 leading-relaxed">
              छोटे सेटअप (जैसे 1–2 कैमरे) में विज़िट चार्ज बचाने के लिए आप अपनी साइट की फोटो/वीडियो WhatsApp पर भेजकर फोन पर ही हमारे एक्सपर्ट से सटीक सलाह और वायरिंग एस्टीमेट पा सकते हैं।
            </p>
          </div>

          {/* Scenario 3: Optional Paid Visit + Adjustment */}
          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-amber-600 shrink-0" />
                <span>3. वैकल्पिक पेड साइट विज़िट (₹{visitCharge})</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-600 text-white shrink-0">
                +₹{visitCharge}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-amber-800/90 dark:text-amber-300 leading-relaxed">
              यदि आप ₹{minFreeAmount.toLocaleString("en-IN")} से कम के सेटअप में भी मौके पर इंजीनियर बुलाना चाहते हैं, तो नीचे दिए चेकबॉक्स से <strong>+₹{visitCharge} पेड विज़िट</strong> जोड़ सकते हैं।
            </p>
            <div className="p-2 rounded-xl bg-white/80 dark:bg-zinc-900/70 border border-amber-200/80 dark:border-amber-800/50 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                100% एडजस्टमेंट गारंटी: यदि विज़िट के बाद आपका फाइनल ऑर्डर ₹{minFreeAmount.toLocaleString("en-IN")}+ हो जाता है, तो यह ₹{visitCharge} आपके फाइनल बिल में से घटा (या रिफंड) दिया जाएगा!
              </span>
            </div>
          </div>

          {/* Scenario 4: Out of Coverage */}
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex items-start gap-2">
            <MapPin className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
            <p className="text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <strong>{pincode ? `पिनकोड ${pincode}: ` : "बाहरी एरिया: "}</strong>
              {isOutOfCoverage
                ? "यह पिनकोड हमारे स्टैंडर्ड कवरेज से बाहर है। हमारी बैकएंड टीम नजदीकी टेक्नीशियन से कन्फर्म करके आपको विज़िट की उपलब्धता और सही खर्च WhatsApp पर बताएगी।"
                : "कवरेज से बाहर के पिनकोड पर हमारी बैकएंड टीम नजदीकी टेक्नीशियन से बात करके विज़िट शुल्क कन्फर्म करती है और बुकिंग से पहले ग्राहक को साफ बताती है।"}
            </p>
          </div>

          {/* Interactive Checkbox inside Modal */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/20 cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/35 transition-colors">
            <input
              type="checkbox"
              checked={includeSiteVisit}
              onChange={(e) => onToggleSiteVisit(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white">
                इंजीनियर की साइट विज़िट जोड़ें (+₹{visitCharge})
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                {includeSiteVisit
                  ? `अभी ₹${visitCharge} साइट विज़िट कोटेशन में शामिल है (₹${minFreeAmount.toLocaleString("en-IN")}+ होने पर माफ/एडजस्ट)।`
                  : "अभी WhatsApp फ्री सलाह (₹0) चुनी गई है — इसलिए सबसे कम बेस रेट दिख रहा है।"}
              </div>
            </div>
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900 flex items-center justify-between gap-3">
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>100% पारदर्शी रेट</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
          >
            ठीक है, कोटेशन देखें
          </button>
        </div>
      </div>
    </div>
  );
}
