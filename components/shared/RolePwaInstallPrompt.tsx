"use client";

import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  Download,
  Smartphone,
  Monitor,
  CheckCircle2,
  X,
  Share,
  PlusSquare,
  Sparkles,
} from "lucide-react";
import type { UserDeviceSession } from "@/types";
import { useTranslation } from "@/hooks/useTranslation";
import { isStandaloneDisplayMode } from "@/lib/auth-lock-policy";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallPromptRole =
  | "admin"
  | "salesperson"
  | "partner"
  | "installer"
  | "customer";

const ROLE_META: Record<
  InstallPromptRole,
  { appName: string; desc: string; badge: string }
> = {
  admin: {
    appName: "CCTVQuotation Admin App",
    desc: "Open your Admin Panel directly in 1 tap with 14-day rolling sessions, live lead alerts & dispatch control.",
    badge: "Admin Console",
  },
  salesperson: {
    appName: "CCTVQuotation Sales App",
    desc: "Access assigned leads, instant quote builder & follow-up alerts directly from your home screen.",
    badge: "Sales Portal",
  },
  partner: {
    appName: "CCTVQuotation Partner App",
    desc: "Track referrals, daily commissions & lead updates in 1 tap.",
    badge: "Partner Portal",
  },
  installer: {
    appName: "CCTVQuotation Field Ops App",
    desc: "View today's installation jobs, BOM checklists & OTP handovers cleanly offline-ready.",
    badge: "Technician App",
  },
  customer: {
    appName: "CCTVQuotation App",
    desc: "Track your CCTV installation, download GST invoices & access 3-year warranty certificates anytime.",
    badge: "Customer Portal",
  },
};

interface RolePwaInstallPromptProps {
  role: InstallPromptRole;
  hideFloatingPill?: boolean;
  disableAutoPrompt?: boolean;
}

