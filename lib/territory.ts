import { Address, Installer, Salesperson, CoverageZone } from "@/types";
import { adminDb } from "@/lib/firebase-admin";
import { isPointInPolygon } from "./geo-utils";
export { isPointInPolygon };

// Haversine formula to calculate distance between two coordinates in kilometers
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesCityStrict(address: Address, allowedCity: string): boolean {
  const cleanCity = allowedCity.trim().toLowerCase();
  if (!cleanCity) return false;
  // Prefer structured city / district equality before falling back to safe boundary regex
  const structuredCity = String((address as any).city || (address as any).district || "").trim().toLowerCase();
  if (structuredCity) {
    return structuredCity === cleanCity;
  }
  const fullAddr = String(address.full_address || "").toLowerCase();
  if (!fullAddr) return false;
  // Prevent "ajmer" matching "Ajmer Road, Jaipur"
  const cityAfterComma = fullAddr.match(/,\s*([a-z\s]+)(?:,|\s*\d{6}|$)/i);
  if (cityAfterComma && cityAfterComma[1].trim().toLowerCase() === cleanCity) return true;
  const boundaryRe = new RegExp(`(?:^|,\\s*)${escapeRegExp(cleanCity)}(?:\\s*,|\\s+\\d{6}|$)`, "i");
  return boundaryRe.test(fullAddr) && !new RegExp(`\\b${escapeRegExp(cleanCity)}\\s+(road|rd|highway|hwy|marg|colony|nagar|gate)\\b`, "i").test(fullAddr);
}

function evaluateZoneMatch(
  zone: CoverageZone,
  leadPincode: string,
  leadAddress: Address
): { eligible: boolean; reason: string; restrictedDenied: boolean } {
  let zoneHasRestrictedSubOffices = false;
  let subOfficeMatched = false;

  if (leadPincode && Array.isArray(zone.pincodes) && zone.pincodes.length > 0) {
    const addressText = String(leadAddress.full_address || "").toLowerCase();
    const structuredSubOffice = String((leadAddress as any).sub_office || (leadAddress as any).locality || "").toLowerCase();

    for (const code of zone.pincodes) {
      if (code === leadPincode) {
        return { eligible: true, reason: `zone_pincode:${zone.id}:${leadPincode}`, restrictedDenied: false };
      }
      if (code.startsWith(`${leadPincode}:`)) {
        zoneHasRestrictedSubOffices = true;
        const specificArea = code.split(":")[1] || "";
        const areaLower = specificArea.trim().toLowerCase();
        const areaTokens = specificArea
          .split(/[\/&,]/)
          .map((p) => p.trim().toLowerCase())
          .filter((p) => p.length >= 3);

        if (
          (structuredSubOffice && (structuredSubOffice === areaLower || areaTokens.some((t) => structuredSubOffice.includes(t)))) ||
          (areaLower && addressText.includes(areaLower)) ||
          areaTokens.some((tok) => addressText.includes(tok))
        ) {
          subOfficeMatched = true;
          return { eligible: true, reason: `zone_hub:${zone.id}:${code}`, restrictedDenied: false };
        }
      }
    }

    // STRICT PRECEDENCE: If this zone explicitly restricts sub-offices for this PINCODE
    // and none matched, do NOT fall through to broad 25km radius or outer polygon!
    if (zoneHasRestrictedSubOffices && !subOfficeMatched) {
      return { eligible: false, reason: `hub_restricted_denied:${zone.id}:${leadPincode}`, restrictedDenied: true };
    }
  }

  // Zone custom polygon boundary
  if (zone.polygon_coordinates && zone.polygon_coordinates.length >= 3 && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng) {
    if (isPointInPolygon(leadAddress.coordinates, zone.polygon_coordinates)) {
      return { eligible: true, reason: `zone_polygon:${zone.id}`, restrictedDenied: false };
    }
  }

  // Zone circular operating radius
  if (zone.center_coordinates?.lat && zone.center_coordinates?.lng && zone.radius_km && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng) {
    const distToZoneCenter = calculateDistanceKm(
      leadAddress.coordinates.lat,
      leadAddress.coordinates.lng,
      zone.center_coordinates.lat,
      zone.center_coordinates.lng
    );
    if (distToZoneCenter <= zone.radius_km) {
      return { eligible: true, reason: `zone_radius:${zone.id}`, restrictedDenied: false };
    }
  }

  // Legacy pincodes_data radius overlap (only when no sub-office restriction existed for leadPincode)
  if (!zoneHasRestrictedSubOffices && zone.pincodes_data && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng) {
    for (const pData of zone.pincodes_data) {
      if (pData.lat && pData.lng && pData.radius) {
        const distanceKm = calculateDistanceKm(
          leadAddress.coordinates.lat,
          leadAddress.coordinates.lng,
          pData.lat,
          pData.lng
        );
        if (distanceKm <= pData.radius / 1000) {
          return { eligible: true, reason: `zone_pin_radius:${zone.id}:${pData.pincode || ""}`, restrictedDenied: false };
        }
      }
    }
  }

  return { eligible: false, reason: "no_zone_match", restrictedDenied: false };
}

type PartnerWithTerritory = Salesperson | Installer;

export interface RankedPartnerMatch {
  partnerId: string;
  name: string;
  distanceKm: number | null;
  roadDistanceKm: number | null;
  matchReason: string;
  priorityScore: number; // Higher is better
}

const MATCH_PRIORITY: Record<string, number> = {
  zone_hub: 100,
  zone_pincode: 90,
  exact_pincode: 85,
  partner_polygon: 75,
  zone_polygon: 70,
  partner_radius: 60,
  zone_radius: 50,
  zone_pin_radius: 45,
  strict_city: 40,
};

