import fs from "fs";
import path from "path";
import { adminDb } from "@/lib/firebase-admin";
import { getFriendlyBotStateLabel } from "@/lib/omnichannel/step-map";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import { getIstMonthKey } from "@/lib/scale/pan-india-schema";
import { buildRollupDocId } from "@/lib/scale/kpi-rollups";
import type { WeeklyBucket, SourceBreakdown, RecentActivity } from "@/components/admin/DashboardClient";
import type { DualChannelFunnelProps } from "@/components/admin/DualChannelFunnelCard";
import type { Lead } from "@/types";

export interface AdminOverviewSnapshotPayload {
  leadsCount: number;
  excludedLeadMeta?: {
    rawTotal: number;
    mergedCount: number;
    lostCount: number;
    archivedCount: number;
    demoCount?: number;
    realCount?: number;
  };
  bookedCount: number;
  pendingReviewsCount: number;
  grossRevenueGstPaid: number;
  sources: SourceBreakdown[];
  recentLeads: RecentActivity[];
  triageLeads: RecentActivity[];
  trend: WeeklyBucket[];
  funnelData: DualChannelFunnelProps;
  rollupStats?: {
    period: string;
    monthLeads: number;
    monthIndustrialLeads: number;
    monthRevenueInr: number;
    allTimeIndustrialLeads: number;
    allTimeRevenueInr: number;
    source: "kpi_rollups" | "live_fallback";
  };
  isQuotaFallback: boolean;
  serverTime: string;
}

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

