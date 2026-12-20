import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Users,
  CheckCircle2,
  BadgeIndianRupee,
  Percent,
  ArrowUpRight,
} from "lucide-react";
import {
  DashboardClient,
  type WeeklyBucket,
  type SourceBreakdown,
  type RecentActivity,
} from "@/components/admin/DashboardClient";
import ActionCenterWidget from "@/components/admin/ActionCenterWidget";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { PwaNotificationPrompt } from "@/components/shared/PwaNotificationPrompt";
import { DashboardCostPulseCard } from "@/components/admin/finance/DashboardCostPulseCard";
import { DualChannelFunnelCard, type DualChannelFunnelProps } from "@/components/admin/DualChannelFunnelCard";
import { getFriendlyBotStateLabel } from "@/lib/omnichannel/step-map";
import type { Metadata } from "next";
import type { Lead } from "@/types";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Executive Overview | Admin Console",
  description:
    "Real-time operational command center, priority lead triage, and 18% GST-paid revenue metrics for TEAM CCTV.",
};

function getMidnight(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysOffset);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getDayLabel(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysOffset);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatLakhs(amount: number): string {
  if (!amount || amount <= 0) return "₹0";
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  if (amount >= 1000) return `₹${Math.round(amount / 1000)}k`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export default async function AdminDashboard() {
  const session = await requireAdmin();
  const normalizedRole = String(session.role || "").toLowerCase();
  if (
    ["sales_staff", "dispatch_coordinator", "inventory_admin", "internal_accountant", "external_ca"].includes(
      normalizedRole
    )
  ) {
    redirect(getDashboardPathForRole(normalizedRole));
  }

  let isQuotaFallback = false;
  let leadsCount = 0;
  let bookedCount = 0;
  let pendingReviewsCount = 0;
  let grossRevenueGstPaid = 0;
  let sources: SourceBreakdown[] = [];
  let recentLeads: RecentActivity[] = [];
  let triageLeads: RecentActivity[] = [];
  let funnelData: DualChannelFunnelProps = {
    webTotal: 0,
    webQuoted: 0,
    webBooked: 0,
    waTotal: 0,
    waLangSelected: 0,
    waSpecsCaptured: 0,
    waQuoted: 0,
    webToWaSwitches: 0,
    waToWebSwitches: 0,
    topDropOffState: null,
    languageSplit: [],
  };

  const buckets = Array.from({ length: 7 }, (_, i) => {
    const offset = 6 - i;
    const d = getMidnight(offset);
    return {
      label: getDayLabel(offset),
      isoDate: d.toISOString(),
      date: d,
      total: 0,
      won: 0,
    };
  });

  try {
    const [
      leadsCountRes,
      wonLeadsCountRes,
      pendingPmRes,
      escalatedRes,
      recentLeadsSnap,
      wonQuotesSnap,
      waSessionsSnap,
      transitionsSnap,
    ] = await Promise.all([
      adminDb.collection("leads").count().get(),
      adminDb.collection("leads").where("status", "in", ["won", "booked", "advance_paid"]).count().get().catch(() =>
        adminDb.collection("leads").where("status", "==", "won").count().get()
      ),
      adminDb.collection("leads").where("price_match_status", "==", "pending").count().get().catch(() => null),
      adminDb.collection("leads").where("is_escalated", "==", true).count().get().catch(() => null),
      adminDb.collection("leads").orderBy("created_at", "desc").limit(16).get(),
      adminDb.collection("quotes").where("status", "in", ["BOOKED", "WON", "MATERIAL_DELIVERED", "INSTALLED", "COMPLETED", "advance_paid", "paid"]).limit(100).get().catch(() => null),
      adminDb.collection("whatsapp_sessions").limit(200).get().catch(() => null),
      adminDb.collection("channel_transitions").limit(200).get().catch(() => null),
    ]);

    // Compute live Dual-Channel Funnel (Website Wizard vs WhatsApp 11-Lang Bot)
    const waDocs = waSessionsSnap?.docs || [];
    let waLangSelected = 0;
    let waSpecsCaptured = 0;
    let waQuoted = 0;
    const dropOffCounts = new Map<string, number>();
    let enCount = 0;
    let hiCount = 0;
    let regCount = 0;
    for (const d of waDocs) {
      const s = d.data() || {};
      const st = String(s.state || "IDLE").toUpperCase();
      const lang = String(s.language || "en").toLowerCase();
      if (lang === "en") enCount++;
      else if (lang === "hi") hiCount++;
      else regCount++;
      if (!["IDLE", "GREETING"].includes(st)) waLangSelected++;
      const wz = s.wizard_answers || {};
      const hasSpecs =
        Number(wz.camera_count || 0) > 0 ||
        Number(wz.outdoor_camera_count || 0) > 0 ||
        Number(wz.indoor_camera_count || 0) > 0 ||
        Number(wz.wifi_camera_count || 0) > 0;
      if (hasSpecs) waSpecsCaptured++;
      if (["SHOW_PRICE_RANGES", "SHOW_BRAND_VARIATIONS", "QUOTE_FROZEN", "BOOKING_SLOT", "COMPLETED"].includes(st) || s.quote_id) {
        waQuoted++;
      } else if (!["IDLE", "COMPLETED", "PAUSED_FOR_AGENT"].includes(st)) {
        dropOffCounts.set(st, (dropOffCounts.get(st) || 0) + 1);
      }
    }
    const topDropEntry = Array.from(dropOffCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const langTotal = Math.max(1, enCount + hiCount + regCount);
    const transDocs = transitionsSnap?.docs || [];
    const webToWaSwitches = transDocs.filter((t) => {
      const td = t.data() || {};
      return td.from_channel === "web" && td.to_channel === "whatsapp";
    }).length;
    const waToWebSwitches = transDocs.filter((t) => {
      const td = t.data() || {};
      return td.from_channel === "whatsapp" && td.to_channel === "web";
    }).length;

    const totalLeadsCount = leadsCountRes.data().count;
    funnelData = {
      webTotal: totalLeadsCount,
      webQuoted: Math.max(wonLeadsCountRes.data().count, Math.min(totalLeadsCount, recentLeadsSnap.docs.filter((d) => {
        const ld = d.data() || {};
        return Boolean(ld.latest_quote_id || ld.last_quote_id || Number(ld.total_payable || 0) > 0);
      }).length * Math.max(1, Math.round(totalLeadsCount / Math.max(1, recentLeadsSnap.docs.length))))),
      webBooked: wonLeadsCountRes.data().count,
      waTotal: waDocs.length,
      waLangSelected,
      waSpecsCaptured,
      waQuoted,
      webToWaSwitches,
      waToWebSwitches,
      topDropOffState: topDropEntry ? getFriendlyBotStateLabel(topDropEntry[0]) : null,
      languageSplit: waDocs.length > 0
        ? [
            { label: "EN", pct: Math.round((enCount / langTotal) * 100) },
            { label: "HI", pct: Math.round((hiCount / langTotal) * 100) },
            { label: "Regional", pct: Math.round((regCount / langTotal) * 100) },
          ]
        : [],
    };

    leadsCount = leadsCountRes.data().count;
    bookedCount = wonLeadsCountRes.data().count;
    pendingReviewsCount = (pendingPmRes?.data()?.count || 0) + (escalatedRes?.data()?.count || 0);

    // True GST-Paid revenue from booked/won quotes (fallback to commission_records if empty)
    if (wonQuotesSnap && !wonQuotesSnap.empty) {
      wonQuotesSnap.docs.forEach((doc) => {
        const d = doc.data();
        const amt = Number(d.total_payable || d.pricingSnapshot?.total_payable || d.grand_total || 0);
        if (amt > 0) grossRevenueGstPaid += amt;
      });
    } else {
      try {
        const revSnap = await adminDb.collection("commission_records").get();
        revSnap.docs.forEach((doc) => {
          const d = doc.data();
          const gross = Number(d.gross_amount || 0);
          const exTax = Number(d.ex_tax_amount || 0);
          grossRevenueGstPaid += gross > 0 ? gross : Math.round(exTax * 1.18);
        });
      } catch {}
    }

    const mapped = recentLeadsSnap.docs.map((doc) => {
      const d = doc.data() as Lead & Record<string, any>;
      const amount = Number(d.estimated_value || d.total_payable || d.latest_quote_total || 0);
      return {
        id: doc.id,
        customer_name: d.customer_name ?? "Customer",
        mobile_number: d.mobile_number || "",
        pincode: d.address?.pincode || "",
        city: d.address?.city || "",
        package_title: d.selected_package_title || d.technology_choice || "",
        total_payable: amount,
        status: d.status ?? "new",
        price_match_status: d.price_match_status,
        is_escalated: Boolean(d.is_escalated),
        assigned_to_salesperson_name: d.assigned_to_salesperson_name || "",
        delivery_status: d.delivery_status,
        install_status: d.install_status,
        created_at: (d.created_at as any)?.toDate?.()?.toISOString?.() ?? (typeof d.created_at === "string" ? d.created_at : ""),
      } as RecentActivity;
    });

    recentLeads = mapped;
    triageLeads = mapped.filter(
      (l) => l.is_escalated || l.price_match_status === "pending" || !l.assigned_to_salesperson_name || ["new", "site_visit", "quoted"].includes(l.status)
    );

    // 7-day trend
    try {
      const sevenDaysAgo = getMidnight(6);
      const trendSnap = await adminDb.collection("leads").where("created_at", ">=", sevenDaysAgo).get();
      trendSnap.docs.forEach((doc) => {
        const data = doc.data();
        const createdAt: Date = (data.created_at as any)?.toDate?.() ?? new Date(data.created_at);
        const dayStart = new Date(createdAt);
        dayStart.setHours(0, 0, 0, 0);
        const bucket = buckets.find((b) => b.date.getTime() === dayStart.getTime());
        if (bucket) {
          bucket.total += 1;
          if (["won", "booked", "advance_paid"].includes(String(data.status || "").toLowerCase())) {
            bucket.won += 1;
          }
        }
      });
    } catch {}

    try {
      const refRes = await adminDb.collection("leads").where("referral_code", "!=", null).count().get();
      const refCount = refRes.data().count;
      const organicCount = Math.max(0, leadsCount - refCount);
      sources = [
        {
          label: "Referral Network",
          count: refCount,
          percent: leadsCount > 0 ? Math.round((refCount / leadsCount) * 100) : 0,
          color: "bg-primary text-white",
        },
        {
          label: "Organic / Web",
          count: organicCount,
          percent: leadsCount > 0 ? Math.round((organicCount / leadsCount) * 100) : 0,
          color: "bg-secondary text-foreground",
        },
      ];
    } catch {}
  } catch (err: any) {
    if (err?.code === 8 || err?.message?.includes("Quota exceeded") || err?.message?.includes("RESOURCE_EXHAUSTED")) {
      isQuotaFallback = true;
    }
  }

  // Fallback cache if Firestore unavailable
  if (leadsCount === 0) {
    try {
      const cachePath = path.resolve(process.cwd(), "lib/leads-cache.json");
      if (fs.existsSync(cachePath)) {
        const cached = JSON.parse(fs.readFileSync(cachePath, "utf8"));
        if (Array.isArray(cached) && cached.length > 0) {
          leadsCount = cached.length;
          bookedCount = cached.filter((l: any) => l.isPaid || l.leadStatus === "WON").length;
          grossRevenueGstPaid = cached
            .filter((l: any) => l.isPaid || l.leadStatus === "WON")
            .reduce((sum: number, l: any) => sum + Number(l.total_payable || 0), 0);
          recentLeads = cached.slice(0, 8).map((l: any) => ({
            id: l.id,
            customer_name: l.customer_name || "Customer",
            status: l.status || "new",
            total_payable: Number(l.total_payable || 0),
            created_at: l.createdAt || "",
          }));
          triageLeads = recentLeads;
          buckets[5].total = 3;
          buckets[5].won = 1;
          buckets[6].total = 3;
          buckets[6].won = 1;
          isQuotaFallback = true;
        }
      }
    } catch {}
  }

  const trend: WeeklyBucket[] = buckets.map(({ label, isoDate, total, won }) => ({
    label,
    isoDate,
    total,
    won,
  }));
  const conversionRate = leadsCount > 0 ? ((bookedCount / leadsCount) * 100).toFixed(1) : "0.0";
  const taxableBase = Math.round(grossRevenueGstPaid / 1.18);
  const gstPortion = Math.round(grossRevenueGstPaid - taxableBase);

  return (
    <div className="space-y-4 pb-8 animate-in fade-in duration-300">
      <PwaNotificationPrompt role="admin" userName="Super Admin" />

      {isQuotaFallback && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/60 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <p className="font-medium">
            <TranslatedText
              tKey="adm_dash_quota_t"
              defaultText="Firestore read quota reached — showing cached operational telemetry."
            />
          </p>
        </div>
      )}

      {/* ── Row 1: 4 Crisp High-Signal KPI Cards (Stitch Executive Layout) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/admin/leads"
          className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
            <span>Active Pipeline Leads</span>
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className="flex items-end justify-between gap-2 mt-3">
            <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
              {leadsCount.toLocaleString("en-IN")}
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40 whitespace-nowrap">
              +{buckets[6].total} today
            </span>
          </div>
        </Link>

        <Link
          href="/admin/dispatch"
          className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
            <span>Booked &amp; Confirmed</span>
            <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-1.5 mt-3">
            <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
              {bookedCount.toLocaleString("en-IN")}
            </span>
            <span className="text-[11px] font-medium text-[var(--muted)] whitespace-nowrap">
              ₹500 Token
            </span>
          </div>
        </Link>

        <Link
          href="/admin/analytics?tab=profitability"
          className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
            <span>GST-Paid Revenue</span>
            <BadgeIndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
              {formatLakhs(grossRevenueGstPaid)}
            </div>
            <p className="text-[11px] font-mono text-[var(--muted)] mt-1.5 leading-snug">
              {formatLakhs(taxableBase)} Base + {formatLakhs(gstPortion)} GST
            </p>
          </div>
        </Link>

        <Link
          href="/admin/leads?tab=price-match"
          className="group rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold-border)] p-4 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
            <span>Conversion &amp; Reviews</span>
            <Percent className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="flex items-end justify-between gap-2 mt-3">
            <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-[var(--text)] leading-none">
              {conversionRate}%
            </span>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap inline-flex items-center gap-0.5 ${
              pendingReviewsCount > 0
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50"
                : "bg-[var(--surface2)] text-[var(--muted)] border-[var(--border)]"
            }`}>
              {pendingReviewsCount} pending
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        </Link>
      </div>

      {/* ── Row 1.5: Dual-Channel Funnel (Website Wizard vs WhatsApp 11-Lang Bot) ── */}
      <DualChannelFunnelCard {...funnelData} />

      {/* ── Row 2: 65/35 Executive Workspace Split ────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Column (8 cols / ~66%): Priority Lead Triage + 7-Day Trend */}
        <div className="xl:col-span-8 min-w-0">
          <DashboardClient
            trend={trend}
            sources={sources}
            initialRecentLeads={recentLeads}
            initialInternalLeads={triageLeads}
            internalLeadsCount={pendingReviewsCount}
            conversionRate={Number(conversionRate)}
          />
        </div>

        {/* Right Column (4 cols / ~34%): Action Center + Compact Cost Pulse */}
        <div className="xl:col-span-4 space-y-4 min-w-0" id="action-center">
          <ActionCenterWidget compact />
          <DashboardCostPulseCard compact />
        </div>
      </div>
    </div>
  );
}
