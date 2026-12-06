import crypto from "crypto";
import { adminDb } from "@/lib/firebase-admin";
import { cleanEnvVar, cleanPhoneEnvVar } from "@/lib/env-utils";

export interface LiveGcpTelemetry {
  status: "connected" | "unavailable";
  project_id: string;
  firestore_reads_today: number;
  firestore_writes_today: number;
  firestore_deletes_today: number;
  firestore_reads_mtd: number;
  firestore_writes_mtd: number;
  firestore_deletes_mtd: number;
  firestore_reads_overage_mtd: number;
  firestore_writes_overage_mtd: number;
  firestore_deletes_overage_mtd: number;
  firestore_computed_cost_inr: number;
  storage_bytes: number;
  storage_cost_inr: number;
  maps_requests_mtd: number;
  maps_computed_cost_inr: number;
  cloud_functions_mtd: number;
  cloud_functions_cost_inr: number;
  gcp_total_computed_cost_inr: number;
  fetched_at: string;
  error?: string;
}

export interface LiveMsg91Telemetry {
  connected: boolean;
  prepaid_balance_inr: number | null;
  plan_status: string | null;
  subscription_id: number | null;
}

export interface LiveDatabasePulse {
  total_leads: number;
  total_quotes: number;
  total_audit_logs: number;
  quotes_mtd: number;
  ai_ledger_cost_mtd_inr: number;
  razorpay_mdr_mtd_inr: number;
}

export interface LiveBillingTelemetryBundle {
  gcp: LiveGcpTelemetry;
  msg91: LiveMsg91Telemetry;
  db: LiveDatabasePulse;
}

// Conservative GCP INR pricing constants (approx ₹85 / USD)
const INR_PER_READ_OVERAGE = 5.1 / 100_000;     // $0.06 / 100K reads after 50K/day free
const INR_PER_WRITE_OVERAGE = 15.3 / 100_000;   // $0.18 / 100K writes after 20K/day free
const INR_PER_DELETE_OVERAGE = 1.7 / 100_000;   // $0.02 / 100K deletes after 20K/day free
const INR_PER_CF_OVERAGE = 34 / 1_000_000;      // $0.40 / 1M invocations after 2M/mo free
const INR_PER_STORAGE_GB_OVERAGE = 2.2;         // ~$0.026 / GB after 5GB free
const INR_PER_MAPS_OVERAGE = 0.425;             // ~$5 / 1K geocode after 10K free

let cachedMonitoringToken: { token: string; expiresAtMs: number } | null = null;

async function getMonitoringAccessToken(): Promise<string | null> {
  if (cachedMonitoringToken && Date.now() < cachedMonitoringToken.expiresAtMs - 60_000) {
    return cachedMonitoringToken.token;
  }

  const clientEmail = cleanEnvVar(process.env.FIREBASE_CLIENT_EMAIL);
  const rawKey = process.env.FIREBASE_PRIVATE_KEY;
  if (!clientEmail || !rawKey) return null;

  const privateKey = rawKey.replace(/\\n/g, "\n");
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/monitoring.read",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    })
  ).toString("base64url");

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(privateKey, "base64url");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${header}.${claim}.${signature}`,
    signal: AbortSignal.timeout(4000),
  });

  if (!tokenRes.ok) return null;
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) return null;

  cachedMonitoringToken = {
    token: tokenJson.access_token,
    expiresAtMs: Date.now() + Number(tokenJson.expires_in || 3600) * 1000,
  };
  return tokenJson.access_token;
}

type TimeSeriesResponse = {
  timeSeries?: {
    points?: {
      interval?: { endTime?: string };
      value?: { int64Value?: string; doubleValue?: number };
    }[];
  }[];
};

async function queryMonitoringSeries(
  projectId: string,
  token: string,
  filter: string,
  startIso: string,
  endIso: string,
  alignmentPeriodSec: number,
  aligner: "ALIGN_SUM" | "ALIGN_MEAN" = "ALIGN_SUM"
): Promise<TimeSeriesResponse> {
  const url =
    `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries` +
    `?filter=${encodeURIComponent(filter)}` +
    `&interval.startTime=${encodeURIComponent(startIso)}` +
    `&interval.endTime=${encodeURIComponent(endIso)}` +
    `&aggregation.alignmentPeriod=${alignmentPeriodSec}s` +
    `&aggregation.perSeriesAligner=${aligner}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(4500),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  return (await res.json().catch(() => ({}))) as TimeSeriesResponse;
}