export async function loadAdminOverviewSnapshot(): Promise<{
  payload: AdminOverviewSnapshotPayload;
  etag: string;
}> {
  let isQuotaFallback = false;
  let leadsCount = 0;
  let excludedLeadMeta: AdminOverviewSnapshotPayload["excludedLeadMeta"] = undefined;
  let bookedCount = 0;
  let pendingReviewsCount = 0;
  let grossRevenueGstPaid = 0;
  let sources: SourceBreakdown[] = [];
  let recentLeads: RecentActivity[] = [];
  let triageLeads: RecentActivity[] = [];
  let rollupStats: AdminOverviewSnapshotPayload["rollupStats"] = undefined;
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
    const sevenDaysAgo = getMidnight(6);
    const currentMonthKey = getIstMonthKey();
    const [
      leadsCountRes,
      mergedLeadsCountRes,
      lostLeadsCountRes,
      archivedLeadsCountRes,
      demoLeadsCountRes,
      wonLeadsCountRes,
      pendingPmRes,
      escalatedRes,
      recentLeadsSnap,
      wonQuotesSnap,
      waSessionsSnap,
      transitionsSnap,
      trendSnap,
      refRes,
      allTimeRollupSnap,
      monthRollupSnap,
    ] = await Promise.all([
      adminDb.collection("leads").count().get(),
      adminDb.collection("leads").where("status", "==", "merged").count().get().catch(() => null),
      adminDb.collection("leads").where("status", "==", "lost").count().get().catch(() => null),
      adminDb.collection("leads").where("status", "==", "archived").count().get().catch(() => null),
      adminDb.collection("leads").where("is_demo", "==", true).count().get().catch(() => null),
      adminDb
        .collection("leads")
        .where("status", "in", ["won", "booked", "advance_paid"])
        .count()
        .get()
        .catch(() => adminDb.collection("leads").where("status", "==", "won").count().get()),
      adminDb.collection("leads").where("price_match_status", "==", "pending").count().get().catch(() => null),
      adminDb.collection("leads").where("is_escalated", "==", true).count().get().catch(() => null),
      adminDb.collection("leads").orderBy("created_at", "desc").limit(16).get(),
      adminDb
        .collection("quotes")
        .where("status", "in", ["BOOKED", "WON", "MATERIAL_DELIVERED", "INSTALLED", "COMPLETED", "advance_paid", "paid"])
        .limit(100)
        .get()
        .catch(() => null),
      adminDb.collection("whatsapp_sessions").limit(200).get().catch(() => null),
      adminDb.collection("channel_transitions").limit(200).get().catch(() => null),
      adminDb.collection("leads").where("created_at", ">=", sevenDaysAgo).get().catch(() => null),
      adminDb.collection("leads").where("referral_code", "!=", null).count().get().catch(() => null),
      adminDb.collection("kpi_rollups").doc(buildRollupDocId("global", "all_time")).get().catch(() => null),
      adminDb.collection("kpi_rollups").doc(buildRollupDocId("global", currentMonthKey)).get().catch(() => null),
    ]);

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
      if (
        ["SHOW_PRICE_RANGES", "SHOW_BRAND_VARIATIONS", "QUOTE_FROZEN", "BOOKING_SLOT", "COMPLETED"].includes(st) ||
        s.quote_id
      ) {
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

    const rawLeadsTotal = leadsCountRes.data().count;
    const mergedCount = mergedLeadsCountRes?.data()?.count || 0;
    const lostCount = lostLeadsCountRes?.data()?.count || 0;
    const archivedCount = archivedLeadsCountRes?.data()?.count || 0;
    const rawDemoCount = demoLeadsCountRes?.data()?.count || 0;
    const totalLeadsCount = Math.max(0, rawLeadsTotal - mergedCount - lostCount - archivedCount);
    const demoCount = Math.min(totalLeadsCount, rawDemoCount);
    const realCount = Math.max(0, totalLeadsCount - demoCount);
    excludedLeadMeta = {
      rawTotal: rawLeadsTotal,
      mergedCount,
      lostCount,
      archivedCount,
      demoCount,
      realCount,
    };
    funnelData = {
      webTotal: totalLeadsCount,
      webQuoted: Math.max(
        wonLeadsCountRes.data().count,
        Math.min(
          totalLeadsCount,
          recentLeadsSnap.docs.filter((d) => {
            const ld = d.data() || {};
            return Boolean(ld.latest_quote_id || ld.last_quote_id || Number(ld.total_payable || 0) > 0);
          }).length * Math.max(1, Math.round(totalLeadsCount / Math.max(1, recentLeadsSnap.docs.length)))
        )
      ),
      webBooked: wonLeadsCountRes.data().count,
      waTotal: waDocs.length,
      waLangSelected,
      waSpecsCaptured,
      waQuoted,
      webToWaSwitches,
      waToWebSwitches,
      topDropOffState: topDropEntry ? getFriendlyBotStateLabel(topDropEntry[0]) : null,
      languageSplit:
        waDocs.length > 0
          ? [
              { label: "EN", pct: Math.round((enCount / langTotal) * 100) },
              { label: "HI", pct: Math.round((hiCount / langTotal) * 100) },
              { label: "Regional", pct: Math.round((regCount / langTotal) * 100) },
            ]
          : [],
    };

    leadsCount = totalLeadsCount;
    bookedCount = wonLeadsCountRes.data().count;
    pendingReviewsCount = (pendingPmRes?.data()?.count || 0) + (escalatedRes?.data()?.count || 0);

    const allTimeRollup = allTimeRollupSnap?.exists ? allTimeRollupSnap.data() || {} : null;
    const monthRollup = monthRollupSnap?.exists ? monthRollupSnap.data() || {} : null;

    // Prefer O(1) pre-computed kpi_rollups for Pan-India revenue totals (never truncated by limit(100))
    if (allTimeRollup && Number(allTimeRollup.revenue_inr || 0) > 0) {
      grossRevenueGstPaid = Number(allTimeRollup.revenue_inr);
      rollupStats = {
        period: currentMonthKey,
        monthLeads: Number(monthRollup?.leads_total || 0),
        monthIndustrialLeads: Number(monthRollup?.industrial_leads_total || 0),
        monthRevenueInr: Number(monthRollup?.revenue_inr || 0),
        allTimeIndustrialLeads: Number(allTimeRollup?.industrial_leads_total || 0),
        allTimeRevenueInr: Number(allTimeRollup?.revenue_inr || 0),
        source: "kpi_rollups",
      };
    } else if (wonQuotesSnap && !wonQuotesSnap.empty) {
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
      } catch {
        // Non-blocking
      }
    }

    const mapped = recentLeadsSnap.docs.map((doc) => {
      const d = doc.data() as Lead & Record<string, any>;
      const amount = Number(d.estimated_value || d.total_payable || d.latest_quote_total || 0);
      return toPlainJson({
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
      } as RecentActivity);
    });

    recentLeads = mapped;
    triageLeads = mapped.filter(
      (l) =>
        l.is_escalated ||
        l.price_match_status === "pending" ||
        !l.assigned_to_salesperson_name ||
        ["new", "site_visit", "quoted"].includes(l.status)
    );

    if (trendSnap) {
      trendSnap.docs.forEach((doc) => {
        const data = doc.data();
        const createdAt: Date = (data.created_at as any)?.toDate?.() ?? new Date(data.created_at);
        if (Number.isNaN(createdAt.getTime())) return;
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
    }

    if (refRes) {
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
    }
  } catch (err: any) {
    if (err?.code === 8 || err?.message?.includes("Quota exceeded") || err?.message?.includes("RESOURCE_EXHAUSTED")) {
      isQuotaFallback = true;
    }
  }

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
    } catch {
      // Non-blocking fallback
    }
  }

  const trend: WeeklyBucket[] = buckets.map(({ label, isoDate, total, won }) => ({
    label,
    isoDate,
    total,
    won,
  }));

  const payload: AdminOverviewSnapshotPayload = {
    leadsCount,
    excludedLeadMeta,
    bookedCount,
    pendingReviewsCount,
    grossRevenueGstPaid,
    sources,
    recentLeads,
    triageLeads,
    trend,
    funnelData,
    rollupStats,
    isQuotaFallback,
    serverTime: new Date().toISOString(),
  };

  const etagFingerprint = {
    leadsCount,
    excludedLeadMeta,
    bookedCount,
    pendingReviewsCount,
    grossRevenueGstPaid,
    rollupMonthLeads: rollupStats?.monthLeads || 0,
    rollupInd: rollupStats?.allTimeIndustrialLeads || 0,
    isQuotaFallback,
    trend,
    funnelData,
    recent: recentLeads.map((l) => [l.id, l.status, l.total_payable, l.is_escalated ? 1 : 0, l.assigned_to_salesperson_name || ""]),
  };

  return {
    payload,
    etag: computeSnapshotEtag(etagFingerprint),
  };
}
