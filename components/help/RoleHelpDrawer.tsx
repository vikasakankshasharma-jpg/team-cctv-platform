"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import {
  HelpCircle,
  X,
  Play,
  Search,
  AlertTriangle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import type { HelpRole } from "@/lib/help/help-types";
import {
  ALL_HELP_ROLES,
  HELP_ROLE_META,
  getGuidesForRole,
  mapSessionRoleToHelpRole,
  resolvePageHelp,
} from "@/lib/help/help-registry";
import { HelpIcon } from "./HelpIcon";
import { QuickGuideModal } from "./QuickGuideModal";
import {
  hydrateHelpPreferencesFromServerOnce,
  isQuickGuideDismissed,
  resetAllGuides,
  setQuickGuideDismissed,
  syncHelpPreferenceToServer,
} from "@/lib/tour/tour-storage";

interface RoleHelpDrawerProps {
  /** Raw session role (e.g., "super_admin", "sales_staff", "installer", "partner") */
  userRole?: string | null;
  /** Optional explicit role override */
  helpRole?: HelpRole;
  /** Show compact icon-only pill on mobile headers */
  compact?: boolean;
  /** Allow switching preview across all roles (default true for admin/staff) */
  allowRolePreview?: boolean;
  /** Show a slim non-blocking first-visit banner chip (never blocks clicks!) */
  showFirstVisitChip?: boolean;
  /** Optional custom CSS class on trigger button */
  className?: string;
}

function pulseElement(selector: string): boolean {
  if (typeof document === "undefined") return false;
  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  const prevTransition = el.style.transition;
  el.style.transition = "outline 0.2s ease";
  el.style.outline = "3px solid #0057D9";
  el.style.outlineOffset = "4px";
  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOutlineOffset;
    el.style.transition = prevTransition;
  }, 2600);
  return true;
}

