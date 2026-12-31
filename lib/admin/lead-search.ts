import type { LeadListRow } from "@/components/admin/leads/LeadPipelineTableClient";

export function cleanMobile10(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function parseAmountShorthand(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, "").toLowerCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|l|lakh)?$/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;
  const suffix = match[2];
  if (suffix === "k") return num * 1000;
  if (suffix === "l" || suffix === "lakh") return num * 100000;
  return num;
}

/**
 * Universal keyword + numeric/amount-range matcher for Admin Customer Journeys.
 * Supports: name, firm, GSTIN, spaced/+91 phone, state, district, city, area, PIN,
 * hub/outstation, IDs, site label, sync code, technology, camera count, status,
 * exact amount (`42661`, `₹42,661`), and ranges (`>30k`, `<15000`, `20k-50k`).
 */
export function matchesLeadSearchQuery(lead: LeadListRow, rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return true;

  // 1. Amount range operators: `>30000`, `>=30k`, `<15k`, `<=20000`, `20000-50000`, `20k-50k`
  const amt = Number(lead.total_payable || 0);
  const rangeMatch = q.match(/^([0-9.,₹\s]+(?:k|l|lakh)?)\s*-\s*([0-9.,₹\s]+(?:k|l|lakh)?)$/i);
  if (rangeMatch) {
    const min = parseAmountShorthand(rangeMatch[1]);
    const max = parseAmountShorthand(rangeMatch[2]);
    if (min !== null && max !== null && max >= min) {
      return amt >= min && amt <= max;
    }
  }
  const cmpMatch = q.match(/^(>=|<=|>|<)\s*(.+)$/);
  if (cmpMatch) {
    const target = parseAmountShorthand(cmpMatch[2]);
    if (target !== null) {
      if (cmpMatch[1] === ">") return amt > target;
      if (cmpMatch[1] === ">=") return amt >= target;
      if (cmpMatch[1] === "<") return amt < target;
      if (cmpMatch[1] === "<=") return amt <= target;
    }
  }

  // 2. Numeric phone / PIN / exact amount matching (ignores +91, spaces, commas, ₹)
  const qLower = q.toLowerCase();
  const qDigits = q.replace(/[^\d]/g, "");
  const isPureNumericish = /^[+\d₹,.\s-]+$/.test(q) && qDigits.length >= 3;
  if (isPureNumericish) {
    const phoneDigits = String(lead.customer_mobile || "").replace(/\D/g, "");
    const pinDigits = String(lead.pincode || "").replace(/\D/g, "");
    const amtDigits = String(Math.round(amt));
    if (phoneDigits.includes(qDigits) || pinDigits.includes(qDigits) || amtDigits.includes(qDigits)) {
      return true;
    }
  }

  // 3. Full text haystack across every useful lead attribute
  const camsText = lead.camera_count ? `${lead.camera_count}c ${lead.camera_count} cam ${lead.camera_count} cameras` : "";
  const zoneText =
    lead.serviceability === "local_hub"
      ? "local hub hub covered"
      : lead.serviceability === "outstation"
      ? "outstation remote waitlist"
      : "";
  const haystack = [
    lead.id,
    lead.leadId,
    lead.quoteId,
    lead.customer_name,
    lead.company_name,
    lead.gstin,
    lead.customer_mobile,
    cleanMobile10(lead.customer_mobile),
    lead.state,
    lead.state_abbr,
    lead.district,
    lead.city,
    lead.area,
    lead.pincode,
    lead.location_label,
    zoneText,
    lead.site_label,
    lead.wa_sync_code,
    lead.selectedPlan,
    lead.technology,
    camsText,
    lead.status,
    lead.leadStatus,
    lead.isPaid ? "paid won booked converted" : "",
    lead.copied_from_lead_id,
    String(Math.round(amt)),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  // Support multi-word AND queries (e.g. "pune wireless" or "jaipur quoted")
  const tokens = qLower.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    const cleanedTok = tok.replace(/[₹,]/g, "");
    return haystack.includes(tok) || (cleanedTok.length >= 2 && haystack.includes(cleanedTok));
  });
}

export function getLeadStageRank(lead: LeadListRow): number {
  if (lead.isPaid) return 6;
  switch (String(lead.leadStatus || lead.status || "").toUpperCase()) {
    case "WON":
    case "PAID":
    case "CONVERTED":
    case "COMPLETED":
    case "INSTALLED":
      return 6;
    case "BOOKED":
      return 5;
    case "SITE_VISIT":
      return 4;
    case "QUOTED":
    case "GENERATED":
    case "PRICE_MATCH_REQUESTED":
      return 3;
    case "PARTIAL":
      return 2;
    case "WHATSAPP_IN_PROGRESS":
      return 1.5;
    default:
      return 1;
  }
}

