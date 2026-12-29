import Link from "next/link";
import Image from "next/image";
import { PhoneCall, User, MapPin, Gift } from "lucide-react";
import type { Metadata } from "next";
import { SiteFooter } from "@/components/shared/SiteFooter";
import { WhatsAppFloat } from "@/components/shared/WhatsAppFloat";
import { GetQuotationButton } from "@/components/shared/GetQuotationButton";

import { getServerLocale } from "@/lib/i18n/server-locale";
import { HOME_SEO_METADATA } from "@/lib/i18n/seo-metadata";
import { SPEECH_LOCALE_MAP } from "@/lib/i18n/mapping";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const seo = HOME_SEO_METADATA[locale] || HOME_SEO_METADATA.en;
  const ogLocale = (SPEECH_LOCALE_MAP[locale] || "en-IN").replace("-", "_");

  return {
    title: seo.title,
    description: seo.description,
    keywords: ["Instant free CCTV quotation", "CCTV on EMI", "Lowest Price Guaranteed CCTV", "CCTVQuotation", "CCTV Installation"],
    openGraph: {
      title: seo.ogTitle,
      description: seo.ogDescription,
      type: "website",
      locale: ogLocale,
      siteName: "CCTVQuotation",
    },
  };
}


import { MobileStickyCtaBar } from "@/components/shared/MobileStickyCtaBar";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { LanguageWelcomeModal } from "@/components/shared/LanguageWelcomeModal";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { TrackBookingButton } from "@/components/shared/TrackBookingButton";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { SUPPORT_CALL_NUMBER, formatSupportPhoneDisplay } from "@/lib/whatsapp";

import { headers } from "next/headers";
import { Suspense } from "react";

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") || "";
  const isAdsMode = headersList.get("x-ads-mode") === "1";
  const isWizard = pathname.startsWith("/wizard");
  const hideFooter = pathname.startsWith("/wizard") || pathname.startsWith("/pro-builder");

  return (
    <div className="flex flex-col min-h-screen bg-[#f8fafc] dark:bg-slate-950 font-sans transition-colors duration-300 selection:bg-blue-600 selection:text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>
      <OfflineBanner />
      {/* Clean Engineering Header (Stitch 52px minimal on Ads Mode; 56px mobile / 64px desktop standard) */}
      <header className={`sticky top-0 z-50 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors ${isWizard ? 'hidden md:block' : ''}`}>
        <div className={`max-w-7xl mx-auto px-3 sm:px-6 ${isAdsMode ? "h-[52px]" : "h-14 md:h-16"} flex items-center justify-between gap-1.5 sm:gap-3`}>

          {/* Left - Logo & Service Areas */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link href={isAdsMode ? "/?utm_source=ads" : "/"} className="flex items-center shrink-0">
              <Image 
                src="/logo-horizontal.jpg"
                alt="CCTVQuotation by TEAM"
                width={220}
                height={52}
                className="h-6 sm:h-9 md:h-10 w-auto max-w-[120px] sm:max-w-[180px] md:max-w-none object-contain mix-blend-multiply dark:mix-blend-normal dark:bg-white dark:p-1 dark:rounded-lg"
                priority
              />
            </Link>

            {!isAdsMode && (
              <div className="hidden xl:inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                <span>
                  <TranslatedText tKey="nav_pan_india" defaultText="Pan-India Service" />
                </span>
              </div>
            )}
          </div>

          {isAdsMode ? (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`tel:+${SUPPORT_CALL_NUMBER}`}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs font-semibold tabular-nums"
              >
                <PhoneCall className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{formatSupportPhoneDisplay()}</span>
              </a>
            </div>
          ) : (
            <>
              {/* Centre - Primary CTA (desktop only) */}
              <div className="hidden lg:flex flex-1 justify-center">
                <GetQuotationButton />
              </div>

              {/* Right - Navigation & Support */}
              <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                {/* Nav Links */}
                <TrackBookingButton />

                <Link
                  href="/refer-and-earn"
                  className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/50 hover:bg-amber-100/80 transition-colors whitespace-nowrap shrink-0"
                >
                  <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    <TranslatedText tKey="nav_refer_earn" defaultText="Refer & Earn ₹500" />
                  </span>
                </Link>

                <Link
                  href="/login"
                  aria-label="Customer & Staff Portal"
                  className="flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] sm:min-w-0 px-2 sm:px-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors whitespace-nowrap"
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[380px]:inline">
                    <TranslatedText tKey="portal" defaultText="Portal" />
                  </span>
                </Link>

                {/* Divider */}
                <div className="hidden md:block w-px h-5 bg-slate-200 dark:bg-slate-700"></div>

                {/* Quick Call Button - 44x44px touch target on mobile, full on desktop */}
                <a
                  href={`tel:+${SUPPORT_CALL_NUMBER}`}
                  className="flex md:hidden items-center justify-center w-11 h-11 rounded-lg bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 hover:bg-slate-200 transition-colors shrink-0"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span className="sr-only"><TranslatedText tKey="call_support_aria" defaultText="Call support" /></span>
                </a>
                <a
                  href={`tel:+${SUPPORT_CALL_NUMBER}`}
                  className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-slate-500" />
                  <span className="font-semibold tabular-nums">{formatSupportPhoneDisplay()}</span>
                </a>

                <LanguageSwitcher />
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 flex flex-col pt-0">
        {children}
      </main>

      {!hideFooter && <SiteFooter />}

      {/* Sticky mobile CTA bar — hidden on wizard/portal pages (handled inside component) */}
      <Suspense fallback={null}>
        <MobileStickyCtaBar initialAdsMode={isAdsMode} />
      </Suspense>

      {/* WhatsApp floating button — auto-hides on wizard/admin pages */}
      <WhatsAppFloat />

      {/* Welcome Language Modal (suppressed auto-bar on distraction-free Ads landing) */}
      <LanguageWelcomeModal initialAdsMode={isAdsMode} />
    </div>
  );
}
