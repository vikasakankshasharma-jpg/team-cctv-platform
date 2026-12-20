"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { 
  ArrowRight, 
  ShieldCheck, 
  ChevronRight,
  Shield,
  Award,
  MapPin,
  PhoneCall,
  CheckCircle2,
  XCircle,
  MessageCircle
} from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { useI18nStore } from "@/lib/i18n/store";
import { getCityData } from "@/lib/city-data";
import { SPEECH_LOCALE_MAP, type LocaleCode } from "@/lib/i18n/mapping";
import { SUPPORT_CALL_NUMBER, formatSupportPhoneDisplay } from "@/lib/whatsapp";

interface CityLandingPageProps {
  residentialStartingPrice?: number;
  commercialStartingPrice?: number;
  cityName: string;
  citySlug?: string;
  tagline?: string;
  heroHighlight?: string;
  description?: string;
  neighborhoods: string[];
  commercialAreas?: string;
  ctaText?: string;
  brand?: string;
  intent?: string;
}

export default function CityLandingPage({
  cityName: defaultCityName,
  citySlug,
  tagline,
  heroHighlight = `Across ${defaultCityName}.`,
  description,
  neighborhoods: defaultNeighborhoods,
  commercialAreas = "local businesses",
  ctaText,
  brand = "",
  intent = "installation",
  residentialStartingPrice = 17999,
  commercialStartingPrice = 32999
}: CityLandingPageProps) {
  const searchParams = useSearchParams();
  const pincodeParam = searchParams.get("pincode");
  
  const { t, locale } = useTranslation();
  const { isManuallySet, setLocaleFromPincode } = useI18nStore();

  const bcpLocale = SPEECH_LOCALE_MAP[locale as LocaleCode] || "en-IN";
  const currentMonthYear = new Intl.DateTimeFormat(bcpLocale, {
    month: "long",
    year: "numeric",
  }).format(new Date());

  let localizedCityName = defaultCityName;
  let localizedNeighborhoods = defaultNeighborhoods;
  let localizedCommercialAreas = commercialAreas;

  if (citySlug) {
    const localizedData = getCityData(citySlug, locale);
    localizedCityName = localizedData.name;
    localizedNeighborhoods = localizedData.neighborhoods;
    localizedCommercialAreas = localizedData.commercialAreas;
  }

  const wizardUrl = `/wizard?city=${localizedCityName}${pincodeParam ? `&pincode=${pincodeParam}` : ''}${brand ? `&brand=${brand}` : ''}`;

  useEffect(() => {
    if (pincodeParam && !isManuallySet) {
      import("@/app/actions/pincode").then(({ verifyPincodeAction }) => {
        verifyPincodeAction(pincodeParam).then((result: any) => {
          if (result.success && result.state) {
            import("@/lib/i18n/mapping").then(({ getStateLanguage }) => {
              setLocaleFromPincode(getStateLanguage(result.state));
            });
          }
        }).catch(console.error);
      });
    }
  }, [pincodeParam, isManuallySet, setLocaleFromPincode]);

  const brandPrefix = brand ? `${brand} ` : "";
  const derivedTagline = tagline || t('city_hero_tagline', 'Serving All of {city} with {brand} Security').replace('{city}', localizedCityName).replace('{brand}', brand || t('trusted_word', 'Trusted'));
  const derivedDescription = description || (
    intent === "quotation"
      ? t('city_hero_desc_quote', `Compare exact {brand} CCTV camera pricing and installation setup costs online in under 2 minutes for your {city} property.`).replace('{city}', localizedCityName).replace('{brand}', brandPrefix).replace(/\s{2,}/g, ' ').trim()
      : t('city_hero_desc_install', `Protect your home or business in {city} with certified {brand} CCTV systems. Get an exact, transparent quote online in under 2 minutes.`).replace('{city}', localizedCityName).replace('{brand}', brandPrefix).replace(/\s{2,}/g, ' ').trim()
  );
  const derivedCtaText = ctaText || (
    intent === "quotation" 
      ? t('landing_exact_quote', `Get {brand} CCTV Quote`).replace('{brand}', brandPrefix)
      : t('get_instant_quote', `Get Instant Quotation`)
  );
  
  const mainTitle = intent === "quotation"
    ? t('city_instant_quote_title', `Get Instant ${brandPrefix}CCTV Quotation`, { brand: brandPrefix })
    : t('prof_installation', `Professional ${brandPrefix}CCTV Installation`);

  return (
    <div className="flex-1 flex flex-col bg-white dark:bg-zinc-950 transition-colors duration-500">
      
      {/* Premium Breadcrumb for SEO & Navigation */}
      <div className="bg-zinc-50/50 dark:bg-zinc-900/10 border-b border-zinc-100/50 dark:border-zinc-800/30 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
              {t('home', 'Home')}
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-zinc-800 dark:text-zinc-200">{localizedCityName}</span>
          </div>
        </div>
      </div>

      {/* Hero Hub */}
      <section className="relative px-4 sm:px-6 pt-6 pb-8 md:py-14 bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center relative">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-slate-300 text-xs font-semibold mb-4 shadow-xs">
            <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{derivedTagline}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold text-slate-900 dark:text-white tracking-tight max-w-3xl mb-3 sm:mb-4 leading-tight">
            {mainTitle}{" "}
            <span className="text-blue-600 dark:text-blue-400 inline-block">
              {t("city_hero_highlight", "Across {city}.").replace("{city}", localizedCityName)}
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mb-6 font-medium leading-relaxed">
            {derivedDescription}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-center w-full sm:w-auto">
            <Link
              href={wizardUrl}
              className="inline-flex justify-center items-center gap-2.5 px-6 sm:px-8 py-3.5 min-h-[48px] bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-base sm:text-lg transition-colors shadow-xs touch-manipulation"
            >
              <span>{derivedCtaText}</span>
              <ArrowRight className="w-5 h-5" />
            </Link>

            <a
              href="/wa/HOME"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex justify-center items-center gap-2 px-5 py-3.5 min-h-[48px] rounded-lg bg-[#008069] hover:bg-[#006e5a] text-white font-semibold text-sm sm:text-base transition-colors shadow-xs touch-manipulation"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{t("city_wa_quote", "Get Rates on WhatsApp")}</span>
            </a>

            <a
              href={`tel:+${SUPPORT_CALL_NUMBER}`}
              aria-label={t("city_call_support", "Call local support")}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[48px] rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 font-semibold text-sm sm:text-base transition-colors touch-manipulation"
            >
              <PhoneCall className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{formatSupportPhoneDisplay()}</span>
            </a>
          </div>

          {/* 3-Stage Escrow & Authentic Hardware Customer-Stopper Bar */}
          <div className="mt-7 w-full rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-3 text-left grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t("city_stopper_gst", "18% GST-Paid · No Hidden Charges")}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t("city_stopper_escrow", "Pay 90% on Sealed Delivery, 10% After Live Test")}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t("city_stopper_cable", "100% Solid Pure Copper Cable + WD/Seagate HDD")}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Context Section */}
      <section className="py-12 sm:py-16 px-4 sm:px-6 bg-white dark:bg-zinc-950">
          <div className="max-w-5xl mx-auto">
            {/* Aligned residential pricing to platform base 18k-28k */}
            <div className="text-center mb-10 sm:mb-12">
               <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-3">
                 {t("landing_pricing_title", "{brand} CCTV Installation Cost in {city}").replace("{city}", localizedCityName).replace("{brand}", brandPrefix)}
               </h2>
               <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 font-medium">
                 {t("landing_pricing_subtitle", "Updated transparent pricing for {date}").replace("{date}", currentMonthYear)}
               </p>
            </div>

            <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
                <div className="bg-slate-50/70 dark:bg-zinc-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="inline-block px-3 py-1 rounded-md bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-blue-700 dark:text-blue-400 text-xs font-semibold mb-4">
                      {t("landing_residential_tag", "Residential")}
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
                      {t("landing_residential_title", "4-Camera {brand} 2MP HD Package").replace("{brand}", brand || "CP Plus")}
                    </h3>
                    <div className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums mb-4">
                      ₹{residentialStartingPrice.toLocaleString("en-IN")}{" "}
                      <span className="text-base sm:text-lg text-slate-500 dark:text-zinc-400 font-medium">{t("city_onwards", "onwards")}</span>
                    </div>
                    <p className="text-slate-600 dark:text-zinc-400 text-sm mb-6 leading-relaxed">
                      {t("landing_residential_desc", "Perfect for independent houses and retail stores. Includes {brand} cameras, 4-channel DVR, wiring with 15m free labor per camera, and doorstep fitting.").replace("{brand}", brand || "CP Plus")}
                    </p>
                    <ul className="space-y-3 mb-7">
                       {[
                         t("feat_res_1", "4x HD Weatherproof {brand} Cameras").replace("{brand}", brand || "CP Plus"),
                         t("feat_res_2", "4-Channel Smart DVR Unit"),
                         t("feat_res_3", "CCTV Cabling (15m Free Labor/Cam)"),
                         t("feat_res_4", "Doorstep Fitting & Mobile Live App")
                       ].map((item, i) => (
                          <li key={i} className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-zinc-300">
                             <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> {item}
                          </li>
                       ))}
                    </ul>
                  </div>
                  <Link
                    href={`/wizard?segment=residential&city=${encodeURIComponent(localizedCityName)}${brand ? `&brand=${brand}` : ""}`}
                    className="flex items-center justify-center w-full min-h-[44px] py-3 text-center rounded-lg bg-slate-900 dark:bg-zinc-800 hover:bg-slate-800 dark:hover:bg-zinc-700 text-white font-bold text-sm transition-colors"
                  >
                    {t("landing_exact_quote", "Get Exact Quote →")}
                  </Link>
                </div>

                <div className="bg-slate-900 dark:bg-zinc-900 text-white p-6 sm:p-8 rounded-xl border-2 border-blue-600 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="inline-block px-3 py-1 rounded-md bg-blue-600/20 text-blue-200 text-xs font-semibold mb-4 border border-blue-400/30">
                      {t("landing_commercial_tag", "Commercial")}
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold mb-2">
                      {t("landing_commercial_title", "8 to 16-Camera Networks")}
                    </h3>
                    <div className="text-3xl sm:text-4xl font-bold text-white tabular-nums mb-4">
                      ₹{commercialStartingPrice.toLocaleString("en-IN")}{" "}
                      <span className="text-base sm:text-lg text-slate-400 font-medium">{t("city_onwards", "onwards")}</span>
                    </div>
                    <p className="text-slate-300 text-sm mb-6 leading-relaxed">
                      {t("landing_commercial_desc", "Ideal for offices, showrooms, and warehouses in {commercialAreas}. Multi-camera surveillance network with mobile live viewing and professional setup.").replace("{commercialAreas}", localizedCommercialAreas)}
                    </p>
                    <ul className="space-y-3 mb-7">
                         {[
                         t("feat_com_1", "8x Commercial-Grade {brand} Cameras").replace("{brand}", brand || "Hikvision"),
                         t("feat_com_2", "8-Channel Smart DVR Unit"),
                         t("feat_com_3", "CCTV Cabling (15m Free Labor/Cam)"),
                         t("feat_com_4", "Doorstep Fitting & Mobile Live App")
                       ].map((item, i) => (
                          <li key={i} className="flex items-center gap-2.5 text-sm font-medium text-slate-100">
                             <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {item}
                          </li>
                       ))}
                    </ul>
                    <div className="mb-6 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-200">
                      {t("city_survey_eligible", "Free Engineer Site Visit Included (₹15,000+ Setup)")}
                    </div>
                  </div>
                  <Link
                    href={`/wizard?segment=commercial&city=${encodeURIComponent(localizedCityName)}${brand ? `&brand=${brand}` : ""}`}
                    className="flex items-center justify-center w-full min-h-[44px] py-3 text-center rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-colors"
                  >
                    {t("landing_custom_setup", "Build Custom Setup →")}
                  </Link>
                </div>
            </div>
          </div>
      </section>

      {/* City USP Layman Scorecard (Stitch Screen 3) */}
      <section className="py-10 sm:py-14 px-4 sm:px-6 bg-[#f8fafc] dark:bg-zinc-950/80 border-t border-slate-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {t("city_usps_heading", "Before You Say Yes to Any Shop in {city} — Check These 4 Things").replace("{city}", localizedCityName)}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-2 font-medium">
              {t("city_usps_sub", "Compare what local shops usually leave out vs. what comes included in your online quote.")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                title: t("city_usp1_t", "Compare Every Brand Openly"),
                us: t("city_usp1_us", "Pick from CP Plus, Hikvision, Dahua & Prama side-by-side"),
                them: t("city_usp1_them", "Shops push whichever 1 brand brings them highest profit"),
              },
              {
                title: t("city_usp2_t", "No Surprise Wire or Labor Bills"),
                us: t("city_usp2_us", "Full hardware list + 15m/camera fitting labor & 18% GST shown upfront"),
                them: t("city_usp2_them", "Low starting talk, followed by extra wire & fitting bills at home"),
              },
              {
                title: t("city_usp3_t", "Real 24×7 CCTV Hard Disk"),
                us: t("city_usp3_us", "Genuine WD Purple / Seagate SkyHawk drive + official GST warranty"),
                them: t("city_usp3_them", "Cheaper 500GB old computer disk + handwritten slip with no proof"),
              },
              {
                title: t("city_usp4_t", "No Heavy Advance Risk"),
                us: t("city_usp4_us", "Free engineer visit on ₹15k+ setups; pay 90% on box delivery, 10% after phone test"),
                them: t("city_usp4_them", "Asks 50–80% cash advance or ₹500 visit fee before starting"),
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="p-4 sm:p-5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2.5"
              >
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {idx + 1}. {item.title}
                </div>
                <div className="px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/40 flex items-start gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item.us}</span>
                </div>
                <div className="px-3 py-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/40 flex items-start gap-2 text-xs text-slate-700 dark:text-zinc-300">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{item.them}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Neighborhoods Section */}
      <section className="py-12 sm:py-16 px-4 sm:px-6 bg-slate-50 dark:bg-zinc-950/60 border-t border-slate-200 dark:border-zinc-800">
         <div className="max-w-5xl mx-auto">
            <div className="flex flex-col items-center text-center mb-10">
               <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/50 flex items-center justify-center mb-4">
                 <MapPin className="w-5 h-5 text-blue-600 dark:text-blue-400" />
               </div>
               <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-3">
                 {t("landing_areas_title", "Areas We Serve in {city}").replace("{city}", localizedCityName)}
               </h2>
               <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 font-medium max-w-2xl">
                 {t("landing_areas_desc", "Our installation teams are dispatched daily across the entire city. We provide rapid service and maintenance to all major residential and commercial hubs.")}
               </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
               {localizedNeighborhoods.map((area, i) => (
                  <div key={i} className="px-4 py-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-center font-semibold text-sm text-slate-700 dark:text-zinc-300">
                     {area}
                  </div>
               ))}
               <div className="px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 text-center font-semibold text-sm text-blue-700 dark:text-blue-300">
                  {t("landing_areas_all", "+ All Surrounding Areas")}
               </div>
            </div>
         </div>
      </section>

      {/* Final Deployment CTA */}
      <section className="py-12 sm:py-16 px-4 sm:px-6 text-center bg-slate-900 dark:bg-zinc-950 border-t border-slate-800 transition-colors">
        <div className="max-w-4xl mx-auto flex flex-col items-center">
            <h2 className="text-2xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight mb-4 leading-tight">
              {t("landing_final_cta_title", "Secure your {city} property today.")
                .replace("{city}", localizedCityName)
                .replace(/<[^>]+>/g, "")}
            </h2>
            <p className="text-slate-300 text-base sm:text-lg mb-8 font-medium max-w-2xl text-center">
              {t("landing_final_cta_desc", "Get your exact quote in 2 minutes. 18% GST included. No hidden charges.")}
            </p>
            
            <Link
              href="/wizard"
              className="inline-flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white px-7 sm:px-10 py-4 min-h-[48px] rounded-lg font-bold text-base sm:text-lg transition-colors shadow-xs touch-manipulation"
            >
              <span>{t("get_quote", "Get Free Quote")}</span>
              <ChevronRight className="w-5 h-5" />
            </Link>

            {/* Bottom spacer for mobile sticky CTA bar */}
            <div className="h-20 md:hidden" aria-hidden="true" />

            <div className="mt-20 flex flex-col items-center gap-8">
               <div className="flex flex-wrap justify-center items-center gap-8 md:gap-16 opacity-50">
                 <div className="flex items-center gap-3">
                   <Shield className="w-8 h-8 text-white" />
                   <span className="font-black text-xl tracking-tight text-white">CP PLUS</span>
                 </div>
                 <div className="flex items-center gap-3">
                   <ShieldCheck className="w-8 h-8 text-white" />
                   <span className="font-black text-xl tracking-tight text-white">BIS-ER</span>
                 </div>
                 <div className="flex items-center gap-3">
                   <Award className="w-8 h-8 text-white" />
                   <span className="font-black text-xl tracking-tight text-white">SEAGATE</span>
                 </div>
               </div>
            </div>
        </div>
      </section>
    </div>
  );
}

