"use client";

import { useState, useEffect } from "react";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase-client";
import { completeGoogleRedirectForPortal, signInWithGoogleForPortal } from "@/lib/auth/google-client";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock, Mail, ShieldCheck, Smartphone, Zap,
  BarChart2, Users, ArrowRight, CheckCircle2, AlertCircle, ArrowLeft,
} from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { useTranslation } from "@/hooks/useTranslation";
import { extractErrorMessage } from "@/lib/utils";
import { getDashboardPathForRole, isStandaloneDisplayMode } from "@/lib/auth-lock-policy";

// ─── Animated Background Ambient Glow ──────────────────────────────────────────
function BackgroundOrbs() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute -top-32 -right-32 w-[450px] h-[450px] bg-blue-500/10 dark:bg-blue-600/15 rounded-full blur-[100px] animate-[pulse_6s_ease-in-out_infinite]" />
      <div className="absolute top-1/2 -left-28 w-[380px] h-[380px] bg-indigo-500/8 dark:bg-indigo-600/12 rounded-full blur-[100px] animate-[pulse_8s_ease-in-out_infinite_2s]" />
      <div className="absolute -bottom-24 right-1/4 w-[320px] h-[320px] bg-sky-500/8 dark:bg-cyan-500/10 rounded-full blur-[80px] animate-[pulse_7s_ease-in-out_infinite_1s]" />
    </div>
  );
}

