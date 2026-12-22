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
export {
  DEFAULT_WORKING_HOURS,
  DEFAULT_FREE_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  DEFAULT_TRAVEL_RATE_PER_KM,
  DEFAULT_ACCEPTANCE_SLA_MINUTES,
  TEAM_TYPE_PRIORITY,
  TEAM_TYPE_LABEL,
  TEAM_TYPE_SHORT_LABEL,
  normalizeInstallerTeamType,
  getEffectiveDailyCapacity,
  getOptionalDailyJobCap,
  getAcceptanceSlaMinutes,
  normalizeWorkingHours,
  getISTClockSnapshot,
  getNextWorkingDayIST,
  estimateJobEffort,
  estimateJobDurationMinutes,
  calculateTravelSurcharge,
  evaluateShiftFeasibility,
  scoreAndRankTeamMembers,
  resolveEffectiveServiceability,
  buildCirclePolygonRing,
  type DispatchJobType,
  type JobEffortInput,
  type JobEffortEstimate,
  type ShiftFeasibilityStatus,
  type SchedulingRecommendation,
  type TravelFeeEstimate,
  type ShiftFeasibilityResult,
  type DispatchCandidateMember,
  type DispatchScoringResult,
  type EffectiveServiceabilityResult,
} from "./field-dispatch";