function priorityForReason(reason: string): number {
  const key = reason.split(":")[0];
  return MATCH_PRIORITY[key] || 10;
}

/**
 * Evaluates a list of partners against a lead's address and returns ranked matches
 * ordered by match specificity (Hub > Exact PIN > Polygon > Radius > City) then nearest distance.
 */
export async function rankEligiblePartners(
  leadAddress: Address,
  partners: PartnerWithTerritory[]
): Promise<RankedPartnerMatch[]> {
  if (!leadAddress || !partners || partners.length === 0) return [];

  const matches: RankedPartnerMatch[] = [];
  const leadPincode = String(leadAddress.pincode || "").trim().split(":")[0];

  // Hydrate missing coordinates safely
  const resolvedCoords =
    leadAddress.coordinates?.lat && leadAddress.coordinates?.lng
      ? { lat: leadAddress.coordinates.lat, lng: leadAddress.coordinates.lng }
      : null;

  if (!resolvedCoords && leadPincode) {
    try {
      const cacheSnap = await adminDb.collection("pincode_cache").doc(leadPincode).get();
      if (cacheSnap.exists) {
        const data = cacheSnap.data();
        if (data?.lat && data?.lng) {
          leadAddress.coordinates = { lat: data.lat, lng: data.lng };
        }
      }
    } catch (err) {
      console.error("[Territory] Error fetching pincode cache:", err);
    }

    if (!leadAddress.coordinates?.lat || !leadAddress.coordinates?.lng) {
      const { getPincodeCoordinates } = await import("@/lib/geo-utils");
      const fallbackCoords = getPincodeCoordinates(leadPincode);
      if (fallbackCoords) {
        leadAddress.coordinates = fallbackCoords;
      }
    }
  }

  let allZones: CoverageZone[] = [];
  try {
    const zonesSnap = await adminDb.collection("coverage_zones").get();
    allZones = zonesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CoverageZone));
  } catch (err) {
    console.error("[Territory] Failed to fetch coverage zones", err);
  }

  for (const partner of partners) {
    if (!partner.is_active || !partner.id) continue;

    let bestReason: string | null = null;
    let bestPriority = -1;

    const consider = (reason: string) => {
      const p = priorityForReason(reason);
      if (p > bestPriority) {
        bestPriority = p;
        bestReason = reason;
      }
    };

    const territory = partner.territory;
    const legacySp = partner as Salesperson;
    const legacyInst = partner as Installer;

    // 1. Direct assigned/serviceable pincodes (legacy + territory)
    if (leadPincode) {
      if (legacySp.assigned_pincodes?.includes(leadPincode) || legacyInst.serviceable_pincodes?.includes(leadPincode)) {
        consider(`exact_pincode:${leadPincode}`);
      }
      if (territory?.allowed_pincodes?.includes(leadPincode)) {
        consider(`exact_pincode:${leadPincode}`);
      }
    }

    // 2. Assigned Coverage Zones (with strict sub-office precedence — works for BOTH legacy AND territory partners!)
    if (legacySp.assigned_zone_ids && legacySp.assigned_zone_ids.length > 0) {
      for (const zoneId of legacySp.assigned_zone_ids) {
        const zone = allZones.find((z) => z.id === zoneId);
        if (!zone) continue;
        const result = evaluateZoneMatch(zone, leadPincode, leadAddress);
        if (result.eligible) {
          consider(result.reason);
        }
      }
    }

    // 3. Partner-level territory rules
    if (territory) {
      if (territory.polygon_coordinates && territory.polygon_coordinates.length >= 3 && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng) {
        if (isPointInPolygon(leadAddress.coordinates, territory.polygon_coordinates)) {
          consider("partner_polygon");
        }
      }

      if (territory.operating_radius_km && territory.base_coordinates && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng) {
        const dist = calculateDistanceKm(
          leadAddress.coordinates.lat,
          leadAddress.coordinates.lng,
          territory.base_coordinates.lat,
          territory.base_coordinates.lng
        );
        if (dist <= territory.operating_radius_km) {
          consider("partner_radius");
        }
      }

      if (territory.allowed_cities && territory.allowed_cities.length > 0) {
        for (const city of territory.allowed_cities) {
          if (matchesCityStrict(leadAddress, city)) {
            consider(`strict_city:${city}`);
            break;
          }
        }
      }
    }

    if (bestReason) {
      const baseCoords =
        territory?.base_coordinates ||
        ((partner as any).base_coordinates as { lat: number; lng: number } | undefined) ||
        null;
      const distKm =
        baseCoords?.lat && baseCoords?.lng && leadAddress.coordinates?.lat && leadAddress.coordinates?.lng
          ? Number(
              calculateDistanceKm(
                leadAddress.coordinates.lat,
                leadAddress.coordinates.lng,
                baseCoords.lat,
                baseCoords.lng
              ).toFixed(2)
            )
          : null;

      matches.push({
        partnerId: partner.id,
        name: partner.name || partner.id,
        distanceKm: distKm,
        roadDistanceKm: distKm !== null ? Number((distKm * 1.35).toFixed(2)) : null,
        matchReason: bestReason,
        priorityScore: bestPriority,
      });
    }
  }

  return matches.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return 0;
  });
}

/**
 * Backward-compatible wrapper returning ordered eligible partner IDs.
 */
export async function findEligiblePartners(
  leadAddress: Address,
  partners: PartnerWithTerritory[]
): Promise<string[]> {
  const ranked = await rankEligiblePartners(leadAddress, partners);
  return ranked.map((r) => r.partnerId);
}
