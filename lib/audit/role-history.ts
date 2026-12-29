/**
 * Canonical Multi-Role Action History Normalizer & Builder (Zero Imports)
 *
 * Unifies the two legacy `audit_logs` schemas (`lib/audit-logger.ts` and `lib/audit-logs.ts`)
 * plus older `created_at/actor/entity_id` entries so historical records across ALL current
 * and future roles (customer, installer, promoter, salesperson, logistics, dispatch,
 * accountant, external_ca, support, inventory_admin, special_staff, etc.) read uniformly.
 */

export type HistoryRetentionTier = "statutory_8yr" | "operational_1yr" | "ephemeral_90d";

export interface RoleHistoryEvent {
  id: string;
  action: string;
  actor_uid: string;
  actor_role: string;
  actor_label: string;
  entity_type: string;
  entity_id: string;
  parent_lead_id: string | null;
  reason: string | null;
  occurred_at_iso: string;
  retention_tier: HistoryRetentionTier;
  success: boolean;
  metadata: Record<string, any> | null;
}

const STATUTORY_ACTION_RE =
  /(INVOICE|PAYMENT|REFUND|CREDIT_NOTE|COMMISSION|PAYOUT|TDS|ROLE_CHANGE|PRICE|WARRANTY|AMC|CASH|OFFLINE)/i;

export function inferHistoryRetentionTier(action: string): HistoryRetentionTier {
  if (STATUTORY_ACTION_RE.test(action)) return "statutory_8yr";
  if (/(MESSAGE|SENT|VIEW|CLICK|PING)/i.test(action)) return "ephemeral_90d";
  return "operational_1yr";
}

function toIsoSafe(val: unknown): string {
  if (!val) return "";
  if (typeof val === "string") {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? val : new Date(ms).toISOString();
  }
  if (typeof val === "object" && val !== null) {
    const anyVal = val as { toDate?: () => Date; _seconds?: number; seconds?: number };
    if (typeof anyVal.toDate === "function") return anyVal.toDate().toISOString();
    const sec = typeof anyVal._seconds === "number" ? anyVal._seconds : anyVal.seconds;
    if (typeof sec === "number") return new Date(sec * 1000).toISOString();
  }
  return "";
}

export function normalizeAuditLogDoc(id: string, raw: Record<string, any> | undefined): RoleHistoryEvent {
  const d = raw || {};
  const action = String(d.action || "UNKNOWN_ACTION").trim();
  const actorUid = String(d.actor_uid || d.actorUid || d.actor_id || d.actor || "system").trim();
  const actorRole = String(d.actor_role || d.actorRole || (d.actor_email ? "admin" : "system")).trim().toLowerCase();
  const actorLabel = String(d.actor_name || d.actor_email || actorUid).trim();
  const entityType = String(d.entity_type || d.resourceType || d.resource_type || "system").trim();
  const entityId = String(d.entity_id || d.resourceId || d.resource_id || id).trim();
  const parentLeadId = d.parent_lead_id || d.lead_id || (entityType === "lead" ? entityId : null) || null;
  const occurredAtIso = toIsoSafe(d.occurred_at_iso || d.timestamp || d.created_at) || new Date(0).toISOString();
  const tierRaw = d.retention_tier;
  const retentionTier: HistoryRetentionTier =
    tierRaw === "statutory_8yr" || tierRaw === "operational_1yr" || tierRaw === "ephemeral_90d"
      ? tierRaw
      : inferHistoryRetentionTier(action);

  const metadata: Record<string, any> | null =
    d.metadata && typeof d.metadata === "object"
      ? d.metadata
      : d.details && typeof d.details === "object"
      ? d.details
      : d.afterSnapshot && typeof d.afterSnapshot === "object"
      ? { after: d.afterSnapshot, ...(d.beforeSnapshot ? { before: d.beforeSnapshot } : {}) }
      : null;

  return {
    id,
    action,
    actor_uid: actorUid,
    actor_role: actorRole,
    actor_label: actorLabel,
    entity_type: entityType,
    entity_id: entityId,
    parent_lead_id: parentLeadId ? String(parentLeadId) : null,
    reason: d.reason ? String(d.reason) : null,
    occurred_at_iso: occurredAtIso,
    retention_tier: retentionTier,
    success: d.success !== false,
    metadata,
  };
}

export function buildRoleHistoryEntry(input: {
  action: string;
  actorUid: string;
  actorRole: string;
  actorName?: string | null;
  entityType: string;
  entityId: string;
  parentLeadId?: string | null;
  reason?: string | null;
  metadata?: Record<string, any> | null;
  success?: boolean;
}) {
  const nowIso = new Date().toISOString();
  return {
    action: input.action,
    actor_uid: input.actorUid || "system",
    actor_role: String(input.actorRole || "system").toLowerCase(),
    actor_name: input.actorName || null,
    entity_type: input.entityType,
    entity_id: input.entityId,
    parent_lead_id: input.parentLeadId || (input.entityType === "lead" ? input.entityId : null),
    reason: input.reason || null,
    metadata: input.metadata || null,
    success: input.success !== false,
    retention_tier: inferHistoryRetentionTier(input.action),
    occurred_at_iso: nowIso,
    created_at: nowIso,
    timestamp: nowIso,
  };
}
