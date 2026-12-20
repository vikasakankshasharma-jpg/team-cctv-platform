import Link from "next/link";
import { Globe, MessageCircle, ArrowRight } from "lucide-react";

export interface DualChannelFunnelProps {
  webTotal: number;
  webQuoted: number;
  webBooked: number;
  waTotal: number;
  waLangSelected: number;
  waSpecsCaptured: number;
  waQuoted: number;
  webToWaSwitches: number;
  waToWebSwitches: number;
  topDropOffState: string | null;
  languageSplit: { label: string; pct: number }[];
}

export function DualChannelFunnelCard({
  webTotal,
  webQuoted,
  webBooked,
  waTotal,
  waLangSelected,
  waSpecsCaptured,
  waQuoted,
  webToWaSwitches,
  waToWebSwitches,
  topDropOffState,
  languageSplit,
}: DualChannelFunnelProps) {
  const pct = (num: number, den: number) =>
    den > 0 ? Math.min(100, Math.round((num / den) * 1000) / 10) : 0;

  return (
    <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
            Dual-Channel Quotation Funnel (Website vs. WhatsApp)
          </h2>
          <p className="text-xs text-[#64748B] dark:text-zinc-400">
            Live step conversion across self-serve Web Wizard and 11-language WhatsApp Bot
          </p>
        </div>
        <Link
          href="/admin/wizard"
          className="text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
        >
          Open Tooling Studio <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Website Wizard Funnel */}
        <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-white">
              <Globe className="w-4 h-4 text-[#0057D9]" /> Website Wizard Tool
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              WEB CONFIGURATOR
            </span>
          </div>

          {[
            { label: "Total Web Journeys", count: webTotal, p: 100 },
            { label: "Generated Brand Matrix Quote", count: webQuoted, p: pct(webQuoted, webTotal) },
            { label: "Booked ₹500 Token", count: webBooked, p: pct(webBooked, webTotal) },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#475569] dark:text-zinc-300 font-medium">{row.label}</span>
                <span className="font-mono font-semibold text-[#0F172A] dark:text-white tabular-nums">
                  {row.count} <span className="text-[#64748B] font-normal">({row.p}%)</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0057D9]"
                  style={{ width: `${Math.max(row.count > 0 ? 3 : 0, row.p)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* WhatsApp 11-Language Bot Funnel */}
        <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-white">
              <MessageCircle className="w-4 h-4 text-[#0F7B4D]" /> WhatsApp 11-Language Bot
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              WHATSAPP FLOW
            </span>
          </div>

          {[
            { label: "Sessions Started", count: waTotal, p: 100 },
            { label: "Language Selected (1–11)", count: waLangSelected, p: pct(waLangSelected, waTotal) },
            { label: "Specs Captured", count: waSpecsCaptured, p: pct(waSpecsCaptured, waTotal) },
            { label: "Quote / PDF Reached", count: waQuoted, p: pct(waQuoted, waTotal) },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#475569] dark:text-zinc-300 font-medium">{row.label}</span>
                <span className="font-mono font-semibold text-[#0F172A] dark:text-white tabular-nums">
                  {row.count} <span className="text-[#64748B] font-normal">({row.p}%)</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F7B4D]"
                  style={{ width: `${Math.max(row.count > 0 ? 3 : 0, row.p)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Summary Strip */}
      <div className="pt-3 border-t border-[#E2E6ED] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[#475569] dark:text-zinc-300">
            Handoffs:{" "}
            <strong className="font-mono text-[#0057D9] dark:text-blue-400">{webToWaSwitches} Web → WA</strong>
            {" · "}
            <strong className="font-mono text-[#0F7B4D] dark:text-emerald-400">{waToWebSwitches} WA → Web</strong>
          </span>
          {topDropOffState && (
            <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold text-[11px] whitespace-nowrap">
              Top WA drop-off: {topDropOffState}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {languageSplit.map((lang) => (
            <span key={lang.label} className="text-[11px] text-[#64748B] dark:text-zinc-400 font-medium">
              {lang.label}: <span className="font-mono font-semibold text-[#0F172A] dark:text-white">{lang.pct}%</span>
            </span>
          ))}
          <Link
            href="/admin/leads?tab=handoffs"
            className="font-semibold text-[#0057D9] dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            Handoff Ledger →
          </Link>
        </div>
      </div>
    </div>
  );
}
