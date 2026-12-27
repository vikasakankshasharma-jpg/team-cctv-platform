"use client";

import { useEffect, useState } from "react";
import type { RazorpayLiveEmiSnapshot } from "@/lib/emi";

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min client cache (server caches 6h)

let cachedSnapshot: RazorpayLiveEmiSnapshot | null = null;
let cachedAt = 0;
let inFlightPromise: Promise<RazorpayLiveEmiSnapshot | null> | null = null;

async function fetchLiveEmiSnapshot(): Promise<RazorpayLiveEmiSnapshot | null> {
  const now = Date.now();
  if (cachedSnapshot && now - cachedAt < SESSION_TTL_MS) {
    return cachedSnapshot;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch("/api/razorpay/methods", {
    method: "GET",
    headers: { Accept: "application/json" },
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.ok && data?.snapshot?.source === "razorpay_methods") {
        cachedSnapshot = data.snapshot as RazorpayLiveEmiSnapshot;
        cachedAt = Date.now();
        return cachedSnapshot;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

/**
 * Fetches live Razorpay bank EMI rules, minimum amounts, cardless & Pay Later options
 * strictly ONCE per browser session via `/api/razorpay/methods` (deduplicated across cards).
 * Returns `null` synchronously during SSR/initial render so pages never flicker or wait.
 */
export function useRazorpayLiveEmi(enabled = true): RazorpayLiveEmiSnapshot | null {
  const [snapshot, setSnapshot] = useState<RazorpayLiveEmiSnapshot | null>(() =>
    cachedSnapshot && Date.now() - cachedAt < SESSION_TTL_MS ? cachedSnapshot : null
  );

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetchLiveEmiSnapshot().then((next) => {
      if (active && next) {
        setSnapshot(next);
      }
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return snapshot;
}
