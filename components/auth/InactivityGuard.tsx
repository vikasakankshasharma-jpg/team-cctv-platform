"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { auth } from "@/lib/firebase-client";
import {
  Lock,
  Unlock,
  ShieldCheck,
  LogOut,
  Loader2,
  Sparkles,
  AlertCircle,
  Fingerprint,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { useRouter, usePathname } from "next/navigation";
import { useTranslation } from "@/hooks/useTranslation";
import { getLockPolicyForRole, formatIdleDuration } from "@/lib/auth-lock-policy";
import { verifyPlatformBiometric } from "@/lib/webauthn-client";

interface InactivityGuardProps {
  userEmail?: string;
  userRole?: string;
  inactivityLimitMinutes?: number;
  loginPath?: string;
}

export function InactivityGuard({
  userEmail = "Staff User",
  userRole = "admin",
  inactivityLimitMinutes,
  loginPath = "/admin/login",
}: InactivityGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t, locale } = useTranslation();

  const [mounted, setMounted] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isManualLock, setIsManualLock] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [idleDurationMinutes, setIdleDurationMinutes] = useState(0);

  // Security verification state
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [hasBiometric, setHasBiometric] = useState(false);
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [forceRelogin, setForceRelogin] = useState(false);

  const lastActiveRef = useRef<number>(Date.now());
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lastThrottleRef = useRef<number>(0);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const policy = getLockPolicyForRole(userRole, isStandalone);
  const effectiveIdleMinutes =
    typeof inactivityLimitMinutes === "number" && inactivityLimitMinutes > 0
      ? inactivityLimitMinutes
      : policy.idleMinutes;

  // ── 1. Detect PWA Standalone Mode & Load Lock PIN/Biometric Status ──
  const refreshSecurityStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/lock-pin", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setHasPin(Boolean(data.hasPin));
        setHasBiometric(Boolean(data.hasBiometric));
        setCredentialId(data.credentialId || null);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const checkStandalone = () => {
      const isApp =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsStandalone(Boolean(isApp));
    };
    checkStandalone();
    refreshSecurityStatus();

    const media = window.matchMedia("(display-mode: standalone)");
    media.addEventListener("change", checkStandalone);
    return () => media.removeEventListener("change", checkStandalone);
  }, [refreshSecurityStatus]);

  // ── 2. Multi-Tab Lock Sync & Manual Lock Shortcut (Ctrl+Shift+L / Header Button) ──
  const triggerLock = useCallback((manual: boolean, idleMins = 0, broadcast = true) => {
    setIsLocked(true);
    setIsManualLock(manual);
    setIdleDurationMinutes(idleMins);
    setPinInput("");
    setConfirmPinInput("");
    setUnlockError(null);
    if (broadcast && broadcastRef.current) {
      broadcastRef.current.postMessage({ type: "LOCK", manual, idleMins });
    }
  }, []);

  useEffect(() => {
    if (!policy.enabled) return;

    let channel: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      channel = new BroadcastChannel("team_cctv_lock_sync");
      broadcastRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "LOCK") {
          triggerLock(Boolean(event.data.manual), Number(event.data.idleMins || 0), false);
        } else if (event.data?.type === "UNLOCK") {
          lastActiveRef.current = Date.now();
          setIsLocked(false);
          setPinInput("");
          setUnlockError(null);
        } else if (event.data?.type === "SECURITY_UPDATED") {
          refreshSecurityStatus();
        }
      };
    }

    const onManualLockEvent = () => {
      refreshSecurityStatus();
      triggerLock(true, 0, true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        onManualLockEvent();
      }
    };

    window.addEventListener("admin:lock-screen", onManualLockEvent);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("admin:lock-screen", onManualLockEvent);
      window.removeEventListener("keydown", onKeyDown);
      if (channel) {
        channel.close();
        broadcastRef.current = null;
      }
    };
  }, [policy.enabled, refreshSecurityStatus, triggerLock]);

  // ── 3. User Activity Tracker (Throttled) ──
  const handleUserActivity = useCallback(() => {
    if (isLocked || !policy.enabled) return;
    const now = Date.now();
    if (now - lastThrottleRef.current > 3000) {
      lastThrottleRef.current = now;
      lastActiveRef.current = now;
    }
  }, [isLocked, policy.enabled]);

  useEffect(() => {
    if (!policy.enabled) return;
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
    };
  }, [handleUserActivity, policy.enabled]);

  // ── 4. Background Heartbeat & Role-Aware Inactivity Watcher ──
  useEffect(() => {
    if (!policy.enabled) return;

    const interval = setInterval(async () => {
      const now = Date.now();
      const idleTimeMs = now - lastActiveRef.current;
      const idleMins = Math.floor(idleTimeMs / 60000);

      // Wallboard exemption only for eligible roles on dispatch/dashboard when explicitly opted in
      const isWallboardRoute =
        pathname === "/admin/dispatch" || pathname === "/admin/dashboard";
      const wallboardAwake =
        policy.allowWallboardExemption &&
        isWallboardRoute &&
        typeof window !== "undefined" &&
        window.localStorage.getItem("team_wallboard_awake") === "true";

      const timeoutLimitMs = effectiveIdleMinutes * 60 * 1000;

      // A) Trigger Screen Lock if idle threshold exceeded
      if (!isLocked && !wallboardAwake && timeoutLimitMs > 0 && idleTimeMs >= timeoutLimitMs) {
        refreshSecurityStatus();
        triggerLock(false, idleMins, true);
        return;
      }

      // B) Silent Heartbeat: keep session fresh while user is active
      const timeSinceHeartbeat = now - lastHeartbeatRef.current;
      if (!isLocked && idleTimeMs < 10 * 60 * 1000 && timeSinceHeartbeat >= 10 * 60 * 1000) {
        lastHeartbeatRef.current = now;
        try {
          let token: string | undefined;
          if (auth.currentUser) {
            token = await auth.currentUser.getIdToken();
          }
          await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              isHeartbeat: true,
              idToken: token,
              clientType: isStandalone ? "pwa" : "browser",
            }),
          });
        } catch {
          // Non-blocking background heartbeat
        }
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [
    policy.enabled,
    policy.allowWallboardExemption,
    effectiveIdleMinutes,
    isLocked,
    isStandalone,
    pathname,
    refreshSecurityStatus,
    triggerLock,
  ]);

  // ── 5. Complete Unlock & Sync Tabs ──
  const finalizeUnlock = useCallback(async () => {
    try {
      let idToken: string | undefined;
      if (auth.currentUser) {
        idToken = await auth.currentUser.getIdToken(true);
      }
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isHeartbeat: true,
          idToken,
          clientType: isStandalone ? "pwa" : "browser",
        }),
      });
    } catch {
      // Session already validated by /api/auth/lock-pin
    }

    lastActiveRef.current = Date.now();
    lastHeartbeatRef.current = Date.now();
    setIsLocked(false);
    setIsManualLock(false);
    setPinInput("");
    setConfirmPinInput("");
    setUnlockError(null);
    if (broadcastRef.current) {
      broadcastRef.current.postMessage({ type: "UNLOCK" });
    }
    toast.success(t("lock_resumed_toast", "Session unlocked cleanly. Your work is intact."));
  }, [isStandalone, t]);

  // ── 6. Verify 4-Digit Staff PIN (or Set Initial PIN on First Use) ──
  const handlePinSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (forceRelogin || isUnlocking) return;

    setUnlockError(null);

    if (hasPin === false) {
      // First-time setup: require 4-digit PIN + confirmation
      if (!/^\d{4}$/.test(pinInput)) {
        setUnlockError(t("lock_err_pin_format", "Enter a 4-digit numeric PIN."));
        return;
      }
      if (pinInput !== confirmPinInput) {
        setUnlockError(t("lock_err_pin_mismatch", "Both 4-digit PIN entries must match."));
        return;
      }

      setIsUnlocking(true);
      try {
        const res = await fetch("/api/auth/lock-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set", pin: pinInput }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save PIN");
        }
        setHasPin(true);
        await finalizeUnlock();
      } catch (err: any) {
        setUnlockError(err?.message || t("lock_err_generic", "Could not save PIN."));
      } finally {
        setIsUnlocking(false);
      }
      return;
    }

    // Standard PIN verification
    if (!/^\d{4}$/.test(pinInput)) {
      setUnlockError(t("lock_err_pin_format", "Enter your 4-digit security PIN."));
      return;
    }

    setIsUnlocking(true);
    try {
      const res = await fetch("/api/auth/lock-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.forceRelogin) {
          setForceRelogin(true);
        }
        setPinInput("");
        throw new Error(data.error || t("lock_err_wrong_pin", "Incorrect PIN."));
      }
      await finalizeUnlock();
    } catch (err: any) {
      setUnlockError(err?.message || t("lock_err_wrong_pin", "Incorrect PIN."));
    } finally {
      setIsUnlocking(false);
    }
  };

  // ── 7. Instant Biometric Unlock (Windows Hello / Touch ID) ──
  const handleBiometricUnlock = async () => {
    if (!credentialId || isUnlocking) return;
    setUnlockError(null);
    setIsUnlocking(true);
    try {
      const verifiedCredId = await verifyPlatformBiometric(credentialId);
      const res = await fetch("/api/auth/lock-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_biometric", credentialId: verifiedCredId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Biometric verification failed");
      }
      await finalizeUnlock();
    } catch (err: any) {
      setUnlockError(
        err?.message || t("lock_err_bio", "Biometric check cancelled or unavailable. Use your 4-digit PIN.")
      );
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      if (auth.currentUser) {
        await auth.signOut();
      }
    } catch {
      // Ignore
    } finally {
      router.push(loginPath);
    }
  };

  if (!mounted || !policy.enabled || !isLocked) {
    return null;
  }

  const formattedIdle = formatIdleDuration(idleDurationMinutes || effectiveIdleMinutes, locale);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inactivity Screen Lock"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-background/90 dark:bg-black/90 backdrop-blur-xl animate-in fade-in duration-300 select-none"
    >
      <div className="relative w-full max-w-md bg-card/95 border border-border/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl text-center space-y-5 animate-in zoom-in-95 duration-200">
        {/* Lock Graphic */}
        <div className="relative mx-auto w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-inner">
          <Lock className="w-8 h-8 sm:w-9 sm:h-9 stroke-[1.75]" />
          <span className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500 border-2 border-background"></span>
          </span>
        </div>

        {/* Title & Safeguard Badge */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t("lock_data_safe", "Data-Safe Protection Active")}</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("lock_title", "Session Locked for Security")}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {isManualLock
              ? t(
                  "lock_desc_manual",
                  "You locked this screen manually. Your open forms, edits, and unsaved drafts are safely preserved."
                )
              : t(
                  "lock_desc_idle",
                  "Locked after {duration} of inactivity ({policy}). Your open forms and unsaved inputs remain intact.",
                  { duration: formattedIdle, policy: policy.policyLabel }
                )}
          </p>
        </div>

        {/* User Card */}
        <div className="bg-secondary/40 border border-border/60 rounded-2xl p-3.5 text-left flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium text-muted-foreground uppercase tracking-wider">
              {t("lock_active_account", "Active Session")}
            </div>
            <div className="text-xs sm:text-sm font-semibold text-foreground truncate">
              {userEmail}
            </div>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider border border-primary/20">
            {userRole}
          </span>
        </div>

        {/* Error Alert */}
        {unlockError && (
          <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{unlockError}</span>
          </div>
        )}

        {/* Verification Form */}
        {!forceRelogin && (
          <form onSubmit={handlePinSubmit} className="space-y-3 text-left">
            {hasPin === false ? (
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>{t("lock_setup_title", "Set Your 4-Digit Quick Lock PIN")}</span>
                </div>
                <p className="text-[11px] text-amber-700/90 dark:text-amber-400/90 leading-snug">
                  {t(
                    "lock_setup_desc",
                    "Create a personal 4-digit PIN so only you can unlock this portal after stepping away."
                  )}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder={t("lock_new_pin_ph", "New 4-digit PIN")}
                    className="h-11 px-3 rounded-xl border border-border bg-background text-center font-mono text-base tracking-[0.35em] outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPinInput}
                    onChange={(e) =>
                      setConfirmPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder={t("lock_confirm_pin_ph", "Confirm PIN")}
                    className="h-11 px-3 rounded-xl border border-border bg-background text-center font-mono text-base tracking-[0.35em] outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block text-center">
                  {t("lock_enter_pin", "Enter 4-Digit Security PIN")}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="• • • •"
                  className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-center font-mono text-xl tracking-[0.5em] text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={
                isUnlocking ||
                pinInput.length !== 4 ||
                (hasPin === false && confirmPinInput.length !== 4)
              }
              className="w-full h-12 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {isUnlocking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t("lock_verifying", "Verifying...")}</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>
                    {hasPin === false
                      ? t("lock_btn_save_unlock", "Save PIN & Unlock")
                      : t("lock_btn_unlock", "Unlock Session")}
                  </span>
                </>
              )}
            </button>

            {hasBiometric && credentialId && hasPin !== false && (
              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={isUnlocking}
                className="w-full h-11 rounded-2xl border border-border bg-secondary/50 hover:bg-secondary text-foreground font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <Fingerprint className="w-4 h-4 text-primary" />
                <span>{t("lock_btn_bio", "Unlock with Windows Hello / Biometric")}</span>
              </button>
            )}
          </form>
        )}

        {/* Switch Account / Sign Out */}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full h-10 rounded-xl bg-transparent hover:bg-secondary text-muted-foreground hover:text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t("lock_btn_switch", "Sign Out / Switch Account")}</span>
        </button>

        {/* Footer Note */}
        <div className="pt-1 text-[10.5px] text-muted-foreground flex items-center justify-center gap-1.5">
          <Sparkles className="w-3 h-3 text-primary" />
          <span>{t("lock_footer_note", "Resumes directly without reloading your page")}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
