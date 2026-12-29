export interface QuoteRefCandidate {
  id: string;
  data: () => Record<string, any> | undefined;
}

/**
 * Pure helper for /admin/leads snapshot loading.
 *
 * When a newer or revised quote (e.g. a cable/topology revision generated today)
 * references an older parent lead that fell outside the top-N newest `leads` query,
 * treating that quote as a "standalone" row strips its location/PIN, Hub badge,
 * payment/site-visit status, and WhatsApp session context — and creates a duplicate row.
 *
 * Returns unique parent lead IDs that should be batch-fetched via `adminDb.getAll(...)`,
 * skipping:
 *  - quotes already paired with a loaded lead (`handledQuoteIds`)
 *  - quotes whose parent lead is already loaded (`loadedLeadIds`)
 *  - quotes with no parent lead pointer
 *  - legacy self-referencing dangling quotes where `parentLeadId === quote.id`
 */
export function collectMissingParentLeadIds(
  quotesDocs: QuoteRefCandidate[],
  loadedLeadIds: Set<string>,
  handledQuoteIds: Set<string>,
  maxFetch = 50
): { parentLeadIds: string[]; newestQuoteByParentLeadId: Map<string, { id: string; data: Record<string, any> }> } {
  const seen = new Set<string>();
  const parentLeadIds: string[] = [];
  const newestQuoteByParentLeadId = new Map<string, { id: string; data: Record<string, any> }>();

  for (const qDoc of quotesDocs) {
    if (handledQuoteIds.has(qDoc.id)) continue;
    const qData = qDoc.data() || {};
    const parentLeadId = String(qData.lead_id || qData.leadId || "").trim();
    if (!parentLeadId) continue;
    if (loadedLeadIds.has(parentLeadId)) continue;
    if (parentLeadId === qDoc.id) continue;

    if (!newestQuoteByParentLeadId.has(parentLeadId)) {
      newestQuoteByParentLeadId.set(parentLeadId, { id: qDoc.id, data: qData });
    }
    if (!seen.has(parentLeadId) && parentLeadIds.length < maxFetch) {
      seen.add(parentLeadId);
      parentLeadIds.push(parentLeadId);
    }
  }

  return { parentLeadIds, newestQuoteByParentLeadId };
}