// ─── Subtle Dot Grid ──────────────────────────────────────────────────────────
function DotGrid() {
  return (
    <div
      className="absolute inset-0 pointer-events-none opacity-[0.035] dark:opacity-[0.06]"
      style={{
        backgroundImage: "radial-gradient(circle, currentColor 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    />
  );
}

// ─── OTP Input Component ──────────────────────────────────────────────────────
function OtpInput({
  otp, onChange, onKeyDown, error,
}: {
  otp: string[];
  onChange: (i: number, v: string) => void;
  onKeyDown: (i: number, e: React.KeyboardEvent) => void;
  error: boolean;
}) {
  return (
    <div className={`flex justify-between gap-2.5 ${error ? "animate-[shake_0.4s_ease-in-out]" : ""}`}>
      {otp.map((digit, i) => (
        <input
          key={i}
          id={`otp-${i}`}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={digit}
          onChange={(e) => onChange(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          className={`
            w-11 sm:w-13 h-14 sm:h-16 text-center text-xl sm:text-2xl font-black rounded-2xl
            bg-slate-50 dark:bg-slate-900/90
            border-2 transition-all outline-none
            text-slate-900 dark:text-white
            ${digit 
              ? "border-blue-600 dark:border-blue-500 shadow-md shadow-blue-500/10" 
              : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
            }
            ${error ? "border-red-500 bg-red-500/5 text-red-600" : "focus:border-blue-600 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15"}
          `}
        />
      ))}
    </div>
  );
}

export default function AdminLoginForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitRedirect = searchParams.get("redirect");
  const redirectTo = explicitRedirect || "/admin/leads";

  const resolvePostLoginTarget = async (knownRole?: string | null) => {
    if (explicitRedirect) return explicitRedirect;
    if (knownRole) {
      return getDashboardPathForRole(knownRole);
    }
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data?.role) return getDashboardPathForRole(data.role);
      }
    } catch {
      // Fallback to default target
    }
    return redirectTo;
  };

  const [method, setMethod] = useState<"email" | "mobile">("mobile");
  const [identifier, setIdentifier] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [error, setError] = useState("");
  const [otpError, setOtpError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(120);
  const [success, setSuccess] = useState(false);

  // Complete Google OAuth redirect login (PWA / popup-blocked fallback)
  useEffect(() => {
    let active = true;
    completeGoogleRedirectForPortal(auth, "admin")
      .then(async (completed) => {
        if (completed && active) {
          const target = await resolvePostLoginTarget();
          setSuccess(true);
          setTimeout(() => {
            router.push(target);
            router.refresh();
          }, 400);
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, "Google sign-in failed."));
      });
    return () => {
      active = false;
    };
  }, [redirectTo, router]);

  // Shake animation reset
  useEffect(() => {
    if (otpError) {
      const t = setTimeout(() => setOtpError(false), 500);
      return () => clearTimeout(t);
    }
  }, [otpError]);

  useEffect(() => {
    if (step === 2 && timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft((prev) => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [step, timeLeft]);

  useEffect(() => {
    // Auto-restore session in Desktop / PWA app if Firebase Auth already has active session
    // Guard against racing with Google Sign-In (`__teamGoogleAuthBusy`) or creating duplicate sessions
    let restoredOnce = false;
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      if (!currentUser || step !== 1 || restoredOnce) return;
      if ((window as unknown as { __teamGoogleAuthBusy?: boolean }).__teamGoogleAuthBusy) return;
      try {
        if (!isStandaloneDisplayMode()) return;
        restoredOnce = true;
        setLoading(true);
        const existingRes = await fetch("/api/auth/session", { cache: "no-store" });
        const existingData = await existingRes.json().catch(() => ({}));
        if (existingData?.isAuthenticated) {
          const target = await resolvePostLoginTarget(existingData?.role);
          setSuccess(true);
          setTimeout(() => {
            router.push(target);
            router.refresh();
          }, 300);
          return;
        }
        // Check again in case Google Sign-In started while fetching
        if ((window as unknown as { __teamGoogleAuthBusy?: boolean }).__teamGoogleAuthBusy) return;
        const idToken = await currentUser.getIdToken();
        const sessionRes = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken,
            clientType: "pwa",
          }),
        });
        if (sessionRes.ok) {
          const sessionData = await sessionRes.json().catch(() => ({}));
          const target = await resolvePostLoginTarget(sessionData?.role);
          setSuccess(true);
          setTimeout(() => {
            router.push(target);
            router.refresh();
          }, 400);
          return;
        }
      } catch {
        // If silent auto-login fails, let the user enter OTP manually
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [redirectTo, router, step]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (method === "email") {
        const res = await fetch("/api/auth/otp/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: identifier }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(extractErrorMessage(data, t("adm_login_err_send", "Failed to send code.")));
      } else {
        const res = await fetch("/api/auth/otp/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: identifier, portal: "admin" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(extractErrorMessage(data, t("adm_login_err_mob", "Unauthorized mobile number.")));
      }
      setOtp(["", "", "", ""]);
      setStep(2);
      setTimeLeft(120);
    } catch (err: any) {
      setError(extractErrorMessage(err, t("adm_login_err_unexpected", "An unexpected error occurred.")));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const completed = await signInWithGoogleForPortal(auth, "admin");
      if (!completed) return;

      const target = await resolvePostLoginTarget();
      setSuccess(true);
      setTimeout(() => {
        router.push(target);
        router.refresh();
      }, 600);
    } catch (err: any) {
      if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
        setError(extractErrorMessage(err, "Google sign-in failed."));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = otp.join("");
    if (code.length < 4) return;
    setError("");
    setLoading(true);
    try {
      let customToken = "";
      if (method === "email") {
        const res = await fetch("/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier, otp: code, type: "email" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(extractErrorMessage(data, t("adm_login_err_code", "Invalid verification code.")));
        customToken = data.customToken;
        if (customToken !== "mock-custom-token") await signInWithCustomToken(auth, customToken);
      } else {
        const res = await fetch("/api/auth/otp/whatsapp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: identifier, otp: code }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(extractErrorMessage(data, t("adm_login_err_code", "Invalid verification code.")));
        customToken = data.customToken;
        if (customToken !== "mock-custom-token") await signInWithCustomToken(auth, customToken);
      }

      const finalIdToken = customToken === "mock-custom-token" 
        ? "mock-jwt-token" 
        : await auth.currentUser?.getIdToken(true);

      const isPwa = isStandaloneDisplayMode();

      const sessionRes = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken: finalIdToken,
          clientType: isPwa ? "pwa" : "browser",
        }),
      });
      
      if (!sessionRes.ok) {
        const errData = await sessionRes.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errData, t("adm_login_err_session", "Verification session expired.")));
      }

      const sessionData = await sessionRes.json().catch(() => ({}));
      const target = await resolvePostLoginTarget(sessionData?.role);
      setSuccess(true);
      setTimeout(() => {
        router.push(target);
        router.refresh();
      }, 800);
    } catch (err: any) {
      console.error(err);
      setOtpError(true);
      setError(extractErrorMessage(err, t("adm_login_err_code", "Invalid verification code.")));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) document.getElementById(`otp-${index + 1}`)?.focus();
    if (value && index === 5 && newOtp.every((v) => v !== "")) {
      setTimeout(() => document.getElementById("verify-btn")?.click(), 50);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    }
  };

  return (
    <>
      {/* Shake keyframe injected globally */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-5px); }
          80% { transform: translateX(5px); }
        }
      `}</style>

      <div className="min-h-screen flex bg-slate-50 dark:bg-[#070A12] text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-500">

        {/* ── LEFT BRANDING PANEL ──────────────────────────────────────────── */}
        <div className="hidden lg:flex lg:w-[50%] xl:w-[52%] relative flex-col justify-between p-8 md:p-12 xl:p-16 overflow-hidden bg-gradient-to-br from-blue-50/90 via-indigo-50/50 to-slate-100 dark:from-[#0B101D] dark:via-[#0E1527] dark:to-[#070A12] border-r border-slate-200/80 dark:border-slate-800/80 z-20">

          {/* Glowing Orbs */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-blue-500/10 dark:bg-blue-600/15 rounded-full blur-[120px] animate-[pulse_6s_ease-in-out_infinite]" />
            <div className="absolute bottom-[-15%] right-[-10%] w-[420px] h-[420px] bg-indigo-500/10 dark:bg-indigo-600/15 rounded-full blur-[100px] animate-[pulse_8s_ease-in-out_infinite_2s]" />
          </div>

          {/* Grid overlay */}
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.04] dark:opacity-[0.06]"
            style={{ 
              backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)", 
              backgroundSize: "40px 40px" 
            }}
          />

          {/* Brand Header */}
          <div className="relative z-10">
            <Link href="/" className="inline-flex items-center gap-3.5 group active:scale-95 transition-transform">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25 text-white group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-[0.3em]">TEAM CCTV</p>
                <p className="text-base font-black text-slate-900 dark:text-white leading-tight">{t("adm_login_cmd_centre", "Command Centre")}</p>
              </div>
            </Link>
          </div>

          {/* Main Headline */}
          <div className="relative z-10 my-auto py-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 dark:bg-blue-400/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-black uppercase tracking-[0.25em] mb-6">
              <Zap className="w-3.5 h-3.5 shrink-0" /> {t("adm_login_hub_badge", "Enterprise Control Hub")}
            </div>
            
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.2] mb-6">
              {t("adm_login_hero_line1", "Intelligence")}<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 dark:from-blue-400 dark:via-indigo-300 dark:to-cyan-400 relative inline-block">
                {t("adm_login_hero_line2", "Command")}
                <span className="absolute -bottom-1 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-cyan-400 rounded-full" />
              </span><br />
              {t("adm_login_hero_line3", "Platform.")}
            </h1>
            
            <p className="text-slate-600 dark:text-slate-300 font-medium text-base sm:text-lg leading-relaxed max-w-sm">
              {t("adm_login_hero_desc", "Real-time CRM, AI-assisted quotations, and sales analytics — all in one unified secure environment.")}
            </p>
          </div>

          {/* Feature Badges */}
          <div className="relative z-10 space-y-3.5">
            {[
              { icon: BarChart2, label: t("adm_login_feat1_t", "Live Sales Intelligence"), sub: t("adm_login_feat1_s", "Real-time KPIs and trend analytics") },
              { icon: Users, label: t("adm_login_feat2_t", "Referral Network CRM"), sub: t("adm_login_feat2_s", "Full promoter commission pipeline") },
              { icon: Zap, label: t("adm_login_feat3_t", "Automated Quote Engine"), sub: t("adm_login_feat3_s", "IP & HD hardware topology calculator") },
            ].map(({ icon: Icon, label, sub }) => (
              <div 
                key={label} 
                className="flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-md shadow-sm hover:border-blue-500/40 hover:shadow-md transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">{label}</p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── RIGHT FORM PANEL ─────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 relative bg-white dark:bg-[#070A12] overflow-y-auto">
          <BackgroundOrbs />
          <DotGrid />

          {/* Top Controls Header */}
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 w-full mb-6">
            <div className="flex flex-wrap items-center gap-3">
              <Link 
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors leading-snug"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>{t("adm_login_back_site", "Back to CCTVQuotation")}</span>
              </Link>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <Link
                href="/login"
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline leading-snug"
              >
                {t("ul_switch_portal", "All Portals")}
              </Link>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <LanguageSwitcher compact />
              <ThemeToggle />
            </div>
          </div>

          {/* Form Container */}
          <div className="w-full max-w-sm mx-auto my-auto relative z-10 py-6">

            {/* Header */}
            <div className="mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-500/30 mb-4 shadow-sm">
                <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-[10px] font-black text-blue-700 dark:text-blue-300 uppercase tracking-[0.2em] leading-snug">{t("adm_login_staff_portal", "Staff Access Portal")}</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight mb-2">
                {step === 1 ? t("adm_login_signin_title", "Secure Sign In") : t("adm_login_verify_title", "Verify Identity")}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 font-medium text-sm leading-relaxed">
                {step === 1
                  ? t("adm_login_signin_sub", "Authorized personnel only. All access sessions are logged.")
                  : method === "mobile"
                    ? t("adm_login_otp_sent_mob", "A 4-digit code was dispatched to your mobile.")
                    : t("adm_login_otp_sent_email", "A 4-digit code was dispatched to your email.")}
              </p>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 px-4 py-3 rounded-2xl flex items-start gap-3 mb-6 animate-in fade-in slide-in-from-top-2 text-xs font-semibold leading-snug">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Success State */}
            {success && (
              <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 px-4 py-3 rounded-2xl flex items-center gap-3 mb-6 animate-in fade-in slide-in-from-bottom-2 text-xs font-bold leading-snug">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{t("adm_login_ok_banner", "Access verified! Entering Command Centre...")}</span>
              </div>
            )}

            {/* STEP 1 — Google Primary + WhatsApp/Email OTP Backup */}
            {step === 1 && (
              <div className="space-y-5">
                {/* Primary Sign-In: Continue with Google */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="group w-full min-h-[3.75rem] py-3.5 px-5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/90 text-slate-900 dark:text-white border-2 border-blue-600/30 dark:border-blue-500/40 hover:border-blue-600 dark:hover:border-blue-400 font-black text-sm tracking-wide rounded-2xl transition-all shadow-lg shadow-blue-600/10 hover:shadow-xl hover:shadow-blue-600/15 active:scale-[0.99] flex items-center justify-center gap-3 cursor-pointer disabled:opacity-40"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.95l-3.88-3.05c-1.1.74-2.5 1.18-4.23 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.23 7.24 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.02 14.04A7.18 7.18 0 0 1 4.64 12c0-.71.13-1.4.38-2.04V6.82H1.01A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.01 5.18l4.01-3.14Z" />
                      <path fill="#EA4335" d="M12 4.82c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.77 1.01 6.82l4.01 3.14C6 7.01 8.75 4.82 12 4.82Z" />
                    </svg>
                    <span>{t("adm_login_google_btn", "Continue with Google")}</span>
                  </button>
                  <p className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Primary 1-click sign-in for Authorized Admin & Sales Staff
                  </p>
                </div>

                {/* Backup Divider */}
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                    {t("adm_login_backup_or", "Or Backup OTP (WhatsApp / Email)")}
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                <form onSubmit={handleSendCode} className="space-y-4">
                  {/* Backup Method Switcher */}
                  <div className="flex p-1.5 bg-slate-100 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800">
                    {(["mobile", "email"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => { setMethod(m); setIdentifier(""); setError(""); }}
                        className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-normal leading-snug ${
                          method === m
                            ? "bg-white dark:bg-blue-600 text-blue-600 dark:text-white shadow-sm font-bold"
                            : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {m === "mobile" ? <Smartphone className="w-4 h-4 shrink-0" /> : <Mail className="w-4 h-4 shrink-0" />}
                        <span>{m === "mobile" ? t("adm_login_m_whatsapp", "WhatsApp OTP") : t("adm_login_m_email", "Email OTP")}</span>
                      </button>
                    ))}
                  </div>

                  {/* Input Field */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider ml-1">
                      {method === "mobile" ? t("adm_login_lbl_mob", "WhatsApp Mobile Number") : t("adm_login_lbl_email", "Email Address")}
                    </label>
                    <div className="relative">
                      {method === "mobile"
                        ? <Smartphone className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                        : <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                      }
                      <input
                        type={method === "mobile" ? "tel" : "email"}
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900/90 border-2 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:ring-4 focus:ring-blue-500/10 text-slate-900 dark:text-white rounded-2xl pl-11 pr-5 py-3.5 outline-none transition-all text-sm font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-sm"
                        placeholder={method === "mobile" ? "9876543210" : "admin@example.com"}
                      />
                    </div>
                  </div>

                  {/* Send Backup Button */}
                  <button
                    type="submit"
                    disabled={loading || !identifier}
                    className="group relative w-full min-h-[3.25rem] h-auto py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black uppercase text-xs tracking-widest rounded-2xl transition-all shadow-lg shadow-blue-600/20 hover:shadow-xl hover:shadow-blue-600/25 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-normal leading-snug text-center"
                  >
                    {loading ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>{method === "mobile" ? t("adm_login_send_wa", "Send WhatsApp OTP") : t("adm_login_send_email", "Send Email OTP")}</span>
                        <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* STEP 2 — OTP */}
            {step === 2 && (
              <form onSubmit={handleVerifyCode} className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
                <OtpInput otp={otp} onChange={handleOtpChange} onKeyDown={handleKeyDown} error={otpError} />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-bold tabular-nums ${timeLeft < 30 ? "text-red-500" : "text-slate-500 dark:text-slate-400"}`}>
                    {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")} {t("adm_login_remaining", "remaining")}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setStep(1); setOtp(["", "", "", ""]); setError(""); }}
                    disabled={timeLeft > 0 || loading}
                    className="text-xs font-black text-blue-600 dark:text-blue-400 uppercase tracking-wider disabled:opacity-40 hover:underline cursor-pointer"
                  >
                    {t("adm_login_resend", "Resend Code")}
                  </button>
                </div>

                <button
                  id="verify-btn"
                  type="submit"
                  disabled={loading || otp.join("").length < 4 || success}
                  className="group relative w-full min-h-[3.5rem] h-auto py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black uppercase text-xs tracking-widest rounded-2xl transition-all shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-600/30 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-normal leading-snug text-center"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : success ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>{t("adm_login_granted", "Access Granted")}</span>
                    </>
                  ) : (
                    <>
                      <span>{t("adm_login_verify_btn", "Verify Securely")}</span>
                      <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => { setStep(1); setError(""); }}
                    className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors leading-snug"
                  >
                    {t("adm_login_change_method", "← Change login method / number")}
                  </button>
                </div>
              </form>
            )}

            {/* Footer Badges */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider leading-snug">{t("adm_login_e2e", "End-to-end encrypted")}</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 animate-pulse shrink-0" />
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider leading-snug">Firebase Auth</span>
              </div>
            </div>
          </div>

          {/* Bottom Copyright */}
          <div className="text-center pt-4 relative z-10">
            <p className="text-[11px] text-slate-400 dark:text-slate-600 leading-snug">
              © {new Date().getFullYear()} {t("adm_login_rights", "TEAM CCTV Command Centre. All rights reserved.")}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
