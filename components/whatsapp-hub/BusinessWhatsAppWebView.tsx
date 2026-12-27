"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bot,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  MessageCircle,
  PauseCircle,
  PhoneCall,
  PlayCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  InboxConversationItem,
  InboxMessageItem,
  InboxQuoteSummary,
  InboxWebEvent,
} from "@/lib/whatsapp/inbox-service";
import { extractErrorMessage, formatAddressSafe, formatPincodeSafe } from "@/lib/utils";
import { getChannelPathMeta, getFriendlyBotStateLabel, formatFriendlyLeadStatus } from "@/lib/omnichannel/step-map";
import { Globe } from "lucide-react";

interface ThreadDetail {
  phone_number: string;
  display_phone: string;
  customer_name: string;
  state: string;
  is_paused_for_agent: boolean;
  needs_human_attention: boolean;
  language: string;
  language_label: string;
  wizard_answers: Record<string, any>;
  wizard_summary: string;
  window_active: boolean;
  window_expires_at_iso: string | null;
  window_remaining_minutes: number;
  last_customer_message_iso: string | null;
  lead: {
    id: string;
    status: string | null;
    priority: string | null;
    address: string | null;
    partner_id: string | null;
    utm_source: string | null;
    utm_campaign: string | null;
    has_media_attachments: boolean;
    competitor_quote_media_id: string | null;
    total_payable?: number;
    origin_channel?: string;
    last_sync_code?: string | null;
  } | null;
  quotes: InboxQuoteSummary[];
  web_events?: InboxWebEvent[];
  messages: InboxMessageItem[];
  providerMode: string;
  liveDeliveryConfigured: boolean;
}

type InboxFilter = "all" | "cross" | "attention" | "expiring" | "window_open" | "bot" | "quoted" | "qr";

interface BusinessWhatsAppWebViewProps {
  apiBasePath: "/api/admin/whatsapp" | "/api/salesperson/whatsapp";
  mode: "admin" | "salesperson";
  conversations: InboxConversationItem[];
  liveDeliveryConfigured: boolean;
  loading?: boolean;
  onRefreshInbox: () => Promise<void>;
  onRefreshLite?: () => Promise<InboxConversationItem[] | void>;
}

const QUICK_REPLIES = [
  {
    label: "👋 Namaste / Intro",
    text: "Namaste! Main TEAM CCTV team se baat kar raha hoon. Aapka CCTV setup details mil gayi hain — batayein main kya madad karoon?",
  },
  {
    label: "📍 Free Site Visit",
    text: "Humare engineer aapki site par free survey ke liye aa sakte hain, jisme exact cable aur camera point finalize ho jayenge. Kaunsa time slot sahi rahega?",
  },
  {
    label: "💰 GST & Copper Assurance",
    text: "Hamare sabhi package 100% GST-Paid (koi hidden charge nahi), 100% Pure Copper cable aur original WD Purple / Seagate SkyHawk surveillance drive ke saath aate hain.",
  },
  {
    label: "📞 Call Me (+91-9772699395)",
    text: "Aap seedha hamare helpline +91-9772699395 par bhi call kar sakte hain ya apna convenient time batayein, hum abhi call karte hain.",
  },
];

function formatShortTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts) || ts <= 86400000) return "";
  const d = new Date(ts);
  const now = new Date();
  const fmtDay = (dt: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(dt);
  if (fmtDay(d) === fmtDay(now)) {
    return (
      d.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    );
  }
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatWindowCountdown(minutes: number): string {
  if (minutes <= 0) return "24h Closed";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function playWhatsAppChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66]; // Crisp A5 -> D6 two-tone notification
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.06, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.15);
    });
    setTimeout(() => ctx.close().catch(() => {}), 450);
  } catch {
    // Audio playback may be blocked until first user gesture
  }
}

function getLiveWindowMinutes(
  expiresIso: string | null | undefined,
  nowMs: number,
  fallbackMinutes: number
): number {
  if (!expiresIso) return fallbackMinutes;
  const expMs = Date.parse(expiresIso);
  if (Number.isNaN(expMs)) return fallbackMinutes;
  return Math.max(0, Math.ceil((expMs - nowMs) / 60000));
}

