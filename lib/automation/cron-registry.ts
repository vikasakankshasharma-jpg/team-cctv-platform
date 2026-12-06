/**
 * @file secure-easy/lib/automation/cron-registry.ts
 * @description Canonical metadata & safe default schedules for all automated platform cron jobs.
 */

export type AutomationFrequency =
  | "every_30m"
  | "hourly"
  | "every_6h"
  | "daily"
  | "twice_daily"
  | "weekly"
  | "manual";

export type AutomationCategory =
  | "Catalog & Pricing"
  | "Customer Messaging"
  | "Operations & Alerts"
  | "Finance & Analytics"
  | "AI & Learning";

export interface AutomationJobDefinition {
  id: string;
  name: string;
  description: string;
  endpoint: string;
  method: "GET" | "POST";
  category: AutomationCategory;
  customerFacing: boolean;
  defaultEnabled: boolean;
  defaultFrequency: AutomationFrequency;
  defaultTimes: string[]; // IST HH:MM slots
  defaultDayOfWeek?: number; // 0 = Sunday .. 6 = Saturday
  allowedFrequencies: AutomationFrequency[];
}

export interface AutomationJobConfig {
  id: string;
  enabled: boolean;
  frequency: AutomationFrequency;
  schedule_times: string[];
  schedule_day_of_week: number;
  quiet_hours_enforced: boolean;
  last_run_at?: string;
  last_run_slot_key?: string;
  last_run_status?: "success" | "warning" | "error" | "skipped";
  last_run_message?: string;
  last_duration_ms?: number;
  updated_at?: string;
  updated_by?: string;
}

export const AUTOMATION_JOBS: AutomationJobDefinition[] = [
  {
    id: "vendor_cctv_sync",
    name: "Vendor Price & Catalog Sync",
    description: "Reconciles vendor catalog snapshot, flags >5% price drift, updates inventory & reverse GST.",
    endpoint: "/api/cron/vendor-cctv-sync",
    method: "GET",
    category: "Catalog & Pricing",
    customerFacing: false,
    defaultEnabled: false,
    defaultFrequency: "weekly",
    defaultTimes: ["03:00"],
    defaultDayOfWeek: 0,
    allowedFrequencies: ["daily", "weekly", "manual"],
  },
  {
    id: "auto_chaser",
    name: "Lead Auto-Chaser (WhatsApp)",
    description: "Follows up with contacted/negotiating leads due today via MSG91 WhatsApp (3-strike limit).",
    endpoint: "/api/cron/auto-chaser",
    method: "GET",
    category: "Customer Messaging",
    customerFacing: true,
    defaultEnabled: true,
    defaultFrequency: "daily",
    defaultTimes: ["15:30"],
    defaultDayOfWeek: 1,
    allowedFrequencies: ["daily", "twice_daily", "weekly", "manual"],
  },
  {
    id: "followups",
    name: "Follow-Up Task Queue",
    description: "Processes pending scheduled follow-up tasks from the CRM queue as they become due.",
    endpoint: "/api/cron/followups",
    method: "POST",
    category: "Customer Messaging",
    customerFacing: true,
    defaultEnabled: true,
    defaultFrequency: "hourly",
    defaultTimes: ["09:00"],
    defaultDayOfWeek: 1,
    allowedFrequencies: ["every_30m", "hourly", "every_6h", "daily", "manual"],
  },
  {
    id: "sla_escalation",
    name: "SLA Breach Escalation",
    description: "Checks new, site-visit, and dispatched leads exceeding SLA deadlines and alerts admins.",
    endpoint: "/api/cron/sla-escalation",
    method: "GET",
    category: "Operations & Alerts",
    customerFacing: false,
    defaultEnabled: true,
    defaultFrequency: "hourly",
    defaultTimes: ["09:30"],
    defaultDayOfWeek: 1,
    allowedFrequencies: ["every_30m", "hourly", "every_6h", "daily", "manual"],
  },
  {
    id: "daily_briefing",
    name: "Executive Daily Briefing",
    description: "Sends morning and evening business KPI summaries (new leads, won deals, jobs) to admin.",
    endpoint: "/api/cron/daily-briefing",
    method: "GET",
    category: "Operations & Alerts",
    customerFacing: false,
    defaultEnabled: true,
    defaultFrequency: "twice_daily",
    defaultTimes: ["08:30", "19:30"],
    defaultDayOfWeek: 1,
    allowedFrequencies: ["daily", "twice_daily", "weekly", "manual"],
  },
  {
    id: "referrals",
    name: "Post-Install Referral & Review",
    description: "Requests reviews & referral shares from customers 48+ hours after job completion.",
    endpoint: "/api/cron/referrals",
    method: "GET",
    category: "Customer Messaging",
    customerFacing: true,
    defaultEnabled: true,
    defaultFrequency: "daily",
    defaultTimes: ["16:30"],
    defaultDayOfWeek: 1,
    allowedFrequencies: ["daily", "weekly", "manual"],
  },
  {
    id: "profitability_snapshot",
    name: "Deal Profitability Snapshot",
    description: "Recalculates net margin, GST, commissions & overheads across active deals for heatmaps.",
    endpoint: "/api/cron/profitability-snapshot",
    method: "POST",
    category: "Finance & Analytics",
    customerFacing: false,
    defaultEnabled: true,
    defaultFrequency: "daily",
    defaultTimes: ["07:30"],
    defaultDayOfWeek: 0,
    allowedFrequencies: ["daily", "weekly", "manual"],
  },
  {
    id: "night_school",
    name: "AI Brain Night-School",
    description: "Reviews downvoted AI answers overnight to improve catalog accuracy (skips in Zero-Cost mode).",
    endpoint: "/api/ai/night-school",
    method: "POST",
    category: "AI & Learning",
    customerFacing: false,
    defaultEnabled: true,
    defaultFrequency: "daily",
    defaultTimes: ["05:30"],
    defaultDayOfWeek: 0,
    allowedFrequencies: ["daily", "weekly", "manual"],
  },
  {
    id: "billing_safety_guard",
    name: "Billing & Quota Safety Guard",
    description: "Every 6h inspects GCP daily Firestore reads/writes (80% early alert), Maps, Resend, and auto-locks Strict ₹0 Mode on breaches.",
    endpoint: "/api/cron/billing-guard",
    method: "GET",
    category: "Finance & Analytics",
    customerFacing: false,
    defaultEnabled: true,
    defaultFrequency: "every_6h",
    defaultTimes: ["00:00", "06:00", "12:00", "18:00"],
    defaultDayOfWeek: 0,
    allowedFrequencies: ["every_30m", "hourly", "every_6h", "daily", "manual"],
  },
];

export const AUTOMATION_JOB_MAP = new Map<string, AutomationJobDefinition>(
  AUTOMATION_JOBS.map((j) => [j.id, j])
);

export function buildDefaultJobConfig(def: AutomationJobDefinition): AutomationJobConfig {
  return {
    id: def.id,
    enabled: def.defaultEnabled,
    frequency: def.defaultFrequency,
    schedule_times: [...def.defaultTimes],
    schedule_day_of_week: def.defaultDayOfWeek ?? 0,
    quiet_hours_enforced: def.customerFacing,
  };
}
