"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MapPin, ShieldAlert, CheckCircle2 } from "lucide-react";
import { PhoneCaptureModal } from "@/components/shared/PhoneCaptureModal";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "@/hooks/useTranslation";
import { extractErrorMessage } from "@/lib/utils";
import { getWhatsAppUniversalUrl, SUPPORT_WHATSAPP_NUMBER } from "@/lib/whatsapp";

export function PincodeWidget({ variant = "hero" }: { variant?: "hero" | "footer" }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [pincode, setPincode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<React.ReactNode>("");
  const [showCaptureModal, setShowCaptureModal] = useState(false);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\d{6}$/.test(pincode)) {
      return setError(t("invalid_pincode_err", "Please enter a valid 6-digit pincode."));
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/pincode/${pincode}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(extractErrorMessage(data, t("pin_err_check", "Pincode check failed.")));
      }

      if (data.citySlug) {
        // Log impression silently
        fetch("/api/impressions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: data.citySlug,
            pincode: pincode,
            source: "homepage_widget"
          })
        }).catch(console.error);

        // Redirect directly to the beautiful local city landing page with pincode context!
        router.push(`/${data.citySlug}?pincode=${pincode}&served=${data.served}`);
      } else {
        // City not found — show friendly inline WhatsApp waitlist option
        setError(
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>{t("area_not_served", "We don't serve your area yet.")}</span>
            <a
              href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `Hi, I'm interested in CCTV installation for pincode ${pincode}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 font-bold underline hover:text-blue-500"
            >
              {t("whatsapp_us", "WhatsApp us")}
            </a>
            <span>{t("or", "or")}</span>
            <button
              onClick={() => setShowCaptureModal(true)}
              className="text-blue-600 dark:text-blue-400 font-bold underline hover:text-blue-500"
            >
              {t("join_waitlist", "join our waitlist")}
            </button>
          </span>
        );
        setLoading(false);
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, t("failed_check_availability", "Failed to check service availability.")));
      setLoading(false);
    }
  };

  const isHero = variant === "hero";

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="w-full max-w-xl mx-auto lg:mx-0 relative z-10"
    >
      {isHero && (
        <div className="mb-3 flex items-center justify-center lg:justify-start gap-2 animate-in fade-in slide-in-from-bottom-2 duration-700">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] sm:text-xs font-black uppercase tracking-wider border border-blue-100 dark:border-blue-800/50">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
            </span>
            {t('step_1_pincode')}
          </span>
        </div>
      )}
      <form onSubmit={handleCheck} className="relative flex flex-col sm:flex-row gap-3 items-stretch w-full">
        <div className="relative flex-1">
          <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400 dark:text-zinc-500" />
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder={t("enter_pincode_placeholder", "Enter 6-digit Pincode")}
            className={`w-full bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md border border-zinc-200/50 dark:border-zinc-800/50 rounded-2xl pl-12 pr-12 outline-none text-ellipsis overflow-hidden whitespace-nowrap transition-all duration-500 font-bold tracking-wider text-zinc-950 dark:text-white placeholder:text-zinc-600 dark:placeholder:text-zinc-400 ${pincode.length < 6 ? "ring-2 ring-blue-500/40 shadow-[0_0_15px_rgba(59,130,246,0.3)] animate-pulse" : ""} ${
              isHero 
                ? `py-4 sm:py-5.5 text-base sm:text-lg focus:bg-white dark:focus:bg-zinc-900 ${pincode.length === 6 ? 'ring-4 ring-emerald-500/20 border-emerald-500' : 'focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500'}`
                : `py-3.5 text-sm focus:bg-white dark:focus:bg-zinc-900 ${pincode.length === 6 ? 'ring-4 ring-emerald-500/20 border-emerald-500' : 'focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-500'}`
            }`}
            required
          />
          <AnimatePresence>
            {pincode.length === 6 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-500"
              >
                <CheckCircle2 className="w-5 h-5" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={loading}
          className={`flex items-center justify-center gap-2 font-black uppercase text-xs tracking-widest text-white rounded-2xl transition-all duration-500 touch-manipulation shrink-0 ${loading ? "opacity-70 cursor-wait" : "active:scale-95"} ${pincode.length === 6 && !loading ? "shadow-[0_0_25px_rgba(59,130,246,0.8)] ring-2 ring-blue-400 scale-[1.02] animate-pulse" : "shadow-xl"} ${
            isHero
              ? "px-4 md:px-8 py-4 sm:py-5.5 bg-blue-600 hover:bg-blue-500 shadow-blue-500/30 hover:shadow-blue-500/50"
              : "px-6 py-3.5 bg-blue-600 hover:bg-blue-500 shadow-blue-500/30 hover:shadow-blue-500/50"
          }`}
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              {t("get_instant_price", "Get Instant Price")} <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>
      </form>

      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="flex items-center gap-2 px-4 py-2 bg-red-50/80 dark:bg-red-950/40 backdrop-blur-sm border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs font-bold overflow-hidden"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interest capture modal triggered when area is not served */}
      {showCaptureModal && (
        <PhoneCaptureModal pincode={pincode} onClose={() => setShowCaptureModal(false)} />
      )}
    </motion.div>
  );
}
