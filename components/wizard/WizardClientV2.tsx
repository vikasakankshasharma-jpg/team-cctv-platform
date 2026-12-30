"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CCTVRequirement } from "@/types";
import { QuoteComparison } from "@/components/QuoteComparison";
import { CameraCustomizer } from "@/components/CameraCustomizer";
import { EditConfigurationDrawer } from "@/components/EditConfigurationDrawer";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { RecaptchaVerifier, signInWithCustomToken, ConfirmationResult } from "firebase/auth";
import { auth } from "@/lib/firebase-client";
import { createLeadAction, upsertPartialOtpLeadAction } from "@/app/actions/lead";
import { ShieldCheck, Loader2, Sparkles, Wrench, MapPin, CheckCircle2, HelpCircle, ChevronDown, ChevronUp, Plus, Minus, SlidersHorizontal, Info, Check } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { LocaleCode, getStateLanguage } from "@/lib/i18n/mapping";
import { useI18nStore } from "@/lib/i18n/store";
import { PlacesAutocomplete } from "@/components/shared/PlacesAutocomplete";
import { buildMixedCameraRequirements } from "@/lib/camera-requirements";
import { SmartAddressInput } from "@/components/shared/SmartAddressInput";
import { WhatsAppOtpNotice } from "@/components/shared/WhatsAppOtpNotice";
import { extractErrorMessage } from "@/lib/utils";
import { validateQuoteUnlockIdentity, isValidIndianPincode, isValidCustomerName } from "@/lib/lead-gate";
import { InteractivePageTour } from "@/components/tour/InteractivePageTour";
import { cctvWizardTour } from "@/components/tour/tours/cctv-wizard-tour";
import { trackTourEvent } from "@/lib/analytics/tour-analytics";
import { QuickGuideModal } from "@/components/help/QuickGuideModal";
import { getHelpGuideById } from "@/lib/help/help-registry";
import { isQuickGuideDismissed } from "@/lib/tour/tour-storage";
import { trackEvent } from "@/components/shared/TrackingProvider";
import { SUPPORT_WHATSAPP_NUMBER, getWhatsAppUniversalUrl } from "@/lib/whatsapp";
import { ContinueOnWhatsAppSheet } from "@/components/omnichannel/ContinueOnWhatsAppSheet";
import { ExistingQuotesPicker, type ExistingCustomerQuoteSummary } from "@/components/wizard/ExistingQuotesPicker";
import { QuickSiteAdjustModal, type QuickSiteAdjustPayload } from "@/components/wizard/QuickSiteAdjustModal";
import { MessageCircle } from "lucide-react";

interface WizardClientV2Props {
  searchParams?: Record<string, string | string[] | undefined>;
}