function sumTimeSeriesPoints(json: TimeSeriesResponse): number {
  return (json.timeSeries || []).reduce((acc, series) => {
    const seriesTotal = (series.points || []).reduce((pAcc, pt) => {
      return pAcc + Number(pt.value?.int64Value ?? pt.value?.doubleValue ?? 0);
    }, 0);
    return acc + seriesTotal;
  }, 0);
}

/**
 * Fetches daily-aligned (86400s) buckets across the current month and sums daily overages
 * above the Spark/Always-Free daily quota (e.g., 50K reads/day, 20K writes/day).
 */
async function queryDailyQuotaStats(
  projectId: string,
  token: string,
  filter: string,
  freeDailyAllowance: number,
  monthStartIso: string,
  dayStartIso: string,
  nowIso: string
): Promise<{ today: number; mtdTotal: number; mtdOverage: number }> {
  const [todayRes, dailyRes] = await Promise.all([
    queryMonitoringSeries(
      projectId,
      token,
      filter,
      dayStartIso,
      nowIso,
      Math.max(60, Math.ceil((new Date(nowIso).getTime() - new Date(dayStartIso).getTime()) / 1000)),
      "ALIGN_SUM"
    ),
    queryMonitoringSeries(projectId, token, filter, monthStartIso, nowIso, 86400, "ALIGN_SUM"),
  ]);

  const today = Math.round(sumTimeSeriesPoints(todayRes));

  // Aggregate by day bucket in case multiple timeSeries exist
  const dayBuckets = new Map<string, number>();
  for (const series of dailyRes.timeSeries || []) {
    for (const pt of series.points || []) {
      const bucketKey = (pt.interval?.endTime || "").slice(0, 10) || "day";
      const val = Number(pt.value?.int64Value ?? pt.value?.doubleValue ?? 0);
      dayBuckets.set(bucketKey, (dayBuckets.get(bucketKey) || 0) + val);
    }
  }

  let mtdTotal = 0;
  let mtdOverage = 0;
  for (const val of dayBuckets.values()) {
    const rounded = Math.round(val);
    mtdTotal += rounded;
    if (rounded > freeDailyAllowance) {
      mtdOverage += rounded - freeDailyAllowance;
    }
  }

  // Fallback if bucket alignment missed partial day sum
  if (mtdTotal < today) {
    mtdTotal = today;
    mtdOverage = Math.max(0, today - freeDailyAllowance);
  }

  return { today, mtdTotal, mtdOverage };
}

function getIstMonthAndDayStarts(): { monthStartIso: string; dayStartIso: string; nowIso: string } {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);

  const monthStartIstUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), 1, 0, 0, 0) - istOffsetMs;
  const dayStartIstUtc =
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 0, 0, 0) - istOffsetMs;

  return {
    monthStartIso: new Date(monthStartIstUtc).toISOString(),
    dayStartIso: new Date(dayStartIstUtc).toISOString(),
    nowIso: now.toISOString(),
  };
}

