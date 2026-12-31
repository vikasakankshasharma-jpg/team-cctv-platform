/**
 * Shared client + server helpers for distinguishing Demo / Legacy Trial data
 * from real production records without changing any business logic or pricing math.
 */

export type DemoDataFilter = "all" | "real" | "demo";
export type DemoBadgeKind = "demo" | "legacy" | null;

export interface DemoFlagCarrier {
  id?: string | null;
  leadId?: string | null;
  is_demo?: boolean | null;
  demo_batch?: string | null;
}

export function getDemoKind(record?: DemoFlagCarrier | null): DemoBadgeKind {
  if (!record) return null;
  const id = String(record.id || record.leadId || "");
  const batch = String(record.demo_batch || "");
  if (batch === "legacy_trial_tag_v1") return "legacy";
  if (record.is_demo === true || batch.startsWith("scenario_pack") || id.startsWith("DEMO_")) {
    return "demo";
  }
  return null;
}

export function isDemoRecord(record?: DemoFlagCarrier | null): boolean {
  return getDemoKind(record) !== null;
}

export function matchesDemoFilter(record: DemoFlagCarrier | null | undefined, filter: DemoDataFilter): boolean {
  if (filter === "all") return true;
  const demo = isDemoRecord(record);
  return filter === "demo" ? demo : !demo;
}