export interface CustomerGroupRow {
  groupKey: string;
  phone10: string;
  leads: LeadListRow[]; // sorted newest-first
  latestLead: LeadListRow;
  bestLead: LeadListRow;
  totalQuotes: number;
  totalVersions: number;
  minTotal: number;
  maxTotal: number;
  hasUnread: boolean;
  totalUnread: number;
  isAnyPaid: boolean;
}

/**
 * Non-destructive customer grouping by canonical 10-digit phone.
 * Keeps every quote exploration visible inside its customer group without hiding or merging records.
 */
export function groupLeadsByCustomer(rows: LeadListRow[]): CustomerGroupRow[] {
  const map = new Map<string, LeadListRow[]>();
  for (const row of rows) {
    const p10 = cleanMobile10(row.customer_mobile);
    const key = p10 ? `ph_${p10}` : `id_${row.id}`;
    const arr = map.get(key) || [];
    arr.push(row);
    map.set(key, arr);
  }

  const groups: CustomerGroupRow[] = [];
  for (const [groupKey, list] of map.entries()) {
    const sorted = [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    let bestLead = sorted[0];
    let bestRank = getLeadStageRank(bestLead);
    let totalVersions = 0;
    let totalUnread = 0;
    let minTotal = Infinity;
    let maxTotal = 0;
    let isAnyPaid = false;

    for (const l of sorted) {
      const rank = getLeadStageRank(l);
      if (rank > bestRank) {
        bestRank = rank;
        bestLead = l;
      }
      totalVersions += Math.max(1, Number(l.version_count || 1));
      totalUnread += Number(l.wa_unread_count || 0);
      const val = Number(l.total_payable || 0);
      if (val > 0) {
        if (val < minTotal) minTotal = val;
        if (val > maxTotal) maxTotal = val;
      }
      if (l.isPaid) isAnyPaid = true;
    }

    groups.push({
      groupKey,
      phone10: cleanMobile10(sorted[0].customer_mobile),
      leads: sorted,
      latestLead: sorted[0],
      bestLead,
      totalQuotes: sorted.length,
      totalVersions,
      minTotal: Number.isFinite(minTotal) ? minTotal : 0,
      maxTotal,
      hasUnread: totalUnread > 0,
      totalUnread,
      isAnyPaid,
    });
  }

  // Sort groups by latest inquiry timestamp descending
  groups.sort(
    (a, b) => new Date(b.latestLead.createdAt).getTime() - new Date(a.latestLead.createdAt).getTime()
  );
  return groups;
}

export interface SuspectedDuplicatePair {
  aId: string;
  bId: string;
  pincode: string;
  cameraCount: number;
  technology: string;
}

function isPaidOrWonRow(row: LeadListRow): boolean {
  if (row.isPaid) return true;
  const st = String(row.leadStatus || row.status || "").toUpperCase();
  return st === "WON" || st === "PAID" || st === "BOOKED" || st === "CONVERTED" || st === "COMPLETED" || st === "INSTALLED";
}

/**
 * Flags a genuine suspected duplicate ONLY when two unpaid quotes in the same customer group
 * share the exact same 6-digit pincode, camera count, and normalized technology,
 * and neither was deliberately created via "Copy for New Site".
 */
export function findSuspectedDuplicatePair(leads: LeadListRow[]): SuspectedDuplicatePair | null {
  const seen = new Map<string, LeadListRow>();
  for (const row of leads) {
    if (isPaidOrWonRow(row)) continue;
    if (row.copied_from_lead_id) continue;
    const pin = String(row.pincode || "").replace(/\D/g, "");
    const cams = Number(row.camera_count || 0);
    const tech = String(row.technology || "").trim().toUpperCase();
    if (pin.length !== 6 || cams <= 0 || !tech) continue;
    const key = `${pin}|${cams}|${tech}`;
    const existing = seen.get(key);
    if (existing && existing.id !== row.id) {
      return {
        aId: existing.id,
        bId: row.id,
        pincode: pin,
        cameraCount: cams,
        technology: String(existing.technology || row.technology || "").trim(),
      };
    }
    seen.set(key, row);
  }
  return null;
}