export async function fetchLiveGcpTelemetry(): Promise<LiveGcpTelemetry> {
  const projectId =
    cleanEnvVar(process.env.FIREBASE_PROJECT_ID) ||
    cleanEnvVar(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) ||
    "team-cctv-prod";
  const fetchedAt = new Date().toISOString();

  const unavailable: LiveGcpTelemetry = {
    status: "unavailable",
    project_id: projectId,
    firestore_reads_today: 0,
    firestore_writes_today: 0,
    firestore_deletes_today: 0,
    firestore_reads_mtd: 0,
    firestore_writes_mtd: 0,
    firestore_deletes_mtd: 0,
    firestore_reads_overage_mtd: 0,
    firestore_writes_overage_mtd: 0,
    firestore_deletes_overage_mtd: 0,
    firestore_computed_cost_inr: 0,
    storage_bytes: 0,
    storage_cost_inr: 0,
    maps_requests_mtd: 0,
    maps_computed_cost_inr: 0,
    cloud_functions_mtd: 0,
    cloud_functions_cost_inr: 0,
    gcp_total_computed_cost_inr: 0,
    fetched_at: fetchedAt,
  };

  try {
    const token = await getMonitoringAccessToken();
    if (!token) {
      return { ...unavailable, error: "Missing GCP credentials" };
    }

    const { monthStartIso, dayStartIso, nowIso } = getIstMonthAndDayStarts();
    const mtdPeriodSec = Math.max(60, Math.ceil((new Date(nowIso).getTime() - new Date(monthStartIso).getTime()) / 1000));

    const [reads, writes, deletes, mapsRes, cfRes, storageRes] = await Promise.all([
      queryDailyQuotaStats(projectId, token, 'metric.type="firestore.googleapis.com/document/read_ops_count"', 50000, monthStartIso, dayStartIso, nowIso),
      queryDailyQuotaStats(projectId, token, 'metric.type="firestore.googleapis.com/document/write_ops_count"', 20000, monthStartIso, dayStartIso, nowIso),
      queryDailyQuotaStats(projectId, token, 'metric.type="firestore.googleapis.com/document/delete_ops_count"', 20000, monthStartIso, dayStartIso, nowIso),
      queryMonitoringSeries(
        projectId,
        token,
        'metric.type="serviceruntime.googleapis.com/api/request_count" AND resource.labels.service="maps-backend.googleapis.com"',
        monthStartIso,
        nowIso,
        mtdPeriodSec,
        "ALIGN_SUM"
      ),
      queryMonitoringSeries(
        projectId,
        token,
        'metric.type="cloudfunctions.googleapis.com/function/execution_count"',
        monthStartIso,
        nowIso,
        mtdPeriodSec,
        "ALIGN_SUM"
      ),
      queryMonitoringSeries(
        projectId,
        token,
        'metric.type="storage.googleapis.com/storage/total_bytes"',
        new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
        nowIso,
        86400,
        "ALIGN_MEAN"
      ).catch(() => ({ timeSeries: [] })),
    ]);

    const mapsMtd = Math.round(sumTimeSeriesPoints(mapsRes));
    const cfMtd = Math.round(sumTimeSeriesPoints(cfRes));

    // Take latest mean bytes across buckets
    let storageBytes = 0;
    for (const s of storageRes.timeSeries || []) {
      const latestPt = s.points?.[0];
      storageBytes += Number(latestPt?.value?.doubleValue ?? latestPt?.value?.int64Value ?? 0);
    }

    const firestoreCost =
      reads.mtdOverage * INR_PER_READ_OVERAGE +
      writes.mtdOverage * INR_PER_WRITE_OVERAGE +
      deletes.mtdOverage * INR_PER_DELETE_OVERAGE;
    const cfCost = Math.max(0, cfMtd - 2_000_000) * INR_PER_CF_OVERAGE;
    const storageGb = storageBytes / (1024 * 1024 * 1024);
    const storageCost = Math.max(0, storageGb - 5) * INR_PER_STORAGE_GB_OVERAGE;
    const mapsCost = Math.max(0, mapsMtd - 10_000) * INR_PER_MAPS_OVERAGE;

    const round2 = (n: number) => Math.round(n * 100) / 100;
    const gcpTotal = round2(firestoreCost + cfCost + storageCost + mapsCost);

    return {
      status: "connected",
      project_id: projectId,
      firestore_reads_today: reads.today,
      firestore_writes_today: writes.today,
      firestore_deletes_today: deletes.today,
      firestore_reads_mtd: reads.mtdTotal,
      firestore_writes_mtd: writes.mtdTotal,
      firestore_deletes_mtd: deletes.mtdTotal,
      firestore_reads_overage_mtd: reads.mtdOverage,
      firestore_writes_overage_mtd: writes.mtdOverage,
      firestore_deletes_overage_mtd: deletes.mtdOverage,
      firestore_computed_cost_inr: round2(firestoreCost),
      storage_bytes: Math.round(storageBytes),
      storage_cost_inr: round2(storageCost),
      maps_requests_mtd: mapsMtd,
      maps_computed_cost_inr: round2(mapsCost),
      cloud_functions_mtd: cfMtd,
      cloud_functions_cost_inr: round2(cfCost),
      gcp_total_computed_cost_inr: gcpTotal,
      fetched_at: fetchedAt,
    };
  } catch (err: unknown) {
    return {
      ...unavailable,
      error: err instanceof Error ? err.message : "Monitoring unavailable",
    };
  }
}

