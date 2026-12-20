import Link from "next/link";
import Image from "next/image";
import {
  ShieldCheck,
  Zap,
  Target,
  Cpu,
  Layers,
  Star,
  Award,
  CreditCard,
  CheckCircle2,
  PhoneCall,
  ArrowRight,
  MessageCircle,
} from "lucide-react";
import FaqJsonLd from "@/components/landing/FaqJsonLd";
import { FaqAccordion } from "@/components/landing/FaqAccordion";
import { HomeVariationEstimator } from "@/components/landing/HomeVariationEstimator";
import { DealerComparisonTable } from "@/components/landing/DealerComparisonTable";
import { DualQRShowcase } from "@/components/landing/DualQRShowcase";
import { TrustAssuranceGrid } from "@/components/landing/TrustAssuranceGrid";
import { PanIndiaCoverage } from "@/components/landing/PanIndiaCoverage";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { getDynamicPackageCatalog } from "@/lib/dynamic-package-pricing";
import type { Metadata } from "next";
import { getServerLocale } from "@/lib/i18n/server-locale";
import { HOME_SEO_METADATA } from "@/lib/i18n/seo-metadata";
import { SPEECH_LOCALE_MAP } from "@/lib/i18n/mapping";
import { getWhatsAppUniversalUrl, OTP_WHATSAPP_SENDER_NUMBER } from "@/lib/whatsapp";
import { StandaloneRoleRedirector } from "@/components/auth/StandaloneRoleRedirector";
import { isAdsQuery } from "@/lib/ads-mode";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const seo = HOME_SEO_METADATA[locale] || HOME_SEO_METADATA.en;
  const ogLocale = (SPEECH_LOCALE_MAP[locale] || "en-IN").replace("-", "_");

  return {
    title: seo.title,
    description: seo.description,
    keywords: ["Instant free CCTV quotation", "CCTV on EMI", "CCTV setup with installation", "CP Plus quotation", "Hikvision CCTV price", "CCTV price with installation", "CCTVQuotation", "TEAM CCTV"],
    alternates: {
      canonical: "https://cctvquotation.com",
    },
    openGraph: {
      title: seo.ogTitle,
      description: seo.ogDescription,
      type: "website",
      url: "https://cctvquotation.com",
      siteName: "CCTVQuotation",
      locale: ogLocale,
      images: [
        {
          url: "https://cctvquotation.com/og-image.png",
          width: 1200,
          height: 630,
          alt: "CCTVQuotation — Free Instant CCTV Quotation & CCTV on EMI",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.ogTitle,
      description: seo.ogDescription,
      images: ["https://cctvquotation.com/og-image.png"],
    },
  };
}

export default async function LandingPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const dynamicPackages = await getDynamicPackageCatalog();
  const resolvedSearch = searchParams ? await searchParams : {};
  const isAdsMode = isAdsQuery(resolvedSearch);

  return (
    <div className="flex-1 flex flex-col bg-[#f8fafc] dark:bg-slate-950 transition-colors duration-300">

      {/* 1. Hero Section — USP-First Hardware Clarity */}
      <section className="relative px-4 sm:px-6 pt-3 pb-6 sm:pt-6 sm:pb-10 bg-[#f8fafc] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col items-center text-center">
          {/* Compact Single-Line Wrap-Safe Trust Pill */}
          <div className={`inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-3 py-1 rounded-full border text-[11px] sm:text-xs font-semibold mb-2.5 sm:mb-3 ${
            isAdsMode
              ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
          }`}>
            {isAdsMode ? (
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span><TranslatedText tKey="ads_badge_bar" defaultText="Direct Company Rate · 0 Spam Calls · 18% GST Included" /></span>
              </span>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span><TranslatedText tKey="land_pill_gst_full" defaultText="18% GST Included · Pay 90% on Delivery · Pure Copper" /></span>
                </span>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
                <span className="hidden sm:inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span><TranslatedText tKey="land_pill_emi" defaultText="Easy EMI from ₹649/mo" /></span>
                </span>
              </>
            )}
          </div>

          {isAdsMode ? (
            <>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white tracking-tight max-w-2xl mb-2 leading-tight">
                <span><TranslatedText tKey="ads_h1_main" defaultText="Check Exact CCTV Setup Cost with Fitting in" />{" "}</span>
                <span className="text-[#2563eb] dark:text-blue-400">
                  <TranslatedText tKey="ads_h1_time" defaultText="30 Seconds" />
                </span>
              </h1>
              <p className="text-xs sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mb-3.5 sm:mb-5 leading-relaxed">
                <TranslatedText tKey="ads_hero_sub" defaultText="Compare CP Plus, Hikvision & Prama side-by-side without sharing your number with 10 dealers." />
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white tracking-tight max-w-4xl mb-1.5 sm:mb-2 leading-tight">
                <span><TranslatedText tKey="land_h1_pre" defaultText="Exact Multi-Brand CCTV Quotes in" />{" "}</span>
                <span className="text-[#2563eb] dark:text-blue-400">
                  <TranslatedText tKey="land_h1_emi" defaultText="2 Minutes." />
                </span>
                <br className="hidden sm:block" />{" "}
                <span className="text-slate-700 dark:text-slate-200 text-base sm:text-xl md:text-2xl font-semibold block sm:inline mt-0.5 sm:mt-0">
                  <TranslatedText tKey="land_h1_sub" defaultText="No Spam Calls. No Hidden Wire Bills." />
                </span>
              </h1>

              <p className="text-xs sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mb-3.5 sm:mb-5 leading-relaxed">
                <TranslatedText tKey="land_hero_sub_1" defaultText="Compare" />{" "}
                <strong className="text-slate-900 dark:text-white font-semibold">
                  <TranslatedText tKey="land_hero_sub_brands" defaultText="CP Plus, Hikvision, and Prama" />
                </strong>{" "}
                <TranslatedText tKey="land_hero_sub_2" defaultText="packages side-by-side with clear rates — boxes, pure copper wire, fitting & phone app setup included." />
              </p>
            </>
          )}

          {/* Interactive Live Variation Estimator Widget */}
          <div className="w-full mb-4 sm:mb-5">
            <HomeVariationEstimator initialPackages={dynamicPackages} isAdsMode={isAdsMode} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> <TranslatedText tKey="land_metric_gst" defaultText="18% GST Bill" /></span>
            <span>·</span>
            <span className="flex items-center gap-1.5"><Star className="w-3.5 h-3.5 text-amber-500" /> <TranslatedText tKey="land_metric_installs" defaultText="500+ Installs" /></span>
            <span>·</span>
            <span className="flex items-center gap-1.5"><Award className="w-3.5 h-3.5 text-blue-600" /> <TranslatedText tKey="land_metric_bis" defaultText="BIS-ER Certified" /></span>
          </div>
        </div>
      </section>

      {/* 2. Elevated Right Below Estimator: Compare Against Other Quote Sources */}
      <DealerComparisonTable />

      {/* 3. Consolidated Trust Pillars & Safe 3-Step Payment Strip */}
      {!isAdsMode && <TrustAssuranceGrid />}

      {/* 4. PIN-Code Availability & Price Match Quote Check */}
      <PanIndiaCoverage />

      {!isAdsMode && (
        <>
          {/* 5. Dual Website & WhatsApp Direct Launchers */}
          <DualQRShowcase />

          {/* 6. Simple 3-Step Process */}
          <section className="bg-white dark:bg-slate-950 transition-colors duration-300 py-10 md:py-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto">
              <div className="space-y-8">
                <div className="text-center max-w-2xl mx-auto">
                  <h2 className="text-[#2563eb] dark:text-blue-400 font-semibold text-xs uppercase tracking-wider mb-2">
                    <TranslatedText tKey="how_it_works" defaultText="Simple 3-Step Process" />
                  </h2>
                  <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                    <TranslatedText tKey="land_steps_heading" defaultText="From Online Quote to Live Cameras on Your Phone" />
                  </h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
                  {[
                    { 
                      icon: Target, 
                      step: "01",
                      tKey: "land_step1_title",
                      dKey: "land_step1_desc",
                      title: "Choose Your Cameras & Compare", 
                      desc: "Pick how many cameras you need, compare CP Plus, Hikvision or Prama side-by-side, and check EMI or upfront price." 
                    },
                    { 
                      icon: Cpu, 
                      step: "02",
                      tKey: "land_step2_title",
                      dKey: "land_step2_desc",
                      title: "Book with ₹500 Token or Free Survey", 
                      desc: "Lock your hardware rate and fitting date for just ₹500. Pay the remaining balance only after boxes arrive and you check them." 
                    },
                    { 
                      icon: Layers, 
                      step: "03",
                      tKey: "land_step3_title",
                      dKey: "land_step3_desc",
                      title: "Certified Fitting & Mobile Live View", 
                      desc: "Our verified technician runs neat wiring, mounts the cameras, configures the DVR/NVR, and sets up live view on your phone." 
                    },
                  ].map((item, i) => (
                    <div key={i} className="flex flex-col items-start text-left p-5 md:p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#2563eb] dark:text-blue-400 shrink-0">
                          <item.icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-semibold text-[#2563eb] dark:text-blue-400">
                          <TranslatedText tKey="land_step_prefix" defaultText="Step" /> {item.step}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1.5">
                        <TranslatedText tKey={item.tKey} defaultText={item.title} />
                      </h4>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-sm">
                        <TranslatedText tKey={item.dKey} defaultText={item.desc} />
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 7. Final Call-to-Action & FAQ Section */}
          <section className="py-10 md:py-16 px-4 sm:px-6 text-center bg-[#f8fafc] dark:bg-slate-950 transition-colors duration-300">
            <div className="max-w-4xl mx-auto flex flex-col items-center">
              <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-3 leading-tight">
                <TranslatedText tKey="land_cta_title_1" defaultText="Ready to protect your property" /> <br className="hidden sm:block" /> <TranslatedText tKey="land_cta_title_2" defaultText="with transparent pricing?" />
              </h2>
              <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base mb-6 max-w-xl text-center">
                <TranslatedText tKey="land_cta_sub" defaultText="2-minute setup. Multiple brand options. 18% GST bill & manufacturer warranty included." />
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto mb-10">
                <Link
                  href="/wizard"
                  className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <span><TranslatedText tKey="get_quote" defaultText="Get Your Free Quotation" /></span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <a
                  href={getWhatsAppUniversalUrl(OTP_WHATSAPP_SENDER_NUMBER, "Hi HOME")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span><TranslatedText tKey="wa_chat" defaultText="Chat on WhatsApp" /></span>
                </a>
              </div>

              <FaqAccordion />
              <FaqJsonLd />

              {/* Partner Trust Strip */}
              <div className="mt-14 sm:mt-16 flex flex-col items-center gap-5 sm:gap-7 w-full">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <TranslatedText tKey="trusted_partners" defaultText="Trusted Hardware Brands" />
                </div>
                <div className="flex flex-wrap justify-center items-center gap-8 sm:gap-12 md:gap-16">
                  <Image src="/partners/cpplus.png" alt="CP PLUS" width={120} height={40} className="h-6 md:h-8 w-auto object-contain mix-blend-multiply dark:mix-blend-normal" />
                  <Image src="/partners/dahua.png" alt="Dahua" width={120} height={40} className="h-6 md:h-8 w-auto object-contain mix-blend-multiply dark:mix-blend-normal" />
                  <Image src="/partners/hikvision.png" alt="Hikvision" width={120} height={40} className="h-6 md:h-8 w-auto object-contain mix-blend-multiply dark:mix-blend-normal" />
                  <Image src="/partners/prama.png" alt="PRAMA" width={120} height={40} className="h-6 md:h-8 w-auto object-contain mix-blend-multiply dark:mix-blend-normal" />
                  <div className="flex items-center gap-2 opacity-70 dark:opacity-50">
                    <ShieldCheck className="w-6 h-6" />
                    <span className="font-bold text-base tracking-tight uppercase">BIS-ER</span>
                  </div>
                </div>
                <div className="px-5 py-2.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                  <Star className="w-4 h-4 fill-emerald-500/50" />
                  <span><TranslatedText tKey="preferred_platform" defaultText="India's Preferred CCTV Platform | 500+ Properties Secured" /></span>
                </div>
              </div>
              <div className="h-20 md:hidden" aria-hidden="true" />
            </div>
          </section>
        </>
      )}

      {isAdsMode && <div className="h-16 md:hidden" aria-hidden="true" />}
      <StandaloneRoleRedirector />
    </div>
  );
}
