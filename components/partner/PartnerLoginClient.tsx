"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Mail, Smartphone, ArrowRight, ArrowLeft, ShieldAlert, BadgeDollarSign, Target, Activity, Sparkles } from "lucide-react";
import { auth } from "@/lib/firebase-client";
import { signInWithCustomToken, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { extractErrorMessage } from "@/lib/utils";
import { useTranslation } from "@/hooks/useTranslation";

export function PartnerLoginClient() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/partner/dashboard";

  const [method, setMethod] = useState<"email" | "mobile">("mobile");
  const [identifier, setIdentifier] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(120);
  const [partnerName, setPartnerName] = useState("");

  useEffect(() => {
    if (step === 2 && timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [step, timeLeft]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (method === "email") {
        const res = await fetch("/api/partner/auth/otp/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: identifier }),
        });
        const data = await res.json();
        
        if (!res.ok) throw new Error(extractErrorMessage(data, t("inst_log_send_err", "Failed to send code.")));
        setPartnerName(data.partnerName || "");
      } else {
        // Backup WhatsApp OTP flow (scoped to authorized partners)
        const res = await fetch("/api/auth/otp/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: identifier, portal: "partner" }),
        });
        const data = await res.json();
        
        if (!res.ok) throw new Error(extractErrorMessage(data, t("inst_log_init_mob_err", "Failed to send WhatsApp OTP.")));
        setPartnerName(data.userName || "");
      }

      setOtp(["", "", "", ""]);
      setStep(2);
      setTimeLeft(120);
    } catch (err: any) {
      console.error(err);
      setError(extractErrorMessage(err, t("inst_log_unexpected_err", "An unexpected error occurred.")));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();

      const verifyRes = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, portal: "partner" }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        await signOut(auth).catch(() => {});
        throw new Error(extractErrorMessage(verifyData, "Google account is not registered as an active partner."));
      }

      if (verifyData.customToken) {
        await signInWithCustomToken(auth, verifyData.customToken);
      }

      const finalIdToken = await auth.currentUser?.getIdToken(true);
      const sessionRes = await fetch("/api/partner/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: finalIdToken }),
      });

      if (!sessionRes.ok) {
        await signOut(auth).catch(() => {});
        throw new Error(t("inst_log_sess_create_err", "Failed to create secure session."));
      }

      router.push(redirectTo);
      router.refresh();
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
          const res = await fetch("/api/partner/auth/otp/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier, otp: code, type: "email" }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(extractErrorMessage(data, t("inst_log_invalid_code", "Invalid verification code.")));
          customToken = data.customToken;
          if (customToken !== "mock-custom-token") await signInWithCustomToken(auth, customToken);
        } else {
          const res = await fetch("/api/auth/otp/whatsapp/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone: identifier, otp: code }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(extractErrorMessage(data, t("inst_log_invalid_code", "Invalid verification code.")));
          customToken = data.customToken;
          if (customToken !== "mock-custom-token") await signInWithCustomToken(auth, customToken);
        }
  
        // Create Server Session
        const finalIdToken = customToken === "mock-custom-token" ? "mock-jwt-token" : await auth.currentUser?.getIdToken(true);
        const sessionRes = await fetch("/api/partner/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: finalIdToken }),
        });

      if (!sessionRes.ok) throw new Error(t("inst_log_sess_create_err", "Failed to create secure session."));

      router.push(redirectTo);
      router.refresh();
      
    } catch (err: any) {
      console.error(err);
      setError(extractErrorMessage(err, t("inst_log_verify_fail", "Verification failed. Please try again.")));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto focus next
    if (value && index < newOtp.length - 1) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
    
    // Auto submit
    if (value && index === newOtp.length - 1 && newOtp.every(v => v !== "")) {
      // Small timeout to allow state to update before submitting
      setTimeout(() => {
        document.getElementById("verify-btn")?.click();
      }, 50);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    }
  };

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 overflow-hidden transition-colors duration-500">
      
      {/* ── LEFT BRANDING PANEL ─────────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[52%] relative flex-col justify-between p-6 md:p-14 overflow-hidden bg-white dark:bg-zinc-950 border-r border-zinc-100 dark:border-zinc-900/50 shadow-2xl z-20">
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
          <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-amber-600/5 dark:bg-amber-600/10 rounded-full blur-[130px] animate-pulse" />
          <div className="absolute bottom-[-30%] right-[-20%] w-[500px] h-[500px] bg-orange-600/5 dark:bg-orange-600/10 rounded-full blur-[120px] animate-pulse [animation-delay:2s]" />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 flex items-center justify-center shadow-2xl shadow-amber-500/30">
              <BadgeDollarSign className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-[0.3em]">TEAM CCTV</p>
              <p className="text-sm font-black text-zinc-900 dark:text-white leading-none">{t("prt_log_network", "Partner Network")}</p>
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <h1 className="text-6xl font-black text-zinc-900 dark:text-white tracking-tighter leading-[1.2] md:leading-[1.1] mb-8">
            {t("prt_log_hero1", "Referral")}<br/>
            <span className="text-amber-500 dark:text-amber-400 border-b-8 border-amber-500/10">{t("prt_log_hero2", "Growth")}</span><br/>
            {t("prt_log_hero3", "Portal.")}
          </h1>
          <p className="text-zinc-400 dark:text-zinc-500 font-medium text-lg leading-relaxed max-w-xs">
            {t("prt_log_hero_desc", "Track your pipeline, monitor closed deals, and manage your commissions in real-time.")}
          </p>
        </div>

        <div className="relative z-10 space-y-4">
          {[
            { id: "f1", icon: Target, label: t("prt_log_f1_t", "Lead Tracking"), sub: t("prt_log_f1_d", "Monitor the status of your referrals") },
            { id: "f2", icon: BadgeDollarSign, label: t("prt_log_f2_t", "Live Commissions"), sub: t("prt_log_f2_d", "Instant updates on your earnings") },
            { id: "f3", icon: Activity, label: t("prt_log_f3_t", "Transparent Pipeline"), sub: t("prt_log_f3_d", "Full visibility into won & lost deals") },
          ].map(({ id, icon: Icon, label, sub }) => (
            <div key={id} className="flex items-center gap-4 group">
              <div className="w-9 h-9 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 flex items-center justify-center group-hover:border-amber-500/30 transition-colors shrink-0 shadow-inner">
                <Icon className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              </div>
              <div>
                <p className="text-[11px] font-black text-zinc-500 dark:text-zinc-300 uppercase tracking-widest leading-tight">{label}</p>
                <p className="text-[10px] font-medium text-zinc-300 dark:text-zinc-600 mt-0.5">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── RIGHT FORM PANEL ────────────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative">
        <div className="w-full max-w-sm relative z-10">
          
          <div className="mb-10">
            <Link href="/" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-amber-500 transition-colors mb-8">
              <ArrowLeft className="w-3 h-3 shrink-0" /> {t("inst_log_back_web", "Back to Website")}
            </Link>
            <h2 className="text-4xl font-black text-zinc-900 dark:text-white tracking-tighter leading-tight mb-2">
              {step === 1 ? t("prt_log_title", "Partner Access") : t("inst_log_verify_title", "Verify Identity")}
            </h2>
            <p className="text-zinc-400 dark:text-zinc-500 font-medium text-sm">
              {step === 1 
                ? t("inst_log_step1_desc", "Enter your registered details to receive an access code.") 
                : t("inst_log_step2_desc", "Enter the code sent to {target}", { target: identifier })}
            </p>
          </div>

          {error && (
            <div className="bg-red-500/5 border border-red-500/20 text-red-500 dark:text-red-400 p-5 rounded-2xl flex flex-col gap-3 mb-8 animate-in fade-in slide-in-from-top-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="text-sm font-bold">{error}</span>
              </div>
              <Link
                href="/refer-and-earn"
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-amber-500/20"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{t("prt_log_register_cta", "Register for Refer & Earn (Get ₹500/Deal) →")}</span>
              </Link>
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-6">
              {/* Primary Sign-In: Continue with Google */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="group w-full min-h-[3.75rem] py-3.5 px-5 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white border-2 border-amber-500/40 hover:border-amber-500 font-black text-sm tracking-wide rounded-2xl transition-all shadow-lg shadow-amber-500/10 hover:shadow-xl active:scale-[0.99] flex items-center justify-center gap-3 cursor-pointer disabled:opacity-40"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.95l-3.88-3.05c-1.1.74-2.5 1.18-4.23 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.23 7.24 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.02 14.04A7.18 7.18 0 0 1 4.64 12c0-.71.13-1.4.38-2.04V6.82H1.01A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.01 5.18l4.01-3.14Z" />
                    <path fill="#EA4335" d="M12 4.82c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.77 1.01 6.82l4.01 3.14C6 7.01 8.75 4.82 12 4.82Z" />
                  </svg>
                  <span>{t("prt_log_google_btn", "Continue with Google")}</span>
                </button>
                <p className="text-center text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                  Primary 1-click sign-in for Authorized B2B Partners
                </p>
              </div>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                <span className="shrink mx-3 text-[10px] font-black uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                  {t("inst_log_backup_or", "Or Backup OTP (WhatsApp / Email)")}
                </span>
                <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
              </div>

              <form onSubmit={handleSendCode} className="space-y-5">
                <div className="flex p-1 bg-zinc-100 dark:bg-zinc-900 rounded-[20px]">
                  <button
                    type="button"
                    onClick={() => { setMethod("mobile"); setIdentifier(""); setError(""); }}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 px-2 h-auto whitespace-normal rounded-[16px] text-[10px] font-black uppercase tracking-widest transition-all ${method === "mobile" ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm" : "text-zinc-400"}`}
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" /> {t("inst_log_wa_tab", "WhatsApp OTP")}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMethod("email"); setIdentifier(""); setError(""); }}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 px-2 h-auto whitespace-normal rounded-[16px] text-[10px] font-black uppercase tracking-widest transition-all ${method === "email" ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm" : "text-zinc-400"}`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" /> {t("inst_log_email_tab", "Email OTP")}
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-[0.2em] ml-1">
                    {method === "mobile" ? t("inst_log_mob_lbl", "WhatsApp Mobile Number") : t("inst_log_email_lbl", "Email Address")}
                  </label>
                  <div className="relative">
                    {method === "mobile" ? (
                      <Smartphone className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-300 dark:text-zinc-600" />
                    ) : (
                      <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-300 dark:text-zinc-600" />
                    )}
                    <input 
                      type={method === "mobile" ? "tel" : "email"}
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-amber-500/50 text-zinc-900 dark:text-white rounded-2xl pl-11 pr-5 py-4 focus:outline-none focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 transition-all text-sm font-medium placeholder:text-zinc-300 dark:placeholder:text-zinc-700 shadow-sm"
                      placeholder={method === "mobile" ? "9876543210" : "partner@example.com"}
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  disabled={loading || !identifier}
                  className="group relative w-full min-h-14 h-auto py-3.5 px-4 whitespace-normal bg-amber-500 hover:bg-amber-400 text-white font-black uppercase text-[11px] tracking-[0.25em] rounded-2xl transition-all disabled:opacity-40 shadow-xl shadow-amber-500/20 active:scale-[0.98]"
                >
                  <span className="relative z-10 flex items-center justify-center gap-3">
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>{method === "mobile" ? t("inst_log_send_wa", "Send WhatsApp OTP") : t("inst_log_send_email", "Send Email OTP")} <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform shrink-0" /></>
                    )}
                  </span>
                </button>

                <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 text-center space-y-2">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                    {t("prt_log_new_partner", "Not a registered partner yet?")}
                  </p>
                  <Link
                    href="/refer-and-earn"
                    className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-4 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/25 text-xs font-black uppercase tracking-wider transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{t("prt_log_register_cta", "Register for Refer & Earn (Get ₹500/Deal) →")}</span>
                  </Link>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-6 animate-in fade-in slide-in-from-right-8">
              {partnerName && (
                <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 rounded-2xl mb-6">
                  <div className="w-8 h-8 bg-emerald-500 text-white rounded-xl flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-emerald-600 dark:text-emerald-500 uppercase tracking-widest leading-none">{t("inst_log_welcome_back", "Welcome back")}</p>
                    <p className="text-sm font-bold text-zinc-900 dark:text-white mt-1">{partnerName}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-between gap-2">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    id={`otp-${i}`}
                    type="text"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    className="flex-1 min-w-0 max-w-12 h-14 text-center text-xl font-black bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 text-zinc-900 dark:text-white rounded-xl transition-all outline-none"
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
                <span className="text-xs font-bold text-zinc-400 dark:text-zinc-500">
                  {t("inst_log_remaining", "{time} remaining", {
                    time: `${Math.floor(timeLeft / 60)}:${(timeLeft % 60).toString().padStart(2, '0')}`,
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => { setStep(1); setOtp(["","","",""]); }}
                  disabled={timeLeft > 0 || loading}
                  className="text-[10px] font-black text-amber-600 dark:text-amber-500 uppercase tracking-widest disabled:opacity-50 hover:underline whitespace-normal h-auto"
                >
                  {t("inst_log_resend_code", "Resend Code")}
                </button>
              </div>

              <button 
                id="verify-btn"
                type="submit"
                disabled={loading || otp.join("").length < 4}
                className="group relative w-full min-h-16 h-auto py-3 px-4 whitespace-normal bg-amber-500 hover:bg-amber-400 text-white font-black uppercase text-[11px] tracking-[0.3em] rounded-3xl transition-all disabled:opacity-40 mt-6 shadow-xl shadow-amber-500/20 active:scale-[0.98]"
              >
                <span className="relative z-10 flex items-center justify-center gap-3">
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : t("inst_log_verify_btn", "Verify Securely")}
                </span>
              </button>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}
