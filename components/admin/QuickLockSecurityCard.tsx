"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  KeyRound,
  Fingerprint,
  Lock,
  Monitor,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import {
  isPlatformBiometricAvailable,
  registerPlatformBiometric,
} from "@/lib/webauthn-client";

export function QuickLockSecurityCard() {
  const { t } = useTranslation();

  const [loading, setLoading] = useState(true);
  const [hasPin, setHasPin] = useState(false);
  const [hasBiometric, setHasBiometric] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [wallboardAwake, setWallboardAwake] = useState(false);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [savingBio, setSavingBio] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      setLoading(true);
      const [res, bioSupported] = await Promise.all([
        fetch("/api/auth/lock-pin", { cache: "no-store" }),
        isPlatformBiometricAvailable(),
      ]);
      setBioAvailable(bioSupported);
      if (res.ok) {
        const data = await res.json();
        setHasPin(Boolean(data.hasPin));
        setHasBiometric(Boolean(data.hasBiometric));
      }
      if (typeof window !== "undefined") {
        setWallboardAwake(window.localStorage.getItem("team_wallboard_awake") === "true");
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const notifyLockTabs = () => {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const ch = new BroadcastChannel("team_cctv_lock_sync");
      ch.postMessage({ type: "SECURITY_UPDATED" });
      ch.close();
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      toast.error(t("sec_err_pin_4", "New PIN must be 4 digits."));
      return;
    }
    if (newPin !== confirmPin) {
      toast.error(t("sec_err_pin_match", "New PIN and confirmation do not match."));
      return;
    }

    setSavingPin(true);
    try {
      const res = await fetch("/api/auth/lock-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set",
          pin: newPin,
          currentPin: hasPin ? currentPin : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save PIN");
      }
      setHasPin(true);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      notifyLockTabs();
      toast.success(t("sec_pin_saved", "4-digit Quick Lock PIN saved securely."));
    } catch (err: any) {
      toast.error(err?.message || "Failed to save PIN");
    } finally {
      setSavingPin(false);
    }
  };

  const handleToggleBiometric = async () => {
    setSavingBio(true);
    try {
      if (hasBiometric) {
        const res = await fetch("/api/auth/lock-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "disable_biometric" }),
        });
        if (!res.ok) throw new Error("Failed to disable biometric unlock");
        setHasBiometric(false);
        notifyLockTabs();
        toast.success(t("sec_bio_disabled", "Biometric unlock disabled."));
      } else {
        const credId = await registerPlatformBiometric("staff@teamcctv.com");
        const res = await fetch("/api/auth/lock-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "register_biometric", credentialId: credId }),
        });
        if (!res.ok) throw new Error("Failed to register biometric credential");
        setHasBiometric(true);
        notifyLockTabs();
        toast.success(t("sec_bio_enabled", "Windows Hello / Biometric unlock enabled!"));
      }
    } catch (err: any) {
      toast.error(err?.message || "Biometric setup failed or was cancelled.");
    } finally {
      setSavingBio(false);
    }
  };

  const handleToggleWallboard = () => {
    const next = !wallboardAwake;
    setWallboardAwake(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("team_wallboard_awake", String(next));
    }
    toast.success(
      next
        ? t("sec_wallboard_on", "Wallboard view enabled: Dashboard & Dispatch stay awake on this PC.")
        : t("sec_wallboard_off", "Wallboard view disabled: Standard role idle lock applies.")
    );
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/80">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0 shadow-sm">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <span>{t("sec_lock_title", "Screen Lock PIN & Biometric Security")}</span>
              {hasPin && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{t("sec_pin_active", "PIN Active")}</span>
                </span>
              )}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                "sec_lock_desc",
                "Protect unattended admin desks with a 4-digit PIN or Windows Hello / Touch ID without losing unsaved work."
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("admin:lock-screen"))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-bold transition-all self-start sm:self-auto cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>{t("sec_lock_now", "Lock Screen Now (Ctrl+Shift+L)")}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>{t("sec_loading", "Loading lock settings...")}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: 4-Digit Quick Lock PIN */}
          <form
            onSubmit={handleSavePin}
            className="p-5 rounded-2xl bg-secondary/30 border border-border space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>
                {hasPin
                  ? t("sec_change_pin", "Change 4-Digit Quick Lock PIN")
                  : t("sec_set_pin", "Set 4-Digit Quick Lock PIN")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hasPin && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase">
                    {t("sec_curr_pin", "Current PIN")}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-center font-mono text-sm tracking-[0.3em] outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">
                  {t("sec_new_pin", "New 4-Digit PIN")}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-center font-mono text-sm tracking-[0.3em] outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">
                  {t("sec_confirm_pin", "Confirm PIN")}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-center font-mono text-sm tracking-[0.3em] outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPin || newPin.length !== 4 || confirmPin.length !== 4}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-all disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {savingPin && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{hasPin ? t("sec_update_pin_btn", "Update Lock PIN") : t("sec_save_pin_btn", "Save Lock PIN")}</span>
            </button>
          </form>

          {/* Right: Windows Hello / Biometric + Wallboard Option */}
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-secondary/30 border border-border flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Fingerprint className="w-4 h-4 text-primary" />
                  <span>{t("sec_bio_title", "Windows Hello / Touch ID Unlock")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {bioAvailable
                    ? t(
                        "sec_bio_avail",
                        "Unlock the locked screen in 0.5s using your device fingerprint, face, or Windows PIN."
                      )
                    : t(
                        "sec_bio_unavail",
                        "Platform biometric hardware was not detected on this browser; use your 4-digit PIN."
                      )}
                </p>
              </div>
              <button
                type="button"
                disabled={!bioAvailable || savingBio}
                onClick={handleToggleBiometric}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-40 ${
                  hasBiometric
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/20"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                }`}
              >
                {savingBio
                  ? "..."
                  : hasBiometric
                  ? t("sec_bio_btn_off", "Disable")
                  : t("sec_bio_btn_on", "Enable")}
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-secondary/30 border border-border flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Monitor className="w-4 h-4 text-primary" />
                  <span>{t("sec_wallboard_title", "Wallboard Mode (This Device)")}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t(
                    "sec_wallboard_desc",
                    "Keep Dashboard & Dispatch monitoring screens awake automatically on dedicated office TVs/monitors."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleWallboard}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  wallboardAwake
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-secondary"
                }`}
              >
                {wallboardAwake ? t("sec_on", "Active") : t("sec_off", "Enable")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
