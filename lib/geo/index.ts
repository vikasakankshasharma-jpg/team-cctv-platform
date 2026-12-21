/**
 * @file lib/geo/index.ts
 * @description Unified Geo Core (`@team/geo`) barrel export.
 * Re-exports client-safe contracts, polygon truth, hub lookup, road distance math,
 * and boundary loaders so consumer apps (TEAM CCTV, DoDo) import from one module.
 */

export * from "./types";
export {
  getTerritoryPolygon,
  getKnownCentroid,
  convexHull,
  expandPolygon,
  JAIPUR_METRO_BOUNDARY,
  type LatLngPoint,
} from "./pincodePolygons";
export { OFFICIAL_PINCODE_POLYGONS } from "./officialBoundaries";
export {
  JAIPUR_VERIFIED_QUADRANTS,
  getVerifiedQuadrants,
  getVerifiedHubs,
  getHubWithCoords,
  type DeliveryHubDefinition,
  type QuadrantDefinition,
} from "./jaipurQuadrants";
export {
  resolvePincodeHierarchy,
  type ResolvedLocation,
} from "./pincode-resolver";
export {
  CORE_ACTIVE_PINCODES,
  isPincodeActiveByDefault,
  resolveStaticHierarchy,
  calculateDemandScore,
  computeAggregateStatus,
} from "./geoHierarchy";
export {
  loadDistrictBoundaries,
  loadSinglePincodeBoundary,
  isPointInBoundaryRings,
  type CityBoundaryShape,
  type PincodeBoundaryShape,
} from "./boundary-client";
export {
  calculateDistance,
  isPointInPolygon,
  getPincodeCoordinates,
  resolvePincodeFromCoordinates,
  findNearestHub,
  type Coordinates,
  type HubWithCoordinates,
} from "../geo-utils";
export {
  calculateHaversineKm,
  calculateRoadDistanceKm,
  ROAD_DETOUR_FACTOR,
  optimizeRouteWithTimeWindows,
  buildGoogleMapsMultiStopUrl,
} from "../routing/optimizer";
