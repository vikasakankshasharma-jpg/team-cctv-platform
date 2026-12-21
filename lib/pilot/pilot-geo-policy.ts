/**
 * @file lib/pilot/pilot-geo-policy.ts
 * @description Phase 7.4 Service-Area Eligibility Guard (Jaipur Pilot Policy V1).
 * Defines the explicit governed allowlist of serviceable urban pincodes.
 * NOTE: This is a service-area eligibility guard, not physical geo-location verification.
 */

export const PILOT_GEO_POLICY_V1 = Object.freeze({
  policyVersion: "PILOT_GEO_POLICY_V1",
  region: "Jaipur Urban",
  effectiveDate: "2026-11-14",
  serviceDescription: "Controlled Jaipur Urban CCTV Installation Pilot",
});

/**
 * Explicit Governed Allowlist for Jaipur Controlled Pilot.
 * Avoids fragile mathematical numeric ranges.
 */
export const JAIPUR_PILOT_PINCODES: readonly string[] = Object.freeze([
  "302001", // Jaipur G.P.O., M.I. Road, Ajmeri Gate
  "302002", // Tripolia Bazar, Kishanpole
  "302003", // Jaipur City, Ramganj, Ghat Gate
  "302004", // Jawahar Nagar, Raja Park, Tilak Nagar
  "302005", // Rajasthan Secretariat, Lal Kothi
  "302006", // Jaipur R.S., Civil Lines, Hasanpura
  "302012", // Jhotwara, Niwaru Road, Khatipura
  "302013", // Vishwakarma Industrial Area (VKIA), Harmada
  "302015", // Gandhi Nagar, Bajaj Nagar, Tonk Phatak
  "302016", // Shastri Nagar, Bani Park
  "302017", // Malviya Nagar, WTP, Jawahar Circle
  "302018", // Durgapura, Gopalpura Bypass
  "302019", // Shyam Nagar, Sodala
  "302020", // Mansarovar Sector 1-12
  "302021", // Vaishali Nagar, Chitrakoot
  "302022", // Sitapura Industrial Area
  "302026", // Bhankrota, Ajmer Expressway
  "302028", // Amer S.O.
  "302029", // Sanganer Bazar, Airport
  "302031", // Jamdoli, Agra Road
  "302033", // Pratap Nagar Sector 11
  "302034", // Panchyawala, Sirsi Road
  "302039", // Murlipura, Vidhyadhar Nagar
]);

export interface ServiceAreaEligibilityResult {
  eligible: boolean;
  code: "AUTHORIZED" | "UNAUTHORIZED" | "INVALID_FORMAT";
  pincode: string;
  reason?: string;
}

/**
 * Validates whether a customer pincode is within the authorized Jaipur pilot service area.
 */
export function validateServiceAreaEligibility(
  rawPincode: string | number | undefined | null
): ServiceAreaEligibilityResult {
  const pincode = String(rawPincode || "").trim();

  // 1. Format check: Must be exactly 6 Indian numeric digits
  if (!/^\d{6}$/.test(pincode)) {
    return {
      eligible: false,
      code: "INVALID_FORMAT",
      pincode,
      reason: "Pincode must be exactly 6 numeric digits",
    };
  }

  // 2. Allowlist verification
  if (JAIPUR_PILOT_PINCODES.includes(pincode)) {
    return {
      eligible: true,
      code: "AUTHORIZED",
      pincode,
      reason: "Within Jaipur urban controlled pilot service area",
    };
  }

  // 3. Out-of-area rejection
  return {
    eligible: false,
    code: "UNAUTHORIZED",
    pincode,
    reason: "Pincode is outside the active Jaipur pilot service area. Gracefully route to waitlist.",
  };
}
