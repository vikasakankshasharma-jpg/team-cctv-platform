"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { auth } from "@/lib/firebase-client";
import { getLastCustomerTrackingPath, isStandaloneDisplayMode } from "@/lib/auth-lock-policy";

/**
 * Ensures that when an authenticated staff/admin/partner/installer/customer user
 * opens the installed PWA app on `/` (standalone, minimal-ui, or fullscreen mode),
 * they are routed straight to their role dashboard instead of seeing the
 * customer landing page. Also routes unauthenticated installed-app customers with an
 * active local booking reference to `/track/[id]`.
 */
export function StandaloneRoleRedirector() {
  const [staffTarget, setStaffTarget] = useState<{ role: string; path: string } | null>(null);

  useEffect(() => {
    let active = true;
    const isStandalone = isStandaloneDisplayMode();
    const params = new URLSearchParams(window.location.search);
    const isPreview = params.get("preview") === "1";

    if (isStandalone) {
      try {
        localStorage.setItem("team_pwa_installed", "1");
      } catch {
        // Ignore storage error
      }
    }

    const checkAndRoute = async () => {
      try {
        let res = await fetch("/api/auth/session", { cache: "no-store" });
        let data = await res.json();

        // Wait for Firebase Client SDK to finish reading IndexedDB on cold app launch
        if (!data?.isAuthenticated) {
          await auth.authStateReady();
          if (auth.currentUser) {
            const idToken = await auth.currentUser.getIdToken();
            await fetch("/api/auth/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                idToken,
                clientType: isStandalone ? "pwa" : "browser",
              }),
            });
            res = await fetch("/api/auth/session", { cache: "no-store" });
            data = await res.json();
          }
        }

        if (!active) return;

        if (!data?.isAuthenticated || !data?.dashboardPath) {
          const trackPath = getLastCustomerTrackingPath();
          if (trackPath) {
            if (isStandalone && !isPreview) {
              window.location.replace(trackPath);
              return;
            }
            setStaffTarget({ role: "tracking", path: trackPath });
          }
          return;
        }

        const role = String(data.role || "").toLowerCase();
        if (isStandalone && !isPreview) {
          // Persist app-mode hint so future launches redirect at middleware level (zero flash)
          document.cookie = "cctv_pwa_app=1; path=/; max-age=1209600; SameSite=Lax";
          window.location.replace(data.dashboardPath);
          return;
        }
        setStaffTarget({ role, path: data.dashboardPath });
      } catch {
        // Non-blocking
      }
    };

    checkAndRoute();
    return () => {
      active = false;
    };
  }, []);

  if (!staffTarget) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <Link
        href={staffTarget.path}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-zinc-900/95 dark:bg-zinc-800/95 text-white border border-white/15 shadow-xl backdrop-blur-md text-xs font-bold hover:scale-[1.02] transition-all"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>
          {staffTarget.role === "tracking"
            ? "Track Active Booking"
            : staffTarget.role === "customer"
            ? "Open My Dashboard"
            : staffTarget.role === "installer"
            ? "Open Installer App"
            : staffTarget.role === "partner"
            ? "Open Partner Portal"
            : staffTarget.role === "sales_staff"
            ? "Open Sales Portal"
            : "Open Admin Panel"}
        </span>
        <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
      </Link>
    </div>
  );
}