export function RolePwaInstallPrompt({
  role,
  hideFloatingPill = false,
  disableAutoPrompt = false,
}: RolePwaInstallPromptProps) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true); // default true until client checks
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [neverAsk, setNeverAsk] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installedDevices, setInstalledDevices] = useState<UserDeviceSession[]>([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);

  const meta = ROLE_META[role] || ROLE_META.customer;
  const neverAskKey = `pwa_never_ask_${role}`;
  const laterSessionKey = `pwa_prompt_later_${role}`;

  const fetchInstalledApps = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/devices", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const sessions: UserDeviceSession[] = data.sessions || [];
        const pwaSessions = sessions.filter(
          (s) => s.client_type === "pwa" && s.status === "active"
        );
        setInstalledDevices(pwaSessions);
      }
    } catch {
      // Non-blocking
    } finally {
      setDevicesLoaded(true);
    }
  }, []);

  useEffect(() => {
    setMounted(true);

    const standaloneMode = isStandaloneDisplayMode();
    setIsStandalone(standaloneMode);
    if (standaloneMode) {
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const isIPad =
      /ipad/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIOS(/iphone|ipad|ipod/.test(ua) || isIPad);

    const isNeverAsk = localStorage.getItem(neverAskKey) === "true";
    const isLater = sessionStorage.getItem(laterSessionKey) === "1";
    setNeverAsk(isNeverAsk);

    fetchInstalledApps();

    const win = window as unknown as { __deferredPwaPrompt?: BeforeInstallPromptEvent | null };
    if (win.__deferredPwaPrompt) {
      setDeferredPrompt(win.__deferredPwaPrompt);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      win.__deferredPwaPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handlePromptReady = () => {
      if (win.__deferredPwaPrompt) {
        setDeferredPrompt(win.__deferredPwaPrompt);
      }
    };

    const handleAppInstalled = () => {
      win.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsModalOpen(false);
    };

    const handleOpenManual = () => {
      setShowManualGuide(false);
      fetchInstalledApps();
      setIsModalOpen(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("pwa:prompt-ready", handlePromptReady);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("pwa:app-installed", handleAppInstalled);
    window.addEventListener("pwa:open-install-prompt", handleOpenManual);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (!disableAutoPrompt && !isNeverAsk && !isLater) {
      timer = setTimeout(() => {
        setIsModalOpen(true);
      }, 2000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("pwa:prompt-ready", handlePromptReady);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("pwa:app-installed", handleAppInstalled);
      window.removeEventListener("pwa:open-install-prompt", handleOpenManual);
      if (timer) clearTimeout(timer);
    };
  }, [disableAutoPrompt, fetchInstalledApps, laterSessionKey, neverAskKey]);

  const handleInstallNow = async () => {
    if (isIOS) {
      setShowManualGuide(true);
      return;
    }

    const promptEvent =
      deferredPrompt ||
      (window as unknown as { __deferredPwaPrompt?: BeforeInstallPromptEvent | null })
        .__deferredPwaPrompt;

    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          setIsModalOpen(false);
          localStorage.setItem(neverAskKey, "true");
          setNeverAsk(true);
        }
      } catch {
        setShowManualGuide(true);
      } finally {
        (window as unknown as { __deferredPwaPrompt?: BeforeInstallPromptEvent | null }).__deferredPwaPrompt = null;
        setDeferredPrompt(null);
      }
    } else {
      setShowManualGuide(true);
    }
  };

  const handleLater = () => {
    sessionStorage.setItem(laterSessionKey, "1");
    setIsModalOpen(false);
  };

  const handleDontAskAgain = () => {
    localStorage.setItem(neverAskKey, "true");
    setNeverAsk(true);
    setIsModalOpen(false);
  };

  if (!mounted || isStandalone) {
    return null;
  }

  const formatDeviceLastSeen = (iso?: string) => {
    if (!iso) return "";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    });
  };

  const pwaCount = installedDevices.length;
  const hasNativePrompt = Boolean(
    deferredPrompt ||
      (typeof window !== "undefined" &&
        (window as unknown as { __deferredPwaPrompt?: BeforeInstallPromptEvent | null })
          .__deferredPwaPrompt)
  );
  const currentDeviceType =
    typeof navigator !== "undefined" && /android|iphone|ipad|ipod/i.test(navigator.userAgent)
      ? "mobile"
      : "desktop";
  const hasMatchingActiveSession = installedDevices.some(
    (d) => d.device_type === currentDeviceType
  );
  const showUnavailableGuide = !hasNativePrompt && (showManualGuide || isIOS || devicesLoaded);

  return (
    <>
      {/* Compact persistent "Install App" option when auto-prompt is dismissed or muted */}
      {!hideFloatingPill && !isModalOpen && (
        <button
          type="button"
          onClick={() => {
            setShowManualGuide(false);
            setIsModalOpen(true);
          }}
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-card/95 hover:bg-secondary text-foreground border border-border shadow-lg backdrop-blur-md text-xs font-bold transition-all hover:scale-[1.02] cursor-pointer"
          title={t("pwa_install_opt_title", "Install as an App on this device")}
        >
          <Download className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>{t("pwa_install_opt", "Install App")}</span>
          {devicesLoaded && pwaCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
              {pwaCount}
            </span>
          )}
        </button>
      )}

      {/* Post-Login Role App Install Prompt */}
      {isModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={meta.appName}
            onClick={(e) => {
              if (e.target === e.currentTarget) handleLater();
            }}
            className="fixed inset-0 z-[9998] overflow-y-auto bg-black/65 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200"
          >
            <div className="min-h-full flex items-center justify-center py-4 sm:py-6">
              <div className="relative w-full max-w-md bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
                <button
                  type="button"
                  onClick={handleLater}
                  aria-label="Close"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-secondary/70 hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Header */}
                <div className="flex items-start gap-3.5 pr-6">
                  <div className="w-14 h-14 rounded-2xl bg-white p-2 border border-border shadow-sm shrink-0 flex items-center justify-center">
                    <Image
                      src="/icon-192x192.png"
                      alt="App Icon"
                      width={44}
                      height={44}
                      className="rounded-xl object-contain"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold uppercase tracking-wider">
                      <Sparkles className="w-3 h-3" />
                      <span>{meta.badge}</span>
                    </span>
                    <h3 className="text-lg font-bold tracking-tight text-foreground leading-snug">
                      {t("pwa_prompt_title", `Install ${meta.appName}`)}
                    </h3>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {meta.desc}
                </p>

                {/* Live Installed Devices Counter */}
                <div className="p-3.5 rounded-2xl bg-secondary/40 border border-border space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <Smartphone className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        {devicesLoaded
                          ? pwaCount > 0
                            ? t(
                                "pwa_installed_count",
                                "Active app session on {count} device(s)",
                                { count: String(pwaCount) }
                              )
                            : t(
                                "pwa_installed_zero",
                                "No active app session in last 14 days"
                              )
                          : t("pwa_checking_devices", "Checking your devices...")}
                      </span>
                    </div>
                    {devicesLoaded && pwaCount > 0 && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                  </div>

                  {devicesLoaded && pwaCount > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {installedDevices.slice(0, 4).map((dev) => {
                        const lastSeen = formatDeviceLastSeen(dev.last_active_at);
                        return (
                          <span
                            key={dev.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-border text-[10.5px] font-medium text-muted-foreground"
                          >
                            {dev.device_type === "desktop" ? (
                              <Monitor className="w-3 h-3 text-emerald-500 shrink-0" />
                            ) : (
                              <Smartphone className="w-3 h-3 text-sky-500 shrink-0" />
                            )}
                            <span className="truncate max-w-[230px]">
                              {dev.device_name.replace(" (Installed App)", "")}
                              {dev.browser ? ` · ${dev.browser}` : ""}
                              {lastSeen ? ` · ${lastSeen}` : ""}
                            </span>
                          </span>
                        );
                      })}
                      {pwaCount > 4 && (
                        <span className="text-[10.5px] font-semibold text-muted-foreground px-1">
                          +{pwaCount - 4} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Manual Browser / iOS Instructions Fallback (shown automatically when 1-click prompt isn't offered) */}
                {showUnavailableGuide && (
                  <div className="p-3.5 rounded-2xl bg-primary/5 border border-primary/20 text-xs space-y-2 text-foreground">
                    <div className="font-bold">
                      {isIOS
                        ? "How to install on iPhone / iPad (Safari):"
                        : hasMatchingActiveSession
                        ? "Already installed on this device?"
                        : "Install from your browser menu"}
                    </div>
                    {isIOS ? (
                      <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                        <li>
                          Tap the <Share className="w-3.5 h-3.5 inline text-primary" />{" "}
                          <strong>Share</strong> button in Safari.
                        </li>
                        <li>
                          Tap <PlusSquare className="w-3.5 h-3.5 inline text-primary" />{" "}
                          <strong>Add to Home Screen</strong>.
                        </li>
                      </ol>
                    ) : (
                      <div className="space-y-1.5 text-muted-foreground">
                        <p>
                          This browser is not offering a 1-click install pop-up right now
                          {hasMatchingActiveSession ? (
                            <>
                              {" "}because <strong>{meta.appName}</strong> is likely already installed here.
                              Open it from your <strong>Start Menu / Desktop</strong> (or check{" "}
                              <span className="font-mono text-[11px] text-foreground">edge://apps</span> /{" "}
                              <span className="font-mono text-[11px] text-foreground">chrome://apps</span>).
                            </>
                          ) : (
                            "."
                          )}
                        </p>
                        <ol className="list-decimal list-inside space-y-1">
                          <li>
                            To install manually, open the browser menu (<strong>⋮</strong> or{" "}
                            <strong>⋯</strong>) at the top-right.
                          </li>
                          <li>
                            Choose <strong>Apps → Install this site as an app</strong> or{" "}
                            <strong>Add to Home screen</strong>.
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                )}

                {/* Primary & Secondary Actions */}
                <div className="space-y-2.5 pt-1">
                  {hasNativePrompt ? (
                    <button
                      type="button"
                      onClick={handleInstallNow}
                      className="w-full h-11 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t("pwa_btn_install_now", "Install App on This Device")}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLater}
                      className="w-full h-11 rounded-2xl bg-foreground hover:bg-foreground/90 text-background font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t("pwa_btn_got_it", "Got it, Close")}</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleLater}
                      className="h-9 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {t("pwa_btn_later", "Ask Next Time")}
                    </button>
                    {!neverAsk ? (
                      <button
                        type="button"
                        onClick={handleDontAskAgain}
                        className="h-9 rounded-xl bg-transparent hover:bg-secondary border border-border text-muted-foreground hover:text-foreground text-xs font-medium transition-colors cursor-pointer"
                      >
                        {t("pwa_btn_never", "Don't ask again")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="h-9 rounded-xl bg-transparent hover:bg-secondary border border-border text-muted-foreground hover:text-foreground text-xs font-medium transition-colors cursor-pointer"
                      >
                        {t("pwa_btn_close", "Close")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
