/**
 * @file lib/gst-state-codes.ts
 * @description Zero-dependency Indian GST 2-digit state code resolver.
 * Safe in client components, server routes, PDF generators, and Node unit tests.
 */

export const INDIAN_STATE_GST_CODES: Record<string, string> = {
  "jammu and kashmir": "01",
  "jammu & kashmir": "01",
  "himachal pradesh": "02",
  punjab: "03",
  chandigarh: "04",
  uttarakhand: "05",
  haryana: "06",
  delhi: "07",
  "new delhi": "07",
  rajasthan: "08",
  "uttar pradesh": "09",
  bihar: "10",
  sikkim: "11",
  "arunachal pradesh": "12",
  nagaland: "13",
  manipur: "14",
  mizoram: "15",
  tripura: "16",
  meghalaya: "17",
  assam: "18",
  "west bengal": "19",
  jharkhand: "20",
  odisha: "21",
  orissa: "21",
  chhattisgarh: "22",
  "madhya pradesh": "23",
  gujarat: "24",
  "daman and diu": "25",
  "dadra and nagar haveli": "26",
  "dadra and nagar haveli and daman and diu": "26",
  maharashtra: "27",
  "andhra pradesh": "37",
  karnataka: "29",
  goa: "30",
  lakshadweep: "31",
  kerala: "32",
  "tamil nadu": "33",
  puducherry: "34",
  pondicherry: "34",
  "andaman and nicobar islands": "35",
  telangana: "36",
  ladakh: "38",
};

/**
 * Resolves the 2-digit Indian GST State Code from GSTIN, explicit numeric code,
 * or full state name, falling back to `fallbackCode` only if genuinely unknown.
 */
export function getIndianStateCode(
  stateNameOrCode?: unknown,
  gstin?: unknown,
  fallbackCode = "08"
): string {
  const g = String(gstin ?? "").trim();
  if (/^\d{2}[A-Z0-9]{13}$/i.test(g) || /^\d{2}/.test(g)) {
    const code = g.slice(0, 2);
    if (/^\d{2}$/.test(code)) return code;
  }
  const raw = String(stateNameOrCode ?? "").trim();
  if (/^\d{2}$/.test(raw)) return raw;
  if (raw) {
    const mapped = INDIAN_STATE_GST_CODES[raw.toLowerCase()];
    if (mapped) return mapped;
  }
  return fallbackCode;
}
