"use client";

import React, { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    RazorpayAffordabilitySuite?: new (config: {
      key: string;
      amount: number;
      currency?: string;
    }) => {
      render: () => void;
    };
  }
}

const WIDGET_SCRIPT_SRC = "https://cdn.razorpay.com/widgets/affordability/affordability.js";
let scriptPromise: Promise<boolean> | null = null;

function loadAffordabilityScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.RazorpayAffordabilitySuite) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector(`script[src="${WIDGET_SCRIPT_SRC}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (window.RazorpayAffordabilitySuite) {
        resolve(true);
        return;
      }
      existing.addEventListener("load", () => resolve(Boolean(window.RazorpayAffordabilitySuite)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = WIDGET_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(window.RazorpayAffordabilitySuite));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

interface RazorpayAffordabilityWidgetProps {
  amountInRupees: number;
  razorpayKeyId?: string;
  className?: string;
}

/**
 * Official Razorpay Affordability Widget for the finalized Quote Review page ONLY
 * (never mounted on multi-card catalog pages to keep mobile scrolling fast).
 *
 * Gracefully hides itself with zero blank space if:
 *  - Razorpay Key ID is missing
 *  - Affordability Widget is not enabled in the Razorpay Dashboard
 *  - An ad-blocker or slow network blocks the CDN script
 */
export function RazorpayAffordabilityWidget({
  amountInRupees,
  razorpayKeyId,
  className = "",
}: RazorpayAffordabilityWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderedForAmount, setRenderedForAmount] = useState<number | null>(null);

  const key = (razorpayKeyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
  const isValidKey = key.startsWith("rzp_test_") || key.startsWith("rzp_live_");
  const isTestMode = key.startsWith("rzp_test_");
  const amountPaise = Math.round(Number(amountInRupees || 0) * 100);
  const hasRenderedContent = isValidKey && amountPaise >= 100000 && renderedForAmount === amountPaise;

  useEffect(() => {
    if (!isValidKey || amountPaise < 100000) {
      return;
    }

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const host = containerRef.current;
    if (!host) return;
    host.innerHTML = "";

    const checkHasContent = () => {
      if (cancelled || !containerRef.current) return;
      const hasIframe = Boolean(containerRef.current.querySelector("iframe"));
      const hasText = (containerRef.current.textContent?.trim().length || 0) > 0;
      const nonEmpty = containerRef.current.children.length > 0 && (hasText || hasIframe);
      if (nonEmpty) {
        setRenderedForAmount(amountPaise);
      }
    };

    loadAffordabilityScript().then((loaded) => {
      if (cancelled || !loaded || !window.RazorpayAffordabilitySuite || !containerRef.current) {
        return;
      }

      observer = new MutationObserver(() => checkHasContent());
      observer.observe(containerRef.current, { childList: true, subtree: true, characterData: true });

      try {
        const suite = new window.RazorpayAffordabilitySuite({
          key,
          amount: amountPaise,
          currency: "INR",
        });
        suite.render();
      } catch {
        // Silent fail: parent EmiBreakdownModal remains available
      }

      fallbackTimer = setTimeout(() => {
        checkHasContent();
      }, 4500);
    });

    return () => {
      cancelled = true;
      if (observer) observer.disconnect();
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [isValidKey, key, amountPaise]);

  if (!isValidKey || amountPaise < 100000) return null;

  return (
    <div
      className={`${
        hasRenderedContent
          ? "rounded-xl bg-white border border-[#E2E6ED] p-3.5 shadow-2xs overflow-x-hidden"
          : "opacity-0 pointer-events-none max-h-0 overflow-hidden"
      } ${className}`}
      aria-hidden={!hasRenderedContent}
    >
      {hasRenderedContent && (
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold text-[#111827]">
            Live Razorpay EMI &amp; Pay Later Check (OTP Eligibility)
          </span>
          {isTestMode && (
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
              Test API
            </span>
          )}
        </div>
      )}
      <div id="razorpay-affordability-widget" ref={containerRef} className="w-full max-w-full overflow-x-auto" />
    </div>
  );
}
