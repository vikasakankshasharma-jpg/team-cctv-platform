"use client";

import { usePathname, useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, MessageCircle } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { isAdsQuery } from "@/lib/ads-mode";

export function MobileStickyCtaBar({ initialAdsMode = false }: { initialAdsMode?: boolean }) {
  const pathname = usePathname();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useTranslation();

  const isAdsMode = initialAdsMode || isAdsQuery(searchParams);

  if (
    pathname?.startsWith("/wizard") || 
    pathname?.startsWith("/pro-builder") || 
    pathname?.startsWith("/quote") ||
    pathname?.startsWith("/payment-success") ||
    pathname?.startsWith("/customer") ||
    pathname?.startsWith("/track")
  ) return null;

  const handleClick = () => {
    if (params?.city) {
      router.push(`/wizard?city=${encodeURIComponent(String(params.city))}`);
    } else {
      router.push("/wizard");
    }
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2">
        <a
          href="/wa/HOME"
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl border text-xs font-semibold shrink-0 whitespace-nowrap transition-colors ${
            isAdsMode
              ? "border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
              : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100"
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{isAdsMode ? t("mcta_wa_card", "WhatsApp Rate Card") : t("mcta_wa_rates", "WhatsApp Rates")}</span>
        </a>
        <button
          onClick={handleClick}
          className="flex-1 flex justify-center items-center gap-1.5 h-11 px-3 bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-xl font-semibold text-xs sm:text-sm transition-colors active:scale-[0.99] touch-manipulation cursor-pointer whitespace-nowrap"
        >
          <span>{isAdsMode ? t("mcta_ads_btn", "Get Instant Quote") : t("mcta_btn", "Get Free CCTV Quote")}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
}