export function RoleHelpDrawer({
  userRole,
  helpRole,
  compact = false,
  allowRolePreview = false,
  showFirstVisitChip = false,
  className = "",
}: RoleHelpDrawerProps) {
  const pathname = usePathname() || "/";
  const derivedRole: HelpRole = helpRole || mapSessionRoleToHelpRole(userRole);
  const currentGuide = useMemo(
    () => resolvePageHelp(pathname, derivedRole),
    [pathname, derivedRole],
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [previewRole, setPreviewRole] = useState<HelpRole | null>(null);
  const [firstVisitVisible, setFirstVisitVisible] = useState(false);
  const [autoGuideEnabled, setAutoGuideEnabled] = useState(true);
  const [demoToast, setDemoToast] = useState<string | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    let active = true;
    hydrateHelpPreferencesFromServerOnce().then(() => {
      if (!active) return;
      const dismissed = isQuickGuideDismissed(currentGuide.pageId);
      setAutoGuideEnabled(!dismissed);
      if (showFirstVisitChip && !dismissed) {
        setFirstVisitVisible(true);
      }
    });
    return () => {
      active = false;
    };
  }, [currentGuide.pageId, showFirstVisitChip]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const activeRole: HelpRole = previewRole || derivedRole;
  const displayedGuide = useMemo(() => {
    if (!previewRole || previewRole === derivedRole) return currentGuide;
    const roleGuides = getGuidesForRole(previewRole);
    return roleGuides[0] || currentGuide;
  }, [previewRole, derivedRole, currentGuide]);

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return displayedGuide.actions;
    return displayedGuide.actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.whatItDoes.toLowerCase().includes(q) ||
        a.nextStep.toLowerCase().includes(q) ||
        (a.warning || "").toLowerCase().includes(q),
    );
  }, [displayedGuide.actions, query]);

  const handleToggleAutoGuide = () => {
    const next = !autoGuideEnabled;
    setAutoGuideEnabled(next);
    if (next) {
      resetAllGuides();
      syncHelpPreferenceToServer({ resetAll: true });
    } else {
      setQuickGuideDismissed(currentGuide.pageId, true);
      syncHelpPreferenceToServer({ dismissPageId: currentGuide.pageId });
      setFirstVisitVisible(false);
    }
  };

  const handleDismissChip = () => {
    setFirstVisitVisible(false);
    setQuickGuideDismissed(currentGuide.pageId, true);
    syncHelpPreferenceToServer({ dismissPageId: currentGuide.pageId });
    setAutoGuideEnabled(false);
  };

  const roleMeta = HELP_ROLE_META[activeRole];

  return (
    <>
      {/* Trigger Button in Header */}
      <button
        type="button"
        onClick={() => {
          setPreviewRole(null);
          setQuery("");
          setDrawerOpen(true);
        }}
        aria-label="Open page help and quick guide"
        title="Page Help & Button Guide"
        className={`inline-flex items-center justify-center gap-1.5 h-[34px] ${
          compact ? "px-2.5" : "px-3"
        } rounded-lg border border-[#0057D9]/25 dark:border-blue-500/30 bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${className}`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        {!compact && <span>Help</span>}
      </button>

      {/* Optional Slim Non-Blocking First-Visit Chip (never blocks real clicks!) */}
      {showFirstVisitChip && firstVisitVisible && !drawerOpen && !guideOpen && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:max-w-md z-[60] rounded-xl bg-white dark:bg-[#121721] border border-[#0057D9]/30 dark:border-blue-800 shadow-lg px-3.5 py-2.5 flex items-center gap-2.5"
        >
          <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/60 text-[#0057D9] flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#111827] dark:text-white truncate">
              New to {currentGuide.title}?
            </p>
            <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
              {currentGuide.slides.length}-slide guide · won&apos;t show again if dismissed
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFirstVisitVisible(false);
              setGuideOpen(true);
            }}
            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-[11px] font-bold cursor-pointer"
          >
            10s Guide
          </button>
          <button
            type="button"
            onClick={handleDismissChip}
            aria-label="Don't show again"
            title="Don't show again"
            className="shrink-0 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Slide-Over Role Help Drawer (matches Stitch desktop screen) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[9990] flex justify-end bg-slate-900/35 supports-[backdrop-filter]:backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`${displayedGuide.title} Help`}
            className="w-full max-w-[400px] h-full bg-white dark:bg-[#121721] border-l border-[#E2E6ED] dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
          >
            {/* Drawer Header */}
            <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-[#E2E6ED] dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${roleMeta.badgeClass}`}
                  >
                    {roleMeta.label} Guide
                  </span>
                  <h2 className="mt-1.5 text-[18px] font-extrabold text-[#111827] dark:text-white leading-tight truncate">
                    {displayedGuide.title}
                  </h2>
                  {displayedGuide.subtitle && (
                    <p className="mt-0.5 text-xs text-[#4B5563] dark:text-slate-400 leading-snug">
                      {displayedGuide.subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close help drawer"
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick action strip */}
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setGuideOpen(true);
                  }}
                  className="flex-1 min-h-[36px] px-3 rounded-lg border border-[#E2E6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#EFF6FF] hover:border-[#0057D9]/40 text-xs font-semibold text-[#111827] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-3 h-3 text-[#0057D9] fill-current" />
                  <span>{displayedGuide.slides.length}-Slide Quick Guide</span>
                </button>

                {displayedGuide.demoVideo && (
                  <button
                    type="button"
                    onClick={() => {
                      if (displayedGuide.demoVideo?.url) {
                        setVideoOpen(true);
                      } else {
                        setDemoToast(
                          displayedGuide.demoVideo?.comingSoonNote ||
                            "Short walkthrough video is coming soon.",
                        );
                      }
                    }}
                    className="flex-1 min-h-[36px] px-3 rounded-lg border border-[#E2E6ED] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Play className="w-3 h-3 text-[#0F7B4D] fill-current" />
                    <span>Watch {displayedGuide.demoVideo.durationSec}s Demo</span>
                  </button>
                )}
              </div>

              {demoToast && (
                <div className="mt-2 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 px-2.5 py-1.5 text-[11px] text-[#0057D9] dark:text-blue-300 flex items-start justify-between gap-2">
                  <span>{demoToast}</span>
                  <button
                    type="button"
                    onClick={() => setDemoToast(null)}
                    className="text-blue-500 hover:text-blue-700 shrink-0 cursor-pointer"
                    aria-label="Dismiss note"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Search */}
              <div className="mt-3 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a button or rule..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E2E6ED] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#181F2C] text-xs text-[#111827] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0057D9]"
                />
              </div>
            </div>

            {/* Scrollable Action Cards */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-2.5">
              {filteredActions.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-slate-400 text-center py-6">
                  No matching button guide for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                filteredActions.map((action) => (
                  <div
                    key={action.id}
                    className="rounded-xl border border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#181F2C] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/60 text-[#0057D9] dark:text-blue-300 flex items-center justify-center shrink-0">
                        <HelpIcon name={action.icon} className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[13px] font-bold text-[#111827] dark:text-white leading-tight">
                        {action.label}
                      </span>
                    </div>

                    <p className="text-[11.5px] text-[#4B5563] dark:text-slate-300 leading-snug">
                      <strong className="text-[#111827] dark:text-white">What it does:</strong>{" "}
                      {action.whatItDoes}
                    </p>
                    <p className="text-[11.5px] text-[#4B5563] dark:text-slate-300 leading-snug">
                      <strong className="text-[#111827] dark:text-white">Next step:</strong>{" "}
                      {action.nextStep}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      {action.warning ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFFBEB] dark:bg-amber-950/50 border border-[#FCD34D]/60 text-[#B45309] dark:text-amber-300 text-[10.5px] font-bold">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{action.warning}</span>
                        </span>
                      ) : (
                        <span />
                      )}

                      {action.tourTarget && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = action.tourTarget!;
                            setDrawerOpen(false);
                            window.setTimeout(() => {
                              pulseElement(target);
                            }, 180);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0057D9] dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <span>Show me</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="shrink-0 border-t border-[#E2E6ED] dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0E14] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#111827] dark:text-white">
                  Show quick guide on first visit
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoGuideEnabled}
                  onClick={handleToggleAutoGuide}
                  className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    autoGuideEnabled ? "bg-[#0057D9]" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                      autoGuideEnabled ? "left-[20px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              {allowRolePreview && (
                <div>
                  <p className="text-[10.5px] font-semibold text-[#6B7280] dark:text-slate-400 mb-1.5">
                    Browse guide by role:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_HELP_ROLES.map((roleKey) => {
                      const active = activeRole === roleKey;
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={() => {
                            setPreviewRole(roleKey === derivedRole ? null : roleKey);
                            setQuery("");
                          }}
                          className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#EFF6FF] border-[#0057D9]/40 text-[#0057D9] dark:bg-blue-950/60 dark:text-blue-300"
                              : "bg-white dark:bg-[#121721] border-[#E2E6ED] dark:border-slate-800 text-[#4B5563] dark:text-slate-400 hover:text-[#111827]"
                          }`}
                        >
                          {HELP_ROLE_META[roleKey].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Companion Story Modal */}
      <QuickGuideModal
        guide={displayedGuide}
        open={guideOpen}
        onClose={() => {
          setGuideOpen(false);
          if (isQuickGuideDismissed(currentGuide.pageId)) {
            setAutoGuideEnabled(false);
            setFirstVisitVisible(false);
          }
        }}
      />

      {/* Inline Demo Video Player Modal (loads strictly on tap) */}
      {videoOpen && displayedGuide.demoVideo?.url && (
        <div
          className="fixed inset-0 z-[9999] bg-black/75 supports-[backdrop-filter]:backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={displayedGuide.demoVideo.label}
            className="w-full max-w-3xl rounded-2xl bg-[#0F172A] border border-slate-700 shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-white">
              <span className="text-xs sm:text-sm font-bold truncate">
                {displayedGuide.demoVideo.label} · {displayedGuide.title}
              </span>
              <button
                type="button"
                onClick={() => setVideoOpen(false)}
                aria-label="Close video"
                className="w-8 h-8 rounded-full hover:bg-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full aspect-video bg-black">
              <video
                src={displayedGuide.demoVideo.url}
                poster={displayedGuide.demoVideo.posterUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
