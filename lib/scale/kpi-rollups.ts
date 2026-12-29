/**
 * Atomic Zero-Read KPI Rollups (`kpi_rollups/{scope}_{YYYY-MM}`)
 *
 * Keeps Pan-India dashboards, reports, and finance summaries at 1–3 Firestore reads
 * even at 500,000+ leads — zero full-collection scans!
 */

import { getIstMonthKey } from "@/lib/scale/pan-india-schema";

export interface KpiRollupDeltas {
  leads_total?: number;
  industrial_leads_total?: number;
  quotes_total?: number;
  booked_count?: number;
  paid_count?: number;
  revenue_inr?: number;
  amount_paid_inr?: number;
  refunds_inr?: number;
}

export function buildRollupDocId(scopeKey: string, periodKey: string): string {
  const safeScope = String(scopeKey || "global").trim().replace(/[^A-Za-z0-9:_-]/g, "_");
  const safePeriod = String(periodKey || getIstMonthKey()).trim().replace(/[^0-9A-Za-z_-]/g, "_");
  return `${safeScope}__${safePeriod}`;
}

export function listRollupScopes(input: { geo_state?: string | null; hub_id?: string | null }): string[] {
  const scopes = new Set<string>(["global"]);
  const st = String(input.geo_state || "").trim().toUpperCase();
  if (st && st !== "UN") scopes.add(`state_${st}`);
  const hub = String(input.hub_id || "").trim();
  if (hub && hub !== "unassigned") scopes.add(`hub_${hub}`);
  return Array.from(scopes);
}

/**
 * Non-blocking atomic increment into `kpi_rollups` across global, state, and hub scopes
 * for both the IST month (`YYYY-MM`) and `all_time`.
 */
export async function incrementKpiRollups(input: {
  geo_state?: string | null;
  hub_id?: string | null;
  occurredAt?: Date | number | string | null;
  deltas: KpiRollupDeltas;
}): Promise<void> {
  try {
    const entries = Object.entries(input.deltas).filter(([, v]) => typeof v === "number" && v !== 0);
    if (entries.length === 0) return;

    const { adminDb, serverTimestamp, increment } = await import("@/lib/firebase-admin");
    const monthKey = getIstMonthKey(input.occurredAt);
    const scopes = listRollupScopes(input);
    const periods = [monthKey, "all_time"];

    const batch = adminDb.batch();
    for (const scope of scopes) {
      for (const period of periods) {
        const docId = buildRollupDocId(scope, period);
        const ref = adminDb.collection("kpi_rollups").doc(docId);
        const patch: Record<string, any> = {
          scope,
          period,
          updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString(),
        };
        for (const [k, v] of entries) {
          patch[k] = increment(Number(v));
        }
        batch.set(ref, patch, { merge: true });
      }
    }
    await batch.commit();
  } catch (err) {
    console.warn("[kpi-rollups] non-fatal rollup increment error:", err);
  }
}