export function WizardClientV2({ searchParams: serverSearchParams }: WizardClientV2Props = {}) {
  const { t, locale, setLocale } = useTranslation();
  const setLocaleFromPincode = useI18nStore((state) => state.setLocaleFromPincode);
  const router = useRouter();
    const [sessionId] = useState(() => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
  });
  const [step, setStep] = useState(0);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const wizardQuickGuide = getHelpGuideById("cctv-quotation-wizard");
  const spotlightOpenRef = useRef<(() => void) | null>(null);
  const [waTransferOpen, setWaTransferOpen] = useState(false);
  const [activeSyncCode, setActiveSyncCode] = useState<string | null>(null);
  const [isProBuilderFlow, setIsProBuilderFlow] = useState(false);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [existingQuotes, setExistingQuotes] = useState<ExistingCustomerQuoteSummary[]>([]);
  const [existingQuotesOpen, setExistingQuotesOpen] = useState(false);
  const [pendingVerifiedMobile, setPendingVerifiedMobile] = useState<string>("");
  const [targetLeadIdForUpdate, setTargetLeadIdForUpdate] = useState<string | null>(null);
  const [copiedFromMeta, setCopiedFromMeta] = useState<{ leadId: string; quoteId?: string } | null>(null);
  const [quickAdjustOpen, setQuickAdjustOpen] = useState(false);
  const [quickAdjustSource, setQuickAdjustSource] = useState<ExistingCustomerQuoteSummary | null>(null);
  const [siteLabelForSubmit, setSiteLabelForSubmit] = useState<string>("");
  const idempotencyKeyRef = useRef<string>("");
  const lastIntentSigRef = useRef<string>("");
  const [callbackSubmitted, setCallbackSubmitted] = useState(false);
  const [createdCallbackLeadId, setCreatedCallbackLeadId] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpMethod, setOtpMethod] = useState<"sms" | "whatsapp">("whatsapp");
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [isPhonePreVerified, setIsPhonePreVerified] = useState(false);
  const [preVerifiedPhone, setPreVerifiedPhone] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [mapCenter, setMapCenter] = useState(() => {
    // Try to pre-read pincode from URL for SSR-safe initial state
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const city = params.get('city');
      // Rough city-level defaults until API returns exact coords
      const CITY_COORDS: Record<string, {lat: number, lng: number}> = {
        jaipur: { lat: 26.9124, lng: 75.7873 },
        jodhpur: { lat: 26.2389, lng: 73.0243 },
        kota: { lat: 25.2138, lng: 75.8648 },
        ajmer: { lat: 26.4499, lng: 74.6399 },
        delhi: { lat: 28.6139, lng: 77.2090 },
      };
      if (city) {
        const c = CITY_COORDS[city.toLowerCase()];
        if (c) return c;
      }
    }
    return { lat: 26.9124, lng: 75.7873 }; // Default Jaipur
  });
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [showAdvancedRecording, setShowAdvancedRecording] = useState(false);
  const [isPreparingCatalog, setIsPreparingCatalog] = useState(false);
  
  const [localities, setLocalities] = useState<string[]>([]);
  const [selectedLocality, setSelectedLocality] = useState<string>("");
  const [isLoadingLocalities, setIsLoadingLocalities] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window === "undefined") return;
    if (!isQuickGuideDismissed("cctv-quotation-wizard")) {
      const tmr = window.setTimeout(() => setQuickGuideOpen(true), 250);
      return () => window.clearTimeout(tmr);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const initRecaptcha = () => {
      if ((window as any).recaptchaVerifierWizard) {
        try {
          (window as any).recaptchaVerifierWizard.clear();
        } catch (e) {}
        delete (window as any).recaptchaVerifierWizard;
      }
      try {
        (window as any).recaptchaVerifierWizard = new RecaptchaVerifier(auth, "recaptcha-container-wizard", {
          size: "invisible",
          callback: () => {},
          "expired-callback": () => {
            toast.error(t("wz_toast_recaptcha_exp", "reCAPTCHA expired. Please try again."));
          },
        });
      } catch (err) {
        console.error("Recaptcha init error:", err);
      }
    };

    const timer = setTimeout(initRecaptcha, 100);

    return () => {
      clearTimeout(timer);
      if ((window as any).recaptchaVerifierWizard) {
        try {
          (window as any).recaptchaVerifierWizard.clear();
        } catch (e) {}
        delete (window as any).recaptchaVerifierWizard;
      }
    };
  }, []);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [countdown, setCountdown] = useState(0);

  // Resend OTP countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // Auto-focus first OTP input when OTP screen opens
  useEffect(() => {
    if (otpSent) {
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 150);
    }
  }, [otpSent]);

  // WebOTP API auto-fill support for mobile browsers
  useEffect(() => {
    if (!otpSent) return;
    if (typeof window !== "undefined" && "OTPCredential" in window) {
      const ac = new AbortController();
      (navigator.credentials as any)
        ?.get({
          otp: { transport: ["sms"] },
          signal: ac.signal,
        })
        .then((otpCred: any) => {
          if (otpCred && otpCred.code) {
            const digits = otpCred.code.replace(/\D/g, "").slice(0, 4).split("");
            if (digits.length === 4) {
              setOtp(digits);
              inputRefs.current[3]?.focus();
            }
          }
        })
        .catch(() => {});
      return () => ac.abort();
    }
  }, [otpSent]);

  const handleOtpChange = (value: string, index: number) => {
    const clean = value.replace(/\D/g, "");
    if (clean.length > 1) {
      const digits = clean.slice(0, 4).split("");
      const newOtp = [...otp];
      digits.forEach((d, i) => {
        newOtp[i] = d;
      });
      setOtp(newOtp);
      const nextIdx = Math.min(digits.length, 3);
      inputRefs.current[nextIdx]?.focus();

      return;
    }

    if (value && isNaN(Number(value))) return;
    const newOtp = [...otp];
    newOtp[index] = clean;
    setOtp(newOtp);

    if (clean && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
    

  };

  const handleOtpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "Enter" && otp.join("").length === 4) {
      e.preventDefault();
      handleVerifyOtp();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    const digits = pasted.split("");
    const newOtp = ["", "", "", ""];
    digits.forEach((d, i) => {
      newOtp[i] = d;
    });
    setOtp(newOtp);
    const focusIdx = Math.min(digits.length, 3);
    inputRefs.current[focusIdx]?.focus();

  };
    
  useEffect(() => {
    // Send session start
    fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        source: "wizard",
        eventType: "SESSION_START",
        step: 1
      })
    }).catch(console.error);
  }, [sessionId]);

  useEffect(() => {
    if (step > 1) {
      fetch("/api/analytics/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          source: "wizard",
          eventType: "STEP_VIEWED",
          step
        })
      }).catch(console.error);
    }
  }, [step, sessionId]);

  const [req, setReq] = useState<Partial<CCTVRequirement>>({
    installation_type: "new",
    camera_count: 4,
    indoor_camera_count: 2,
    outdoor_camera_count: 2,
    wifi_camera_count: 0,
    wifi_indoor_ptz_count: 0,
    wifi_indoor_fixed_count: 0,
    wifi_outdoor_bullet_count: 0,
    wifi_outdoor_ptz_count: 0,
    wifi_4g_count: 0,
    recording_days: 7,
    recording_mode: "motion",
    technology_preference: "HD",
    wants_remote_viewing: true,
    broadband_status: "yes",
    installation_timeline: "asap"
  });
  
  // Auto-capture referral code & WhatsApp verified lead details from URL parameters & Session
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const getParam = (k: string) => {
        const serverVal = serverSearchParams?.[k];
        if (typeof serverVal === "string") return serverVal;
        if (Array.isArray(serverVal) && serverVal[0]) return serverVal[0];
        return urlParams.get(k);
      };

      // 1. Restore previous WhatsApp session if user navigated away and returned
      let cachedSession: any = null;
      try {
        const rawCached = sessionStorage.getItem("team_cctv_wa_session");
        if (rawCached) cachedSession = JSON.parse(rawCached);
      } catch {}

      const ref = getParam("ref") || getParam("partner_id") || getParam("promo") || cachedSession?.ref;
      const rawPhone = getParam("phone") || getParam("mobile") || cachedSession?.phone;
      const nameParam = getParam("name") || getParam("customer_name") || cachedSession?.name;
      const existingLeadIdParam = getParam("leadId") || getParam("lead_id") || cachedSession?.leadId;
      const modeParam = (getParam("mode") || "").toLowerCase();
      const fromLeadIdParam = getParam("fromLeadId") || "";

      if (existingLeadIdParam && !leadId) {
        setLeadId(existingLeadIdParam);
        if (modeParam === "update") {
          setTargetLeadIdForUpdate(existingLeadIdParam);
        }
      }
      if (modeParam === "copy" && fromLeadIdParam) {
        setCopiedFromMeta({ leadId: fromLeadIdParam });
      }
      if ((modeParam === "copy" && fromLeadIdParam) || (modeParam === "update" && existingLeadIdParam)) {
        const lookupId = modeParam === "copy" ? fromLeadIdParam : existingLeadIdParam;
        fetch("/api/customer/existing-quotes")
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            const match = data?.quotes?.find((q: any) => q.leadId === lookupId);
            if (!match) return;
            const tpl = match.template_answers || {};
            setReq((prev) => ({
              ...prev,
              customer_name: prev.customer_name || match.customer_name || "",
              customer_mobile: prev.customer_mobile || data.mobile || "",
              ...(modeParam === "update" && match.pincode ? { customer_pincode: match.pincode } : {}),
              property_type: tpl.property_type || prev.property_type,
              technology_preference: tpl.technology_preference || prev.technology_preference,
              camera_count: tpl.camera_count || prev.camera_count,
              outdoor_camera_count: tpl.outdoor_camera_count ?? prev.outdoor_camera_count,
              indoor_camera_count: tpl.indoor_camera_count ?? prev.indoor_camera_count,
              wifi_camera_count: tpl.wifi_camera_count ?? prev.wifi_camera_count,
              recording_days: tpl.recording_days ?? prev.recording_days,
              cabling_done: tpl.cabling_done ?? prev.cabling_done,
              ...(tpl.total_cable_length_meters ? { total_cable_length_meters: tpl.total_cable_length_meters } : {}),
              ...(tpl.cable_length_meters ? { cable_length_meters: tpl.cable_length_meters } : {}),
              ...(tpl.total_power_cable_meters ? { total_power_cable_meters: tpl.total_power_cable_meters } : {}),
              ...(tpl.wiring_type ? { wiring_type: tpl.wiring_type } : {}),
              brand_preference: tpl.brand_preference || prev.brand_preference,
              resolution_preference: tpl.resolution_preference || prev.resolution_preference,
            }));
            if (modeParam === "copy") {
              setCopiedFromMeta({ leadId: match.leadId, quoteId: match.quoteId });
              setPendingVerifiedMobile(data.mobile || "");
              setQuickAdjustSource(match);
              setQuickAdjustOpen(true);
            } else {
              toast.success(`Updating Quote v${match.version} — changes will save as v${match.version + 1}`);
            }
          })
          .catch(() => {});
      }

      // Pre-capture verified mobile from WhatsApp redirect
      if (rawPhone) {
        const digits = String(rawPhone).replace(/\D/g, "");
        const cleanPhone = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
        if (cleanPhone.length === 10 && /^[6-9]\d{9}$/.test(cleanPhone)) {
          setReq(prev => ({ ...prev, customer_mobile: cleanPhone }));
          setIsPhonePreVerified(true);
          setPreVerifiedPhone(cleanPhone);

          // Persist to sessionStorage so user can browse and return without losing verified state
          try {
            sessionStorage.setItem("team_cctv_wa_session", JSON.stringify({
              phone: cleanPhone,
              name: nameParam || cachedSession?.name || "",
              ref: ref || cachedSession?.ref || "",
              leadId: existingLeadIdParam || cachedSession?.leadId || null
            }));
          } catch {}
        }
      }

      const langParam = getParam("lang") || getParam("locale");
      if (langParam && ['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn', 'bn', 'ml', 'pa', 'or'].includes(langParam.toLowerCase())) {
        setLocale(langParam.toLowerCase() as LocaleCode);
      }

      // Restore exact step and sync code when resumed from WhatsApp via /r/[code]
      const syncParam = getParam("sync");
      if (syncParam) {
        setActiveSyncCode(syncParam.toUpperCase());
      }
      const stepParam = getParam("step");
      if (stepParam) {
        const parsedStep = parseInt(stepParam, 10);
        if (!Number.isNaN(parsedStep) && parsedStep >= 1 && parsedStep <= 6) {
          setStep(parsedStep);
          if (syncParam) {
            toast.success(`Resumed from WhatsApp (#${syncParam.toUpperCase()}) at Step ${parsedStep}`);
          }
        }
      }

      if (nameParam) {
        setReq(prev => ({ ...prev, customer_name: prev.customer_name || nameParam }));
      }
      if (ref) {
        setReq(prev => ({ ...prev, partner_id: ref.toUpperCase() }));
      }
      
      const propParam = getParam("property");
      const camParam = getParam("cameras");
      if (propParam || camParam) {
        const count = camParam ? Math.min(Math.max(parseInt(camParam, 10) || 4, 1), 64) : 4;
        const indoor = Math.floor(count / 2);
        const outdoor = count - indoor;
        setReq(prev => ({
          ...prev,
          ...(propParam ? { property_type: propParam as any } : {}),
          ...(camParam ? { camera_count: count, indoor_camera_count: indoor, outdoor_camera_count: outdoor } : {}),
        }));
      }

      const pin = getParam("pincode");
      if (pin) {
        setReq(prev => ({ ...prev, customer_pincode: pin }));
        setIsLoadingLocalities(true);
        fetch(`/api/pincode/${pin}`)
          .then(res => res.json())
          .then(data => {
            if (data.quadrants && data.quadrants.length > 0) {
              const formatHubLabel = (q: any) => q.anchor && q.anchor !== q.zone ? `${q.zone} (${q.anchor}) - ${q.coverage}` : `${q.zone} - ${q.coverage}`;
              setLocalities(data.quadrants.map(formatHubLabel));
            } else if (data.areas && data.areas.length > 0) {
              setLocalities(data.areas);
            }
            if (data.state) {
              setLocaleFromPincode(getStateLanguage(data.state));
            }
            if (data.lat && data.lng) {
              setMapCenter({ lat: data.lat, lng: data.lng });
              setReq(prev => ({ ...prev, lat: prev.lat || data.lat, lng: prev.lng || data.lng }));
            }
          })
          .catch(err => console.error("Failed to fetch pincode areas:", err))
          .finally(() => setIsLoadingLocalities(false));
      }
    }
  }, [serverSearchParams]);

  const [loading, setLoading] = useState(false);
  const [quoteResult, setQuoteResult] = useState<any>(null);
  const totalSteps = 6;
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [customizerPlanId, setCustomizerPlanId] = useState<string | null>(null);
  const [isWirelessExpanded, setIsWirelessExpanded] = useState(false);

  const handleNext = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setStep(s => Math.min(s + 1, totalSteps));
  };
  const handlePrev = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (step === 6 && isPreparingCatalog) {
      setIsPreparingCatalog(false);
      return;
    }
    if (step === 6 && otpSent) {
      setOtpSent(false);
      setOtp(["", "", "", ""]);
      return;
    }
    if (step === 6 && isProBuilderFlow) {
      setStep(0);
      setIsProBuilderFlow(false);
      return;
    }
    if (step === 2 && req.installation_type === "addon") {
      if (callbackSubmitted) {
        setCallbackSubmitted(false);
        setOtpSent(false);
        setOtp(["", "", "", ""]);
        updateReq({ existing_system_known: undefined });
        return;
      }
      if (otpSent) {
        setOtpSent(false);
        setOtp(["", "", "", ""]);
        return;
      }
      if (req.existing_system_known !== undefined) {
        updateReq({ existing_system_known: undefined });
        return;
      }
    }
    setStep(s => Math.max(s - 1, 0));
  };

  const generateQuote = async (finalReq: CCTVRequirement) => {
    setLoading(true);
    try {
      const res = await fetch("/api/quote/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(finalReq)
      });
      
      const text = await res.text();
      console.log("API RESPONSE TEXT:", text.substring(0, 500));
      try {
        const data = JSON.parse(text);
        if (data.success) {
          setQuoteResult(data);
        } else {
          console.error("API error success:false", data);
          toast.error(extractErrorMessage(data, t("toast_quote_error", "Error generating quote")));
        }
      } catch (err) {
        console.error("Failed to parse JSON. Response text was:", text.substring(0, 500));
        toast.error(t("toast_quote_error", "Error generating quote"));
      }
    } catch (e: any) {
      console.error(e);
      toast.error(extractErrorMessage(e, t("toast_quote_error", "Error generating quote")));
    }
    setLoading(false);
  };

  const submitLeadAndNavigate = async (
    cleanMobile: string,
    isPreVerified = false,
    opts?: {
      targetLeadId?: string | null;
      copiedFromLeadId?: string | null;
      copiedFromQuoteId?: string | null;
      reqOverride?: Partial<CCTVRequirement>;
      siteLabel?: string;
    }
  ) => {
    setLoading(true);
    try {
      const effectiveReq: CCTVRequirement = { ...req, ...(opts?.reqOverride || {}) };
      let city = "";
      let pincode = "";
      let sourceTag = isPreVerified ? "whatsapp_verified" : "website_wizard";
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        city = urlParams.get("city") || "";
        pincode = String(effectiveReq.customer_pincode || urlParams.get("pincode") || "").replace(/\D/g, "").slice(0, 6);
        const paramSource = urlParams.get("source") || urlParams.get("utm_source");
        if (paramSource) sourceTag = paramSource;
      }

      const gate = validateQuoteUnlockIdentity({
        customer_name: effectiveReq.customer_name,
        mobile_number: cleanMobile,
        pincode,
      });
      if (!gate.ok) {
        toast.error(gate.message);
        setLoading(false);
        setIsPreparingCatalog(false);
        return;
      }

      const payload = {
        customer_name: effectiveReq.customer_name || "",
        mobile_number: cleanMobile,
        email: effectiveReq.customer_email || undefined,
        timeline: effectiveReq.installation_timeline || "asap",
        source: effectiveReq.partner_id ? "partner_referral" : sourceTag,
        wizard_answers: { 
          ...effectiveReq, 
          q_timeline: effectiveReq.installation_timeline || "asap",
          timeline: effectiveReq.installation_timeline || "asap",
          installation_timeline: effectiveReq.installation_timeline || "asap",
          broadband_status: effectiveReq.broadband_status, 
          q_broadband: effectiveReq.broadband_status, 
          pincode, 
          city,
          verified_via: isPreVerified ? "whatsapp_omnichannel" : "whatsapp_otp"
        },
        property_type: effectiveReq.property_type || "home",
        technology_choice: (() => {
          const pref = String(effectiveReq.technology_preference || "HD");
          const prefLower = pref.toLowerCase();
          const isPureWirelessPref = prefLower === "wireless" || prefLower === "wifi" || prefLower === "4g_solar";
          const wifiCount = Number(effectiveReq.wifi_camera_count) || 0;
          const wiredCount = isPureWirelessPref ? 0 : ((Number(effectiveReq.outdoor_camera_count) || 0) + (Number(effectiveReq.indoor_camera_count) || 0));
          const mixedReqs = Array.isArray((effectiveReq as any).mixed_camera_requirements) ? (effectiveReq as any).mixed_camera_requirements : [];
          const hasMixedHybrid = mixedReqs.some((m: any) => m?.technology === "Wireless") && mixedReqs.some((m: any) => m?.technology && m.technology !== "Wireless");
          return ((wifiCount > 0 && wiredCount > 0) || hasMixedHybrid || (effectiveReq as any).is_hybrid === true || prefLower === "hybrid") ? "Hybrid" : pref;
        })(),
        cabling_done: effectiveReq.cabling_done || false,
        camera_count: (() => {
          const calcWired = (Number(effectiveReq.outdoor_camera_count) || 0) + (Number(effectiveReq.indoor_camera_count) || 0);
          const calcTotal = effectiveReq.technology_preference === "Wireless"
            ? (Number(effectiveReq.wifi_camera_count) || calcWired || 2)
            : (calcWired + (Number(effectiveReq.wifi_camera_count) || 0));
          return calcTotal || Number(effectiveReq.camera_count) || 4;
        })(),
        detected_city: city,
        firebase_uid: auth.currentUser?.uid || (isPreVerified ? `wa_${cleanMobile}` : "anonymous")
      };
      
      const isCallbackScenario = effectiveReq.installation_type === "addon" && effectiveReq.existing_system_known === false;
      const effectiveTargetLeadId = opts?.targetLeadId ?? targetLeadIdForUpdate ?? null;
      const effectiveCopiedFrom = opts?.copiedFromLeadId ?? copiedFromMeta?.leadId ?? null;
      const effectiveCopiedQuote = opts?.copiedFromQuoteId ?? copiedFromMeta?.quoteId ?? null;
      const effectiveSiteLabel = (opts?.siteLabel ?? siteLabelForSubmit ?? "").trim();
      const effectiveCableMeters = Number((effectiveReq as any).total_cable_length_meters ?? (effectiveReq as any).total_power_cable_meters ?? 0);
      const intentSig = `${cleanMobile}|${pincode}|${payload.camera_count}|${payload.technology_choice}|${effectiveReq.recording_days ?? 7}|${payload.cabling_done ? 1 : 0}|${effectiveCableMeters}|${effectiveTargetLeadId || ""}|${effectiveCopiedFrom || ""}|${effectiveSiteLabel}`;
      if (lastIntentSigRef.current !== intentSig || !idempotencyKeyRef.current) {
        lastIntentSigRef.current = intentSig;
        idempotencyKeyRef.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }
      const newLeadId = await createLeadAction({
        ...payload,
        partial_lead_id: effectiveTargetLeadId ? undefined : (leadId || undefined),
        target_lead_id: effectiveTargetLeadId || undefined,
        copied_from_lead_id: effectiveCopiedFrom || undefined,
        copied_from_quote_id: effectiveCopiedQuote || undefined,
        ...(effectiveSiteLabel ? { site_label: effectiveSiteLabel } : {}),
        idempotency_key: idempotencyKeyRef.current,
        preferred_language: locale,
        wizard_answers: {
          ...payload.wizard_answers,
          locale,
          preferred_language: locale,
          callback_requested: isCallbackScenario,
          callback_reason: isCallbackScenario ? "addon_compatibility_check" : undefined
        }
      } as any);
      if (newLeadId && 'success' in newLeadId && newLeadId.success && newLeadId.id) {
        setLeadId(newLeadId.id);
        setCreatedCallbackLeadId(newLeadId.id);

        trackEvent("generate_lead", {
          lead_id: newLeadId.id,
          property_type: req.property_type || "home",
          technology_choice: payload.technology_choice,
          camera_count: payload.camera_count,
          pincode,
          source: payload.source,
        });

        if (isCallbackScenario) {
          setCallbackSubmitted(true);
          setLoading(false);
          setIsPreparingCatalog(false);
          return;
        }

        if (isProBuilderFlow) { router.push(`/pro-builder?leadId=${newLeadId.id}`); } else { router.push(`/quote/${newLeadId.id}`); }
        return;
      } else {
        console.error("Failed to save lead: ", (newLeadId as any)?.error, (newLeadId as any)?.details);
        toast.error(extractErrorMessage(newLeadId, t("wz_toast_save_lead_err", "Failed to save lead. Please try again.")));
        setIsPreparingCatalog(false);
      }
    } catch (error: any) {
      console.error("Lead submission error:", error);
      toast.error(extractErrorMessage(error, t("wz_toast_gen_err", "Failed to generate quotation. Please try again.")));
      setIsPreparingCatalog(false);
    } finally {
      setLoading(false);
    }
  };

  const handleFinishWizard = async () => {
    const gate = validateQuoteUnlockIdentity({
      customer_name: req.customer_name,
      mobile_number: req.customer_mobile,
      pincode: req.customer_pincode,
    });
    if (!gate.ok) {
      toast.error(gate.message);
      return;
    }
    
    setLoading(true);
    try {
      const cleanMobile = gate.mobile;

      // Fast-track: If mobile was verified via WhatsApp omnichannel referral, bypass OTP!
      if (isPhonePreVerified && cleanMobile === preVerifiedPhone) {
        setIsPreparingCatalog(true);
        await submitLeadAndNavigate(cleanMobile, true);
        return;
      }

      if (false) {
        setConfirmationResult({
          confirm: async (code: string) => {
            return { user: { uid: "mock-e2e-uid" } } as any;
          }
        } as any);
        setOtpSent(true);
        setCountdown(30);
        setOtp(["", "", "", ""]);
        setLoading(false);
        return;
      }
      
      const res = await fetch("/api/auth/otp/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanMobile }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        toast.error(extractErrorMessage(data, t("wz_toast_wa_otp_err", "Failed to send WhatsApp OTP.")));
        return;
      }
      
      setOtpSent(true);
      setCountdown(30);
      setOtp(["", "", "", ""]);
      toast.success(t("toast_otp_sent_to_number", "WhatsApp OTP sent to your number."));

      // Zero-Loss OTP Capture: save partial lead in background so OTP drop-offs are never lost
      upsertPartialOtpLeadAction({
        customer_name: req.customer_name || "",
        mobile_number: cleanMobile,
        pincode: req.customer_pincode || "",
        property_type: req.property_type || "home",
        technology_choice: req.technology_preference || "HD",
        camera_count: (Number(req.outdoor_camera_count) || 0) + (Number(req.indoor_camera_count) || 0) + (Number(req.wifi_camera_count) || 0) || Number(req.camera_count) || 4,
        wizard_answers: { ...req, locale, preferred_language: locale },
        source: req.partner_id ? "partner_referral_otp_pending" : "wizard_otp_pending",
        preferred_language: locale,
      }).then((res) => {
        if (res?.success && res.id) setLeadId(res.id);
      }).catch(() => {});
      
    } catch (error: any) {
      console.error("OTP Send Error:", error);
      toast.error(extractErrorMessage(error, t("toast_network_error", "Network error. Please try again.")));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = codeOverride || otp.join("");
    if (code.length !== 4) {
      toast.error(t("toast_enter_4digit_otp", "Please enter the 4-digit OTP."));
      return;
    }
    
    setLoading(true);
    try {
      const cleanMobile = (req.customer_mobile || "").replace(/\s/g, "");
      
      const res = await fetch("/api/auth/otp/whatsapp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanMobile, otp: code }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, t("wz_err_invalid_otp", "Invalid OTP code.")));
      }
      
      // We get a custom token back, sign in with it!
      if (data.customToken) {
        await signInWithCustomToken(auth, data.customToken);
      }
      
      toast.success(t("wz_toast_verify_ok", "Verification successful!"));
      setOtpSent(false);

      // Returning customer check (strictly AFTER OTP verification — zero PII leak before OTP)
      if (!targetLeadIdForUpdate && !copiedFromMeta && auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          const eqRes = await fetch(
            `/api/customer/existing-quotes${leadId ? `?excludeLeadId=${encodeURIComponent(leadId)}` : ""}`,
            { headers: { Authorization: `Bearer ${idToken}` } }
          );
          if (eqRes.ok) {
            const eqData = await eqRes.json();
            const found: ExistingCustomerQuoteSummary[] = Array.isArray(eqData?.quotes) ? eqData.quotes : [];
            if (found.length > 0) {
              setPendingVerifiedMobile(cleanMobile);
              setExistingQuotes(found);
              setExistingQuotesOpen(true);
              setLoading(false);
              return;
            }
          }
        } catch {
          // Non-blocking: falls through to normal quote generation
        }
      }

      setIsPreparingCatalog(true);
      await submitLeadAndNavigate(cleanMobile, false);
    } catch (error: any) {
      console.error("OTP verification error:", error);
      toast.error(extractErrorMessage(error, t("wz_toast_check_code", "Please check the code and try again.")));
      setIsPreparingCatalog(false);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateQuote = (newReq: CCTVRequirement) => {
    setReq(newReq);
    generateQuote(newReq);
    setIsEditDrawerOpen(false);
  };

  const updateReq = (updates: Partial<CCTVRequirement>) => {
    setReq(prev => ({ ...prev, ...updates }));
  };

  
  const handleWizardMapClick = async (e: google.maps.MapMouseEvent) => {
    if (!e.latLng || typeof google === 'undefined') return;
    
    setIsGeocoding(true);
    const geocoder = new window.google.maps.Geocoder();
    
    try {
      const response = await geocoder.geocode({ location: e.latLng });
      const results = response.results;
      
      if (results && results.length > 0) {
        const address = results[0].formatted_address;
        let foundPincode = "";
        
        for (const res of results) {
          const postalComponent = res.address_components.find(c => c.types.includes("postal_code"));
          if (postalComponent) {
            foundPincode = postalComponent.long_name;
            break;
          }
        }
        
        setReq(prev => ({
          ...prev,
          lat: e.latLng!.lat(),
          lng: e.latLng!.lng(),
          customer_address: address,
          customer_pincode: foundPincode
        }));
        
        toast.success(t("wz_toast_loc_pinned", "Location pinned successfully!"));
      }
    } catch (err) {
      console.error("Geocoding failed:", err);
      toast.error(t("wz_toast_loc_err", "Failed to lookup this area."));
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleSelectBasePlan = (planId: string) => {
    setCustomizerPlanId(planId);
  };

  const handleConfirmCustomizer = async (planType: string, modifiedPricingSnapshot?: any, updatedRequirement?: CCTVRequirement) => {
    const mobile = quoteResult.requirement.customer_mobile;
    const name = quoteResult.requirement.customer_name;
    
    if (!mobile) {
      toast.error(t("wz_toast_mobile_req", "Mobile number is required."));
      return;
    }
    
    setLoading(true);
    try {
      const pricingToSave = modifiedPricingSnapshot || quoteResult.plans[planType];
      const reqToSave = updatedRequirement || quoteResult.requirement;
      const res = await fetch("/api/quote/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: leadId,
          customer_mobile: mobile,
          customer_name: name,
          requirementSnapshot: reqToSave,
          configurationSnapshot: quoteResult.configuration,
          pricingSnapshot: pricingToSave,
          selectedPlan: planType
        })
      });
      const data = await res.json();
      if (data.success) {
        fetch("/api/analytics/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            source: "wizard",
            eventType: "QUOTE_GENERATED",
            metadata: { quoteId: data.quoteId }
          })
        }).catch(console.error);

        // Redirect to unified rich quotation and comparison experience
        const targetId = data.leadId || data.quoteId;
        router.push(`/quote/${targetId}`);
        return;
      } else {
        toast.error(extractErrorMessage(data, t("wz_toast_save_quote_err", "Failed to save quote.")));
      }
    } catch (e) {
      console.error(e);
      toast.error(extractErrorMessage(e, t("wz_toast_save_quote_err", "Failed to save quote.")));
    }
    setLoading(false);
  };







    if (customizerPlanId && quoteResult) {
    return (
      <CameraCustomizer
        basePlanId={customizerPlanId}
        basePlan={quoteResult.plans[customizerPlanId]}
        requirement={quoteResult.requirement}
        availableAddons={quoteResult.addons || []}
        storageDrives={quoteResult.storageDrives || []}
        onBack={() => setCustomizerPlanId(null)}
        onConfirm={(modifiedPlan, updatedReq) => handleConfirmCustomizer(customizerPlanId, modifiedPlan, updatedReq)}
        isSaving={loading}
      />
    );
  }

  if (quoteResult) {

    return (
      <div className="max-w-6xl mx-auto py-6 md:py-12 px-4 sm:px-6">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4">{t("wz_your_cctv_options")}</h1>
          <p className="text-gray-600">{t("wz_select_the_plan_that_best_fits")}</p>
        </div>
        
        <QuoteComparison 
            plans={quoteResult.plans}
            requirement={quoteResult.requirement}
            onSelectPlan={handleSelectBasePlan}
          onEditConfiguration={() => setIsEditDrawerOpen(true)}
        />

        <EditConfigurationDrawer 
          isOpen={isEditDrawerOpen}
          onClose={() => setIsEditDrawerOpen(false)}
          currentRequirement={quoteResult.requirement}
          onUpdate={handleUpdateQuote}
          isUpdating={loading}
        />
      </div>
    );
  }


  if (!isMounted) {
    return <div className="max-w-3xl mx-auto py-6 md:py-12 px-4 sm:px-6 animate-pulse bg-gray-100 rounded-2xl h-[400px]"></div>;
  }

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <div className="space-y-6 animate-in fade-in">
            <h2 className="text-3xl font-semibold mb-2 text-center text-slate-900">{t("wz_how_would_you_like_to_build_yo")}</h2>
            <p className="text-center text-slate-500 mb-8 max-w-lg mx-auto">{t("wz_choose_between_our_easy_guided")}</p>
            
            {/* Primary Action: Big Guided Setup Card */}
            <button
              type="button"
              data-tour="setup-choice"
              onClick={() => setStep(1)}
              className="w-full text-left p-6 sm:p-8 rounded-2xl border-2 border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 hover:border-blue-600 transition-all group shadow-sm hover:shadow-md cursor-pointer block"
            >
              <span className="flex items-center gap-2 font-black text-xl sm:text-2xl text-blue-900 dark:text-blue-300 group-hover:text-blue-700 dark:group-hover:text-blue-200 mb-2 sm:mb-3">
                <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                {t("wz_guided_setup_recommended")}
              </span>
              <span className="block text-sm sm:text-base text-blue-800 dark:text-blue-200/90 font-medium leading-relaxed">
                {t("wz_answer_a_few_simple_questions_")}
              </span>
            </button>

            {/* Secondary Action: Subtle text link for advanced users */}
            <div className="text-center pt-2 sm:pt-4">
              <button
                type="button"
                data-tour="setup-custom-choice"
                onClick={() => { setIsProBuilderFlow(true); setStep(6); }}
                className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer inline-flex flex-wrap items-center justify-center gap-1 leading-relaxed max-w-xl mx-auto px-3 py-2 rounded-xl bg-slate-50/50 dark:bg-zinc-900/50 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200/60 dark:border-zinc-800"
              >
                <span className="font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 inline-block shrink-0" />
                  {t("wz_custom_build_advanced")}:
                </span>
                <span>
                  {t("wz_i_already_know_exactly_what_ca")}
                </span>
              </button>
            </div>
          </div>
        );
      case 1:
        return (
          <div className="space-y-4 sm:space-y-6 animate-in fade-in">
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{t("wz_what_kind_of_installation_do_y")}</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">{t("wz_select_setup_type_calc_wire")}</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              <button
                data-tour="installation-type"
                onClick={() => { updateReq({ installation_type: "new", technology_preference: "HD", is_4g: false, property_type: req.property_type || "home" }); handleNext(); }}
                className={`p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-left hover:border-blue-500 transition-all cursor-pointer group ${req.installation_type === "new" && req.technology_preference !== "Wireless" ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40 shadow-sm" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800"}`}>
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300">{t("wz_wired_setup_tag")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">{t("wz_wifi_support_tag")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-200 ml-auto">{t("wz_dvr_nvr_tag")}</span>
                </div>
                <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-blue-600">{t("wz_completely_new_system")}</span>
                <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_wired_card_desc")}</span>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  <span>{t("wz_247_cont_rec")}</span>
                  <span>•</span>
                  <span>{t("wz_15_60_storage")}</span>
                </div>
              </button>

              <button
                data-tour="installation-type-wireless"
                onClick={() => { 
                updateReq({ 
                  installation_type: "new", 
                  technology_preference: "Wireless", 
                  is_4g: false, 
                  broadband_status: "yes", 
                  cabling_done: true, 
                  installation_preference: "pro", 
                  property_type: req.property_type || "home",
                  wifi_camera_count: (Number(req.wifi_camera_count) || 0) > 0 ? req.wifi_camera_count : 2,
                  wifi_indoor_ptz_count: (Number(req.wifi_indoor_ptz_count) || 0) > 0 ? req.wifi_indoor_ptz_count : 1,
                  wifi_outdoor_bullet_count: (Number(req.wifi_outdoor_bullet_count) || 0) > 0 ? req.wifi_outdoor_bullet_count : 1,
                  camera_count: (Number(req.wifi_camera_count) || 0) > 0 ? req.wifi_camera_count : 2
                }); 
                handleNext(); 
              }}
                className={`p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-left hover:border-emerald-500 transition-all cursor-pointer group ${req.installation_type === "new" && req.technology_preference === "Wireless" && !req.is_4g ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 shadow-sm" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800"}`}>
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300">{t("wz_c_wf_tag", "Smart Wireless")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">{t("wz_c_wf_badge", "Wi-Fi & Standalone")}</span>
                </div>
                <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-emerald-600">{t("wz_c_wf_title", "Smart Wireless CCTV Cameras")}</span>
                <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_c_wf_desc", "Zero video cabling. Flexible placement for rooms, shops & gates with 360° Pan-Tilt, Fixed views, MicroSD recording & live phone app.")}</span>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span>{t("wz_c_wf_p1", "✓ 360° Pan-Tilt & 2-Way Talk")}</span>
                  <span>•</span>
                  <span>{t("wz_c_wf_p2", "✓ Dedicated SD Card Storage")}</span>
                </div>
              </button>

              {/* 4G SIM Cellular Cameras Fast-Track */}
              <button
                data-tour="installation-type-4g"
                onClick={() => { 
                updateReq({ 
                  installation_type: "new", 
                  technology_preference: "Wireless", 
                  is_4g: true, 
                  has_4g_sim: true, 
                  broadband_status: "independent_4g", 
                  cabling_done: true, 
                  installation_preference: "pro", 
                  property_type: req.property_type || "farmhouse",
                  wifi_camera_count: 2,
                  wifi_4g_count: 2,
                  camera_count: 2
                }); 
                handleNext(); 
              }}
                className={`p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-left hover:border-amber-500 transition-all cursor-pointer group relative ${req.installation_type === "new" && req.is_4g ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 shadow-sm" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800"}`}>
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-100 dark:bg-amber-900/80 text-amber-800 dark:text-amber-200">{t("wz_c_4g_tag", "4G SIM & Solar")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-amber-200/80 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">{t("wz_c_4g_badge", "No Wi-Fi Needed")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 ml-auto">{t("wz_c_4g_loc", "Farm / Remote")}</span>
                </div>
                <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-amber-600">{t("wz_c_4g_title", "4G SIM / Solar Standalone Cameras")}</span>
                <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_c_4g_desc", "Designed for farmhouses, empty plots, boundary walls, and remote sites where broadband does not exist. Runs on 4G SIM & optional solar/battery.")}</span>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  <span>{t("wz_c_4g_p1", "✓ In-built 4G SIM Slot")}</span>
                  <span>•</span>
                  <span>{t("wz_c_4g_p2", "✓ Weatherproof IP66 & Solar Ready")}</span>
                </div>
              </button>

              <button
                data-tour="installation-type-addon"
                onClick={() => { updateReq({ installation_type: "addon", existing_system_known: undefined }); handleNext(); }}
                className={`p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-left hover:border-blue-500 transition-all cursor-pointer group ${req.installation_type === "addon" ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40 shadow-sm" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800"}`}>
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">{t("wz_c_exp_tag", "Expansion")}</span>
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">{t("wz_c_exp_badge", "Compatibility Checked")}</span>
                </div>
                <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-blue-600">{t("wz_add_to_existing_system")}</span>
                <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_i_already_have_a_cctv_system_a")}</span>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                  <span>{t("wz_c_exp_p1", "✓ Free Tech Assessment")}</span>
                  <span>•</span>
                  <span>{t("wz_c_exp_p2", "✓ 100% Guaranteed")}</span>
                </div>
              </button>
            </div>
            
            <div className="pt-2 sm:pt-4">
              <Button variant="outline" onClick={handlePrev} className="h-11 px-5 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2">
                {t("wz_back")}
              </Button>
            </div>
          </div>
        );
      case 2:
        if (req.installation_type === "addon") {
           // Screen 2A: Dedicated specs inquiry screen
           if (req.existing_system_known === undefined) {
             return (
               <div className="space-y-4 sm:space-y-6 animate-in fade-in">
                 <div>
                   <span className="inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 mb-2">
                     {t("wz_addon_badge", "Add-on Compatibility")}
                   </span>
                   <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                     {t("wz_do_you_know_the_technical_spec")}
                   </h2>
                   <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">
                     {t("wz_addon_sub", "To ensure your new cameras are 100% compatible with your existing recorder.")}
                   </p>
                 </div>

                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-1">
                   <button
                     type="button"
                     onClick={() => updateReq({ existing_system_known: true })}
                     className="p-5 rounded-2xl border-2 text-left hover:border-blue-500 transition-all cursor-pointer bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-md group"
                   >
                     <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-3 group-hover:scale-105 transition-transform">
                       <CheckCircle2 className="w-5 h-5" />
                     </div>
                     <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                       {t("wz_yes_i_know")}
                     </span>
                     <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
                       {t("wz_i_know_my_dvr_channels_and_tec")}
                     </span>
                   </button>

                   <button
                     type="button"
                     onClick={() => updateReq({ existing_system_known: false })}
                     className="p-5 rounded-2xl border-2 text-left hover:border-amber-500 transition-all cursor-pointer bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:shadow-md group"
                   >
                     <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-3 group-hover:scale-105 transition-transform">
                       <HelpCircle className="w-5 h-5" />
                     </div>
                     <span className="block font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400">
                       {t("wz_no_i_dont_know")}
                     </span>
                     <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
                       {t("wz_help_me_check_compatibility")}
                     </span>
                   </button>
                 </div>

                 <div className="pt-2 sm:pt-4">
                   <Button variant="outline" onClick={handlePrev} className="h-11 px-5 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2">
                     {t("wz_back")}
                   </Button>
                 </div>
               </div>
             );
           }

           // Screen 2B: Free Compatibility Callback form & Verification
           if (req.existing_system_known === false) {
             // Sub-state 1: Callback Confirmed Screen
             if (callbackSubmitted) {
               return (
                 <div className="space-y-5 sm:space-y-6 animate-in fade-in text-center py-4 sm:py-6">
                   <div className="w-16 h-16 sm:w-20 sm:h-20 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                     <CheckCircle2 className="w-9 h-9 sm:w-11 sm:h-11" />
                   </div>

                   <div>
                     <span className="inline-block px-3 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 mb-2">
                       {t("wz_cb_badge", "Callback Confirmed • 15 Min SLA")}
                     </span>
                     <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-2">
                       {t("wz_cb_title", "We'll Call You Shortly!")}
                     </h2>
                     <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                       {t("wz_cb_body", "Thank you, {name}. Our senior CCTV engineer will call you on +91 {mobile} within 15 minutes to verify your existing DVR/NVR specifications.", { name: req.customer_name || "", mobile: req.customer_mobile || "" })}
                     </p>
                     {createdCallbackLeadId && (
                       <p className="text-[11px] text-slate-400 dark:text-zinc-500 font-mono mt-1.5">
                         {t("wz_cb_ref", "Reference ID: #{id}", { id: createdCallbackLeadId.slice(-6).toUpperCase() })}
                       </p>
                     )}
                   </div>

                   {/* Pro Tip Card */}
                   <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-left max-w-md mx-auto">
                     <div className="flex items-start gap-3">
                       <span className="text-xl shrink-0">📸</span>
                       <div>
                         <h4 className="font-bold text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                           {t("wz_cb_tip_t", "Helpful Tip For the Call")}
                         </h4>
                         <p className="text-[11px] sm:text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
                           {t("wz_cb_tip_d", "If you are near your DVR/NVR recorder, keep a quick photo of the back panel (where camera cables connect) or brand model sticker ready. Our engineer will immediately identify compatibility.")}
                         </p>
                       </div>
                     </div>
                   </div>

                   {/* Quick Action Buttons */}
                   <div className="space-y-2.5 max-w-md mx-auto pt-2">
                     <a
                       href={getWhatsAppUniversalUrl(
                         process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || SUPPORT_WHATSAPP_NUMBER,
                         `Hi TEAM CCTV, I just requested a compatibility callback for adding cameras to my existing system.\n\n• Name: ${req.customer_name || ''}\n• Mobile: +91 ${req.customer_mobile || ''}\n• Request Ref: #${(createdCallbackLeadId || '').slice(-6).toUpperCase()}`
                       )}
                       target="_blank"
                       rel="noopener noreferrer"
                       className="w-full min-h-12 h-auto py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer text-sm text-center whitespace-normal"
                     >
                       <span>{t("wz_cb_wa_btn", "💬 Chat with Engineer on WhatsApp")}</span>
                     </a>

                     <Link
                       href="/"
                       className="w-full min-h-11 h-auto py-2 px-4 rounded-xl border-2 border-gray-200 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-bold flex items-center justify-center transition-all text-xs sm:text-sm whitespace-normal"
                     >
                       {t("wz_cb_home_btn", "Back to Home")}
                     </Link>
                   </div>
                 </div>
               );
             }

             // Sub-state 2: OTP Verification Screen
             if (otpSent) {
               return (
                 <div className="space-y-4 sm:space-y-6 animate-in fade-in">
                   <div className="space-y-3">
                     <WhatsAppOtpNotice phone={req.customer_mobile || ""} />
                   </div>

                   <div className="py-1 sm:py-2">
                     <div className="flex justify-center gap-2 sm:gap-3" onPaste={handleOtpPaste}>
                       {otp.map((digit, index) => (
                         <input
                           key={index}
                           ref={(el) => { inputRefs.current[index] = el; }}
                           type="text"
                           inputMode="numeric"
                           pattern="[0-9]*"
                           autoComplete={index === 0 ? "one-time-code" : "off"}
                           maxLength={4}
                           value={digit}
                           onChange={(e) => handleOtpChange(e.target.value, index)}
                           onKeyDown={(e) => handleOtpKeyDown(e, index)}
                           className="w-12 h-14 sm:w-14 sm:h-16 text-center text-xl sm:text-2xl font-black border-2 rounded-xl border-gray-200 dark:border-zinc-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                         />
                       ))}
                     </div>
                   </div>

                   <Button
                     onClick={() => handleVerifyOtp()}
                     disabled={loading || otp.join("").length !== 4}
                     size="lg"
                     className="w-full text-sm sm:text-base h-12 font-bold shadow-md bg-blue-600 hover:bg-blue-700 rounded-xl text-white"
                   >
                     {loading ? (
                       <span className="flex items-center gap-2 justify-center">
                         <Loader2 className="w-4 h-4 animate-spin" /> {t("wz_verifying_btn", "Verifying...")}
                       </span>
                     ) : (
                       t("wz_verify_cb_btn", "Verify & Confirm Callback Request")
                     )}
                   </Button>

                   <div className="flex items-center justify-between pt-1 text-xs sm:text-sm gap-2 flex-wrap">
                     <button
                       type="button"
                       onClick={() => {
                         setOtpSent(false);
                         setOtp(["", "", "", ""]);
                       }}
                       className="text-gray-500 hover:text-gray-800 dark:text-zinc-400 dark:hover:text-zinc-200 font-semibold transition-colors"
                     >
                       {t("wz_change_num_arrow", "← Change Number")}
                     </button>

                     <button
                       type="button"
                       disabled={countdown > 0 || loading}
                       onClick={handleFinishWizard}
                       className={`font-bold transition-colors ${
                         countdown > 0
                           ? "text-gray-400 cursor-not-allowed"
                           : "text-blue-600 hover:text-blue-700 hover:underline"
                       }`}
                     >
                       {countdown > 0 ? t("pb_resend_in", "Resend OTP in {s}s", { s: String(countdown) }) : t("pb_resend_otp", "Resend OTP")}
                     </button>
                   </div>

                   <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 text-center">
                     <a
                       href="/wa/WEBOTP"
                       target="_blank"
                       rel="noopener noreferrer"
                       className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                     >
                       <span>{t("wz_otp_wa_fallback", "OTP not received? Get your quotation directly on WhatsApp →")}</span>
                     </a>
                   </div>
                 </div>
               );
             }

             // Sub-state 3: Name and Mobile Number Form
             return (
               <div className="space-y-4 sm:space-y-6 animate-in fade-in">
                 <div className="p-5 sm:p-6 border rounded-2xl bg-white dark:bg-zinc-900 shadow-sm border-gray-200 dark:border-zinc-800">
                   <span className="inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-md bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 mb-2">
                     {t("wz_free_compat_tag", "Free Compatibility Check")}
                   </span>
                   <h3 className="font-bold text-xl sm:text-2xl mb-2 text-slate-900 dark:text-white">
                     {t("wz_we_need_to_check_your_systems_")}
                   </h3>
                   <p className="text-xs sm:text-sm text-gray-600 dark:text-zinc-400 mb-4">
                     {t("wz_since_you_already_have_a_syste")}
                   </p>
                   <div className="space-y-3 mb-4">
                     <input
                       type="text"
                       placeholder={t("wz_ph_your_name", "Your Name")}
                       value={req.customer_name || ''}
                       onChange={(e) => setReq(prev => ({ ...prev, customer_name: e.target.value }))}
                       className="w-full p-3 sm:p-3.5 border rounded-xl bg-slate-50 dark:bg-zinc-800 dark:border-zinc-700 text-slate-900 dark:text-white"
                     />
                     <input
                       type="tel"
                       placeholder={t("wz_mobile_placeholder")}
                        readOnly={isPhonePreVerified}
                       value={req.customer_mobile || ''}
                       onChange={(e) => setReq(prev => ({ ...prev, customer_mobile: e.target.value.replace(/\D/g, '') }))}
                       className="w-full p-3 sm:p-3.5 border rounded-xl bg-slate-50 dark:bg-zinc-800 dark:border-zinc-700 text-slate-900 dark:text-white"
                       maxLength={10}
                     />
                   </div>
                   <Button
                     onClick={handleFinishWizard}
                     disabled={loading || !req.customer_name || !req.customer_mobile || req.customer_mobile.length < 10}
                     className={`w-full min-h-12 h-auto py-2.5 px-4 whitespace-normal leading-snug rounded-xl text-base font-bold text-white transition-all ${
                        isPhonePreVerified ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20" : "bg-blue-600 hover:bg-blue-700"
                      }`}
                   >
                     {loading ? (
                       <span className="flex items-center gap-2 justify-center">
                         <Loader2 className="w-4 h-4 animate-spin" /> {isPhonePreVerified ? t("wz_submitting_req", "Submitting Request...") : t("wz_sending_otp", "Sending OTP...")}
                       </span>
                     ) : (
                       isPhonePreVerified ? t("wz_req_cb_instant", "⚡ Request Free Callback (Instant)") : t("wz_request_a_free_callback")
                     )}
                   </Button>
                   <div className="mt-5 p-4 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-100 dark:border-blue-900">
                     <h4 className="font-semibold text-blue-900 dark:text-blue-300 mb-2 text-xs sm:text-sm">
                       {t("wz__typical_addon_pricing")}
                     </h4>
                     <ul className="text-xs sm:text-sm text-blue-800 dark:text-blue-200 space-y-1.5">
                       <li>{t("wz__adding_12_cameras_8000__15000")}</li>
                       <li>{t("wz__adding_34_cameras_15000__2800")}</li>
                       <li>{t("wz__dvr_upgrade_if_needed_4000__8")}</li>
                     </ul>
                     <p className="text-[11px] sm:text-xs text-blue-600 dark:text-blue-400 mt-2.5">
                       {t("wz__exact_pricing_depends_on_your")}
                     </p>
                   </div>
                 </div>

                 <div className="pt-1">
                   <Button variant="outline" onClick={handlePrev} className="h-11 px-5 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2">
                     {t("wz_back")}
                   </Button>
                 </div>
               </div>
             );
           }

           // Screen 2C: Known system specifications form
           return (
             <div className="space-y-6 animate-in fade-in">
               <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{t("wz_existing_system_details")}</h2>
               <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium mb-6">{t("wz_tell_us_about_your_current_rec")}</p>
               
               <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white">{t("wz_1_technology")}</h3>
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <button onClick={() => setReq(prev => ({ ...prev, existing_technology: "HD" }))} className={`p-4 rounded-xl border-2 text-center font-bold ${req.existing_technology === 'HD' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800'}`}>{t("wz_analog_hd_bnc_wire")}</button>
                  <button onClick={() => setReq(prev => ({ ...prev, existing_technology: "IP" }))} className={`p-4 rounded-xl border-2 text-center font-bold ${req.existing_technology === 'IP' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800'}`}>{t("wz_ip__network_cat6_wire")}</button>
               </div>
               
               <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white mt-6">{t("wz_2_existing_recorder_channels")}</h3>
               <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[4, 8, 16, 32].map(ch => (
                    <button key={ch} onClick={() => setReq(prev => ({ ...prev, existing_recorder_channels: ch }))} className={`p-4 rounded-xl border-2 text-center font-bold ${req.existing_recorder_channels === ch ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:border-blue-300'}`}>{t("wz_ch_short", "{ch} Ch", { ch: String(ch) })}</button>
                  ))}
               </div>
               
               <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white mt-6">{t("wz_3_currently_working_cameras")}</h3>
               <div className="flex items-center gap-4">
                  <Button variant="outline" size="icon" onClick={() => setReq(prev => ({ ...prev, existing_working_cameras: Math.max(0, (typeof prev.existing_working_cameras === 'number' ? prev.existing_working_cameras : 0) - 1) }))}>-</Button>
                  <input
                    type="number"
                    min="0"
                    value={req.existing_working_cameras === '' ? '' : (req.existing_working_cameras || 0).toString()}
                    onChange={(e) => {
                      if (e.target.value === '') {
                        setReq(prev => ({ ...prev, existing_working_cameras: '' as any }));
                        return;
                      }
                      const val = parseInt(e.target.value);
                      if (!isNaN(val)) {
                        setReq(prev => ({ ...prev, existing_working_cameras: Math.max(0, val) }));
                      }
                    }}
                    className="text-2xl font-bold w-16 text-center text-gray-900 dark:text-white bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <Button variant="outline" size="icon" onClick={() => setReq(prev => ({ ...prev, existing_working_cameras: (typeof prev.existing_working_cameras === 'number' ? prev.existing_working_cameras : 0) + 1 }))}>+</Button>
               </div>

               <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white mt-6">
                 {t("wz_4_existing_storage_action", "4. What would you like to do with recording storage (Hard Disk)?")}
               </h3>
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                 <button
                   type="button"
                   onClick={() => setReq(prev => ({ ...prev, retain_existing_storage: true }))}
                   className={`p-3.5 sm:p-4 rounded-xl border-2 text-left font-medium transition-all ${
                     req.retain_existing_storage === true
                       ? 'border-blue-600 bg-blue-50/80 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200 shadow-xs'
                       : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:border-blue-300'
                   }`}
                 >
                   <div className="flex items-center justify-between mb-1 gap-2">
                     <span className="font-bold text-sm flex items-center gap-1.5">
                       <span>💾</span> {t("wz_storage_keep_old", "Keep my existing Hard Disk")}
                     </span>
                     <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 shrink-0">
                       {t("wz_storage_zero_cost", "₹0 New Cost")}
                     </span>
                   </div>
                   <p className="text-[11px] text-muted-foreground leading-relaxed">
                     {t("wz_storage_keep_old_desc", "Reuse the hard disk from your old DVR (backup days reduce to ~3-5 days after adding more cameras).")}
                   </p>
                 </button>

                 <button
                   type="button"
                   onClick={() => setReq(prev => ({ ...prev, retain_existing_storage: false }))}
                   className={`p-3.5 sm:p-4 rounded-xl border-2 text-left font-medium transition-all ${
                     req.retain_existing_storage !== true
                       ? 'border-blue-600 bg-blue-50/80 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200 shadow-xs'
                       : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 hover:border-blue-300'
                   }`}
                 >
                   <div className="flex items-center justify-between mb-1 gap-2">
                     <span className="font-bold text-sm flex items-center gap-1.5">
                       <span>⭐</span> {t("wz_storage_upgrade_new", "Upgrade to New 2TB/4TB HDD")}
                     </span>
                     <span className="text-[10px] font-black px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 shrink-0">
                       {t("wz_popular_choice", "Best Backup")}
                     </span>
                   </div>
                   <p className="text-[11px] text-muted-foreground leading-relaxed">
                     {t("wz_storage_upgrade_new_desc", "Add a fresh 24x7 surveillance drive for full 15-30 day backup across all old and new cameras.")}
                   </p>
                 </button>
               </div>
               
               <div className="pt-6 flex items-center gap-3">
                 <Button variant="outline" onClick={handlePrev} className="h-12 px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2">
                   {t("wz_back")}
                 </Button>
                 <Button onClick={handleNext} disabled={!req.existing_technology || !req.existing_recorder_channels} className="flex-1 h-12">{t("wz_next_step")}</Button>
               </div>
             </div>
           );
        } else {
           const isPureWireless = req.technology_preference === "Wireless";
           const currentOutdoor = typeof req.outdoor_camera_count === 'number' ? req.outdoor_camera_count : (isPureWireless ? 0 : 2);
           const currentIndoor = typeof req.indoor_camera_count === 'number' ? req.indoor_camera_count : (isPureWireless ? 0 : 2);

           const inPtzCount = typeof req.wifi_indoor_ptz_count === 'number' ? req.wifi_indoor_ptz_count : (isPureWireless && !req.is_4g ? 1 : 0);
           const inFixedCount = typeof req.wifi_indoor_fixed_count === 'number' ? req.wifi_indoor_fixed_count : 0;
           const outBulletCount = typeof req.wifi_outdoor_bullet_count === 'number' ? req.wifi_outdoor_bullet_count : (isPureWireless && !req.is_4g ? 1 : 0);
           const outPtzCount = typeof req.wifi_outdoor_ptz_count === 'number' ? req.wifi_outdoor_ptz_count : 0;
           const sim4gCount = typeof req.wifi_4g_count === 'number' ? req.wifi_4g_count : (req.is_4g ? 2 : 0);

           const totalWireless = inPtzCount + inFixedCount + outBulletCount + outPtzCount + sim4gCount;
           const totalCams = isPureWireless ? totalWireless : (currentOutdoor + currentIndoor + totalWireless);

           const wirelessVariants = [
             {
               key: "wifi_indoor_ptz_count",
               name: t("wz_wv_in_ptz_n", "Indoor 360° Pan-Tilt (Wi-Fi)"),
               icon: "🏠",
               desc: t("wz_wv_in_ptz_d", "Living room, bedroom, baby room, cashier counter"),
               badge: t("wz_wv_in_ptz_b", "360° Motorized View & 2-Way Audio"),
               count: inPtzCount
             },
             {
               key: "wifi_indoor_fixed_count",
               name: t("wz_wv_in_fix_n", "Indoor Fixed Dome / Cube (Wi-Fi)"),
               icon: "🏢",
               desc: t("wz_wv_in_fix_d", "Hallways, corridors, reception desk, billing desk"),
               badge: t("wz_wv_in_fix_b", "Fixed Angle • Compact • Tamper Resistant"),
               count: inFixedCount
             },
             {
               key: "wifi_outdoor_bullet_count",
               name: t("wz_wv_out_bul_n", "Outdoor Fixed Weatherproof Bullet (Wi-Fi)"),
               icon: "🌧️",
               desc: t("wz_wv_out_bul_d", "Main gate, porch, driveway, perimeter wall"),
               badge: t("wz_wv_out_bul_b", "Weatherproof IP66 • Night Color Vision"),
               count: outBulletCount
             },
             {
               key: "wifi_outdoor_ptz_count",
               name: t("wz_wv_out_ptz_n", "Outdoor 360° Pan-Tilt PTZ (Wi-Fi)"),
               icon: "🔄",
               desc: t("wz_wv_out_ptz_d", "Open courtyard, terrace, front garden, yard"),
               badge: t("wz_wv_out_ptz_b", "360° Remote Sweep via Phone App • IP66"),
               count: outPtzCount
             },
             {
               key: "wifi_4g_count",
               name: t("wz_wv_4g_n", "4G SIM / Solar Standalone Camera"),
               icon: "📡",
               desc: t("wz_wv_4g_d", "Farmhouse, empty plot, remote gate, construction site"),
               badge: t("wz_wv_4g_b", "No Broadband Wi-Fi Needed • In-built 4G SIM"),
               count: sim4gCount
             }
           ];

           const updateWirelessCount = (vKey: string, newCount: number) => {
             const safeCount = Math.max(0, newCount);
             const nextVals: Record<string, number> = {
               wifi_indoor_ptz_count: vKey === "wifi_indoor_ptz_count" ? safeCount : inPtzCount,
               wifi_indoor_fixed_count: vKey === "wifi_indoor_fixed_count" ? safeCount : inFixedCount,
               wifi_outdoor_bullet_count: vKey === "wifi_outdoor_bullet_count" ? safeCount : outBulletCount,
               wifi_outdoor_ptz_count: vKey === "wifi_outdoor_ptz_count" ? safeCount : outPtzCount,
               wifi_4g_count: vKey === "wifi_4g_count" ? safeCount : sim4gCount,
             };
             const sumWifi = Object.values(nextVals).reduce((a, b) => a + b, 0);
             const sumIn = nextVals.wifi_indoor_ptz_count + nextVals.wifi_indoor_fixed_count;
             const sumOut = nextVals.wifi_outdoor_bullet_count + nextVals.wifi_outdoor_ptz_count + nextVals.wifi_4g_count;
             const sumAll = isPureWireless ? sumWifi : (currentOutdoor + currentIndoor + sumWifi);

             const nextReq: Partial<CCTVRequirement> = {
               ...req,
               ...nextVals,
               wifi_camera_count: sumWifi,
               wifi_indoor_count: sumIn,
               wifi_outdoor_count: sumOut,
               camera_count: sumAll,
               indoor_camera_count: isPureWireless ? sumIn : currentIndoor,
               outdoor_camera_count: isPureWireless ? sumOut : currentOutdoor,
               has_4g_sim: nextVals.wifi_4g_count > 0 || !!req.is_4g
             };
             nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
             setReq(nextReq);
           };

           const updateWiredOutdoor = (count: number) => {
             const safeVal = Math.max(0, count);
             const sumAll = safeVal + currentIndoor + totalWireless;
             const nextReq: Partial<CCTVRequirement> = {
               ...req,
               outdoor_camera_count: safeVal,
               camera_count: sumAll
             };
             nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
             setReq(nextReq);
           };

           const updateWiredIndoor = (count: number) => {
             const safeVal = Math.max(0, count);
             const sumAll = currentOutdoor + safeVal + totalWireless;
             const nextReq: Partial<CCTVRequirement> = {
               ...req,
               indoor_camera_count: safeVal,
               camera_count: sumAll
             };
             nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
             setReq(nextReq);
           };

            return (
            <div className="space-y-3 sm:space-y-5 animate-in fade-in">
              <div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                  {isPureWireless ? t("wz_wf_choose_t", "Choose Your Smart Wireless Cameras") : t("wz_how_many_cameras_do_you_need")}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">
                  {isPureWireless 
                    ? t("wz_wf_choose_d", "Select quantity for each camera type below. Dedicated MicroSD storage and mobile viewing included.") 
                    : t("wz_select_number_cameras")}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:gap-4">
                {/* 1. Pure Wireless Flow: Display the 5 Purpose Variants directly */}
                {isPureWireless ? (
                  <div className="space-y-2.5">
                    {wirelessVariants.map((v) => (
                      <div 
                        key={v.key} 
                        className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all flex items-center justify-between ${
                          v.count > 0 
                            ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 shadow-sm" 
                            : "border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                        }`}
                      >
                        <div className="space-y-0.5 max-w-[65%] sm:max-w-[70%]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-base sm:text-lg">{v.icon}</span>
                            <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                              {v.name}
                            </h3>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400 leading-snug">
                            {v.desc}
                          </p>
                          <span className="inline-block text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-100/70 dark:bg-blue-900/40 px-2 py-0.5 rounded-md mt-1">
                            {v.badge}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 sm:gap-2 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700 shrink-0">
                          <Button 
                            variant="outline" 
                            size="icon" 
                            className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-gray-100" 
                            onClick={() => updateWirelessCount(v.key, v.count - 1)} 
                            disabled={v.count === 0}
                          >
                            -
                          </Button>
                          <input
                            type="number"
                            min="0"
                            value={v.count.toString()}
                            onChange={(e) => {
                              const val = parseInt(e.target.value);
                              updateWirelessCount(v.key, isNaN(val) ? 0 : val);
                            }}
                            className="text-lg sm:text-xl font-black w-10 sm:w-12 text-center text-blue-700 dark:text-blue-400 bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <Button 
                            variant="outline" 
                            size="icon" 
                            className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-blue-50" 
                            onClick={() => updateWirelessCount(v.key, v.count + 1)}
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  /* 2. Wired / Hybrid Flow */
                  <>
                    <div data-tour="outdoor-cameras" className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                          {t("wz_outdoor_cameras")}
                        </h3>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          {t("wz_weatherproof_bullet")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-gray-100" 
                          onClick={() => updateWiredOutdoor(currentOutdoor - 1)} 
                          disabled={currentOutdoor === 0}
                        >
                          -
                        </Button>
                        <input
                          type="number"
                          min="0"
                          value={currentOutdoor.toString()}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            updateWiredOutdoor(isNaN(val) ? 0 : val);
                          }}
                          className="text-lg sm:text-xl font-black w-10 sm:w-12 text-center text-blue-700 dark:text-blue-400 bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-blue-50" 
                          onClick={() => updateWiredOutdoor(currentOutdoor + 1)}
                        >
                          +
                        </Button>
                      </div>
                    </div>

                    <div data-tour="indoor-cameras" className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                          {t("wz_indoor_cameras")}
                        </h3>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          {t("wz_ceiling_dome")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-gray-100" 
                          onClick={() => updateWiredIndoor(currentIndoor - 1)} 
                          disabled={currentIndoor === 0}
                        >
                          -
                        </Button>
                        <input
                          type="number"
                          min="0"
                          value={currentIndoor.toString()}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            updateWiredIndoor(isNaN(val) ? 0 : val);
                          }}
                          className="text-lg sm:text-xl font-black w-10 sm:w-12 text-center text-blue-700 dark:text-blue-400 bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-blue-50" 
                          onClick={() => updateWiredIndoor(currentIndoor + 1)}
                        >
                          +
                        </Button>
                      </div>
                    </div>

                    {/* Smart Wireless Cameras Collapsible Section in Hybrid mode */}
                    <div data-tour="hybrid-wireless-option">
                    {!isWirelessExpanded && totalWireless === 0 ? (
                      /* Collapsed State: Zero wireless cameras selected */
                      <div 
                        onClick={() => setIsWirelessExpanded(true)}
                        className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-dashed border-blue-200 dark:border-blue-900/60 bg-blue-50/20 dark:bg-zinc-900/40 hover:bg-blue-50/50 dark:hover:bg-zinc-900/70 transition-all cursor-pointer flex items-center justify-between group shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-base sm:text-lg shrink-0 group-hover:scale-105 transition-transform">
                            📡
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                {t("wz_hyb_add_t", "Add Smart Wireless Cameras (Wi-Fi / 4G SIM)")}
                              </h4>
                              <span className="text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                                {t("wz_hyb_opt_b", "Optional • Hybrid")}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                              {t("wz_hyb_add_d", "For remote gate, terrace, baby room, or farm corners without video cables.")}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 px-3 rounded-lg border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-bold text-xs shrink-0 flex items-center gap-1 group-hover:bg-blue-600 group-hover:text-white transition-all pointer-events-none"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t("wz_hyb_add_btn", "Add")}</span>
                        </Button>
                      </div>
                    ) : !isWirelessExpanded && totalWireless > 0 ? (
                      /* Collapsed State: Customer has added wireless cameras */
                      <div 
                        onClick={() => setIsWirelessExpanded(true)}
                        className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-blue-500/70 bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/60 transition-all cursor-pointer flex items-center justify-between group shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center text-base sm:text-lg shrink-0">
                            📡
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-xs sm:text-sm text-blue-950 dark:text-blue-100">
                                {t("wz_hyb_wf_cams", "Smart Wireless Cameras")}
                              </h4>
                              <span className="text-[10px] bg-blue-600 text-white font-bold px-2 py-0.5 rounded-full">
                                {t("wz_hyb_n_added", "{n} Added", { n: String(totalWireless) })}
                              </span>
                            </div>
                            <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                              {[
                                inPtzCount > 0 ? t("wz_hyb_s_in_ptz", "{n}x 360° PTZ", { n: String(inPtzCount) }) : null,
                                inFixedCount > 0 ? t("wz_hyb_s_in_fix", "{n}x Indoor Fixed", { n: String(inFixedCount) }) : null,
                                outBulletCount > 0 ? t("wz_hyb_s_out_bul", "{n}x Outdoor Bullet", { n: String(outBulletCount) }) : null,
                                outPtzCount > 0 ? t("wz_hyb_s_out_ptz", "{n}x Outdoor PTZ", { n: String(outPtzCount) }) : null,
                                sim4gCount > 0 ? t("wz_hyb_s_4g", "{n}x 4G SIM", { n: String(sim4gCount) }) : null,
                              ].filter(Boolean).join(" • ") || t("wz_hyb_click_edit", "Click to edit selection")}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2.5 rounded-lg text-blue-700 dark:text-blue-300 font-bold text-xs shrink-0 flex items-center gap-1 hover:bg-blue-100 dark:hover:bg-blue-900/50 pointer-events-none"
                        >
                          <span>{t("wz_hyb_edit_btn", "Edit")}</span>
                          <ChevronDown className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      /* Expanded State: 5 Variants open with counters & Collapse button */
                      <div className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-blue-200 dark:border-blue-900/60 bg-blue-50/20 dark:bg-zinc-900/50 shadow-sm space-y-3 transition-all animate-in fade-in duration-200">
                        <div 
                          className="flex items-center justify-between gap-2 cursor-pointer select-none pb-2 border-b border-blue-100 dark:border-zinc-800"
                          onClick={() => setIsWirelessExpanded(false)}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-base">📡</span>
                              <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                                {t("wz_hyb_panel_t", "Smart Wireless Cameras (Wi-Fi & 4G SIM)")}
                              </h3>
                              <span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                                {totalWireless > 0 ? t("wz_hyb_n_selected", "{n} Selected", { n: String(totalWireless) }) : t("wz_hyb_opt_b", "Optional • Hybrid")}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                              {t("wz_hyb_add_d", "For remote gate, terrace, baby room, or farm corners without video cables.")}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="p-1.5 rounded-lg hover:bg-blue-100 dark:hover:bg-zinc-800 text-gray-500 dark:text-zinc-400 transition-colors shrink-0 flex items-center gap-1 text-xs font-semibold"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsWirelessExpanded(false);
                            }}
                            title={t("wz_hyb_collapse_tip", "Collapse wireless cameras")}
                          >
                            <span className="hidden sm:inline">{t("wz_hyb_done_btn", "Done")}</span>
                            <ChevronUp className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          {wirelessVariants.map((v) => (
                            <div 
                              key={v.key} 
                              className={`p-2.5 sm:p-3 rounded-xl border flex items-center justify-between transition-all ${
                                v.count > 0 
                                  ? "border-blue-500 bg-white dark:bg-zinc-900 shadow-sm" 
                                  : "border-gray-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50"
                              }`}
                            >
                              <div className="space-y-0.5 max-w-[65%] sm:max-w-[70%]">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm">{v.icon}</span>
                                  <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                                    {v.name}
                                  </span>
                                </div>
                                <span className="text-[10px] text-gray-500 dark:text-zinc-400 block">
                                  {v.desc}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 bg-gray-50 dark:bg-zinc-800 p-0.5 rounded-lg border border-gray-200 dark:border-zinc-700 shrink-0">
                                <button
                                  type="button"
                                  className="w-7 h-7 rounded-md bg-white dark:bg-zinc-900 hover:bg-gray-100 font-black text-xs border"
                                  onClick={() => updateWirelessCount(v.key, v.count - 1)}
                                  disabled={v.count === 0}
                                >
                                  -
                                </button>
                                <span className="w-6 text-center text-xs font-black text-blue-700 dark:text-blue-300">
                                  {v.count}
                                </span>
                                <button
                                  type="button"
                                  className="w-7 h-7 rounded-md bg-white dark:bg-zinc-900 hover:bg-gray-100 font-black text-xs border"
                                  onClick={() => updateWirelessCount(v.key, v.count + 1)}
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    </div>
                  </>
                )}
              </div>

              <div className="bg-blue-50/80 dark:bg-blue-950/40 p-2.5 sm:p-3 rounded-xl flex justify-between items-center border border-blue-100 dark:border-blue-900">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[11px] sm:text-sm text-blue-900 dark:text-blue-200 tracking-tight">
                    {t("wz_total_cameras")}:
                  </span>
                  {isPureWireless ? (
                    <span className="text-[10px] bg-blue-200 dark:bg-blue-900/80 text-blue-900 dark:text-blue-200 font-bold px-2 py-0.5 rounded-md">
                      {t("wz_sum_wf_pill", "📡 Smart Wireless ({n} Cameras)", { n: String(totalWireless) })}
                    </span>
                  ) : totalWireless > 0 ? (
                    <span className="text-[10px] bg-blue-200 dark:bg-blue-900/80 text-blue-900 dark:text-blue-200 font-bold px-2 py-0.5 rounded-md">
                      {t("wz_sum_hyb_pill", "⚡ Hybrid Setup ({wired} Wired + {wireless} Smart Wireless)", { wired: String(currentOutdoor + currentIndoor), wireless: String(totalWireless) })}
                    </span>
                  ) : (
                    <span className="text-[10px] bg-blue-200 dark:bg-blue-900/80 text-blue-900 dark:text-blue-200 font-bold px-2 py-0.5 rounded-md">
                      {t("wz_sum_wired_pill", "🔌 Wired DVR Setup ({n} Cameras)", { n: String(currentOutdoor + currentIndoor) })}
                    </span>
                  )}
                </div>
                <span className="text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-400">{totalCams}</span>
              </div>

              {/* 5. When do you plan to start work at your site? */}
                <div data-tour="wizard-timeline-urgency" className="pt-3 border-t border-gray-100 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                      <span>⏱️</span>
                      <span>{t("wz_tl_heading", "When do you want work done on your site?")}</span>
                    </h3>
                    <span className="text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full">
                      {t("wz_tl_badge", "Priority Dispatch")}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400 mb-2.5">
                    {t("wz_tl_sub", "Helps us schedule certified technician availability and prioritize your site survey.")}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateReq({ installation_timeline: "asap" })}
                      className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        (req.installation_timeline === "asap" || !req.installation_timeline)
                          ? "border-red-500 bg-red-50/80 dark:bg-red-950/40 shadow-sm ring-1 ring-red-400"
                          : "border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                        <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_tl_asap_t", "⚡ ASAP")}</span>
                        <span className="text-[9px] bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 font-bold px-1.5 py-0.5 rounded">
                          {t("wz_tl_asap_b", "1-2 Days")}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-zinc-400">{t("wz_tl_asap_d", "Ready for instant site survey & work")}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateReq({ installation_timeline: "week" })}
                      className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        req.installation_timeline === "week"
                          ? "border-orange-500 bg-orange-50/80 dark:bg-orange-950/40 shadow-sm ring-1 ring-orange-400"
                          : "border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_tl_week_t", "📅 Within a Week")}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-zinc-400">{t("wz_tl_week_d", "Finalizing quotation & setup")}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateReq({ installation_timeline: "month" })}
                      className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        req.installation_timeline === "month"
                          ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 shadow-sm ring-1 ring-blue-400"
                          : "border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_tl_month_t", "🗓️ This Month")}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-zinc-400">{t("wz_tl_month_d", "Site currently under construction")}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateReq({ installation_timeline: "research" })}
                      className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        req.installation_timeline === "research"
                          ? "border-purple-500 bg-purple-50/80 dark:bg-purple-950/40 shadow-sm ring-1 ring-purple-400"
                          : "border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_tl_plan_t", "🔍 Just Planning")}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-zinc-400">{t("wz_tl_plan_d", "Comparing prices & options")}</p>
                    </button>
                  </div>
                </div>
              
              <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0">
                  {t("wz_back")}
                </Button>
                <Button 
                  onClick={handleNext} 
                  disabled={totalCams === 0 || req.indoor_camera_count === undefined || req.outdoor_camera_count === undefined} 
                  className={`flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white rounded-xl whitespace-normal text-center leading-snug px-3 transition-all duration-500 ${(totalCams === 0 || req.indoor_camera_count === undefined || req.outdoor_camera_count === undefined) ? 'bg-blue-600/70' : 'bg-blue-600 hover:bg-blue-700 shadow-[0_0_25px_rgba(59,130,246,0.8)] ring-2 ring-blue-400 scale-[1.02] animate-pulse'}`}
                >
                  {t("wz_confirm_cameras")}
                </Button>
              </div>
            </div>
          );
        }
      case 3:
        if (req.installation_type === "addon") {
            const inPtzCount = typeof req.wifi_indoor_ptz_count === 'number' ? req.wifi_indoor_ptz_count : 0;
            const inFixedCount = typeof req.wifi_indoor_fixed_count === 'number' ? req.wifi_indoor_fixed_count : 0;
            const outBulletCount = typeof req.wifi_outdoor_bullet_count === 'number' ? req.wifi_outdoor_bullet_count : 0;
            const outPtzCount = typeof req.wifi_outdoor_ptz_count === 'number' ? req.wifi_outdoor_ptz_count : 0;
            const sim4gCount = typeof req.wifi_4g_count === 'number' ? req.wifi_4g_count : 0;

            const totalWireless = inPtzCount + inFixedCount + outBulletCount + outPtzCount + sim4gCount;
            const currentOutdoor = typeof req.outdoor_camera_count === 'number' ? req.outdoor_camera_count : 0;
            const currentIndoor = typeof req.indoor_camera_count === 'number' ? req.indoor_camera_count : 0;
            const newWiredTotal = currentOutdoor + currentIndoor;
            const totalNewCameras = newWiredTotal + totalWireless;

            const existingTotal = typeof req.existing_working_cameras === 'number' ? req.existing_working_cameras : 0;
            const combinedWiredTotal = newWiredTotal + existingTotal;
            const maxChannels = req.existing_recorder_channels || 4;
            const needsNewRecorder = newWiredTotal > 0 && combinedWiredTotal > maxChannels;
            const spareChannels = Math.max(0, maxChannels - existingTotal);

            const wirelessVariants = [
              {
                key: "wifi_indoor_ptz_count",
                name: t("wz_wv_in_ptz_n", "Indoor 360° Pan-Tilt (Wi-Fi)"),
                icon: "🏠",
                desc: t("wz_wv_in_ptz_d", "Living room, bedroom, baby room, cashier counter"),
                badge: t("wz_wv_in_ptz_b", "360° Motorized View & 2-Way Audio"),
                count: inPtzCount
              },
              {
                key: "wifi_indoor_fixed_count",
                name: t("wz_wv_in_fix_n", "Indoor Fixed Dome / Cube (Wi-Fi)"),
                icon: "🏢",
                desc: t("wz_wv_in_fix_d", "Hallways, corridors, reception desk, billing desk"),
                badge: t("wz_wv_in_fix_b", "Fixed Angle • Compact • Tamper Resistant"),
                count: inFixedCount
              },
              {
                key: "wifi_outdoor_bullet_count",
                name: t("wz_wv_out_bul_n", "Outdoor Fixed Weatherproof Bullet (Wi-Fi)"),
                icon: "🌧️",
                desc: t("wz_wv_out_bul_d", "Main gate, porch, driveway, perimeter wall"),
                badge: t("wz_wv_out_bul_b", "Weatherproof IP66 • Night Color Vision"),
                count: outBulletCount
              },
              {
                key: "wifi_outdoor_ptz_count",
                name: t("wz_wv_out_ptz_n", "Outdoor 360° Pan-Tilt PTZ (Wi-Fi)"),
                icon: "🔄",
                desc: t("wz_wv_out_ptz_d", "Open courtyard, terrace, front garden, yard"),
                badge: t("wz_wv_out_ptz_b", "360° Remote Sweep via Phone App • IP66"),
                count: outPtzCount
              },
              {
                key: "wifi_4g_count",
                name: t("wz_wv_4g_n", "4G SIM / Solar Standalone Camera"),
                icon: "📡",
                desc: t("wz_wv_4g_d", "Farmhouse, empty plot, remote gate, construction site"),
                badge: t("wz_wv_4g_b", "No Broadband Wi-Fi Needed • In-built 4G SIM"),
                count: sim4gCount
              }
            ];

            const updateWirelessCount = (vKey: string, newCount: number) => {
              const safeCount = Math.max(0, newCount);
              const nextVals: Record<string, number> = {
                wifi_indoor_ptz_count: vKey === "wifi_indoor_ptz_count" ? safeCount : inPtzCount,
                wifi_indoor_fixed_count: vKey === "wifi_indoor_fixed_count" ? safeCount : inFixedCount,
                wifi_outdoor_bullet_count: vKey === "wifi_outdoor_bullet_count" ? safeCount : outBulletCount,
                wifi_outdoor_ptz_count: vKey === "wifi_outdoor_ptz_count" ? safeCount : outPtzCount,
                wifi_4g_count: vKey === "wifi_4g_count" ? safeCount : sim4gCount,
              };
              const sumWifi = Object.values(nextVals).reduce((a, b) => a + b, 0);
              const sumIn = nextVals.wifi_indoor_ptz_count + nextVals.wifi_indoor_fixed_count;
              const sumOut = nextVals.wifi_outdoor_bullet_count + nextVals.wifi_outdoor_ptz_count + nextVals.wifi_4g_count;
              const sumAll = currentOutdoor + currentIndoor + sumWifi;

              const nextReq: Partial<CCTVRequirement> = {
                ...req,
                ...nextVals,
                wifi_camera_count: sumWifi,
                wifi_indoor_count: sumIn,
                wifi_outdoor_count: sumOut,
                camera_count: sumAll,
                indoor_camera_count: currentIndoor,
                outdoor_camera_count: currentOutdoor,
                has_4g_sim: nextVals.wifi_4g_count > 0 || !!req.is_4g
              };
              nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
              setReq(nextReq);
            };

            const updateWiredOutdoor = (count: number) => {
              const safeVal = Math.max(0, count);
              const sumAll = safeVal + currentIndoor + totalWireless;
              const nextReq: Partial<CCTVRequirement> = {
                ...req,
                outdoor_camera_count: safeVal,
                camera_count: sumAll
              };
              nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
              setReq(nextReq);
            };

            const updateWiredIndoor = (count: number) => {
              const safeVal = Math.max(0, count);
              const sumAll = currentOutdoor + safeVal + totalWireless;
              const nextReq: Partial<CCTVRequirement> = {
                ...req,
                indoor_camera_count: safeVal,
                camera_count: sumAll
              };
              nextReq.mixed_camera_requirements = buildMixedCameraRequirements(nextReq);
              setReq(nextReq);
            };

            return (
              <div className="space-y-4 sm:space-y-6 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
                      {t("wz_addon_exp_b", "System Expansion")}
                    </span>
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {t("wz_addon_curr_status", "Current: {ch}-Ch DVR ({work} Working)", { ch: String(maxChannels), work: String(existingTotal) })}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                    {t("wz_add_new_cameras", "Add New Cameras")}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">
                    {t("wz_addon_cam_intro", "Select wired cameras to connect to your existing recorder, or add smart wireless cameras for spots without video cables.")}
                  </p>
                </div>

                {/* Section 1: Wired Cameras (Connects to existing DVR) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-gray-800 dark:text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                      <span>🔌</span> {t("wz_addon_wired_h", "1. Wired Cameras (Connects to your DVR/NVR)")}
                    </h3>
                    <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                      {newWiredTotal} {newWiredTotal === 1 ? t("wz_cam_word_one", "Camera") : t("wz_cam_word_many", "Cameras")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="p-3.5 sm:p-4 rounded-xl border-2 border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                          {t("wz_new_outdoor", "New Outdoor Bullet")}
                        </h4>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          {t("wz_weatherproof_bullet", "Weatherproof IP67")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-gray-100" 
                          onClick={() => updateWiredOutdoor(currentOutdoor - 1)} 
                          disabled={currentOutdoor === 0}
                        >
                          -
                        </Button>
                        <input
                          type="number"
                          min="0"
                          value={currentOutdoor.toString()}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            updateWiredOutdoor(isNaN(val) ? 0 : val);
                          }}
                          className="text-lg font-black w-10 text-center text-blue-700 dark:text-blue-400 bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-blue-50" 
                          onClick={() => updateWiredOutdoor(currentOutdoor + 1)}
                        >
                          +
                        </Button>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-xl border-2 border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                          {t("wz_new_indoor", "New Indoor Dome")}
                        </h4>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          {t("wz_ceiling_dome", "Ceiling / Flush Dome")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-gray-100" 
                          onClick={() => updateWiredIndoor(currentIndoor - 1)} 
                          disabled={currentIndoor === 0}
                        >
                          -
                        </Button>
                        <input
                          type="number"
                          min="0"
                          value={currentIndoor.toString()}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            updateWiredIndoor(isNaN(val) ? 0 : val);
                          }}
                          className="text-lg font-black w-10 text-center text-blue-700 dark:text-blue-400 bg-transparent border-none focus:ring-0 p-0 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8 bg-white dark:bg-zinc-900 border text-base font-black hover:bg-blue-50" 
                          onClick={() => updateWiredIndoor(currentIndoor + 1)}
                        >
                          +
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Smart Wireless Cameras (Standalone Wi-Fi & 4G SIM) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-gray-800 dark:text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                      <span>📡</span> {t("wz_addon_wifi_h", "2. Smart Wireless Cameras (Wi-Fi / 4G SIM — Hybrid)")}
                    </h3>
                    {totalWireless > 0 && (
                      <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                        {totalWireless} {totalWireless === 1 ? t("wz_cam_word_one", "Camera") : t("wz_cam_word_many", "Cameras")}
                      </span>
                    )}
                  </div>

                  {/* Ground Truth Reassurance Note */}
                  <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-left flex items-start gap-2.5">
                    <span className="text-base shrink-0">💡</span>
                    <p className="text-[11px] sm:text-xs text-blue-900 dark:text-blue-300 leading-relaxed font-medium">
                      <strong>{t("wz_addon_wf_note_t", "Note for Wireless Cameras:")}</strong> {t("wz_addon_wf_note_d", "Wireless cameras do NOT connect to your existing recorder. They operate independently via Wi-Fi/4G with dedicated MicroSD storage & phone app, saving you from expensive DVR upgrades and complex wall cabling!")}
                    </p>
                  </div>

                  {/* Collapsible Wireless Selector */}
                  {!isWirelessExpanded && totalWireless === 0 ? (
                    <div 
                      onClick={() => setIsWirelessExpanded(true)}
                      className="p-3.5 sm:p-4 rounded-xl border-2 border-dashed border-blue-200 dark:border-blue-900/60 bg-blue-50/20 dark:bg-zinc-900/40 hover:bg-blue-50/50 dark:hover:bg-zinc-900/70 transition-all cursor-pointer flex items-center justify-between group shadow-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-base shrink-0 group-hover:scale-105 transition-transform">
                          📡
                        </div>
                        <div className="space-y-0.5 text-left">
                          <h4 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {t("wz_hyb_add_t", "Add Smart Wireless Cameras (Wi-Fi / 4G SIM)")}
                          </h4>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                            {t("wz_hyb_add_d", "For remote gate, terrace, baby room, or farm corners without video cables.")}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 rounded-lg border-blue-300 dark:border-blue-800 text-blue-600 dark:text-blue-400 font-bold text-xs shrink-0 flex items-center gap-1 group-hover:bg-blue-600 group-hover:text-white transition-all pointer-events-none"
                      >
                        <span>+ {t("wz_hyb_add_btn", "Add")}</span>
                      </Button>
                    </div>
                  ) : !isWirelessExpanded && totalWireless > 0 ? (
                    <div 
                      onClick={() => setIsWirelessExpanded(true)}
                      className="p-3.5 sm:p-4 rounded-xl border-2 border-blue-500/70 bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/60 transition-all cursor-pointer flex items-center justify-between group shadow-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center text-base shrink-0">
                          📡
                        </div>
                        <div className="space-y-0.5 text-left">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-xs sm:text-sm text-blue-950 dark:text-blue-100">
                              {t("wz_hyb_wf_cams", "Smart Wireless Cameras")}
                            </h4>
                            <span className="text-[10px] bg-blue-600 text-white font-bold px-2 py-0.5 rounded-full">
                              {t("wz_hyb_n_added", "{n} Added", { n: String(totalWireless) })}
                            </span>
                          </div>
                          <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                            {[
                              inPtzCount > 0 ? t("wz_hyb_s_in_ptz", "{n}x 360° PTZ", { n: String(inPtzCount) }) : null,
                              inFixedCount > 0 ? t("wz_hyb_s_in_fix", "{n}x Indoor Fixed", { n: String(inFixedCount) }) : null,
                              outBulletCount > 0 ? t("wz_hyb_s_out_bul", "{n}x Outdoor Bullet", { n: String(outBulletCount) }) : null,
                              outPtzCount > 0 ? t("wz_hyb_s_out_ptz", "{n}x Outdoor PTZ", { n: String(outPtzCount) }) : null,
                              sim4gCount > 0 ? t("wz_hyb_s_4g", "{n}x 4G SIM", { n: String(sim4gCount) }) : null,
                            ].filter(Boolean).join(" • ") || t("wz_hyb_click_edit", "Click to edit selection")}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2.5 rounded-lg text-blue-700 dark:text-blue-300 font-bold text-xs shrink-0 flex items-center gap-1 hover:bg-blue-100 pointer-events-none"
                      >
                        <span>{t("wz_hyb_edit_btn", "Edit")}</span>
                        <ChevronDown className="w-4 h-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="p-3.5 sm:p-4 rounded-xl border-2 border-blue-200 dark:border-blue-900/60 bg-blue-50/20 dark:bg-zinc-900/50 shadow-xs space-y-3 transition-all animate-in fade-in duration-200">
                      <div 
                        className="flex items-center justify-between gap-2 cursor-pointer select-none pb-2 border-b border-blue-100 dark:border-zinc-800"
                        onClick={() => setIsWirelessExpanded(false)}
                      >
                        <div className="space-y-0.5 text-left">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-base">📡</span>
                            <h4 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">
                              {t("wz_hyb_panel_t", "Smart Wireless Cameras (Wi-Fi & 4G SIM)")}
                            </h4>
                            <span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                              {totalWireless > 0 ? t("wz_hyb_n_selected", "{n} Selected", { n: String(totalWireless) }) : t("wz_hyb_opt_b", "Optional • Hybrid")}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                            {t("wz_hyb_add_d", "For remote gate, terrace, baby room, or farm corners without video cables.")}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-blue-100 dark:hover:bg-zinc-800 text-gray-500 dark:text-zinc-400 transition-colors shrink-0 flex items-center gap-1 text-xs font-semibold"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsWirelessExpanded(false);
                          }}
                        >
                          <span>{t("wz_hyb_done_btn", "Done")}</span>
                          <ChevronUp className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        {wirelessVariants.map((v) => (
                          <div 
                            key={v.key} 
                            className={`p-2.5 sm:p-3 rounded-xl border flex items-center justify-between transition-all ${
                              v.count > 0 
                                ? 'bg-white dark:bg-zinc-900 border-blue-400 dark:border-blue-700 shadow-xs ring-1 ring-blue-300' 
                                : 'bg-white/70 dark:bg-zinc-900/60 border-gray-200 dark:border-zinc-800 hover:border-gray-300'
                            }`}
                          >
                            <div className="space-y-0.5 text-left pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm">{v.icon}</span>
                                <h5 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">
                                  {v.name}
                                </h5>
                              </div>
                              <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-zinc-400 leading-tight">
                                {v.desc}
                              </p>
                              <span className="inline-block text-[9px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.2 rounded mt-0.5">
                                {v.badge}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 bg-gray-50 dark:bg-zinc-800 p-1 rounded-xl border border-gray-200 dark:border-zinc-700 shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 bg-white dark:bg-zinc-900 border text-sm font-black hover:bg-gray-100"
                                onClick={() => updateWirelessCount(v.key, v.count - 1)}
                                disabled={v.count === 0}
                              >
                                -
                              </Button>
                              <span className="text-base font-black w-7 text-center text-blue-700 dark:text-blue-400">
                                {v.count}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 bg-white dark:bg-zinc-900 border text-sm font-black hover:bg-blue-50"
                                onClick={() => updateWirelessCount(v.key, v.count + 1)}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Real-Time Live System Status Card */}
                {totalNewCameras > 0 && (
                  <div className={`p-4 rounded-xl border ${needsNewRecorder ? 'bg-amber-50 border-amber-300 dark:bg-amber-950/30 dark:border-amber-900/60' : 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-900/60'} text-left space-y-2`}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                        {t("wz_addon_summary_t", "Compatibility & Sizing Analysis")}
                      </span>
                      <span className="text-[11px] font-black px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
                        {t("wz_addon_total_req", "Total New: {n} Cameras ({wired} Wired + {wifi} Wireless)", { n: String(totalNewCameras), wired: String(newWiredTotal), wifi: String(totalWireless) })}
                      </span>
                    </div>

                    {newWiredTotal > 0 && (
                      <div className="text-xs space-y-1">
                        {needsNewRecorder ? (
                          <div className="text-amber-900 dark:text-amber-200">
                            <span className="font-bold block">⚠️ {t("wz_recorder_upgrade_required", "Recorder Upgrade / Add-on DVR Required")}</span>
                            <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                              {t("wz_addon_rec_full_d", "Your {work} working + {new} new wired cameras = {comb} wired cameras, which exceeds your {ch}-channel DVR capacity. We will automatically size a cost-saving add-on DVR (saving ₹4,856+ over an expensive 16-Ch replacement)!", { work: String(existingTotal), new: String(newWiredTotal), comb: String(combinedWiredTotal), ch: String(maxChannels) })}
                            </p>
                          </div>
                        ) : (
                          <div className="text-emerald-900 dark:text-emerald-200">
                            <span className="font-bold block">✅ {t("wz_dvr_compatible", "100% Compatible with Existing DVR")}</span>
                            <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                              {t("wz_addon_rec_fits_d", "Your {work} working + {new} new wired cameras = {comb}/{ch} channels ({rem} spare ports remaining). Your existing DVR is sufficient — ₹0 recorder cost!", { work: String(existingTotal), new: String(newWiredTotal), comb: String(combinedWiredTotal), ch: String(maxChannels), rem: String(maxChannels - combinedWiredTotal) })}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {totalWireless > 0 && (
                      <div className="pt-1.5 border-t border-slate-200 dark:border-zinc-800 text-[11px] text-slate-700 dark:text-zinc-300 flex items-start gap-1.5">
                        <span className="text-sm shrink-0">📡</span>
                        <span>
                          <strong>{t("wz_addon_wf_summary_t", "Standalone Wireless:")}</strong> {t("wz_addon_wf_summary_d", "{n} camera(s) operate autonomously on Wi-Fi/4G with dedicated MicroSD cards. Zero ports consumed on your DVR!", { n: String(totalWireless) })}
                        </span>
                      </div>
                    )}

                    {newWiredTotal === 0 && totalWireless > 0 && (
                      <div className="text-xs text-emerald-900 dark:text-emerald-200">
                        <span className="font-bold block">🚀 {t("wz_addon_pure_wf_t", "Zero DVR Impact & Zero Wall Wiring")}</span>
                        <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                          {t("wz_addon_pure_wf_d", "Your existing DVR remains 100% untouched. Wireless cameras run standalone on power sockets with their own memory cards.")}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {Number(req.wifi_camera_count) > 0 && (
                  <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-300 flex items-start gap-2.5">
                    <span className="text-base shrink-0">💾</span>
                    <div>
                      <span className="font-bold block mb-0.5">{t("wz_addon_sd_badge_t", "Dedicated MicroSD Storage Included")}</span>
                      <p className="text-[11px] text-blue-800 dark:text-blue-300/90 leading-relaxed">
                        {t("wz_addon_sd_badge_d", "Each of your {n} wireless camera(s) includes a dedicated surveillance MicroSD card for autonomous recording, independent of the DVR.", { n: String(req.wifi_camera_count) })}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                  <Button variant="outline" onClick={handlePrev} className="h-11 px-5 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2">
                    {t("wz_back")}
                  </Button>
                  <Button 
                    onClick={handleNext} 
                    disabled={totalNewCameras === 0} 
                    className="flex-1 h-11 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm"
                  >
                    {t("wz_confirm__proceed", "Confirm & Proceed")}
                  </Button>
                </div>
              </div>
            );
        } else {
            return (
            <div className="space-y-3.5 sm:space-y-5 animate-in fade-in">
              <div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{t("wz_recording__storage_backup")}</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">{t("wz_how_long_do_you_want_to_keep_t")}</p>
              </div>
              
              {/* Symmetrical 3-col mobile / 6-col desktop Days Grid */}
              <div data-tour="wizard-storage-days" className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-2.5">
                {[0, 7, 15, 30, 45, 60].map(days => {
                  const isSelected = req.recording_days === days;
                  const isPopular = days === 15;
                  const isIdeal = days === 30;
                  return (
                    <button 
                      key={days} 
                      type="button"
                      onClick={() => setReq(prev => ({ ...prev, recording_days: days }))}
                      className={`relative py-2.5 sm:py-3 px-1 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[50px] sm:min-h-[56px] ${
                        isSelected 
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm ring-1 ring-blue-400' 
                          : 'border-gray-200 dark:border-zinc-800 hover:border-blue-300 hover:bg-gray-50 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900'
                      }`}
                    >
                      {isPopular && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[8px] sm:text-[9px] bg-blue-600 text-white font-black px-1.5 py-0.2 rounded-full uppercase tracking-tighter whitespace-nowrap shadow-xs">
                          {t("wz_popular_badge")}
                        </span>
                      )}
                      {isIdeal && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[8px] sm:text-[9px] bg-emerald-600 text-white font-black px-1.5 py-0.2 rounded-full uppercase tracking-tighter whitespace-nowrap shadow-xs">
                          {t("wz_ideal_badge")}
                        </span>
                      )}
                      <span className="text-xs sm:text-sm font-black">
                        {days === 0 ? t("wz_no_recording") : `${days} ${t("wz_days")}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Frictionless Smart AI Reassurance & Storage Configuration */}
              {req.recording_days === 0 ? (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 sm:p-4 flex items-start gap-3 transition-all">
                  <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200 block mb-0.5">
                      {t("wz_no_recording")} (Live View Only)
                    </span>
                    <p className="text-xs text-amber-800/90 dark:text-amber-300/80 leading-relaxed font-medium">
                      {t("wz_live_only_reassurance")}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Default Smart AI High-Trust Reassurance Hero Card */}
                  {(!showAdvancedRecording && req.recording_mode !== 'continuous') ? (
                    <div data-tour="wizard-storage-smart-ai" className="rounded-2xl border-2 border-emerald-500/80 bg-gradient-to-br from-emerald-50/90 via-emerald-50/40 to-white dark:from-emerald-950/50 dark:via-zinc-900 dark:to-zinc-900 p-3.5 sm:p-4.5 shadow-xs transition-all">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-300">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{t("wz_smart_reassurance_title")}</span>
                        </div>
                        <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 border border-emerald-300/50 dark:border-emerald-700/50 shrink-0">
                          {t("wz_smart_reassurance_badge")}
                        </span>
                      </div>
                      
                      <p className="text-xs sm:text-[13px] text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed font-medium mb-3">
                        {t("wz_smart_reassurance_desc")}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 pt-2.5 border-t border-emerald-200/60 dark:border-emerald-800/50 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{t("wz_smart_pill_1")}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{t("wz_smart_pill_2")}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{t("wz_smart_pill_3")}</span>
                        </div>
                      </div>

                      {/* Discrete Toggle for Advanced Continuous Choice */}
                      <div className="pt-2.5 mt-2.5 border-t border-emerald-100 dark:border-zinc-800 flex justify-end sm:justify-start">
                        <button
                          type="button"
                          onClick={() => setShowAdvancedRecording(true)}
                          className="text-[11px] sm:text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400 flex items-center gap-1.5 py-0.5 transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                          <span>{t("wz_need_continuous_toggle")}</span>
                          <ChevronDown className="w-3 h-3 text-slate-400" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Symmetrical Side-by-Side Advanced Mode Selection */
                    <div className="space-y-2.5 animate-in fade-in duration-300">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                          <span>{t("wz_recording_mode")}</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setReq(prev => ({ ...prev, recording_mode: "motion" }));
                            setShowAdvancedRecording(false);
                          }}
                          className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <span>{t("wz_reset_to_smart_motion")}</span>
                          <ChevronUp className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                        {/* Smart AI Motion Option */}
                        <button
                          type="button"
                          onClick={() => setReq(prev => ({ ...prev, recording_mode: "motion" }))}
                          className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                            req.recording_mode === 'motion'
                              ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 shadow-sm ring-1 ring-emerald-400'
                              : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                              <span className="font-black text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>{t("wz_smart_motion")}</span>
                              </span>
                              <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                                {t("wz_smart_motion_badge")}
                              </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-gray-600 dark:text-zinc-300 leading-snug font-medium mb-2">
                              {t("wz_records_movement_only_updated")}
                            </p>
                          </div>
                          <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 pt-2 border-t border-emerald-200/50 dark:border-emerald-800/50">
                            <Check className="w-3 h-3 shrink-0" />
                            <span>{t("wz_smart_reassurance_badge")}</span>
                          </div>
                        </button>

                        {/* 24x7 Continuous Option */}
                        <button
                          type="button"
                          onClick={() => setReq(prev => ({ ...prev, recording_mode: "continuous" }))}
                          className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                            req.recording_mode === 'continuous'
                              ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 shadow-sm ring-1 ring-blue-400'
                              : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                              <span className="font-black text-gray-900 dark:text-white text-xs sm:text-sm">
                                {t("wz_24x7_continuous")}
                              </span>
                              <span className="text-[9px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full font-bold">
                                {t("wz_higher_storage_badge")}
                              </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-gray-600 dark:text-zinc-300 leading-snug font-medium mb-1.5">
                              {t("wz_records_nonstop_updated")}
                            </p>
                          </div>
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium leading-tight pt-2 border-t border-amber-200/50 dark:border-amber-900/50">
                            {t("wz_continuous_context_note")}
                          </p>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              
              <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0">
                  {t("wz_back")}
                </Button>
                <Button 
                  onClick={handleNext} 
                  disabled={req.recording_days === undefined || !req.recording_mode}
                  className={`flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white rounded-xl whitespace-normal text-center leading-snug px-3 transition-all duration-500 ${(req.recording_days === undefined || !req.recording_mode) ? 'bg-blue-600/70' : 'bg-blue-600 hover:bg-blue-700 shadow-[0_0_25px_rgba(59,130,246,0.8)] ring-2 ring-blue-400 scale-[1.02] animate-pulse'}`}
                >
                  {t("wz_confirm_recording")}
                </Button>
              </div>
            </div>
          );
        }
      case 7:
        if (req.installation_type === "addon") {
           return (
             <div className="space-y-3.5 sm:space-y-5 animate-in fade-in">
               <div>
                 <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{t("wz_storage_update")}</h2>
                 <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">{t("wz_adding_new_cameras_will_reduce")}</p>
               </div>
               
               <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-4 mb-4">
                 <button 
                   type="button"
                   onClick={() => setReq(prev => ({ ...prev, retain_existing_storage: true, recording_days: 7 }))} 
                   className={`p-4 sm:p-5 rounded-xl border-2 text-left cursor-pointer transition-all ${req.retain_existing_storage ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-300'}`}
                 >
                   <span className="block font-bold text-sm sm:text-base text-gray-900 dark:text-white">{t("wz_keep_existing_hard_disk")}</span>
                   <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_dont_buy_a_new_one_saves_money")}</span>
                 </button>
                 <button 
                   type="button"
                   onClick={() => setReq(prev => ({ ...prev, retain_existing_storage: false }))} 
                   className={`p-4 sm:p-5 rounded-xl border-2 text-left cursor-pointer transition-all ${!req.retain_existing_storage ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-300'}`}
                 >
                   <span className="block font-bold text-sm sm:text-base text-gray-900 dark:text-white">{t("wz_buy_new_hard_disk")}</span>
                   <span className="block text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">{t("wz_upgrade_storage_capacity")}</span>
                 </button>
               </div>
               
               {!req.retain_existing_storage && (
                 <div className="animate-in fade-in bg-gray-50/80 dark:bg-zinc-900/60 p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 space-y-4">
                   <div>
                     <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-2">{t("wz_target_recording_days")}</h3>
                     <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
                       {[7, 15, 30, 45, 60].map(days => (
                         <button 
                           key={days} 
                           type="button"
                           onClick={() => setReq(prev => ({ ...prev, recording_days: days }))} 
                           className={`py-2 sm:py-2.5 px-1 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${req.recording_days === days ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300 hover:border-blue-300'}`}
                         >
                           {days} {t("wz_days")}
                         </button>
                       ))}
                     </div>
                   </div>

                   {/* Smart AI Reassurance Card */}
                   <div className="pt-2">
                     <div className="p-3 sm:p-4 rounded-xl border-2 border-emerald-500/70 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/40 dark:via-zinc-900 dark:to-emerald-950/20 shadow-xs space-y-2">
                       <div className="flex flex-wrap items-center justify-between gap-1.5">
                         <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-emerald-950 dark:text-emerald-200">
                           <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                           <span>{t("wz_smart_motion")}</span>
                         </span>
                         <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                           {t("wz_smart_reassurance_badge")}
                         </span>
                       </div>

                       <p className="text-[11px] sm:text-xs text-slate-700 dark:text-zinc-300 leading-relaxed font-medium">
                         {t("wz_smart_reassurance_desc")}
                       </p>

                       <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/50 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                         <div className="flex items-center gap-1.5">
                           <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                           <span>{t("wz_smart_pill_1")}</span>
                         </div>
                         <div className="flex items-center gap-1.5">
                           <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                           <span>{t("wz_smart_pill_2")}</span>
                         </div>
                         <div className="flex items-center gap-1.5">
                           <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                           <span>{t("wz_smart_pill_3")}</span>
                         </div>
                       </div>
                     </div>
                   </div>
                 </div>
               )}
               
               <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                 <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0">
                   {t("wz_back")}
                 </Button>
                 <Button onClick={handleNext} className="flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white rounded-xl bg-blue-600 hover:bg-blue-700 shadow-sm">
                   {t("wz_confirm__proceed")}
                 </Button>
               </div>
             </div>
           );
        } else {
            return null;
        }
      case 4:
          return (
            <div className="space-y-3.5 sm:space-y-5 animate-in fade-in">
              <div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{t("wz_site_t", "Site & Mounting Conditions")}</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">{t("wz_site_d", "Help us prepare the right mounting hardware and cabling length for your site.")}</p>
              </div>
              
              <div className="space-y-3 sm:space-y-4">
                <div data-tour="site-conditions">
                  <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">{t("wz_1_approximate_mounting_height")}</h3>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                    <button onClick={() => updateReq({ ceiling_height: "standard" })}
                      className={`py-2 sm:py-3 px-1 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${req.ceiling_height === 'standard' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 hover:border-blue-300 hover:bg-gray-50 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900'}`}>
                      {t("wz_standard")} (&lt;10{t("wz_ft")})
                    </button>
                    <button onClick={() => updateReq({ ceiling_height: "high" })}
                      className={`py-2 sm:py-3 px-1 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${req.ceiling_height === 'high' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 hover:border-blue-300 hover:bg-gray-50 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900'}`}>
                      {t("wz_high")} (10-15{t("wz_ft")})
                    </button>
                    <button onClick={() => updateReq({ ceiling_height: "very_high" })}
                      className={`py-2 sm:py-3 px-1 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${req.ceiling_height === 'very_high' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 hover:border-blue-300 hover:bg-gray-50 text-gray-700 dark:text-zinc-300 bg-white dark:bg-zinc-900'}`}>
                      {t("wz_very_high")} (15{t("wz_ft")}+)
                    </button>
                  </div>
                </div>

                <div data-tour="site-surface-conditions">
                  <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">{t("wz_2_surface_type")}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                    <button onClick={() => {
                        const types = req.surface_types || [];
                        const newTypes = types.includes('brick') ? types.filter((t: string) => t !== 'brick') : [...types, 'brick'];
                        updateReq({ surface_types: newTypes });
                      }}
                      className={`py-2 sm:py-3 px-2 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${(req.surface_types || []).includes('brick') ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300'}`}>
                      {t("wz_concrete__brick_wall")}
                    </button>
                    <button onClick={() => {
                        const types = req.surface_types || [];
                        const newTypes = types.includes('false_ceiling') ? types.filter((t: string) => t !== 'false_ceiling') : [...types, 'false_ceiling'];
                        updateReq({ surface_types: newTypes });
                      }}
                      className={`py-2 sm:py-3 px-2 rounded-xl border-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer ${(req.surface_types || []).includes('false_ceiling') ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-sm' : 'border-gray-200 dark:border-zinc-800 hover:border-gray-300 bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-300'}`}>
                      {t("wz_false_ceiling")}
                    </button>
                  </div>
                </div>

                {req.technology_preference === "Wireless" ? (
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">{t("wz_ins_h", "3. Installation & Setup Preference")}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                      <button type="button" onClick={() => updateReq({ installation_preference: "pro", cabling_done: false })}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${(req.installation_preference || "pro") === "pro" ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                          <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_ins_pro_t", "Pro Installation Fitting")}</span>
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">{t("wz_ins_pro_b", "Full Service")}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_ins_pro_d", "Certified technician visits for physical drill mounting & phone app setup.")}</p>
                      </button>
                      <button type="button" onClick={() => updateReq({ installation_preference: "diy", cabling_done: false })}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${req.installation_preference === "diy" ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                          <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_ins_diy_t", "DIY Self-Installation")}</span>
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">{t("wz_ins_diy_b", "Self Setup")}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_ins_diy_d", "Delivered to your doorstep. Plug into power and pair via mobile app.")}</p>
                      </button>
                    </div>

                    {/* Camera Power & Electrical Cabling Requirement */}
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider">
                          {t("wz_pwr_h", "4. Camera Power Point Availability")}
                        </h3>
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full">
                          {t("wz_pwr_badge", "Zero Video Cabling")}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 mb-2">
                        {t("wz_pwr_sub", "Cameras connect to Wi-Fi/4G wirelessly, but each requires electrical power. Select your site condition:")}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                        {/* Option 1: Power Socket Nearby */}
                        <button
                          type="button"
                          onClick={() => updateReq({ power_wiring_option: "socket_available", total_power_cable_meters: 0, power_cable_meters: 0 })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            (!req.power_wiring_option || req.power_wiring_option === "socket_available")
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 shadow-sm'
                              : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_pwr_sock_t", "Power Socket Nearby")}</span>
                            <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                              {t("wz_pwr_sock_b", "No Extra Wire")}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                            {t("wz_pwr_sock_d", "Power socket within 1.5m of camera spot. Standard adapter cable reaches directly.")}
                          </p>
                        </button>

                        {/* Option 2: Need 2-Core Electrical Power Cabling */}
                        <button
                          type="button"
                          onClick={() => {
                            const wirelessCams = Number(req.camera_count) || 2;
                            const defaultMeters = wirelessCams * 10;
                            updateReq({
                              power_wiring_option: "wire_needed",
                              total_power_cable_meters: req.total_power_cable_meters || defaultMeters,
                              power_cable_meters: 10
                            });
                          }}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            req.power_wiring_option === "wire_needed"
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 shadow-sm'
                              : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_pwr_need_t", "Need Power Cabling")}</span>
                            <span className="text-[9px] bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 font-bold px-1.5 py-0.5 rounded">
                              {t("wz_pwr_need_b", "Custom Meters")}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                            {t("wz_pwr_need_d", "No socket nearby. Install 2-core copper electrical wire from nearest power point.")}
                          </p>
                        </button>

                        {/* Option 3: Site Survey / Decide on Installation */}
                        <button
                          type="button"
                          onClick={() => updateReq({ power_wiring_option: "site_survey", total_power_cable_meters: 0, power_cable_meters: 0 })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            req.power_wiring_option === "site_survey"
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm'
                              : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_pwr_surv_t", "Decide on Site Visit")}</span>
                            <span className="text-[9px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                              {t("wz_pwr_surv_b", "Pay on Actuals")}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                            {t("wz_pwr_surv_d", "Technician inspects site power points and lays only required wire meters.")}
                          </p>
                        </button>
                      </div>

                      {/* Meter counter when wire_needed is chosen */}
                      {req.power_wiring_option === "wire_needed" && (() => {
                        const wirelessCams = Number(req.camera_count) || 2;
                        const defaultMeters = wirelessCams * 10;
                        const selectedPowerMeters = typeof req.total_power_cable_meters === "number" ? req.total_power_cable_meters : defaultMeters;

                        return (
                          <div className="mt-2.5 p-3 rounded-xl border bg-amber-50/70 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-in fade-in">
                            <div>
                              <span className="block font-bold text-gray-900 dark:text-white text-xs">
                                {t("wz_pwr_est_t", "Estimated 2-Core Electrical Power Wire Required")}
                              </span>
                              <span className="block text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                                {t("wz_pwr_est_d", "~{perCam}m / camera ({total}m total power wire)", { perCam: String(Math.round(selectedPowerMeters / wirelessCams)), total: String(selectedPowerMeters) })}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-800 px-2.5 py-1 rounded-xl border border-amber-200 dark:border-zinc-700 shadow-sm self-start sm:self-auto shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                onClick={() => {
                                  const next = Math.max(5, selectedPowerMeters - 5);
                                  updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wirelessCams) });
                                }}
                                disabled={selectedPowerMeters <= 5}
                              >
                                -
                              </Button>

                              <div className="flex items-center min-w-[65px] justify-center">
                                <input
                                  type="number"
                                  min="5"
                                  value={selectedPowerMeters}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value);
                                    if (!isNaN(val)) {
                                      const next = Math.max(0, val);
                                      updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wirelessCams) });
                                    }
                                  }}
                                  className="w-10 text-center font-black text-xs bg-transparent border-none focus:ring-0 p-0 outline-none text-amber-900 dark:text-amber-200 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="text-xs font-black text-amber-900 dark:text-amber-200 ml-0.5">m</span>
                              </div>

                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                onClick={() => {
                                  const next = selectedPowerMeters + 5;
                                  updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wirelessCams) });
                                }}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ) : (() => {
                  const isAddonFlow = req.installation_type === "addon";
                  const wifiCameraCount = Number(req.wifi_camera_count) || 0;
                  const rawWiredCount = (Number(req.outdoor_camera_count) || 0) + (Number(req.indoor_camera_count) || 0);
                  const wiredCameraCount = isAddonFlow ? rawWiredCount : Math.max(1, rawWiredCount);
                  const canShowMixed = isAddonFlow && wiredCameraCount > 1;

                  const currentMode = req.cabling_mode || (req.cabling_done === true ? "all_existing" : "all_new");
                  const currentCablingNeeded = typeof req.cabling_needed_cameras === "number"
                    ? Math.max(1, Math.min(wiredCameraCount - 1, req.cabling_needed_cameras))
                    : Math.max(1, wiredCameraCount - 1);

                  const activeCablingCameras = (isAddonFlow && currentMode === "mixed")
                    ? currentCablingNeeded
                    : wiredCameraCount;

                  const freeLimitMeters = activeCablingCameras * 15;
                  const selectedMeters = req.total_cable_length_meters ?? freeLimitMeters;
                  const excessMeters = Math.max(0, selectedMeters - freeLimitMeters);
                  const isExceeded = excessMeters > 0;
                  const extraCostEstimate = excessMeters * 15;

                  return (
                    <div>
                      {isAddonFlow && wiredCameraCount === 0 && wifiCameraCount > 0 ? (
                        <div className="p-4 rounded-xl border-2 border-emerald-500/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-left space-y-1.5 animate-in fade-in">
                          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-sm">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>{t("wz_addon_pure_wf_cbl_t", "Zero Video Cabling Required (Plug & Play)")}</span>
                          </div>
                          <p className="text-xs text-emerald-800/90 dark:text-emerald-300/80 leading-relaxed font-medium">
                            {t("wz_addon_pure_wf_cbl_d", "Your {n} wireless camera(s) plug directly into nearby 2-pin electrical sockets and connect over Wi-Fi/4G. No coaxial or CAT6 video cabling to the DVR is needed.", { n: String(wifiCameraCount) })}
                          </p>
                        </div>
                      ) : isAddonFlow ? (
                        <div>
                          <div className="mb-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <h3 className="text-xs sm:text-sm font-bold text-gray-800 dark:text-zinc-200 uppercase tracking-wider">
                                {t("wz_addon_cbl_h", "3. Cabling for NEW Add-on Cameras ({n} {camWord})", { n: String(wiredCameraCount), camWord: wiredCameraCount > 1 ? t("wz_cam_word_many", "Cameras") : t("wz_cam_word_one", "Camera") })}
                              </h3>
                              <span className="text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full">
                                {t("wz_addon_exp_b", "System Expansion")}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                              {t("wz_addon_cbl_q", "Do you have working cables already routed up to these new camera spots?")}
                            </p>
                          </div>

                          <div className={`grid grid-cols-1 ${canShowMixed ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2 sm:gap-2.5`}>
                            {/* Option 1: All New Cabling */}
                            <button
                              type="button"
                              onClick={() => updateReq({
                                cabling_done: false,
                                cabling_mode: "all_new",
                                cabling_needed_cameras: wiredCameraCount,
                                total_cable_length_meters: wiredCameraCount * 15,
                                selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected", cabling_mode: "user_selected" }
                              } as any)}
                              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                req.cabling_done === false && currentMode === "all_new"
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm'
                                  : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                                <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_need_new_cables")}</span>
                                <span className="text-[9px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                                  {t("wz_std_cable_tag")}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                                {t("wz_need_new_cables_desc")}
                              </p>
                            </button>

                            {/* Option 2: All Pre-Wired / Replacements */}
                            <button
                              type="button"
                              onClick={() => updateReq({
                                cabling_done: true,
                                cabling_mode: "all_existing",
                                cabling_needed_cameras: 0,
                                total_cable_length_meters: 0,
                                selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected", cabling_mode: "user_selected" }
                              } as any)}
                              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                req.cabling_done === true
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 shadow-sm'
                                  : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                                <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_prelaid_t", "All Cables Pre-Laid")}</span>
                                <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                                  {t("wz_prelaid_b", "Fitting Only")}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                                {t("wz_prelaid_d", "Working cables already reach every new camera spot. Just mount & connect.")}
                              </p>
                            </button>

                            {/* Option 3: Mixed Setup (Replacements + New Spots) */}
                            {canShowMixed && (
                              <button
                                type="button"
                                onClick={() => updateReq({
                                  cabling_done: false,
                                  cabling_mode: "mixed",
                                  cabling_needed_cameras: currentCablingNeeded,
                                  total_cable_length_meters: currentCablingNeeded * 15,
                                  selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected", cabling_mode: "user_selected" }
                                } as any)}
                                className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                  req.cabling_done === false && currentMode === "mixed"
                                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/50 shadow-sm'
                                    : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                                  <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_mixed_t", "Mixed Setup")}</span>
                                  <span className="text-[9px] bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 font-bold px-1.5 py-0.5 rounded">
                                    {t("wz_mixed_b", "Custom")}
                                  </span>
                                </div>
                                <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                                  {t("wz_mixed_d", "Replacing faulty cameras on old wire + running new cable to some spots.")}
                                </p>
                              </button>
                            )}
                          </div>

                          {/* Mixed Counter Panel */}
                          {canShowMixed && req.cabling_done === false && currentMode === "mixed" && (
                            <div className="mt-2.5 p-3 rounded-xl border bg-purple-50/70 dark:bg-purple-950/40 border-purple-200 dark:border-purple-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-in fade-in">
                              <div>
                                <span className="block font-bold text-gray-900 dark:text-white text-xs">
                                  {t("wz_mixed_q", "How many cameras need NEW cables routed?")}
                                </span>
                                <span className="block text-[11px] text-purple-800 dark:text-purple-300 font-medium mt-0.5">
                                  • <strong>{currentCablingNeeded} {currentCablingNeeded > 1 ? t("wz_cam_word_many", "Cameras") : t("wz_cam_word_one", "Camera")}</strong> {t("wz_mixed_new_note", "will get fresh wire & full installation")} (~{currentCablingNeeded * 15}{t("wz_m")})<br />
                                  • <strong>{wiredCameraCount - currentCablingNeeded} {(wiredCameraCount - currentCablingNeeded) > 1 ? t("wz_cam_word_many", "Cameras") : t("wz_cam_word_one", "Camera")}</strong> {t("wz_mixed_reuse_note", "will reuse existing cables (mounting/fitting only)")}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-800 px-2.5 py-1 rounded-xl border border-purple-200 dark:border-zinc-700 shadow-sm self-start sm:self-auto shrink-0">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                  onClick={() => {
                                    const next = Math.max(1, currentCablingNeeded - 1);
                                    updateReq({
                                      cabling_needed_cameras: next,
                                      total_cable_length_meters: next * 15,
                                      selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected" }
                                    } as any);
                                  }}
                                  disabled={currentCablingNeeded <= 1}
                                >
                                  -
                                </Button>
                                <span className="w-8 text-center font-black text-xs text-purple-900 dark:text-purple-200">
                                  {currentCablingNeeded}
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                  onClick={() => {
                                    const next = Math.min(wiredCameraCount - 1, currentCablingNeeded + 1);
                                    updateReq({
                                      cabling_needed_cameras: next,
                                      total_cable_length_meters: next * 15,
                                      selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected" }
                                    } as any);
                                  }}
                                  disabled={currentCablingNeeded >= wiredCameraCount - 1}
                                >
                                  +
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Pre-installed Cable Type for Add-on / Existing */}
                          {(req.cabling_done === true || currentMode === "mixed") && (
                            <div className="mt-2.5 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 space-y-2 animate-in fade-in">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-gray-900 dark:text-white">
                                  {t("wz_exist_cbl_type_q", "Which type of CCTV cable is pre-installed in your walls?")}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateReq({ existing_cabling: "3+1", technology_preference: "HD" })}
                                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                    (req.existing_cabling === "3+1" || !req.existing_cabling)
                                      ? 'border-blue-600 bg-white dark:bg-zinc-900 shadow-xs'
                                      : 'border-gray-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-0.5">
                                    <span className="font-bold text-xs text-gray-900 dark:text-white">
                                      🔌 3+1 CCTV Coaxial Cable
                                    </span>
                                    <span className="text-[9px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold px-1 rounded">
                                      HD Analog Only
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                                    Standard 3+1 copper wire with video & power. Reused with HD Analog cameras.
                                  </p>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => updateReq({ existing_cabling: "cat6" })}
                                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                    req.existing_cabling === "cat6"
                                      ? 'border-blue-600 bg-white dark:bg-zinc-900 shadow-xs'
                                      : 'border-gray-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-0.5">
                                    <span className="font-bold text-xs text-gray-900 dark:text-white">
                                      🌐 CAT6 LAN / Network Cable
                                    </span>
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-1 rounded">
                                      Supports HD & IP
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                                    8-core network wire. Supports both HD Analog (twisted pair) and Digital IP cameras.
                                  </p>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Existing Cabling Safety Reminder */}
                          {req.cabling_done === true && (
                            <div className="mt-2.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2 animate-in fade-in">
                              <span className="text-base shrink-0">⚠️</span>
                              <div>
                                <p className="font-bold">{t("wz_exist_notice_t", "Existing Cables Verification Notice")}</p>
                                <p className="text-[10px] opacity-90 mt-0.5">
                                  {t("wz_exist_notice_d", "You selected that working cables already exist at your site. Our technician will test continuity during fitting; faulty old wire can be replaced on actuals.")}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div data-tour="site-cabling-conditions">
                          <div className="mb-2">
                            <div className="flex items-center justify-between mb-1">
                              <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-zinc-300 uppercase tracking-wider">
                                {t("wz_3_existing_cabling")}
                              </h3>
                            </div>
                            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                              {t("wz_prewired_q", "Is your property already pre-wired with CCTV cables inside the walls?")}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                            <button
                              type="button"
                              onClick={() => updateReq({
                                cabling_done: false,
                                cabling_mode: "all_new",
                                cabling_needed_cameras: wiredCameraCount,
                                total_cable_length_meters: wiredCameraCount * 15,
                                selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected", cabling_mode: "user_selected" }
                              } as any)}
                              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                req.cabling_done === false
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm'
                                  : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                                <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_no_new_t", "No (Need New Cabling)")}</span>
                                <span className="text-[9px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">
                                  {t("wz_no_new_b", "Standard")}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                                {t("wz_no_new_d", "Technician brings cable and does neat PVC pipe / clip wiring on site.")}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => updateReq({
                                cabling_done: true,
                                cabling_mode: "all_existing",
                                cabling_needed_cameras: 0,
                                total_cable_length_meters: 0,
                                selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "user_selected", cabling_mode: "user_selected" }
                              } as any)}
                              className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                req.cabling_done === true
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 shadow-sm'
                                  : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                                <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm">{t("wz_yes_pre_t", "Yes (Pre-Wired Site)")}</span>
                                <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                                  {t("wz_prelaid_b", "Fitting Only")}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                                {t("wz_prelaid_d", "Working cables already reach every new camera spot. Just mount & connect.")}
                              </p>
                            </button>
                          </div>

                          {req.cabling_done === true && (
                            <div className="mt-2.5 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 space-y-2 animate-in fade-in">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-gray-900 dark:text-white">
                                  {t("wz_exist_cbl_type_q", "Which type of CCTV cable is pre-installed in your walls?")}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateReq({ existing_cabling: "3+1", technology_preference: "HD" })}
                                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                    (req.existing_cabling === "3+1" || !req.existing_cabling)
                                      ? 'border-blue-600 bg-white dark:bg-zinc-900 shadow-xs'
                                      : 'border-gray-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-0.5">
                                    <span className="font-bold text-xs text-gray-900 dark:text-white">
                                      🔌 3+1 CCTV Coaxial Cable
                                    </span>
                                    <span className="text-[9px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold px-1 rounded">
                                      HD Analog Only
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                                    Standard 3+1 copper wire with video & power. Reused with HD Analog cameras.
                                  </p>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => updateReq({ existing_cabling: "cat6" })}
                                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                    req.existing_cabling === "cat6"
                                      ? 'border-blue-600 bg-white dark:bg-zinc-900 shadow-xs'
                                      : 'border-gray-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-0.5">
                                    <span className="font-bold text-xs text-gray-900 dark:text-white">
                                      🌐 CAT6 LAN / Network Cable
                                    </span>
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-1 rounded">
                                      Supports HD & IP
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                                    8-core network wire. Supports both HD Analog (twisted pair) and Digital IP cameras.
                                  </p>
                                </button>
                              </div>
                            </div>
                          )}

                          {req.cabling_done === true && (
                            <div className="mt-2.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2 animate-in fade-in">
                              <span className="text-base shrink-0">⚠️</span>
                              <div>
                                <p className="font-bold">{t("wz_pre_notice_t", "Pre-Wired Site Notice")}</p>
                                <p className="text-[10px] opacity-90 mt-0.5">
                                  {t("wz_pre_notice_d", "Please ensure pre-laid cables inside walls are working and reachable at both ends. Technician will verify before mounting.")}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Cable Meter Adjuster when Cabling is Required */}
                      {req.cabling_done === false && (
                        <div className="mt-2.5 space-y-2 animate-in fade-in">
                          <div className={`p-2.5 sm:p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 transition-all ${
                            isExceeded 
                              ? 'bg-red-50/80 dark:bg-red-950/40 border-red-200 dark:border-red-900/60' 
                              : 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-100 dark:border-blue-900'
                          }`}>
                            <div>
                              <span className="block font-bold text-gray-900 dark:text-white text-xs">
                                {isAddonFlow && currentMode === "mixed"
                                  ? t("wz_approx_new_cbl", "Approx. Total Cable for {newSpots} New {spotWord} ({reuseCount} Reusing Wire)", {
                                      newSpots: String(activeCablingCameras),
                                      spotWord: activeCablingCameras > 1 ? t("wz_spot_word_many", "Spots") : t("wz_spot_word_one", "Spot"),
                                      reuseCount: String(wiredCameraCount - activeCablingCameras),
                                    })
                                  : t("wz_approx_total_cable_required")
                                }
                              </span>
                              <span className="block text-[10px] text-gray-500 dark:text-zinc-400">
                                {t("wz_free_included_text")}: {freeLimitMeters}{t("wz_m")} ({activeCablingCameras} {t("wz_cameras_x_15m")})
                                {wifiCameraCount > 0 && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-1">
                                    {t("wz_wf_zero_cbl_note", "• {n} Smart Wi-Fi {camWord} — zero video cable", { n: String(wifiCameraCount), camWord: wifiCameraCount === 1 ? t("wz_cam_word_one", "Camera") : t("wz_cam_word_many", "Cameras") })}
                                  </span>
                                )}
                              </span>
                            </div>

                          <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-800 px-2 py-1 rounded-xl border border-gray-200 dark:border-zinc-700 shadow-sm shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                              onClick={() => {
                                const current = selectedMeters;
                                const next = Math.max(10, current - 10);
                                updateReq({
                                  total_cable_length_meters: next,
                                  selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "custom_typed" }
                                } as any);
                              }}
                              disabled={selectedMeters <= 10}
                            >
                              -
                            </Button>
                            
                            <div className="flex items-center min-w-[65px] justify-center">
                              <input
                                type="number"
                                min="0"
                                value={selectedMeters === '' ? '' : selectedMeters}
                                onChange={(e) => {
                                  if (e.target.value === '') {
                                    updateReq({ total_cable_length_meters: '' as any });
                                    return;
                                  }
                                  const val = parseInt(e.target.value);
                                  if (!isNaN(val)) {
                                    updateReq({
                                      total_cable_length_meters: Math.max(0, val),
                                      selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "custom_typed" }
                                    } as any);
                                  }
                                }}
                                className={`w-10 text-center font-black text-xs bg-transparent border-none focus:ring-0 p-0 outline-none transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                  isExceeded 
                                    ? 'text-red-600 dark:text-red-400 animate-pulse font-extrabold' 
                                    : 'text-blue-800 dark:text-blue-300'
                                }`}
                              />
                              <span className={`text-xs font-black transition-colors ml-0.5 ${
                                isExceeded 
                                  ? 'text-red-600 dark:text-red-400 animate-pulse font-extrabold' 
                                  : 'text-blue-800 dark:text-blue-300'
                              }`}>
                                {t("wz_meters")}
                              </span>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                              onClick={() => {
                                const current = selectedMeters;
                                const next = current + 10;
                                updateReq({
                                  total_cable_length_meters: next,
                                  selection_meta: { ...((req as any).selection_meta || {}), total_cable_length_meters: "custom_typed" }
                                } as any);
                              }}
                            >
                              +
                            </Button>
                          </div>
                        </div>

                        {/* Transparent Notice Banner when Exceeded */}
                        {isExceeded ? (
                          <div className="p-2.5 rounded-lg bg-red-100/70 dark:bg-red-950/60 border border-red-200 dark:border-red-800/80 text-[11px] text-red-800 dark:text-red-200 flex items-start gap-2 animate-in slide-in-from-top-1">
                            <span className="text-base shrink-0">⚠️</span>
                            <div>
                              <p className="font-bold">
                                {t("wz_exceeds_free_limit")} (+{excessMeters} {t("wz_meters")})
                              </p>
                              <p className="text-[10px] opacity-90 mt-0.5">
                                {t("wz_base_pkg_cbl", "Your base package includes free installation for up to {meters} of cabling. Extra cable beyond this limit will be itemized on your final quote.", { meters: `${freeLimitMeters}${t("wz_m")}` })}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="px-2 py-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                            <span>✓</span>
                            <span>{t("wz_within_complimentary_limit_1")} {selectedMeters}{t("wz_m")} / {freeLimitMeters}{t("wz_m")} {t("wz_within_complimentary_limit_2")}</span>
                          </div>
                        )}
                      </div>
                    )}

                  {/* 3b. Smart Wi-Fi Camera Power Point Availability (Hybrid Setup) */}
                  {Number(req.wifi_camera_count) > 0 && (() => {
                    const wifiCount = Number(req.wifi_camera_count);
                    const defaultMeters = wifiCount * 10;
                    const selectedPowerMeters = typeof req.total_power_cable_meters === "number" ? req.total_power_cable_meters : defaultMeters;

                    return (
                      <div className="mt-3 p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 animate-in fade-in">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-xs sm:text-sm font-bold text-gray-800 dark:text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                            <span>⚡</span>
                            <span>{t("wz_hyb_pwr_h", "Power Availability for {n} Smart Wi-Fi {camWord}", { n: String(wifiCount), camWord: wifiCount === 1 ? t("wz_cam_word_one", "Camera") : t("wz_cam_word_many", "Cameras") })}</span>
                          </h3>
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full">
                            {t("wz_hyb_pwr_b", "Zero Video Cable")}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 dark:text-zinc-400 mb-2">
                          {t("wz_hyb_pwr_sub", "Your wired cameras connect to the DVR via CCTV cable, while Wi-Fi cameras only need an electrical power point:")}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                          {/* Option 1: Power Socket Nearby */}
                          <button
                            type="button"
                            onClick={() => updateReq({ power_wiring_option: "socket_available", total_power_cable_meters: 0, power_cable_meters: 0 })}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              (!req.power_wiring_option || req.power_wiring_option === "socket_available")
                                ? 'border-emerald-500 bg-white dark:bg-zinc-900 shadow-sm'
                                : 'border-gray-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                              <span className="font-bold text-gray-900 dark:text-white text-xs">{t("wz_hyb_sock_t", "Socket Nearby")}</span>
                              <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.2 rounded">
                                {t("wz_pwr_sock_b", "No Extra Wire")}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                              {t("wz_hyb_sock_d", "Power socket within 1.5m of each Wi-Fi camera spot.")}
                            </p>
                          </button>

                          {/* Option 2: Need 2-Core Electrical Power Cabling */}
                          <button
                            type="button"
                            onClick={() => {
                              updateReq({
                                power_wiring_option: "wire_needed",
                                total_power_cable_meters: req.total_power_cable_meters || defaultMeters,
                                power_cable_meters: 10
                              });
                            }}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              req.power_wiring_option === "wire_needed"
                                ? 'border-amber-500 bg-white dark:bg-zinc-900 shadow-sm'
                                : 'border-gray-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                              <span className="font-bold text-gray-900 dark:text-white text-xs">{t("wz_hyb_need_t", "Need Power Wire")}</span>
                              <span className="text-[9px] bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 font-bold px-1.5 py-0.2 rounded">
                                {t("wz_pwr_need_b", "Custom Meters")}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                              {t("wz_hyb_need_d", "Install 2-core copper electrical wire from the nearest power point.")}
                            </p>
                          </button>

                          {/* Option 3: Site Survey / Decide on Installation */}
                          <button
                            type="button"
                            onClick={() => updateReq({ power_wiring_option: "site_survey", total_power_cable_meters: 0, power_cable_meters: 0 })}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              req.power_wiring_option === "site_survey"
                                ? 'border-blue-600 bg-white dark:bg-zinc-900 shadow-sm'
                                : 'border-gray-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                              <span className="font-bold text-gray-900 dark:text-white text-xs">{t("wz_hyb_surv_t", "Site Visit")}</span>
                              <span className="text-[9px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.2 rounded">
                                {t("wz_pwr_surv_b", "Pay on Actuals")}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                              {t("wz_hyb_surv_d", "Technician checks power points and lays only required wire meters.")}
                            </p>
                          </button>
                        </div>

                        {/* Meter counter when wire_needed is chosen */}
                        {req.power_wiring_option === "wire_needed" && (
                          <div className="mt-2 p-2.5 rounded-xl border bg-white dark:bg-zinc-900 border-amber-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-in fade-in">
                            <div>
                              <span className="block font-bold text-gray-900 dark:text-white text-xs">
                                {t("wz_pwr_est_t", "Estimated 2-Core Electrical Power Wire Required")}
                              </span>
                              <span className="block text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                                {t("wz_pwr_est_d", "~{perCam}m / camera ({total}m total power wire)", { perCam: String(Math.round(selectedPowerMeters / wifiCount)), total: String(selectedPowerMeters) })}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-zinc-800 px-2.5 py-1 rounded-xl border border-amber-200 dark:border-zinc-700 shadow-sm self-start sm:self-auto shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                onClick={() => {
                                  const next = Math.max(5, selectedPowerMeters - 5);
                                  updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wifiCount) });
                                }}
                                disabled={selectedPowerMeters <= 5}
                              >
                                -
                              </Button>

                              <div className="flex items-center min-w-[65px] justify-center">
                                <input
                                  type="number"
                                  min="5"
                                  value={selectedPowerMeters}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value);
                                    if (!isNaN(val)) {
                                      const next = Math.max(0, val);
                                      updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wifiCount) });
                                    }
                                  }}
                                  className="w-10 text-center font-black text-xs bg-transparent border-none focus:ring-0 p-0 outline-none text-amber-900 dark:text-amber-200 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="text-xs font-black text-amber-900 dark:text-amber-200 ml-0.5">m</span>
                              </div>

                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 text-gray-700 dark:text-gray-200 hover:bg-gray-100 font-bold"
                                onClick={() => {
                                  const next = selectedPowerMeters + 5;
                                  updateReq({ total_power_cable_meters: next, power_cable_meters: Math.ceil(next / wifiCount) });
                                }}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
              </div>

              <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0">
                  {t("wz_back")}
                </Button>
                <Button 
                  onClick={handleNext} 
                  disabled={!req.ceiling_height || !(req.surface_types && req.surface_types.length > 0) || (req.technology_preference !== "Wireless" && req.cabling_done === undefined)}
                  className={`flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white rounded-xl whitespace-normal text-center leading-snug px-3 transition-all duration-500 ${(!req.ceiling_height || !(req.surface_types && req.surface_types.length > 0) || (req.technology_preference !== "Wireless" && req.cabling_done === undefined)) ? 'bg-blue-600/70' : 'bg-blue-600 hover:bg-blue-700 shadow-[0_0_25px_rgba(59,130,246,0.8)] ring-2 ring-blue-400 scale-[1.02] animate-pulse'}`}
                >
                  <span>{t("wz_btn_cont_mobile")}</span>
                </Button>
              </div>
            </div>
          );

        case 5:
          return (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-black uppercase tracking-wider mb-2">
                  <span>{t("wz_remote_phone_pill")}</span>
                </div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                  {t("wz_mobile_app_title")}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">
                  {t("wz_net_sub", "Choose how you want to watch live camera video on your smartphone.")}
                </p>
              </div>

              {/* Quick Customer Value Banner */}
              <div data-tour="wizard-remote-viewing" className="p-3 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50/60 dark:from-blue-950/40 dark:to-indigo-950/30 border border-blue-100 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2.5">
                <span className="text-lg shrink-0">✨</span>
                <span className="font-medium">
                  {t("wz_net_app_note", "All packages include free lifetime mobile app setup (Android & iOS) with multi-phone access for your family or staff.")}
                </span>
              </div>

              <div data-tour="wizard-internet-connection" className="space-y-3 sm:space-y-4">
{/* 4. Internet & Wi-Fi Connection at Site */}
                
                  
                  {req.technology_preference === "Wireless" || (Number(req.wifi_camera_count) > 0) ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                        {/* 1. Have Strong Wi-Fi */}
                        <button
                          type="button"
                          onClick={() => updateReq({ broadband_status: "yes", wants_remote_viewing: true })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${(req.broadband_status || "yes") === "yes" ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                              <span>📶</span>
                              <span>{t("wz_wf_full_t", "Have Wi-Fi (Full Coverage)")}</span>
                            </span>
                            <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">{t("cmp_included", "Included")}</span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_wf_full_d", "Strong Wi-Fi signal reaches every camera spot. Direct connect, no extra gear.")}</p>
                        </button>

                        {/* 2. Have Wi-Fi, but Outer Spots are Far (Need Extender) */}
                        <button
                          type="button"
                          onClick={() => updateReq({ broadband_status: "wifi_extender", wants_remote_viewing: true })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${req.broadband_status === "wifi_extender" ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                              <span>📡</span>
                              <span>{t("wz_wf_far_t", "Have Wi-Fi, but Far Spots")}</span>
                            </span>
                            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-bold px-1.5 py-0.5 rounded">{t("wz_ext_incl_b", "Extender Included")}</span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_wf_far_d", "Router is far from camera spots. We include a Wi-Fi Range Extender for smooth video.")}</p>
                        </button>

                        {/* 3. No Wi-Fi (Close Spots - Central 4G Router) */}
                        <button
                          type="button"
                          onClick={() => updateReq({ broadband_status: "sim_router", wants_remote_viewing: true })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${req.broadband_status === "sim_router" ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                              <span>🌐</span>
                              <span>{t("wz_no_wf_20m_t", "No Wi-Fi (Spots Within 20m)")}</span>
                            </span>
                            <span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-1.5 py-0.5 rounded">{t("wz_sim_rtr_incl_b", "Router Included")}</span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_no_wf_20m_d", "We include a 4G SIM Wi-Fi Router so all nearby cameras connect online smoothly.")}</p>
                        </button>

                        {/* 4. No Wi-Fi (Spots Far Apart / Farm / Yard - Independent 4G SIM Cameras) */}
                        <button
                          type="button"
                          onClick={() => updateReq({ broadband_status: "independent_4g", wants_remote_viewing: true })}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${req.broadband_status === "independent_4g" ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 shadow-sm' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                            <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                              <span>🛰️</span>
                              <span>{t("wz_no_wf_far_t", "No Wi-Fi (Spots Far Apart / Farm)")}</span>
                            </span>
                            <span className="text-[10px] bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 font-bold px-1.5 py-0.5 rounded">{t("wz_ind_4g_b", "Direct 4G SIM")}</span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-zinc-400">{t("wz_no_wf_far_d", "Spots are far apart without broadband. Uses standalone 4G SIM cameras directly.")}</p>
                        </button>
                      </div>

                      {/* Dynamic helpful info badge */}
                      {req.broadband_status === "independent_4g" ? (
                        <div className="p-2.5 bg-purple-50/80 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-900/60 text-[11px] text-purple-900 dark:text-purple-200 flex items-start gap-2">
                          <span className="text-sm shrink-0">🛰️</span>
                          <span>
                            {t("wz_info_ind_4g", "Each camera works independently with its own 4G SIM card — ideal for farms, plots & gates.")}
                          </span>
                        </div>
                      ) : req.broadband_status === "wifi_extender" ? (
                        <div className="p-2.5 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-900/60 text-[11px] text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                          <span className="text-sm shrink-0">📡</span>
                          <span>
                            {t("wz_info_wf_far", "A high-gain Wi-Fi Range Extender will be added so far corners never drop video.")}
                          </span>
                        </div>
                      ) : req.broadband_status === "sim_router" ? (
                        <div className="p-2.5 bg-blue-50/80 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-900/60 text-[11px] text-blue-900 dark:text-blue-200 flex items-start gap-2">
                          <span className="text-sm shrink-0">🌐</span>
                          <span>
                            {t("wz_info_sim_rtr", "A 4G SIM Wi-Fi Router will be included (supports Jio, Airtel, Vi) for all cameras.")}
                          </span>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-emerald-50/80 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-900/60 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                          <span className="text-sm shrink-0">✓</span>
                          <span>
                            {t("wz_info_wf_full", "Your cameras connect directly to your existing Wi-Fi router for 24/7 mobile viewing.")}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => updateReq({ broadband_status: "yes", wants_remote_viewing: true })}
                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${(req.broadband_status || "yes") === "yes" ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 shadow-sm ring-1 ring-blue-500/30' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                          <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                            <span>📶</span>
                            <span>{t("wz_w_wifi_t", "Have Wi-Fi Router")}</span>
                          </span>
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full">{t("cmp_included", "Included")}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 leading-relaxed">{t("wz_w_wifi_d", "Connect DVR/NVR to your existing router for live phone & PC view.")}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateReq({ broadband_status: "sim_router", wants_remote_viewing: true })}
                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${req.broadband_status === "sim_router" ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 shadow-sm ring-1 ring-blue-500/30' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                          <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                            <span>🌐</span>
                            <span>{t("wz_w_sim_t", "Add 4G SIM Router")}</span>
                          </span>
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full">{t("wz_sim_rtr_incl_b", "Router Included")}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 leading-relaxed">{t("wz_w_sim_d", "No broadband? Add a 4G SIM Wi-Fi router so your DVR/NVR goes online anywhere.")}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateReq({ broadband_status: "no", wants_remote_viewing: false })}
                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${req.broadband_status === "no" ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 shadow-sm ring-1 ring-blue-500/30' : 'border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                          <span className="font-bold text-gray-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                            <span>📺</span>
                            <span>{t("wz_w_off_t", "Offline / TV Only")}</span>
                          </span>
                          <span className="text-[10px] bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400 font-bold px-2 py-0.5 rounded-full">{t("wz_w_off_b", "Offline")}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 leading-relaxed">{t("wz_w_off_d", "Record 24/7 locally on HDD and watch on your TV/Monitor without internet.")}</p>
                      </button>
                    </div>
                  )}
              </div>

              <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0">
                  {t("wz_back")}
                </Button>
                <Button 
                  onClick={handleNext} 
                  className="flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20 rounded-xl whitespace-normal text-center leading-snug px-3"
                >
                  <span>{t("wz_btn_cont_quote")}</span>
                </Button>
              </div>
            </div>
          );

        case 6:
          if (isPreparingCatalog) {
            return (
              <div className="py-8 sm:py-12 px-4 max-w-lg mx-auto text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
                <div className="relative mx-auto w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full bg-blue-100 dark:bg-blue-900/40 animate-ping opacity-75" />
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30">
                    <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 animate-spin" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                    {t("wz_prep_cat_title")}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium max-w-md mx-auto leading-relaxed">
                    {t("wz_prep_cat_desc")}
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/40 dark:from-zinc-900 dark:via-zinc-900 dark:to-blue-950/30 border border-blue-200/70 dark:border-zinc-800 text-left space-y-2.5 shadow-xs">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t("wz_prep_pill_1")}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t("wz_prep_pill_2")}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t("wz_prep_pill_3")}</span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 pt-2">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{t("wz_prep_cat_loading")}</span>
                </div>
              </div>
            );
          }

          if (otpSent) {
            return (
              <div className="space-y-4 sm:space-y-6 animate-in fade-in">
                <div className="space-y-3">
                  <WhatsAppOtpNotice phone={req.customer_mobile || ""} />
                </div>

                <div className="py-1 sm:py-2">
                  <div className="flex justify-center gap-1.5 sm:gap-3" onPaste={handleOtpPaste}>
                    {otp.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => { inputRefs.current[index] = el; }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        maxLength={4}
                        value={digit}
                        onChange={(e) => handleOtpChange(e.target.value, index)}
                        onKeyDown={(e) => handleOtpKeyDown(e, index)}
                        className="w-10 h-12 sm:w-13 sm:h-16 text-center text-lg sm:text-2xl font-black border-2 rounded-xl border-gray-200 dark:border-zinc-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                      />
                    ))}
                  </div>
                </div>

                <Button
                  onClick={() => handleVerifyOtp()}
                  disabled={loading || otp.join("").length !== 4}
                  size="lg"
                  className="w-full text-sm sm:text-base min-h-12 sm:min-h-14 h-auto py-2.5 px-4 whitespace-normal leading-snug font-bold shadow-md bg-blue-600 hover:bg-blue-700 rounded-xl text-white"
                >
                  {loading ? (
                    <span className="flex items-center gap-2 justify-center">
                      <Loader2 className="w-4 h-4 animate-spin" /> {t("wz_verifying_otp")}
                    </span>
                  ) : (
                    t("wz_submit_otp_btn", "Submit OTP & View Quotation")
                  )}
                </Button>

                <div className="flex items-center justify-between pt-1 sm:pt-2 text-xs sm:text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp(["", "", "", ""]);
                    }}
                    className="text-gray-500 hover:text-gray-800 dark:text-zinc-400 dark:hover:text-zinc-200 font-semibold transition-colors"
                  >
                    {t("wz__change_mobile_number")}
                  </button>

                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={handleFinishWizard}
                    className={`font-bold transition-colors ${
                      countdown > 0
                        ? "text-gray-400 cursor-not-allowed"
                        : "text-blue-600 hover:text-blue-700 hover:underline"
                    }`}
                  >
                    {countdown > 0 ? t("pb_resend_in", "Resend OTP in {s}s", { s: String(countdown) }) : t("pb_resend_otp", "Resend OTP")}
                  </button>
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 text-center">
                  <a
                    href="/wa/WEBOTP"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <span>{t("wz_otp_wa_fallback", "OTP not received? Get your quotation directly on WhatsApp →")}</span>
                  </a>
                </div>
              </div>
            );
          }

          return (
            <div className="space-y-3.5 sm:space-y-5 animate-in fade-in">
              <div>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-1">{isProBuilderFlow ? t("wz_pb_contact_t", "Contact Info & Verification") : t("wz_final_step_get_your_quotation")}</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 font-medium">{isProBuilderFlow ? t("wz_pb_contact_d", "Please verify your mobile number before accessing the advanced builder.") : t("wz_please_enter_your_details_to_v")}</p>
              </div>
              
              <div className="space-y-2.5 sm:space-y-3.5">
                
                {/* Blueprint Summary Card for Guided Setup (Relieves Step 6 OTP Friction) */}
                {!isProBuilderFlow && (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-blue-50/90 via-indigo-50/40 to-white dark:from-blue-950/40 dark:via-zinc-900/60 dark:to-zinc-900 border border-blue-200/80 dark:border-blue-900/60 shadow-sm space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>{t("wz_bp_title", "Security Blueprint Configured")}</span>
                      </span>
                      <span className="text-[10px] bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 font-bold px-2 py-0.5 rounded-full">
                        {t("wz_bp_lock", "7-Day Price Lock")}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {(() => {
                        const isPureWireless = req.technology_preference === "Wireless";
                        const wifiCount = Number(req.wifi_camera_count) || 0;
                        const outCount = typeof req.outdoor_camera_count === "number" ? req.outdoor_camera_count : (isPureWireless ? 0 : 2);
                        const inCount = typeof req.indoor_camera_count === "number" ? req.indoor_camera_count : (isPureWireless ? 0 : 2);
                        const calculatedWired = outCount + inCount;
                        const calculatedTotal = isPureWireless 
                          ? (wifiCount || calculatedWired || 2) 
                          : (calculatedWired + wifiCount);
                        const totalCams = calculatedTotal || Number(req.camera_count) || 4;

                        let breakdown = "";
                        if (isPureWireless) {
                          if (outCount > 0 && inCount > 0) {
                            breakdown = t("wz_bp_out_in_wf", " ({out} Out + {in} In Wireless)", { out: String(outCount), in: String(inCount) });
                          } else {
                            breakdown = t("wz_bp_wf_only", " ({n} Wireless)", { n: String(totalCams) });
                          }
                        } else {
                          const parts: string[] = [];
                          if (outCount > 0) parts.push(t("wz_bp_out_n", "{n} Out", { n: String(outCount) }));
                          else if (inCount > 0) parts.push(t("wz_bp_out_n", "{n} Out", { n: "0" }));

                          if (inCount > 0) parts.push(t("wz_bp_in_n", "{n} In", { n: String(inCount) }));
                          else if (outCount > 0) parts.push(t("wz_bp_in_n", "{n} In", { n: "0" }));

                          if (wifiCount > 0) parts.push(t("wz_bp_smart_wf_n", "{n} Smart Wireless", { n: String(wifiCount) }));

                          if (parts.length > 0) {
                            breakdown = ` (${parts.join(" + ")})`;
                          }
                        }

                        return (
                          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shadow-2xs">
                            {t("wz_bp_cams", "📹 {total} Cameras{breakdown}", { total: String(totalCams), breakdown })}
                          </span>
                        );
                      })()}
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shadow-2xs">
                        {t("wz_bp_backup", "💾 {days} Days Backup", { days: String(req.recording_days ?? 7) })}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shadow-2xs">
                        {req.cabling_done ? t("wz_bp_prewired", "🔌 Pre-Wired Site") : t("wz_bp_free_wire", "🔌 15m Free Wire/Cam")}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shadow-2xs">
                        {t("wz_bp_mobile", "📱 Mobile Live View")}
                      </span>
                    </div>

                    <div className="pt-1.5 border-t border-blue-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
                      <span>{t("wz_bp_gst_note", "Includes 18% GST bill & doorstep fitting.")}</span>
                      <span className="font-bold text-blue-700 dark:text-blue-400">{t("wz_bp_next_brands", "Compare All Brands Next →")}</span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-gray-700 dark:text-zinc-300 mb-1">{t("wz_your_name_")}</label>
                  <input 
                    type="text" 
                    required
                    placeholder={t("wz_eg_name")} 
                    value={req.customer_name || ''} 
                    onChange={(e) => setReq(prev => ({ ...prev, customer_name: e.target.value }))} 
                    className="w-full py-2.5 px-3.5 sm:p-3.5 text-sm border border-gray-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <label className="block text-xs sm:text-sm font-semibold text-gray-700 dark:text-zinc-300">
                      {t("wz_mobile_number_")}
                    </label>
                    {isPhonePreVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        {t("wz_wa_verified", "Verified via WhatsApp")}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input 
                      type="tel" 
                      required
                      placeholder={t("pb_ph_mobile", "10-digit mobile number")} 
                      maxLength={10}
                      value={req.customer_mobile || ''} 
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        setReq(prev => ({ ...prev, customer_mobile: val }));
                        if (val !== preVerifiedPhone) {
                          setIsPhonePreVerified(false);
                        } else {
                          setIsPhonePreVerified(true);
                        }
                      }} 
                      className={`w-full py-2.5 px-3.5 sm:p-3.5 text-sm border rounded-xl focus:ring-2 outline-none transition-all bg-white dark:bg-zinc-800 text-gray-900 dark:text-white ${
                        isPhonePreVerified 
                          ? "border-emerald-400 dark:border-emerald-700 focus:ring-emerald-500 focus:border-emerald-500 pr-24" 
                          : "border-gray-200 dark:border-zinc-700 focus:ring-blue-500 focus:border-blue-500"
                      }`}
                    />
                    {isPhonePreVerified && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPhonePreVerified(false);
                          setReq(prev => ({ ...prev, customer_mobile: '' }));
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors"
                      >
                        {t("wz_change_btn", "Change")}
                      </button>
                    )}
                  </div>
                  {isPhonePreVerified && (
                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <span>{t("wz_wa_preverified_note", "✓ Mobile pre-verified from WhatsApp — instant quotation unlock (no OTP SMS needed).")}</span>
                    </p>
                  )}
                </div>
                <div>
                  <SmartAddressInput
                    mode="compact"
                    pincode={req.customer_pincode || ""}
                    onPincodeChange={(val) => setReq(prev => ({ ...prev, customer_pincode: val }))}
                    onLocationResolved={(loc) => {
                      setReq(prev => ({
                        ...prev,
                        customer_city: loc.city,
                        customer_district: loc.district,
                        customer_state: loc.state,
                        city: loc.city,
                        district: loc.district,
                        state: loc.state,
                      }));
                    }}
                    selectedQuadrant={req.quadrant || ""}
                    initialCoords={req.lat && req.lng ? { lat: req.lat, lng: req.lng } : undefined}
                    onCoordinatesChange={(coords) => {
                      setReq(prev => ({ ...prev, lat: coords.lat, lng: coords.lng }));
                      setMapCenter(coords);
                    }}
                    onQuadrantChange={(q, meta) => {
                      setReq(prev => ({
                        ...prev,
                        quadrant: q,
                        locality: meta?.anchor || q,
                        lat: meta?.lat || prev.lat,
                        lng: meta?.lng || prev.lng
                      }));
                      if (meta?.lat && meta?.lng) {
                        setMapCenter({ lat: meta.lat, lng: meta.lng });
                      }
                    }}
                    accentColor="#2563eb"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-gray-700 dark:text-zinc-300 mb-1">{t("wz_email_optional")}</label>
                  <input 
                    type="email" 
                    placeholder={t("wz_eg_email")} 
                    value={req.customer_email || ''} 
                    onChange={(e) => setReq(prev => ({ ...prev, customer_email: e.target.value }))} 
                    className="w-full py-2.5 px-3.5 sm:p-3.5 text-sm border border-gray-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
                  />
                </div>

                {/* Installation Location map and dropdown moved to post-checkout to reduce Step 5 friction */}

                <div className="p-2.5 sm:p-3 bg-green-50/80 dark:bg-green-950/30 rounded-xl border border-green-200 dark:border-green-800">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-green-950 dark:text-green-300">{t("wz_referral_code_optional")}</label>
                    <span className="text-[10px] text-green-700 dark:text-green-400 font-medium">{t("wz_get_discount")}</span>
                  </div>
                  <input 
                    type="text" 
                    placeholder={t("wz_eg_referral")} 
                    value={req.partner_id || ''} 
                    onChange={(e) => setReq(prev => ({ ...prev, partner_id: e.target.value.toUpperCase().trim() }))} 
                    className="w-full py-2 px-3 text-sm border border-green-300 dark:border-green-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition-all uppercase placeholder-normal bg-white dark:bg-zinc-800 text-gray-900 dark:text-white font-semibold"
                  />
                </div>
              </div>

              <div className="pt-2 sm:pt-4 flex items-center gap-2 sm:gap-3">
                <Button variant="outline" onClick={handlePrev} className="min-h-[44px] h-auto py-2.5 px-3 sm:px-6 rounded-xl font-bold text-gray-700 dark:text-gray-200 border-2 shrink-0" disabled={loading}>
                  {t("wz_back")}
                </Button>
                <Button 
                  data-tour="generate-quote"
                  onClick={handleFinishWizard} 
                  disabled={
                    loading ||
                    !isValidCustomerName(req.customer_name) ||
                    !req.customer_mobile ||
                    req.customer_mobile.replace(/\D/g, "").length < 10 ||
                    !isValidIndianPincode(req.customer_pincode)
                  } 
                  size="lg" 
                  className={`flex-1 min-h-[44px] h-auto py-2.5 sm:py-3 text-[13px] sm:text-base font-bold text-white rounded-xl shadow-md whitespace-normal text-center leading-snug px-3 transition-all ${
                    isPhonePreVerified
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/20"
                      : "bg-blue-600 hover:bg-blue-700 shadow-blue-500/20"
                  }`}
                >
                  {loading ? (
                    <span className="flex items-center gap-2 justify-center">
                      <Loader2 className="w-4 h-4 animate-spin" /> {isPhonePreVerified ? t("wz_unlocking_quote") : t("wz_sending_otp")}
                    </span>
                  ) : (
                    isPhonePreVerified
                      ? (isProBuilderFlow ? t("wz_btn_pro_instant") : t("wz_btn_view_instant"))
                      : (isProBuilderFlow ? t("wz_btn_access_pro") : t("wz_view_cctv_options"))
                  )}
                </Button>
              </div>
              {(!isValidCustomerName(req.customer_name) || !isValidIndianPincode(req.customer_pincode)) && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 text-center mt-1.5">
                  {!isValidCustomerName(req.customer_name)
                    ? "Enter your real name, 10-digit mobile & 6-digit PINCODE to unlock GST-paid prices."
                    : "Enter a valid 6-digit PINCODE above to unlock actual GST-paid prices."}
                </p>
              )}
            </div>
          );
    }
  };
  return (
    <div className="max-w-2xl mx-auto py-0 sm:py-6 md:py-10 px-0 sm:px-4 md:px-6 w-full">
      <h1 className="sr-only">{t("wz_cctv_quotation_wizard")}</h1>
      <div className="bg-white dark:bg-zinc-900 rounded-none sm:rounded-3xl shadow-none sm:shadow-sm border-0 sm:border border-gray-100 dark:border-zinc-800 p-4 sm:p-6 md:p-8 min-h-[100dvh] sm:min-h-0 flex flex-col w-full overflow-x-hidden">
        <div className="flex justify-between items-center mb-2.5 sm:mb-4">
          <Link href="/" className="text-xs sm:text-sm text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1 font-medium">
            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            {t("wz_exit")}
          </Link>
          <div className="flex items-center gap-2">
            <InteractivePageTour
              config={cctvWizardTour}
              activeStep={step}
              translate={(key) => t(key)}
              onTourEvent={trackTourEvent}
              renderTrigger={(openTour) => {
                spotlightOpenRef.current = openTour;
                return (
                  <button
                    type="button"
                    onClick={() => setQuickGuideOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-gray-200 dark:border-zinc-700 bg-gray-50/90 dark:bg-zinc-800 text-[11px] font-bold text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-700 transition-all cursor-pointer shadow-none active:scale-95"
                    aria-label={t("tour_open_guide", "How this step works")}
                  >
                    <span aria-hidden="true">💡</span>
                    <span>{t("tour_guide", "Guide")}</span>
                  </button>
                );
              }}
            />
            {wizardQuickGuide && (
              <QuickGuideModal
                guide={wizardQuickGuide}
                open={quickGuideOpen}
                onClose={() => setQuickGuideOpen(false)}
                onLaunchSpotlight={() => {
                  window.setTimeout(() => spotlightOpenRef.current?.(), 120);
                }}
              />
            )}
            <button
              type="button"
              onClick={() => setWaTransferOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#0F7B4D]/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-bold text-[#0F7B4D] dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50 transition-all cursor-pointer active:scale-95 whitespace-nowrap"
              aria-label="Continue on WhatsApp without losing progress"
              title="Switch to WhatsApp at this exact step"
            >
              <MessageCircle className="w-3 h-3" />
              <span>WA</span>
            </button>
            <span className="hidden sm:inline text-[11px] sm:text-xs text-gray-400 font-medium">{t("wz_cctvquotationcom")}</span>
          </div>
        </div>
        {activeSyncCode && (
          <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/30 border border-[#BFDBFE] dark:border-blue-900/60 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#0057D9] dark:text-blue-300 truncate">
              Synced from WhatsApp · <span className="font-mono">#{activeSyncCode}</span>
            </span>
            <button
              type="button"
              onClick={() => setWaTransferOpen(true)}
              className="font-semibold text-[#0F7B4D] dark:text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
            >
              Switch Back →
            </button>
          </div>
        )}
        {step > 0 && (
          <div className="mb-3.5 sm:mb-6">
            <div className="h-1.5 sm:h-2 bg-gray-100 dark:bg-zinc-800 rounded-full w-full overflow-hidden">
              <div className="h-1.5 sm:h-2 bg-blue-600 rounded-full transition-all duration-300" style={{ width: `${(Math.min(step, totalSteps) / totalSteps) * 100}%` }}></div>
            </div>
            <p className="text-xs text-gray-400 dark:text-zinc-500 mt-1 sm:mt-1.5 text-right font-medium">{t("wz_step_of_total", "Step {curr} of {total}", { curr: String(Math.min(step, totalSteps)), total: String(totalSteps) })}</p>
          </div>
        )}

        {renderStep()}
        <ContinueOnWhatsAppSheet
          open={waTransferOpen}
          onClose={() => setWaTransferOpen(false)}
          webStep={step}
          webPath="wizard"
          wizardAnswers={req as Record<string, any>}
          leadId={leadId}
          customerName={req.customer_name || null}
          phone={req.customer_mobile || preVerifiedPhone || null}
          language={locale}
          onLanguageChange={(code) => setLocale(code as LocaleCode)}
          initialSyncCode={activeSyncCode}
        />
        <ExistingQuotesPicker
          isOpen={existingQuotesOpen}
          customerName={req.customer_name || ""}
          verifiedMobile={pendingVerifiedMobile || req.customer_mobile || ""}
          quotes={existingQuotes}
          loading={loading}
          onClose={() => setExistingQuotesOpen(false)}
          onUpdateExisting={async (chosenLeadId) => {
            setExistingQuotesOpen(false);
            setIsPreparingCatalog(true);
            await submitLeadAndNavigate(pendingVerifiedMobile || req.customer_mobile || "", false, {
              targetLeadId: chosenLeadId,
            });
          }}
          onCopyForNewSite={(chosenQuote) => {
            setExistingQuotesOpen(false);
            setCopiedFromMeta({ leadId: chosenQuote.leadId, quoteId: chosenQuote.quoteId });
            setQuickAdjustSource(chosenQuote);
            setQuickAdjustOpen(true);
          }}
          onStartNew={async () => {
            setExistingQuotesOpen(false);
            setIsPreparingCatalog(true);
            await submitLeadAndNavigate(pendingVerifiedMobile || req.customer_mobile || "", false);
          }}
        />
        <QuickSiteAdjustModal
          isOpen={quickAdjustOpen}
          sourceQuote={quickAdjustSource}
          defaultPincode={req.customer_pincode || ""}
          loading={loading}
          onClose={() => setQuickAdjustOpen(false)}
          onEditFullSetup={(srcQuote, draft: QuickSiteAdjustPayload) => {
            const tpl = srcQuote.template_answers || {};
            setCopiedFromMeta({ leadId: srcQuote.leadId, quoteId: srcQuote.quoteId });
            setSiteLabelForSubmit(draft.siteLabel);
            setReq((prev) => ({
              ...prev,
              customer_name: prev.customer_name || srcQuote.customer_name || "",
              customer_pincode: draft.pincode || prev.customer_pincode,
              property_type: (tpl.property_type as any) || prev.property_type,
              technology_preference: (tpl.technology_preference as any) || prev.technology_preference,
              camera_count: tpl.camera_count || prev.camera_count,
              outdoor_camera_count: tpl.outdoor_camera_count ?? prev.outdoor_camera_count,
              indoor_camera_count: tpl.indoor_camera_count ?? prev.indoor_camera_count,
              wifi_camera_count: tpl.wifi_camera_count ?? prev.wifi_camera_count,
              recording_days: tpl.recording_days ?? prev.recording_days,
              cabling_done: draft.cablingDone,
              total_cable_length_meters: draft.totalCableMeters || undefined,
              total_power_cable_meters: draft.totalPowerWireMeters || undefined,
              brand_preference: tpl.brand_preference || prev.brand_preference,
              resolution_preference: tpl.resolution_preference || prev.resolution_preference,
            }));
            setQuickAdjustOpen(false);
            toast.success("Hardware & cable meters loaded — adjust anything you need!");
          }}
          onGenerateQuote={async (srcQuote, draft: QuickSiteAdjustPayload) => {
            const tpl = srcQuote.template_answers || {};
            const reqOverride: Partial<CCTVRequirement> = {
              customer_name: req.customer_name || srcQuote.customer_name || "",
              customer_pincode: draft.pincode,
              property_type: (tpl.property_type as any) || req.property_type,
              technology_preference: (tpl.technology_preference as any) || req.technology_preference,
              camera_count: tpl.camera_count || req.camera_count,
              outdoor_camera_count: tpl.outdoor_camera_count ?? req.outdoor_camera_count,
              indoor_camera_count: tpl.indoor_camera_count ?? req.indoor_camera_count,
              wifi_camera_count: tpl.wifi_camera_count ?? req.wifi_camera_count,
              recording_days: tpl.recording_days ?? req.recording_days,
              cabling_done: draft.cablingDone,
              total_cable_length_meters: draft.totalCableMeters || undefined,
              total_power_cable_meters: draft.totalPowerWireMeters || undefined,
              brand_preference: tpl.brand_preference || req.brand_preference,
              resolution_preference: tpl.resolution_preference || req.resolution_preference,
            };
            setReq((prev) => ({ ...prev, ...reqOverride }));
            setSiteLabelForSubmit(draft.siteLabel);
            setQuickAdjustOpen(false);
            setIsPreparingCatalog(true);
            await submitLeadAndNavigate(pendingVerifiedMobile || req.customer_mobile || "", false, {
              copiedFromLeadId: srcQuote.leadId,
              copiedFromQuoteId: srcQuote.quoteId,
              reqOverride,
              siteLabel: draft.siteLabel,
            });
          }}
        />
        <div id="recaptcha-container-wizard"></div>
      </div>
    </div>
  );
}



