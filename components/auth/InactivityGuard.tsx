"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { auth } from "@/lib/firebase-client";
import { Lock, Unlock, ShieldCheck, LogOut, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface InactivityGuardProps {
  userEmail?: string;
  userRole?: string;
  inactivityLimitMinutes?: number;
}

export function InactivityGuard({
  userEmail = "Admin User",
  userRole = "admin",
  inactivityLimitMinutes = 30,
}: InactivityGuardProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [idleDurationMinutes, setIdleDurationMinutes] = useState(0);

  const lastActiveRef = useRef<number>(Date.now());
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lastThrottleRef = useRef<number>(0);

  // ── 1. Detect PWA Standalone Mode ──
  useEffect(() => {
    setMounted(true);
    const checkStandalone = () => {
      const isApp =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsStandalone(Boolean(isApp));
    };
    checkStandalone();

    const media = window.matchMedia("(display-mode: standalone)");
    media.addEventListener("change", checkStandalone);
    return () => media.removeEventListener("change", checkStandalone);
  }, []);

  // ── 2. User Activity Tracker (Throttled) ──
  const handleUserActivity = useCallback(() => {
    if (isLocked) return;
    const now = Date.now();
    // Throttle activity updates to once every 3 seconds
    if (now - lastThrottleRef.current > 3000) {
      lastThrottleRef.current = now;
      lastActiveRef.current = now;
    }
  }, [isLocked]);

  useEffect(() => {
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
    };
  }, [handleUserActivity]);

  // ── 3. Background Heartbeat & Inactivity Watcher ──
  useEffect(() => {
    // Check every 30 seconds
    const interval = setInterval(async () => {
      const now = Date.now();
      const idleTimeMs = now - lastActiveRef.current;
      const idleMins = Math.floor(idleTimeMs / 60000);

      // PWA Standalone / Desktop App has 24h threshold; Standard Web Browser has 30m threshold
      const timeoutLimitMs = isStandalone
        ? 24 * 60 * 60 * 1000
        : inactivityLimitMinutes * 60 * 1000;

      // A) Trigger Screen Lock if idle threshold exceeded in standard browser
      if (!isLocked && idleTimeMs >= timeoutLimitMs) {
        setIsLocked(true);
        setIdleDurationMinutes(idleMins);
        return;
      }

      // B) Silent Heartbeat: if active within last 10 mins and 10 mins passed since last heartbeat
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
            body: JSON.stringify({ isHeartbeat: true, idToken: token }),
          });
        } catch {
          // Non-blocking background heartbeat
        }
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [isLocked, isStandalone, inactivityLimitMinutes]);

  // ── 4. Quick Unlock (Data-Safe Re-activation) ──
  const handleQuickUnlock = async () => {
    setIsUnlocking(true);
    setUnlockError(null);

    try {
      let idToken: string | null = null;
      if (auth.currentUser) {
        idToken = await auth.currentUser.getIdToken(true);
      }

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isHeartbeat: true,
          idToken: idToken || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error("Session verification failed");
      }

      // Unlock cleanly: underlying state is 100% preserved
      lastActiveRef.current = Date.now();
      lastHeartbeatRef.current = Date.now();
      setIsLocked(false);
      setIsUnlocking(false);
      toast.success("सत्र सफलतापूर्वक अनलॉक हो गया! (Session Resumed)");
    } catch {
      setIsUnlocking(false);
      setUnlockError(
        "सुरक्षा टोकन सत्यापित नहीं हो सका। कृपया पुनः लॉगिन करें।"
      );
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
      router.push("/admin/login");
    }
  };

  if (!mounted || !isLocked) {
    return null;
  }

  // ── 5. Fullscreen Data-Safe Screen Lock Overlay Portal ──
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inactivity Screen Lock"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-background/90 dark:bg-black/90 backdrop-blur-xl animate-in fade-in duration-300 select-none"
    >
      <div className="relative w-full max-w-md bg-card/95 border border-border/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl text-center space-y-6 animate-in zoom-in-95 duration-200">
        {/* Lock Graphic */}
        <div className="relative mx-auto w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-inner">
          <Lock className="w-9 h-9 stroke-[1.75]" />
          <span className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500 border-2 border-background"></span>
          </span>
        </div>

        {/* Title & Safeguard Badge */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>डेटा सुरक्षित है (Data-Safe Protection)</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            स्क्रीन सुरक्षित रूप से लॉक है
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {idleDurationMinutes > 0 ? `${idleDurationMinutes} मिनट` : "30 मिनट"} से कोई गतिविधि न होने पर स्क्रीन लॉक की गई है। आपका कार्य, अनसेव्ड फॉर्म और इनपुट्स सुरक्षित हैं।
          </p>
        </div>

        {/* User Card */}
        <div className="bg-secondary/40 border border-border/60 rounded-2xl p-3.5 text-left flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              सक्रिय खाता (Active Session)
            </div>
            <div className="text-xs sm:text-sm font-semibold text-foreground truncate">
              {userEmail}
            </div>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider border border-primary/20">
            {userRole}
          </span>
        </div>

        {/* Error Alert if token failed */}
        {unlockError && (
          <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{unlockError}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          <button
            onClick={handleQuickUnlock}
            disabled={isUnlocking}
            className="w-full h-12 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {isUnlocking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>सत्र अनलॉक हो रहा है...</span>
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4" />
                <span>🔓 1-क्लिक अनलॉक करें (Quick Unlock)</span>
              </>
            )}
          </button>

          <button
            onClick={handleLogout}
            className="w-full h-10 rounded-xl bg-transparent hover:bg-secondary text-muted-foreground hover:text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>अन्य खाते से लॉगिन करें / साइन आउट (Switch Account)</span>
          </button>
        </div>

        {/* Footer Note */}
        <div className="pt-2 text-[10.5px] text-muted-foreground flex items-center justify-center gap-1.5">
          <Sparkles className="w-3 h-3 text-primary" />
          <span>बिना पेज रीलोड किए तुरंत काम जारी रखें</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
