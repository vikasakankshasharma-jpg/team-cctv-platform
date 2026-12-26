/**
 * @file lib/geo/subareas.ts
 * @description Zero-cost, zero-AI India Post sub-office noise filter & classifier.
 * Pure TypeScript module (zero Next/Firebase imports) — 100% unit-testable.
 * Separates genuine village/area post offices (S.O. / B.O.) from single-building
 * government/institutional extension counters so admins only see meaningful sub-areas.
 */

export type SubOfficeKind = "area" | "village" | "head" | "building_noise";

export interface ClassifiedPostOffice {
  name: string;
  type: string;
  delivery: boolean;
  kind: SubOfficeKind;
}

const NOISE_OFFICE_PATTERNS = [
  /\bextn\.?\s*counter\b/i,
  /\bextension\s*counter\b/i,
  /\btraining\s*cent(?:er|re)\b/i,
  /\bhigh\s*court\b/i,
  /\bsupreme\s*court\b/i,
  /\bcourt\b/i,
  /\bsecretariat\b/i,
  /\bvidhan\s*sabha\b/i,
  /\bsansad\s*marg\b/i,
  /\bsansadiya\s*soudh\b/i,
  /\belection\s*commission\b/i,
  /\bbhaw?an\b/i,
  /\braj\s*bhaw?an\b/i,
  /\bcollectorate\b/i,
  /\bmedical\s*college\b/i,
  /\bhospital\b/i,
  /\bair\s*port\b/i,
  /\brml\b/i,
  /\bagcr\b/i,
  /\bc\.?\s*g\.?\s*o\.?\s*complex\b/i,
  /\bngt\b/i,
  /\bcat\s+extension\b/i,
  /\bbaroda\s*house\b/i,
  /\buniversity\b/i,
  /\bcampus\b/i,
];

/**
 * Classifies an India Post office name & type so admins see real neighborhoods/villages
 * instead of single-building counters like "Supreme Court So" or "Training Center Mansarowar So".
 */
export function classifyPostOffice(
  rawName: string,
  rawType: string = "",
  delivery: boolean = false
): ClassifiedPostOffice {
  const name = String(rawName || "").trim();
  const type = String(rawType || "").trim();

  if (NOISE_OFFICE_PATTERNS.some((re) => re.test(name))) {
    return { name, type, delivery, kind: "building_noise" };
  }
  if (/\bb\.?\s*o\.?\b/i.test(name) || /branch/i.test(type)) {
    // Some datasets mark every office as "Branch Post Office", so distinguish real B.O. suffix
    if (/\bb\.?\s*o\.?$/i.test(name) || /\bb\.?\s*o\.?\b/i.test(name)) {
      return { name, type, delivery, kind: "village" };
    }
  }
  if (/\bg\.?\s*p\.?\s*o\.?\b|\bh\.?\s*o\.?\b/i.test(name) || /head post office/i.test(type)) {
    return { name, type, delivery, kind: "head" };
  }
  return { name, type, delivery, kind: "area" };
}

export function partitionPostOffices(
  offices: Array<{ name: string; type?: string; delivery?: boolean }>
): { clean: ClassifiedPostOffice[]; noise: ClassifiedPostOffice[] } {
  const seen = new Set<string>();
  const clean: ClassifiedPostOffice[] = [];
  const noise: ClassifiedPostOffice[] = [];

  for (const item of offices) {
    const cleanName = String(item?.name || "").trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const classified = classifyPostOffice(cleanName, item.type || "", Boolean(item.delivery));
    if (classified.kind === "building_noise") {
      noise.push(classified);
    } else {
      clean.push(classified);
    }
  }

  return { clean, noise };
}
