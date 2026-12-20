/**
 * Shared detector for distraction-free Paid Ads landing mode
 * (`?utm_source=ads|meta|google`, `?utm_medium=cpc`, or `?mode=ads`).
 */
export function isAdsQuery(
  params?:
    | { get: (key: string) => string | null }
    | Record<string, string | string[] | undefined>
    | null
): boolean {
  if (!params) return false;

  const readParam = (key: string): string => {
    if (typeof (params as { get?: unknown }).get === "function") {
      return ((params as { get: (k: string) => string | null }).get(key) || "").toLowerCase();
    }
    const raw = (params as Record<string, string | string[] | undefined>)[key];
    return typeof raw === "string" ? raw.toLowerCase() : "";
  };

  const mode = readParam("mode");
  const utmSource = readParam("utm_source");
  const utmMedium = readParam("utm_medium");

  return (
    mode === "ads" ||
    utmSource === "ads" ||
    utmSource === "meta" ||
    utmSource === "google" ||
    utmMedium === "cpc"
  );
}
