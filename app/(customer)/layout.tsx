import Link from "next/link";
import Image from "next/image";
import { PhoneCall, User, MapPin, Gift } from "lucide-react";
import type { Metadata, Viewport } from "next";
import { SiteFooter } from "@/components/shared/SiteFooter";
import { WhatsAppFloat } from "@/components/shared/WhatsAppFloat";
import { GetQuotationButton } from "@/components/shared/GetQuotationButton";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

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

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") || "";
  const isWizard = pathname.startsWith("/wizard");
  const hideFooter = pathname.startsWith("/wizard") || pathname.startsWith("/pro-builder");

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-zinc-950 font-sans transition-colors duration-500 selection:bg-blue-600 selection:text-white">
      <OfflineBanner />
      {/* Premium Public Header - hidden on mobile wizard to maximize viewport */}
      <header className={`sticky top-0 z-50 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border-b border-zinc-100 dark:border-zinc-800/60 shadow-xs transition-all ${isWizard ? 'hidden md:block' : ''}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-[80px] flex items-center justify-between gap-2 md:gap-4">

          {/* Left - Logo & Service Areas */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <Link href="/" className="flex items-center group shrink-0">
              <Image 
                src="/logo-horizontal.jpg"
                alt="CCTVQuotation by TEAM"
                width={220}
                height={52}
                className="h-8 sm:h-10 md:h-[52px] w-auto object-contain mix-blend-multiply dark:mix-blend-normal dark:bg-white dark:p-1 dark:rounded-lg transition-transform hover:scale-105 origin-left"
                priority
              />
            </Link>

            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 text-[11px] font-bold text-zinc-700 dark:text-zinc-300 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>
                <TranslatedText tKey="nav_pan_india" defaultText="Pan-India Service" />
              </span>
            </div>
          </div>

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
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/50 hover:bg-amber-100/80 transition-all whitespace-nowrap shadow-2xs"
            >
              <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                <TranslatedText tKey="nav_refer_earn" defaultText="Refer & Earn ₹500" />
              </span>
            </Link>

            <Link
              href="/login"
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-all whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="inline">
                <TranslatedText tKey="portal" defaultText="Portal" />
              </span>
            </Link>

            {/* Divider */}
            <div className="hidden md:block w-px h-5 bg-zinc-200 dark:bg-zinc-700"></div>

            {/* Quick Call Button - Circular touch-friendly pill on mobile, full on desktop */}
            <a
              href={`tel:+${SUPPORT_CALL_NUMBER}`}
              className="flex md:hidden items-center justify-center w-8 h-8 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 hover:bg-blue-100 transition-all shadow-xs"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span className="sr-only"><TranslatedText tKey="call_support_aria" defaultText="Call support" /></span>
            </a>
            <a
              href={`tel:+${SUPPORT_CALL_NUMBER}`}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all text-xs"
            >
              <PhoneCall className="w-3.5 h-3.5 text-zinc-400" />
              <span className="font-semibold">{formatSupportPhoneDisplay()}</span>
            </a>

            <LanguageSwitcher />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col pt-0">
        {children}
      </main>

      {!hideFooter && <SiteFooter />}

      {/* Sticky mobile CTA bar ?" hidden on wizard pages (handled inside component) */}
      <MobileStickyCtaBar />

      {/* WhatsApp floating button ?" auto-hides on wizard/admin pages */}
      <WhatsAppFloat />

      {/* Welcome Language Modal */}
      <LanguageWelcomeModal />
    </div>
  );
}
