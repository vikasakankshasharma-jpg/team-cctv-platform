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
  maps_requests_mtd: number;
  cloud_functions_mtd: number;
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
}

export interface LiveBillingTelemetryBundle {
  gcp: LiveGcpTelemetry;
  msg91: LiveMsg91Telemetry;
  db: LiveDatabasePulse;
}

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

async function queryMonitoringSum(
  projectId: string,
  token: string,
  filter: string,
  startIso: string,
  endIso: string
): Promise<number> {
  const periodSec = Math.max(60, Math.ceil((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000));
  const url =
    `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries` +
    `?filter=${encodeURIComponent(filter)}` +
    `&interval.startTime=${encodeURIComponent(startIso)}` +
    `&interval.endTime=${encodeURIComponent(endIso)}` +
    `&aggregation.alignmentPeriod=${periodSec}s` +
    `&aggregation.perSeriesAligner=ALIGN_SUM`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(4000),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const json = (await res.json().catch(() => ({}))) as {
    timeSeries?: { points?: { value?: { int64Value?: string; doubleValue?: number } }[] }[];
  };

  return (json.timeSeries || []).reduce((acc, series) => {
    const seriesTotal = (series.points || []).reduce((pAcc, pt) => {
      return pAcc + Number(pt.value?.int64Value ?? pt.value?.doubleValue ?? 0);
    }, 0);
    return acc + seriesTotal;
  }, 0);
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

  try {
    const token = await getMonitoringAccessToken();
    if (!token) {
      return {
        status: "unavailable",
        project_id: projectId,
        firestore_reads_today: 0,
        firestore_writes_today: 0,
        firestore_deletes_today: 0,
        firestore_reads_mtd: 0,
        firestore_writes_mtd: 0,
        firestore_deletes_mtd: 0,
        maps_requests_mtd: 0,
        cloud_functions_mtd: 0,
        fetched_at: fetchedAt,
        error: "Missing GCP credentials",
      };
    }

    const { monthStartIso, dayStartIso, nowIso } = getIstMonthAndDayStarts();

    const [readsToday, writesToday, deletesToday, readsMtd, writesMtd, deletesMtd, mapsMtd, cfMtd] =
      await Promise.all([
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/read_ops_count"', dayStartIso, nowIso),
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/write_ops_count"', dayStartIso, nowIso),
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/delete_ops_count"', dayStartIso, nowIso),
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/read_ops_count"', monthStartIso, nowIso),
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/write_ops_count"', monthStartIso, nowIso),
        queryMonitoringSum(projectId, token, 'metric.type="firestore.googleapis.com/document/delete_ops_count"', monthStartIso, nowIso),
        queryMonitoringSum(
          projectId,
          token,
          'metric.type="serviceruntime.googleapis.com/api/request_count" AND resource.labels.service="maps-backend.googleapis.com"',
          monthStartIso,
          nowIso
        ),
        queryMonitoringSum(projectId, token, 'metric.type="cloudfunctions.googleapis.com/function/execution_count"', monthStartIso, nowIso),
      ]);

    return {
      status: "connected",
      project_id: projectId,
      firestore_reads_today: Math.round(readsToday),
      firestore_writes_today: Math.round(writesToday),
      firestore_deletes_today: Math.round(deletesToday),
      firestore_reads_mtd: Math.round(readsMtd),
      firestore_writes_mtd: Math.round(writesMtd),
      firestore_deletes_mtd: Math.round(deletesMtd),
      maps_requests_mtd: Math.round(mapsMtd),
      cloud_functions_mtd: Math.round(cfMtd),
      fetched_at: fetchedAt,
    };
  } catch (err: unknown) {
    return {
      status: "unavailable",
      project_id: projectId,
      firestore_reads_today: 0,
      firestore_writes_today: 0,
      firestore_deletes_today: 0,
      firestore_reads_mtd: 0,
      firestore_writes_mtd: 0,
      firestore_deletes_mtd: 0,
      maps_requests_mtd: 0,
      cloud_functions_mtd: 0,
      fetched_at: fetchedAt,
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
    const [leadsSnap, quotesSnap, auditsSnap, quotesMtdSnap] = await Promise.all([
      adminDb.collection("leads").count().get(),
      adminDb.collection("quotes").count().get(),
      adminDb.collection("audit_logs").count().get(),
      adminDb.collection("quotes").where("created_at", ">=", monthStartIso).count().get().catch(() => null),
    ]);

    return {
      total_leads: leadsSnap.data().count,
      total_quotes: quotesSnap.data().count,
      total_audit_logs: auditsSnap.data().count,
      quotes_mtd: quotesMtdSnap ? quotesMtdSnap.data().count : 0,
    };
  } catch {
    return { total_leads: 0, total_quotes: 0, total_audit_logs: 0, quotes_mtd: 0 };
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
