"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Monitor,
  Smartphone,
  Tablet,
  ShieldCheck,
  LogOut,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Globe,
  Radio,
  Clock,
  Laptop,
} from "lucide-react";
import type { UserDeviceSession } from "@/types";
import { toast } from "sonner";

export function ActiveSessionsCard() {
  const [sessions, setSessions] = useState<UserDeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [confirmSessionId, setConfirmSessionId] = useState<string | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);

  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/auth/devices");
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      } else {
        toast.error("डिवाइस सत्र लोड करने में विफल");
      }
    } catch {
      toast.error("सत्र जांचते समय नेटवर्क त्रुटि हुई");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleRevokeSingle = async (sessionId: string) => {
    setActionLoading(sessionId);
    try {
      const res = await fetch("/api/auth/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || "सत्र सफलतापूर्वक समाप्त कर दिया गया");
        setConfirmSessionId(null);
        await fetchSessions();
        if (data.isCurrentRevoked) {
          window.location.href = "/admin/login";
        }
      } else {
        toast.error(data.error || "सत्र समाप्त करने में विफल");
      }
    } catch {
      toast.error("सत्र समाप्त करते समय त्रुटि हुई");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setBulkLoading(true);
    try {
      const res = await fetch("/api/auth/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeAllOthers: true }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(
          data.message || "अन्य सभी डिवाइसेज से सफलतापूर्वक लॉगआउट कर दिया गया"
        );
        setShowBulkConfirm(false);
        await fetchSessions();
      } else {
        toast.error(data.error || "रिमोट लॉगआउट विफल");
      }
    } catch {
      toast.error("रिमोट लॉगआउट करते समय त्रुटि हुई");
    } finally {
      setBulkLoading(false);
    }
  };

  const formatISTDate = (isoStr: string) => {
    if (!isoStr) return "हाल ही में (Recently)";
    try {
      const d = new Date(isoStr);
      return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return isoStr;
    }
  };

  const otherSessions = sessions.filter((s) => !s.is_current);

  const getDeviceIcon = (session: UserDeviceSession) => {
    if (session.device_type === "mobile") {
      return <Smartphone className="w-5 h-5 text-sky-500" />;
    }
    if (session.device_type === "tablet") {
      return <Tablet className="w-5 h-5 text-indigo-500" />;
    }
    if (session.os?.includes("Mac")) {
      return <Laptop className="w-5 h-5 text-purple-500" />;
    }
    return <Monitor className="w-5 h-5 text-emerald-500" />;
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/80">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0 shadow-sm">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <span>सक्रिय उपकरण व सत्र प्रबंधन</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                {sessions.length} {sessions.length === 1 ? "डिवाइस" : "डिवाइसेज"}
              </span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              आपके खाते में वर्तमान में लॉग-इन सभी कंप्यूटर, PWA ऐप और मोबाइल सत्र
            </p>
          </div>
        </div>

        <button
          onClick={fetchSessions}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition-all disabled:opacity-50 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>रिफ्रेश करें</span>
        </button>
      </div>

      {/* PWA & Desktop App Info Callout */}
      <div className="p-4 rounded-2xl bg-secondary/30 border border-border flex items-start gap-3">
        <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <div className="font-semibold text-foreground">
            💡 डेस्कटॉप व मोबाइल ऐप (PWA) स्थायी सत्र सुविधा
          </div>
          <p className="text-muted-foreground leading-relaxed">
            यदि आप इस वेबसाइट को अपने कंप्यूटर या फोन पर इंस्टॉल (Install App / Add to Home Screen) करते हैं, तो आपका सत्र <strong>14 दिनों तक (और उपयोग करते रहने पर स्थायी रूप से)</strong> सुरक्षित व सक्रिय रहता है। आपको बार-बार पासवर्ड डालने की आवश्यकता नहीं होगी जब तक कि आप स्वयं पासवर्ड न बदलें या नीचे से रिमोट लॉगआउट न करें।
          </p>
        </div>
      </div>

      {/* Sessions List */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="text-xs">सक्रिय उपकरणों की सूची जांची जा रही है...</span>
        </div>
      ) : sessions.length === 0 ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          कोई सक्रिय सत्र नहीं मिला।
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => {
            const isConfirming = confirmSessionId === session.id;

            return (
              <div
                key={session.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                  session.is_current
                    ? "bg-primary/[0.03] border-primary/30 dark:border-primary/20 shadow-sm"
                    : "bg-card hover:bg-secondary/20 border-border/70"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Left: Device Info */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center border border-border shrink-0 mt-0.5">
                      {getDeviceIcon(session)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-foreground truncate">
                          {session.device_name}
                        </span>

                        {session.is_current && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>वर्तमान डिवाइस (This Device)</span>
                          </span>
                        )}

                        <span className="text-[10.5px] px-2 py-0.5 rounded-md font-semibold bg-secondary text-muted-foreground border border-border">
                          {session.client_type === "pwa" ? "📱 PWA App" : "🌐 Browser"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{session.os}</span>
                        <span>•</span>
                        <span>{session.browser}</span>
                        <span>•</span>
                        <span className="font-mono text-[11px]">IP: {session.ip_address}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80 pt-0.5">
                        <Clock className="w-3 h-3 text-muted-foreground" />
                        <span>अंतिम सक्रियता: {formatISTDate(session.last_active_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                    {session.is_current ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        सक्रिय सत्र
                      </span>
                    ) : isConfirming ? (
                      <div className="flex items-center gap-2 animate-in fade-in">
                        <button
                          onClick={() => handleRevokeSingle(session.id)}
                          disabled={Boolean(actionLoading)}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                        >
                          {actionLoading === session.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <LogOut className="w-3 h-3" />
                          )}
                          <span>हाँ, लॉगआउट करें</span>
                        </button>
                        <button
                          onClick={() => setConfirmSessionId(null)}
                          disabled={Boolean(actionLoading)}
                          className="px-2.5 py-1.5 rounded-xl bg-secondary text-muted-foreground hover:text-foreground text-xs font-medium border border-border transition-all cursor-pointer"
                        >
                          रद्द करें
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmSessionId(session.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition-all cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>रिमोट लॉगआउट</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Logout of All Other Devices */}
      {otherSessions.length > 0 && (
        <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-muted-foreground">
            अन्य <strong>{otherSessions.length}</strong> डिवाइस में आपका सत्र खुला है। यदि कोई डिवाइस आपकी पहचान का न हो तो तुरंत रिमोट लॉगआउट करें।
          </div>

          {showBulkConfirm ? (
            <div className="flex items-center gap-2 animate-in fade-in shrink-0">
              <button
                onClick={handleRevokeAllOthers}
                disabled={bulkLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {bulkLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>पुष्टि करें: सभी अन्य डिवाइस हटाएं</span>
              </button>
              <button
                onClick={() => setShowBulkConfirm(false)}
                disabled={bulkLoading}
                className="px-3 py-2 rounded-xl bg-secondary text-muted-foreground hover:text-foreground text-xs font-medium border border-border transition-all cursor-pointer"
              >
                रद्द करें
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowBulkConfirm(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-bold transition-all shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>अन्य सभी {otherSessions.length} डिवाइसेज से लॉगआउट करें</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
