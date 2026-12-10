"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { auth } from "@/lib/firebase-client";

/**
 * Ensures that when an authenticated staff/admin/partner/installer user opens
 * the installed PWA app on `/` (standalone mode), they are routed straight to
 * their role dashboard instead of seeing the customer landing page.
 * In regular browser tabs, shows a discreet quick-jump pill for logged-in staff.
 */
export function StandaloneRoleRedirector() {
  const router = useRouter();
  const [staffTarget, setStaffTarget] = useState<{ role: string; path: string } | null>(null);

  useEffect(() => {
    let active = true;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const params = new URLSearchParams(window.location.search);
    const isPreview = params.get("preview") === "1";

    const checkAndRoute = async () => {
      try {
        let res = await fetch("/api/auth/session", { cache: "no-store" });
        let data = await res.json();

        // If cookie expired in standalone PWA but Firebase Auth is still signed in, restore silently
        if (!data?.isAuthenticated && isStandalone && auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken, clientType: "pwa" }),
          });
          res = await fetch("/api/auth/session", { cache: "no-store" });
          data = await res.json();
        }

        if (!active || !data?.isAuthenticated || !data?.dashboardPath) return;

        const role = String(data.role || "").toLowerCase();
        if (role !== "customer") {
          if (isStandalone && !isPreview) {
            router.replace(data.dashboardPath);
            return;
          }
          setStaffTarget({ role, path: data.dashboardPath });
        }
      } catch {
        // Non-blocking
      }
    };

    checkAndRoute();
    return () => {
      active = false;
    };
  }, [router]);

  if (!staffTarget) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <Link
        href={staffTarget.path}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-zinc-900/95 dark:bg-zinc-800/95 text-white border border-white/15 shadow-xl backdrop-blur-md text-xs font-bold hover:scale-[1.02] transition-all"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>
          {staffTarget.role === "installer"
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