export function BusinessWhatsAppWebView({
  apiBasePath,
  mode,
  conversations,
  liveDeliveryConfigured,
  loading = false,
  onRefreshInbox,
  onRefreshLite,
}: BusinessWhatsAppWebViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [autoPauseOnSend, setAutoPauseOnSend] = useState(true);
  const [showContextDrawer, setShowContextDrawer] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem("team_wa_sound_enabled") !== "false";
  });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const lastConvSigRef = useRef<string>("");
  const prevUnreadSumRef = useRef<number | null>(null);
  const prevAttentionPhonesRef = useRef<Set<string> | null>(null);

  // Client-side 30s clock for zero-cost live 24h countdown ticking
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const liveMins = getLiveWindowMinutes(c.window_expires_at_iso, nowMs, c.window_remaining_minutes);
      if (filter === "cross" && !["web_to_wa", "wa_to_web", "both"].includes(c.channel_path || "")) {
        return false;
      }
      if (filter === "attention" && !(c.needs_human_attention || c.unread_count > 0 || c.is_paused_for_agent)) {
        return false;
      }
      if (filter === "expiring" && !(liveMins > 0 && liveMins <= 240)) {
        return false;
      }
      if (filter === "window_open" && !(liveMins > 0)) {
        return false;
      }
      if (filter === "bot" && (c.is_paused_for_agent || c.state === "COMPLETED")) {
        return false;
      }
      if (
        filter === "quoted" &&
        !["QUOTE_FROZEN", "BOOKING_SLOT", "COMPLETED", "SHOW_BRAND_VARIATIONS", "SHOW_PRICE_RANGES"].includes(
          c.state
        )
      ) {
        return false;
      }
      if (filter === "qr" && !c.partner_id && !c.utm_campaign && c.utm_source !== "marketing_qr") {
        return false;
      }
      if (!q) return true;
      return (
        c.customer_name.toLowerCase().includes(q) ||
        c.phone_number.includes(q) ||
        c.display_phone.toLowerCase().includes(q) ||
        formatPincodeSafe(c.pincode).includes(q) ||
        (c.partner_id || "").toLowerCase().includes(q) ||
        (c.utm_campaign || "").toLowerCase().includes(q) ||
        c.last_message_preview.toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, search, nowMs]);

  const loadThread = useCallback(
    async (phone: string, silent = false) => {
      if (!silent) setLoadingThread(true);
      try {
        const res = await fetch(`${apiBasePath}/${encodeURIComponent(phone)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(extractErrorMessage(data));
          return;
        }
        setThread(data as ThreadDetail);
      } catch (err) {
        toast.error(extractErrorMessage(err));
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    [apiBasePath]
  );

  // Deep-link pre-selection (?phone=91...) or auto-select first conversation on desktop
  useEffect(() => {
    if (selectedPhone || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlPhone = params.get("phone")?.replace(/\D/g, "");
    if (urlPhone && urlPhone.length >= 10) {
      const normalized = urlPhone.length === 10 ? `91${urlPhone}` : urlPhone;
      setSelectedPhone(normalized);
      void loadThread(normalized);
      return;
    }
    if (conversations.length > 0 && window.innerWidth >= 768) {
      const firstPhone = conversations[0].phone_number;
      setSelectedPhone(firstPhone);
      void loadThread(firstPhone);
    }
  }, [conversations, selectedPhone, loadThread]);

  // Visibility-aware, near-zero-cost real-time sync (polls ?lite=1 only when tab is visible)
  useEffect(() => {
    const selectedConv = conversations.find((c) => c.phone_number === selectedPhone);
    if (selectedConv) {
      lastConvSigRef.current = `${selectedConv.last_message_at_iso}|${selectedConv.unread_count}|${selectedConv.state}`;
    }
    if (prevUnreadSumRef.current === null) {
      prevUnreadSumRef.current = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
      prevAttentionPhonesRef.current = new Set(
        conversations.filter((c) => c.needs_human_attention).map((c) => c.phone_number)
      );
    }
  }, [conversations, selectedPhone]);

  useEffect(() => {
    const syncOnce = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const updated = onRefreshLite ? await onRefreshLite() : await onRefreshInbox().then(() => undefined);
      if (Array.isArray(updated)) {
        const nextUnreadSum = updated.reduce((sum, c) => sum + (c.unread_count || 0), 0);
        const nextAttentionPhones = updated
          .filter((c) => c.needs_human_attention)
          .map((c) => c.phone_number);

        const prevSum = prevUnreadSumRef.current ?? nextUnreadSum;
        const prevAttn = prevAttentionPhonesRef.current ?? new Set(nextAttentionPhones);
        const newAttn = nextAttentionPhones.find((p) => !prevAttn.has(p));

        if (nextUnreadSum > prevSum || newAttn) {
          if (soundEnabled) playWhatsAppChime();
          const newest =
            (newAttn && updated.find((c) => c.phone_number === newAttn)) ||
            updated.find((c) => c.unread_count > 0);
          if (newest && newest.phone_number !== selectedPhone) {
            toast.info(`📩 ${newest.customer_name}: ${newest.last_message_preview}`, {
              action: {
                label: "Open",
                onClick: () => {
                  setSelectedPhone(newest.phone_number);
                  loadThread(newest.phone_number);
                },
              },
            });
          }
        }
        prevUnreadSumRef.current = nextUnreadSum;
        prevAttentionPhonesRef.current = new Set(nextAttentionPhones);

        if (selectedPhone) {
          const match = updated.find((c) => c.phone_number === selectedPhone);
          if (match) {
            const nextSig = `${match.last_message_at_iso}|${match.unread_count}|${match.state}`;
            if (nextSig !== lastConvSigRef.current) {
              lastConvSigRef.current = nextSig;
              await loadThread(selectedPhone, true);
            }
          }
        }
      }
    };

    const handleVisibility = () => {
      const visible = typeof document === "undefined" || document.visibilityState === "visible";
      setIsTabVisible(visible);
      if (visible) {
        setNowMs(Date.now());
        syncOnce().catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    const interval = setInterval(() => {
      syncOnce().catch(() => {});
    }, 12000);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(interval);
    };
  }, [onRefreshLite, onRefreshInbox, selectedPhone, loadThread, soundEnabled]);

  // Auto-select first conversation on desktop if nothing selected yet
  useEffect(() => {
    if (!selectedPhone && conversations.length > 0 && typeof window !== "undefined" && window.innerWidth >= 768) {
      const first = conversations[0].phone_number;
      setSelectedPhone(first);
      loadThread(first);
    }
  }, [conversations, selectedPhone, loadThread]);

  useEffect(() => {
    if (thread?.messages?.length && messagesScrollRef.current) {
      messagesScrollRef.current.scrollTo({
        top: messagesScrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [thread?.messages?.length, selectedPhone]);

  const handleSelectChat = async (phone: string) => {
    setSelectedPhone(phone);
    setShowContextDrawer(false);
    await loadThread(phone);
  };

  const handleRefreshAll = async () => {
    await onRefreshInbox();
    if (selectedPhone) {
      await loadThread(selectedPhone, true);
    }
  };

  const handleSendText = async () => {
    if (!selectedPhone || !composerText.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`${apiBasePath}/${encodeURIComponent(selectedPhone)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: composerText.trim(),
          pauseBot: autoPauseOnSend,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      setComposerText("");
      if (data?.simulated) {
        toast.success("Reply saved in chat log (WhatsApp API keys not configured in local env)");
      } else {
        toast.success("WhatsApp message sent");
      }
      await Promise.all([loadThread(selectedPhone, true), onRefreshInbox()]);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleSendQuotePdf = async (quoteId?: string) => {
    if (!selectedPhone || sending) return;
    setSending(true);
    try {
      const res = await fetch(`${apiBasePath}/${encodeURIComponent(selectedPhone)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sendQuotePdf: true,
          quoteId,
          pauseBot: autoPauseOnSend,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      toast.success(
        data?.simulated
          ? "Quote PDF dispatch recorded (local simulated mode)"
          : "Quote PDF sent to customer on WhatsApp"
      );
      await Promise.all([loadThread(selectedPhone, true), onRefreshInbox()]);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleToggleBotPause = async () => {
    if (!selectedPhone || !thread || togglingPause) return;
    setTogglingPause(true);
    const action = thread.is_paused_for_agent ? "resume_bot" : "pause_bot";
    try {
      const res = await fetch(`${apiBasePath}/${encodeURIComponent(selectedPhone)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      toast.success(
        action === "pause_bot"
          ? "Bot paused — you can now chat manually without bot interruptions"
          : "Automated quote bot resumed"
      );
      await Promise.all([loadThread(selectedPhone, true), onRefreshInbox()]);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setTogglingPause(false);
    }
  };

  const attentionCount = conversations.filter(
    (c) => c.needs_human_attention || c.unread_count > 0 || c.is_paused_for_agent
  ).length;
  const expiringCount = conversations.filter((c) => {
    const mins = getLiveWindowMinutes(c.window_expires_at_iso, nowMs, c.window_remaining_minutes);
    return mins > 0 && mins <= 240;
  }).length;
  const openWindowCount = conversations.filter(
    (c) => getLiveWindowMinutes(c.window_expires_at_iso, nowMs, c.window_remaining_minutes) > 0
  ).length;
  const crossChannelCount = conversations.filter((c) =>
    ["web_to_wa", "wa_to_web", "both"].includes(c.channel_path || "")
  ).length;

  const handleCopyWebResumeLink = async () => {
    if (!thread) return;
    try {
      const res = await fetch("/api/admin/omnichannel/handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_resume_link",
          leadId: thread.lead?.id || null,
          waPhone: thread.phone_number,
          toChannel: "web",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.resumeUrl) {
        toast.error(extractErrorMessage(data));
        return;
      }
      await navigator.clipboard?.writeText(data.resumeUrl).catch(() => {});
      toast.success(`Web resume link copied (#${data.code})`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[540px] max-h-[820px] rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] overflow-hidden">
      {/* 1. LEFT CONVERSATIONS PANE (Merged Web + WA Threads) */}
      <aside
        className={`${
          selectedPhone ? "hidden md:flex" : "flex"
        } w-full md:w-[320px] lg:w-[345px] shrink-0 flex-col border-r border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721]`}
      >
        {/* Clean Quiet Precision Header */}
        <div className="px-3.5 py-2.5 bg-[#F7F8FA] dark:bg-[#0B0E14] border-b border-[#E2E6ED] dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isTabVisible ? "bg-[#0F7B4D]" : "bg-zinc-400"
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                  API +91 99825 49315 · Live Sync
                </h2>
                {attentionCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-[#B45309] dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    {attentionCount}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (typeof window !== "undefined") {
                  window.localStorage.setItem("team_wa_sound_enabled", String(next));
                }
                if (next) playWhatsAppChime();
              }}
              title={soundEnabled ? "Sound alert ON (click to mute)" : "Sound alert muted"}
              className="p-2 rounded-lg text-[#64748B] dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#0057D9] dark:text-blue-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-zinc-400" />
              )}
            </button>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loading}
              title="Refresh conversations"
              className="p-2 rounded-lg text-[#64748B] dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="p-2.5 border-b border-[#E2E6ED] dark:border-zinc-800 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, PIN, P102..."
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 text-[#0F172A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0057D9]/25"
            />
          </div>

          {/* Quick Filter Chips — wrap cleanly */}
          <div className="flex flex-wrap items-center gap-1 pb-0.5">
            {(
              [
                { id: "all", label: `All (${conversations.length})` },
                { id: "cross", label: `Web + WA (${crossChannelCount})` },
                { id: "attention", label: `Needs Reply (${attentionCount})` },
                { id: "window_open", label: `24h Open (${openWindowCount})` },
                { id: "expiring", label: `<4h (${expiringCount})` },
                { id: "bot", label: "Bot Active" },
                { id: "quoted", label: "Quoted" },
                { id: "qr", label: "QR / Ref" },
              ] as { id: InboxFilter; label: string }[]
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                  filter === pill.id
                    ? "bg-[#0057D9] border-[#0057D9] text-white"
                    : pill.id === "attention" && attentionCount > 0
                      ? "bg-amber-50 border-amber-200 text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
                      : "bg-white dark:bg-[#0B0E14] border-[#E2E6ED] dark:border-zinc-800 text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-white/5">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MessageCircle className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <p className="text-xs font-bold text-zinc-600 dark:text-zinc-300">
                {mode === "salesperson"
                  ? "No assigned WhatsApp chats yet"
                  : "No matching WhatsApp conversations"}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {mode === "salesperson"
                  ? "Chats linked to your assigned or broadcasted leads will appear here automatically."
                  : "Incoming customer messages on +91 99825 49315 will show up live here."}
              </p>
            </div>
          ) : (
            filteredConversations.map((c) => {
              const active = selectedPhone === c.phone_number;
              const initials = c.customer_name
                .replace(/^\+91\s*/, "")
                .slice(0, 2)
                .toUpperCase();
              return (
                <button
                  key={c.phone_number}
                  type="button"
                  onClick={() => handleSelectChat(c.phone_number)}
                  className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer border-l-2 ${
                    active
                      ? "bg-[#EFF6FF] dark:bg-blue-950/30 border-l-[#0057D9]"
                      : "border-l-transparent hover:bg-[#F7F8FA] dark:hover:bg-zinc-900/50"
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative shrink-0 mt-0.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold ${
                        active
                          ? "bg-[#0057D9] text-white"
                          : c.is_paused_for_agent
                            ? "bg-amber-100 text-[#B45309] dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-[#F1F5F9] text-[#0F172A] dark:bg-zinc-800 dark:text-zinc-200"
                      }`}
                    >
                      {initials || "WA"}
                    </div>
                    {c.needs_human_attention && (
                      <span
                        title="Human Attention Needed"
                        className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#B45309] ring-2 ring-white dark:ring-[#121721]"
                      />
                    )}
                  </div>

                  {/* Preview Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-white truncate">
                        {c.customer_name}
                      </span>
                      <span
                        className={`text-[10px] shrink-0 font-semibold ${
                          c.unread_count > 0
                            ? "text-[#0F7B4D] dark:text-emerald-400"
                            : "text-[#64748B] dark:text-zinc-500"
                        }`}
                      >
                        {formatShortTime(c.last_message_at_iso)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 mt-0.5">
                      <p className="text-[11px] text-[#475569] dark:text-zinc-300 truncate flex items-center gap-1">
                        {c.last_message_direction === "out" && (
                          <CheckCheck className="w-3 h-3 text-[#0057D9] shrink-0" />
                        )}
                        <span className="truncate">{c.last_message_preview}</span>
                      </p>
                      {c.unread_count > 0 && (
                        <span className="px-1.5 min-w-[18px] h-[18px] rounded bg-[#0F7B4D] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {c.unread_count}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                      {c.channel_path && (() => {
                        const meta = getChannelPathMeta(c.channel_path);
                        return (
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold whitespace-nowrap ${meta.className}`}>
                            {meta.shortLabel}
                          </span>
                        );
                      })()}
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[9px] font-mono font-semibold text-[#475569] dark:text-zinc-300 uppercase">
                        {c.language}
                      </span>
                      {(c.lead_value_gst_incl || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F7F8FA] dark:bg-zinc-800/80 border border-[#E2E6ED] dark:border-zinc-700 text-[9px] font-mono font-semibold text-[#0F172A] dark:text-zinc-200 whitespace-nowrap">
                          ₹{Math.round(c.lead_value_gst_incl || 0).toLocaleString("en-IN")}
                        </span>
                      )}
                      {c.is_paused_for_agent ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-[9px] font-semibold text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Takeover
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50/70 dark:bg-emerald-950/30 text-[9px] font-medium text-[#0F7B4D] dark:text-emerald-300 truncate max-w-[120px]">
                          {c.wizard_summary}
                        </span>
                      )}
                      {c.partner_id && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-500/20 text-[9px] font-bold text-purple-700 dark:text-purple-300">
                          {c.partner_id}
                        </span>
                      )}
                      {(() => {
                        const rowMins = getLiveWindowMinutes(
                          c.window_expires_at_iso,
                          nowMs,
                          c.window_remaining_minutes
                        );
                        const urgent = rowMins > 0 && rowMins <= 240;
                        return (
                          <span
                            className={`ml-auto px-1.5 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-0.5 ${
                              rowMins <= 0
                                ? "bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-500"
                                : urgent
                                  ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300"
                                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            }`}
                            title="24-hour Meta free reply window timer (reply before 0 to save template cost)"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            <span>{formatWindowCountdown(rowMins)}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* 2. CENTER WHATSAPP WEB CHAT CANVAS */}
      <section
        className={`${
          selectedPhone ? "flex" : "hidden md:flex"
        } flex-1 flex-col min-w-0 bg-[#efeae2] dark:bg-[#0b141a] relative`}
      >
        {!selectedPhone ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#00a884]/15 text-[#008069] dark:text-[#25d366] flex items-center justify-center mb-4">
              <MessageCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-black text-zinc-900 dark:text-white">
              TEAM CCTV Business WhatsApp Web
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mt-2 leading-relaxed">
              Left side se kisi bhi customer chat ko select karein. Aap live bot conversation dekh
              sakte hain, <span className="font-bold">Pause Bot</span> karke seedha baat kar sakte
              hain, aur 1 click mein Quote PDF bhej sakte hain.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px]">
              <span className="px-3 py-1.5 rounded-full bg-white dark:bg-[#202c33] border border-zinc-200 dark:border-white/10 font-bold text-emerald-700 dark:text-emerald-400">
                API Number: +91 99825 49315
              </span>
              <span className="px-3 py-1.5 rounded-full bg-white dark:bg-[#202c33] border border-zinc-200 dark:border-white/10 font-bold text-zinc-700 dark:text-zinc-300">
                Support / Calls: +91-9772699395
              </span>
            </div>
          </div>
        ) : loadingThread && !thread ? (
          <div className="flex-1 flex items-center justify-center text-xs font-bold text-zinc-600 dark:text-zinc-400">
            Loading chat conversation...
          </div>
        ) : thread ? (
          <>
            {/* Chat Header */}
            <div className="px-3 sm:px-4 py-2.5 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPhone(null);
                    setThread(null);
                  }}
                  className="md:hidden p-1.5 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200"
                  title="Back to chats"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-full bg-[#00a884] text-white flex items-center justify-center text-xs font-black shrink-0">
                  {thread.customer_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                      {thread.customer_name}
                    </h3>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-white/10 text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                      {thread.language_label}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {thread.display_phone} • {thread.wizard_summary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* 24h Customer Window Countdown Badge (live ticking, visible on all screens to save template cost) */}
                {(() => {
                  const liveThreadMins = getLiveWindowMinutes(
                    thread.window_expires_at_iso,
                    nowMs,
                    thread.window_remaining_minutes
                  );
                  const isUrgent = liveThreadMins > 0 && liveThreadMins <= 240;
                  return (
                    <div
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        liveThreadMins <= 0
                          ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                          : isUrgent
                            ? "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300 animate-pulse"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                      }`}
                      title="Free service reply window — reply before timer reaches 0 to avoid paid template charges"
                    >
                      <Clock className="w-3 h-3" />
                      <span>
                        {liveThreadMins <= 0
                          ? "24h Window Closed"
                          : `${formatWindowCountdown(liveThreadMins)} Free`}
                      </span>
                    </div>
                  );
                })()}

                {/* Pause / Resume Bot Control */}
                <button
                  type="button"
                  onClick={handleToggleBotPause}
                  disabled={togglingPause}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-xs ${
                    thread.is_paused_for_agent
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-amber-500 hover:bg-amber-600 text-white"
                  }`}
                >
                  {thread.is_paused_for_agent ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Resume Bot</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Pause Bot</span>
                    </>
                  )}
                </button>

                {/* Info Drawer Toggle for <xl */}
                <button
                  type="button"
                  onClick={() => setShowContextDrawer((v) => !v)}
                  className="xl:hidden p-2 rounded-lg bg-white dark:bg-white/10 border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200"
                  title="Customer Quote & Details"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!liveDeliveryConfigured && (
              <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-500/20 text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                <span>
                  Local/Simulated Mode: MSG91 / Meta API keys env mein set nahi hain — messages log
                  mein save ho rahe hain.
                </span>
                <span className="font-mono text-[10px] shrink-0">+91 99825 49315</span>
              </div>
            )}

            {/* Unified Omnichannel Timeline (Website Events + WhatsApp Messages) */}
            <div
              ref={messagesScrollRef}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5 bg-[#F7F8FA] dark:bg-[#0B0E14]"
            >
              {(thread.web_events || []).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 border-l-[3px] border-l-[#0057D9] px-3.5 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#0057D9] dark:text-blue-400">
                      <Globe className="w-3 h-3 shrink-0" />
                      <span>Website Event · {formatShortTime(ev.created_at_iso)}</span>
                    </div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-white leading-snug">
                      {ev.title}
                      {ev.amount && ev.amount > 0 ? (
                        <span className="font-mono ml-1.5 text-[#0F7B4D] dark:text-emerald-400">
                          ₹{Math.round(ev.amount).toLocaleString("en-IN")}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-zinc-400">{ev.subtitle}</div>
                  </div>
                  {ev.href && (
                    <a
                      href={ev.href}
                      target={ev.href.startsWith("http") ? "_blank" : undefined}
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-[#0057D9] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      View →
                    </a>
                  )}
                </div>
              ))}
              {thread.messages.length === 0 ? (
                <div className="max-w-md mx-auto my-6 rounded-xl bg-white dark:bg-[#121721] p-4 text-center border border-[#E2E6ED] dark:border-zinc-800 space-y-1">
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                    Bot Step: {getFriendlyBotStateLabel(thread.state)}{" "}
                    <span className="font-mono text-[10px] text-[#64748B]">({thread.state})</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-zinc-400">
                    All incoming and outgoing WhatsApp messages will appear live alongside Website events above.
                  </p>
                </div>
              ) : (
                thread.messages.map((msg) => {
                  if (msg.sender_type === "system") {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3 py-1 rounded-full bg-white/85 dark:bg-[#202c33]/90 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 shadow-xs border border-zinc-200/60 dark:border-white/10">
                          {msg.body} • {formatShortTime(msg.created_at_iso)}
                        </span>
                      </div>
                    );
                  }

                  const isCustomer = msg.direction === "in";
                  const isAgent = msg.sender_type === "agent";
                  const isTemplate = msg.sender_type === "template";

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isCustomer ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[72%] rounded-xl px-3.5 py-2 shadow-xs text-[13px] leading-relaxed ${
                          isCustomer
                            ? "bg-white dark:bg-[#202c33] text-zinc-900 dark:text-white rounded-tl-none"
                            : isAgent
                              ? "bg-[#d9fdd3] dark:bg-[#005c4b] text-zinc-900 dark:text-white rounded-tr-none ring-1 ring-emerald-500/30"
                              : isTemplate
                                ? "bg-indigo-50 dark:bg-indigo-950/70 text-zinc-900 dark:text-indigo-100 rounded-tr-none border border-indigo-200 dark:border-indigo-500/30"
                                : "bg-[#e7ffdb] dark:bg-[#144d37] text-zinc-900 dark:text-white rounded-tr-none"
                        }`}
                      >
                        {/* Sender Attribution Tag */}
                        <div className="flex items-center justify-between gap-3 mb-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide opacity-75">
                            {isCustomer ? (
                              <>Customer</>
                            ) : isAgent ? (
                              <>
                                <UserCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                                {msg.sender_name || "Human Staff"}
                              </>
                            ) : isTemplate ? (
                              <>
                                <Sparkles className="w-3 h-3 text-indigo-600 dark:text-indigo-300" />
                                {msg.sender_name || "Template"}
                              </>
                            ) : (
                              <>
                                <Bot className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                                Auto Bot{msg.state_at_send ? ` (${msg.state_at_send})` : ""}
                              </>
                            )}
                          </span>
                          <span className="text-[10px] opacity-60">
                            {formatShortTime(msg.created_at_iso)}
                          </span>
                        </div>

                        {/* Body */}
                        <p className="whitespace-pre-wrap break-words">{msg.body}</p>

                        {/* Interactive Options Rendered Below Bubble */}
                        {msg.interactive_options && msg.interactive_options.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap gap-1.5">
                            {msg.interactive_options.map((opt, idx) => (
                              <span
                                key={`${msg.id}-opt-${idx}`}
                                className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-black/25 text-[11px] font-bold text-[#008069] dark:text-[#25d366] border border-[#00a884]/25"
                              >
                                {opt}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Document / Media Attachment Badges */}
                        {msg.document_url && (
                          <a
                            href={msg.document_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/75 dark:bg-black/25 border border-black/10 dark:border-white/10 text-xs font-bold text-blue-700 dark:text-blue-300 hover:underline"
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {msg.document_filename || "Open Quotation PDF"}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0 ml-auto" />
                          </a>
                        )}

                        {msg.media_id && !msg.document_url && (
                          <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-100 dark:bg-black/30 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                            <ImageIcon className="w-3 h-3" />
                            <span>WhatsApp Media ID: {msg.media_id}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Footer */}
            <div className="p-2.5 sm:p-3 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-zinc-200 dark:border-white/10 space-y-2 shrink-0">
              {/* Quick-Reply Templates Row */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                {QUICK_REPLIES.map((qr) => (
                  <button
                    key={qr.label}
                    type="button"
                    disabled={!thread.window_active}
                    onClick={() => setComposerText(qr.text)}
                    className="px-2.5 py-1 rounded-full bg-white dark:bg-[#2a3942] border border-zinc-200 dark:border-white/10 text-[11px] font-bold text-zinc-700 dark:text-zinc-200 hover:border-[#00a884] disabled:opacity-40 whitespace-nowrap transition-colors"
                  >
                    {qr.label}
                  </button>
                ))}
                {thread.quotes.length > 0 && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleSendQuotePdf(thread.quotes[0].id)}
                    className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 whitespace-nowrap flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Send Latest Quote PDF</span>
                  </button>
                )}
              </div>

              {thread.window_active ? (
                <div className="space-y-1.5">
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSendText();
                        }
                      }}
                      placeholder="Type a friendly Hindi/English reply... (Enter to send, Shift+Enter for new line)"
                      className="flex-1 resize-none rounded-xl bg-white dark:bg-[#2a3942] px-3.5 py-2 text-xs sm:text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 border border-zinc-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#00a884]"
                    />
                    <button
                      type="button"
                      onClick={handleSendText}
                      disabled={sending || !composerText.trim()}
                      className="h-10 px-4 rounded-xl bg-[#00a884] hover:bg-[#008f72] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoPauseOnSend}
                        onChange={(e) => setAutoPauseOnSend(e.target.checked)}
                        className="rounded border-zinc-300 text-[#00a884] focus:ring-[#00a884]"
                      />
                      <span>
                        Auto-pause bot on my reply (so bot doesn&apos;t interrupt human chat)
                      </span>
                    </label>
                    <a
                      href={`tel:+${thread.phone_number}`}
                      className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>Call Customer</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-amber-900 dark:text-amber-200">
                    <span className="font-bold">24-Hour Free Chat Window Closed:</span> Meta rule ke
                    anusar ab free text nahi ja sakta. Official Quote PDF template bhejein ya
                    +91-9772699395 se direct call karein.
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={handleCopyWebResumeLink}
                      className="h-8 px-3 rounded-lg border border-[#0057D9]/40 bg-white dark:bg-[#121721] text-[#0057D9] dark:text-blue-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Copy Web Resume Link
                    </button>
                    {thread.quotes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSendQuotePdf(thread.quotes[0].id)}
                        disabled={sending}
                        className="h-8 px-3 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Send PDF Template
                      </button>
                    )}
                    <a
                      href={`tel:+${thread.phone_number}`}
                      className="h-8 px-3 rounded-lg bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Call
                    </a>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : null}
      </section>

      {/* 3. RIGHT CONTEXT DRAWER (Lead + Hardware + Saved Quotes) */}
      {thread && (
        <aside
          className={`${
            showContextDrawer ? "fixed inset-y-16 right-3 z-40 w-[310px] rounded-2xl shadow-2xl border" : "hidden xl:flex xl:w-[305px]"
          } shrink-0 flex-col border-l border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111b21] overflow-y-auto`}
        >
          <div className="px-4 py-3 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-zinc-200 dark:border-white/10 flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
              Customer & Quote Context
            </h4>
            {showContextDrawer && (
              <button
                type="button"
                onClick={() => setShowContextDrawer(false)}
                className="xl:hidden p-1 rounded hover:bg-zinc-200 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="p-3.5 space-y-4 text-xs">
            {/* Identity + Source + Friendly Bot State (Full Width — No Truncation) */}
            <div className="p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                    {thread.customer_name}
                  </div>
                  <div className="font-mono text-[11px] text-[#64748B] dark:text-zinc-400">
                    {thread.display_phone}
                  </div>
                </div>
                {thread.lead?.id && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold whitespace-nowrap">
                    Synced ✓
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1 border-t border-[#E2E6ED] dark:border-zinc-800">
                <div className="p-2 rounded-lg bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800">
                  <div className="text-[10px] text-[#64748B]">Status</div>
                  <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                    {formatFriendlyLeadStatus(thread.lead?.status)}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800">
                  <div className="text-[10px] text-[#64748B]">Deal Value</div>
                  <div className="font-bold font-mono text-[#0F172A] dark:text-white">
                    {(thread.lead?.total_payable || thread.quotes[0]?.total_payable || 0) > 0
                      ? `₹${Math.round(thread.lead?.total_payable || thread.quotes[0]?.total_payable || 0).toLocaleString("en-IN")}`
                      : "—"}
                  </div>
                </div>
              </div>

              {/* Full-width Bot State Row */}
              <div className="p-2 rounded-lg bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800">
                <div className="text-[10px] text-[#64748B]">Current Bot Step</div>
                <div className="font-semibold text-[#0057D9] dark:text-blue-400 text-xs">
                  {getFriendlyBotStateLabel(thread.state)}
                </div>
                <div className="font-mono text-[10px] text-[#64748B] truncate">{thread.state}</div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {thread.lead?.last_sync_code && (
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono font-semibold text-[10px]">
                    #{thread.lead.last_sync_code}
                  </span>
                )}
                {thread.lead?.partner_id && (
                  <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 font-bold text-[10px] inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    Partner: {thread.lead.partner_id}
                  </span>
                )}
                {thread.lead?.utm_campaign && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold text-[10px]">
                    QR: {thread.lead.utm_campaign}
                  </span>
                )}
              </div>
            </div>

            {/* Hardware Spec Summary */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                Captured Requirements
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10">
                  <div className="text-zinc-400">Cameras</div>
                  <div className="font-bold text-zinc-900 dark:text-white">
                    {thread.wizard_answers?.camera_count ||
                      (Number(thread.wizard_answers?.outdoor_camera_count || 0) +
                        Number(thread.wizard_answers?.indoor_camera_count || 0) +
                        Number(thread.wizard_answers?.wifi_camera_count || 0)) ||
                      "—"}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10">
                  <div className="text-zinc-400">Tech</div>
                  <div className="font-bold text-zinc-900 dark:text-white">
                    {thread.wizard_answers?.technology_choice ||
                      thread.wizard_answers?.technology ||
                      "—"}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10">
                  <div className="text-zinc-400">Storage</div>
                  <div className="font-bold text-zinc-900 dark:text-white">
                    {thread.wizard_answers?.recording_days
                      ? `${thread.wizard_answers.recording_days} Days`
                      : "—"}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10">
                  <div className="text-zinc-400">Pincode</div>
                  <div className="font-bold text-zinc-900 dark:text-white">
                    {formatPincodeSafe(thread.wizard_answers?.lead_pincode || thread.wizard_answers?.pincode || thread.lead?.address) || "—"}
                  </div>
                </div>
              </div>
              {formatAddressSafe(thread.lead?.address) && (
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-white/5 text-[11px] text-zinc-600 dark:text-zinc-300">
                  📍 {formatAddressSafe(thread.lead?.address)}
                </div>
              )}
            </div>

            {/* Saved Quotes */}
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                Quotations ({thread.quotes.length})
              </div>
              {thread.quotes.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Abhi tak customer ne final brand PDF lock nahi kiya hai.
                </p>
              ) : (
                thread.quotes.map((q) => (
                  <div
                    key={q.id}
                    className="p-2.5 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/70 dark:bg-white/5 space-y-2"
                  >
                    <div className="font-bold text-zinc-900 dark:text-white leading-snug">
                      {q.package_title}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-black text-emerald-700 dark:text-emerald-400">
                        ₹{q.total_payable.toLocaleString("en-IN")}
                      </span>
                      <span className="text-[10px] text-zinc-400">18% GST Incl.</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={q.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 text-center py-1 rounded-lg bg-white dark:bg-white/10 border border-zinc-200 dark:border-white/10 text-[11px] font-bold hover:bg-zinc-100"
                      >
                        PDF ↗
                      </a>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => handleSendQuotePdf(q.id)}
                        className="flex-1 py-1 rounded-lg bg-[#00a884] text-white text-[11px] font-bold hover:bg-[#008f72]"
                      >
                        Send on WA
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick CRM / Omnichannel Actions */}
            <div className="pt-2 border-t border-[#E2E6ED] dark:border-zinc-800 space-y-2">
              {thread.lead?.id && (
                <Link
                  href={mode === "admin" ? `/admin/leads/${thread.lead.id}` : `/salesperson/leads`}
                  className="w-full h-10 px-3 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open 360° Deal Workspace</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleCopyWebResumeLink}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E6ED] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F7F8FA] dark:hover:bg-zinc-900 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#0057D9]" />
                <span>Copy Web Resume Link</span>
              </button>
              <a
                href="tel:+919772699395"
                className="w-full h-9 px-3 rounded-lg border border-[#E2E6ED] dark:border-zinc-800 text-[#64748B] dark:text-zinc-400 text-[11px] font-medium flex items-center justify-center gap-1.5 hover:text-[#0F172A] dark:hover:text-white"
              >
                <PhoneCall className="w-3.5 h-3.5 text-[#0F7B4D]" />
                <span>Support Desk: +91-9772699395</span>
              </a>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
