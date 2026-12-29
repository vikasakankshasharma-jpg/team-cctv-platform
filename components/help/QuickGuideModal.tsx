"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Play, ChevronLeft, ChevronRight, Info } from "lucide-react";
import type { PageHelpGuide } from "@/lib/help/help-types";
import { HelpIcon, HELP_TONE_CLASSES } from "./HelpIcon";
import { useI18nStore } from "@/lib/i18n/store";
import { useTourDictionary } from "@/lib/i18n/tour-translations";
import {
  setQuickGuideDismissed,
  setTourSkipAll,
  syncHelpPreferenceToServer,
} from "@/lib/tour/tour-storage";
import { trackTourEvent } from "@/lib/analytics/tour-analytics";

interface QuickGuideModalProps {
  guide: PageHelpGuide;
  open: boolean;
  onClose: () => void;
  /** Initial checked state for "Don't show on next visit" */
  defaultDontShowAgain?: boolean;
  /** Optional callback to launch the interactive spotlight tour instead */
  onLaunchSpotlight?: () => void;
}

export function QuickGuideModal({
  guide,
  open,
  onClose,
  defaultDontShowAgain = false,
  onLaunchSpotlight,
}: QuickGuideModalProps) {
  const { locale } = useI18nStore();
  const dict = useTourDictionary(locale);
  const [slideIndex, setSlideIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(defaultDontShowAgain);
  const [showDemoInfo, setShowDemoInfo] = useState(false);

  const tr = useCallback(
    (key: string | undefined, fallback: string): string => {
      if (key && dict && dict[key]) return dict[key];
      return fallback;
    },
    [dict],
  );

  useEffect(() => {
    if (!open) return;
    setSlideIndex(0);
    setShowDemoInfo(false);
    setDontShowAgain(defaultDontShowAgain);
    trackTourEvent({
      type: "tour_started",
      pageId: guide.pageId,
      contextKey: "story-guide",
      stepId: guide.slides[0]?.id,
    });
  }, [open, guide.pageId, guide.slides, defaultDontShowAgain]);

  // Body scroll lock while modal is visible
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const totalSlides = guide.slides.length;
  const slide = guide.slides[slideIndex];
  const isFirst = slideIndex === 0;
  const isLast = slideIndex >= totalSlides - 1;

  const finishAndClose = useCallback(
    (reason: "completed" | "skipped") => {
      if (dontShowAgain) {
        setQuickGuideDismissed(guide.pageId, true);
        syncHelpPreferenceToServer({ dismissPageId: guide.pageId });
      }
      trackTourEvent(
        reason === "completed"
          ? {
              type: "tour_completed",
              pageId: guide.pageId,
              contextKey: "story-guide",
              totalSteps: totalSlides,
            }
          : {
              type: "tour_skipped",
              pageId: guide.pageId,
              contextKey: "story-guide",
              stepId: slide?.id,
              stepIndex: slideIndex,
              totalSteps: totalSlides,
            },
      );
      onClose();
    },
    [dontShowAgain, guide.pageId, totalSlides, slide?.id, slideIndex, onClose],
  );

  const handleTurnOffAll = useCallback(() => {
    setTourSkipAll(true);
    setQuickGuideDismissed(guide.pageId, true);
    syncHelpPreferenceToServer({ skipAll: true, dismissPageId: guide.pageId });
    trackTourEvent({
      type: "tour_skip_all",
      pageId: guide.pageId,
      contextKey: "story-guide",
      stepId: slide?.id,
    });
    onClose();
  }, [guide.pageId, slide?.id, onClose]);

  const handleNext = useCallback(() => {
    if (isLast) {
      finishAndClose("completed");
    } else {
      const next = slideIndex + 1;
      setSlideIndex(next);
      setShowDemoInfo(false);
      trackTourEvent({
        type: "tour_step_viewed",
        pageId: guide.pageId,
        contextKey: "story-guide",
        stepId: guide.slides[next]?.id || `slide-${next}`,
        stepIndex: next,
        totalSteps: totalSlides,
      });
    }
  }, [isLast, slideIndex, finishAndClose, guide.pageId, guide.slides, totalSlides]);

  const handleBack = useCallback(() => {
    if (isFirst) return;
    setSlideIndex((i) => Math.max(0, i - 1));
    setShowDemoInfo(false);
  }, [isFirst]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finishAndClose("skipped");
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft") handleBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finishAndClose, handleNext, handleBack]);

  if (!open || !slide || typeof document === "undefined") return null;

  const badgeText = tr(
    slide.badgeKey,
    slide.badge || `${tr("qg_label", "Quick Guide")} · ${slideIndex + 1} / ${totalSlides}`,
  );
  const titleText = tr(slide.titleKey, slide.title);
  const subtitleText = slide.subtitle ? tr(slide.subtitleKey, slide.subtitle) : "";
  const demo = guide.demoVideo;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] bg-slate-900/55 supports-[backdrop-filter]:backdrop-blur-[3px] overflow-y-auto p-3 sm:p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) finishAndClose("skipped");
      }}
    >
      <div className="min-h-full flex items-center justify-center py-2">
      {/* Stitch-faithful centered Story card: pinned header + scrollable body + pinned footer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titleText}
        className="w-full max-w-[392px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] rounded-2xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* PINNED HEADER — Story progress bars + Badge + Close */}
        <div className="shrink-0 px-4 pt-3.5 pb-2.5 sm:px-5 sm:pt-4 border-b border-transparent">
          <div className="flex items-center gap-1.5 mb-3" role="tablist" aria-label="Guide slides">
            {guide.slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === slideIndex}
                onClick={() => {
                  setSlideIndex(idx);
                  setShowDemoInfo(false);
                }}
                aria-label={`Slide ${idx + 1} of ${totalSlides}`}
                className="flex-1 h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700 cursor-pointer"
              >
                <span
                  className={`block h-full rounded-full transition-all duration-200 ${
                    idx <= slideIndex ? "w-full bg-[#0057D9]" : "w-0"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-blue-950/60 text-[#0057D9] dark:text-blue-300 text-[10.5px] font-bold tracking-wider uppercase">
              {badgeText}
            </span>

            <button
              type="button"
              onClick={() => finishAndClose("skipped")}
              aria-label={tr("qg_close", "Close quick guide")}
              className="w-10 h-10 -mr-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* SCROLLABLE MIDDLE BODY — Only this area ever scrolls on tiny screens */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 sm:px-5">
          <h3 className="text-[18px] sm:text-[20px] font-extrabold tracking-tight text-[#111827] dark:text-white leading-snug">
            {titleText}
          </h3>
          {subtitleText && (
            <p className="mt-1 text-xs sm:text-[13px] text-[#4B5563] dark:text-slate-400 leading-snug">
              {subtitleText}
            </p>
          )}

          {/* Visual Slide Content */}
          {slide.layout === "grid-2x2" ? (
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              {slide.items.map((item, idx) => (
                <div
                  key={`${slide.id}-${idx}`}
                  className="rounded-xl border border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#181F2C] p-3 flex flex-col gap-1.5"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      HELP_TONE_CLASSES[item.tone || "blue"]
                    }`}
                  >
                    <HelpIcon name={item.icon} className="w-4 h-4" />
                  </div>
                  <div className="text-[13px] font-bold text-[#111827] dark:text-white leading-tight">
                    {tr(item.titleKey, item.title)}
                  </div>
                  <div className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-snug">
                    {tr(item.hintKey, item.hint)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              {slide.items.map((item, idx) => (
                <div
                  key={`${slide.id}-${idx}`}
                  className="rounded-xl border border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#181F2C] p-3 flex items-start gap-3"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      HELP_TONE_CLASSES[item.tone || "blue"]
                    }`}
                  >
                    <HelpIcon name={item.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#111827] dark:text-white leading-snug">
                      {tr(item.titleKey, item.title)}
                    </div>
                    <div className="text-[11.5px] text-[#4B5563] dark:text-slate-400 leading-snug mt-0.5">
                      {tr(item.hintKey, item.hint)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Optional Demo Video Slot (zero initial bytes — loads only on tap) */}
          {demo && (
            <div className="mt-3.5 flex flex-col items-center gap-2">
              {demo.url ? (
                showDemoInfo ? (
                  <div className="w-full rounded-xl overflow-hidden border border-[#E2E6ED] dark:border-slate-700 bg-black aspect-video">
                    {demo.url.includes("youtube.com") || demo.url.includes("youtu.be") ? (
                      <iframe
                        src={demo.url}
                        title={tr(demo.labelKey, demo.label)}
                        className="w-full h-full"
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video
                        src={demo.url}
                        poster={demo.posterUrl}
                        controls
                        autoPlay
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDemoInfo(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-[#0057D9] dark:text-blue-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{tr(demo.labelKey, demo.label)}</span>
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDemoInfo((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-[#0057D9] dark:text-blue-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {tr(demo.labelKey, demo.label)} ({tr("qg_optional", "Optional")})
                    </span>
                  </button>
                  {showDemoInfo && (
                    <div className="w-full rounded-lg bg-[#F1F3F6] dark:bg-slate-800/80 px-3 py-2 text-[11px] text-[#4B5563] dark:text-slate-300 flex items-start gap-2">
                      <Info className="w-3.5 h-3.5 text-[#0057D9] shrink-0 mt-0.5" />
                      <span>{demo.comingSoonNote}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {onLaunchSpotlight && (
            <div className="mt-2.5 text-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLaunchSpotlight();
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-[#0057D9] dark:text-slate-400 underline underline-offset-2 cursor-pointer"
              >
                {tr("qg_spotlight_link", "Point at each item on screen instead →")}
              </button>
            </div>
          )}
        </div>

        {/* PINNED STICKY FOOTER — NEVER clipped or scrolled away */}
        <div className="shrink-0 border-t border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#121721] px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <label className="inline-flex items-center gap-2 text-[#4B5563] dark:text-slate-300 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0057D9] focus:ring-[#0057D9] accent-[#0057D9] cursor-pointer"
              />
              <span>{tr("qg_dont_show_next", "Don't show on next visit")}</span>
            </label>

            <button
              type="button"
              onClick={handleTurnOffAll}
              className="text-[11px] font-medium text-[#6B7280] hover:text-[#111827] dark:text-slate-400 dark:hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              {tr("qg_turn_off_all", "Turn off all guides")}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBack}
              disabled={isFirst}
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-[#CBD2DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{tr("qg_back", "Back")}</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0057D9] hover:bg-[#0044AD] active:scale-[0.98] text-sm font-bold text-white shadow-sm transition-all inline-flex items-center justify-center gap-1 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0057D9] focus:ring-offset-2"
            >
              <span>
                {isLast ? tr("qg_done", "Got It") : tr("qg_next", "Next")}
              </span>
              {!isLast && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>,
    document.body
  );
}