export async function fetchLiveMsg91Telemetry(): Promise<LiveMsg91Telemetry> {
  const authKey = cleanEnvVar(process.env.MSG91_AUTH_KEY);
  const fromNumber = cleanPhoneEnvVar(process.env.MSG91_WHATSAPP_NUMBER);

  if (!authKey || !fromNumber) {
    return { connected: false, prepaid_balance_inr: null, plan_status: null, subscription_id: null };
  }

  try {
    const res = await fetch("https://control.msg91.com/api/v5/subscriptions/fetchPrepaidBalance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authkey: authKey,
      },
      body: JSON.stringify({
        integrated_number: fromNumber,
        service: "whatsapp",
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return { connected: false, prepaid_balance_inr: null, plan_status: null, subscription_id: null };
    }

    const json = (await res.json().catch(() => ({}))) as {
      status?: string;
      data?: { prepaid_balance?: number; plan_status?: string; subscription_id?: number };
    };

    if (json.status !== "success" || !json.data) {
      return { connected: false, prepaid_balance_inr: null, plan_status: null, subscription_id: null };
    }

    return {
      connected: true,
      prepaid_balance_inr: Number(json.data.prepaid_balance ?? 0),
      plan_status: json.data.plan_status ?? null,
      subscription_id: json.data.subscription_id ?? null,
    };
  } catch {
    return { connected: false, prepaid_balance_inr: null, plan_status: null, subscription_id: null };
  }
}

export async function fetchLiveDatabasePulse(): Promise<LiveDatabasePulse> {
  const { monthStartIso } = getIstMonthAndDayStarts();
  try {
    const [leadsSnap, quotesSnap, auditsSnap, quotesMtdSnap, ledgerSnap, paymentsSnap] = await Promise.all([
      adminDb.collection("leads").count().get(),
      adminDb.collection("quotes").count().get(),
      adminDb.collection("audit_logs").count().get(),
      adminDb.collection("quotes").where("created_at", ">=", monthStartIso).count().get().catch(() => null),
      adminDb.collection("ai_usage_ledger").where("created_at", ">=", monthStartIso).limit(200).get().catch(() => null),
      adminDb.collection("payment_history").where("created_at", ">=", monthStartIso).limit(200).get().catch(() => null),
    ]);

    let aiLedgerCost = 0;
    ledgerSnap?.docs.forEach((d) => {
      aiLedgerCost += Number(d.data()?.estimated_cost_inr || 0);
    });

    let razorpayMdr = 0;
    paymentsSnap?.docs.forEach((d) => {
      razorpayMdr += Number(d.data()?.razorpay_fee || 0);
    });

    return {
      total_leads: leadsSnap.data().count,
      total_quotes: quotesSnap.data().count,
      total_audit_logs: auditsSnap.data().count,
      quotes_mtd: quotesMtdSnap ? quotesMtdSnap.data().count : 0,
      ai_ledger_cost_mtd_inr: Math.round(aiLedgerCost * 100) / 100,
      razorpay_mdr_mtd_inr: Math.round(razorpayMdr * 100) / 100,
    };
  } catch {
    return {
      total_leads: 0,
      total_quotes: 0,
      total_audit_logs: 0,
      quotes_mtd: 0,
      ai_ledger_cost_mtd_inr: 0,
      razorpay_mdr_mtd_inr: 0,
    };
  }
}

export async function fetchLiveBillingTelemetry(): Promise<LiveBillingTelemetryBundle> {
  const [gcp, msg91, db] = await Promise.all([
    fetchLiveGcpTelemetry(),
    fetchLiveMsg91Telemetry(),
    fetchLiveDatabasePulse(),
  ]);
  return { gcp, msg91, db };
}
