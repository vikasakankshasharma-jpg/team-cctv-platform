/**
 * @file lib/geo/field-dispatch.ts
 * @description Member-First 3-Tier Field Team Coverage, 2-Ring Travel Pricing,
 * Daytime Working-Hours Spillover & Smart Dispatch Scorer.
 *
 * Zero framework or Firebase imports so this core module is 100% unit-testable
 * and directly portable to sister applications (e.g. DoDo).
 *
 * Business Model:
 * - Salespersons: ALWAYS in-house company staff (`ownership_type: "in_house"`).
 * - Service / Installer Teams (3 tiers):
 *     1. "owned"      — In-house salaried technicians (Priority #1, COD trusted)
 *     2. "alliance"   — Tied-up CCTV dealers / partner teams with crew (Priority #2)
 *     3. "freelancer" — Independent gig technicians (Priority #3, overflow/gap filler)
 * - Daytime Working Hours (IST):
 *     Each field member has working_hours (default 09:30–18:30 IST). Jobs that exceed
 *     remaining daytime hours default to Next Working Day Morning UNLESS the team
 *     explicitly opts in / accepts after-hours overtime.
 */

import type {
  FieldTerritoryConfig,
  FieldWorkingHours,
  Hub,
  Installer,
  InstallerTeamType,
  Salesperson,
} from "@/types";
import { isPointInPolygon } from "../geo-utils";
import { calculateHaversineKm, calculateRoadDistanceKm, type LatLng } from "../routing/optimizer";

export const DEFAULT_WORKING_HOURS: Required<FieldWorkingHours> = {
  start_time: "09:30",
  end_time: "18:30",
  weekly_off_days: [],
  slot_buffer_minutes: 30,
  accepts_after_hours: false,
  overtime_consent_required: true,
};

export const DEFAULT_FREE_RADIUS_KM = 10;
export const DEFAULT_MAX_RADIUS_KM = 25;
export const DEFAULT_TRAVEL_RATE_PER_KM = 10; // Round-trip ₹/km beyond free ring
export const DEFAULT_TRAVEL_PAYOUT_PERCENT = 85;
export const AVG_FIELD_SPEED_KMH = 25;
export const CLUSTER_BONUS_KM = 4;
export const DEFAULT_ACCEPTANCE_SLA_MINUTES = 30;
export const URGENT_ACCEPTANCE_SLA_MINUTES = 20;
export const FUTURE_DAY_ACCEPTANCE_SLA_MINUTES = 60;

export function getAcceptanceSlaMinutes(opts: {
  isSameDay?: boolean;
  isUrgent?: boolean;
  memberOverrideMinutes?: number | null;
}): number {
  const override = Number(opts.memberOverrideMinutes);
  if (Number.isFinite(override) && override >= 5 && override <= 240) {
    return Math.round(override);
  }
  if (opts.isUrgent) return URGENT_ACCEPTANCE_SLA_MINUTES;
  if (opts.isSameDay === false) return FUTURE_DAY_ACCEPTANCE_SLA_MINUTES;
  return DEFAULT_ACCEPTANCE_SLA_MINUTES;
}

export const TEAM_TYPE_PRIORITY: Record<InstallerTeamType, number> = {
  owned: 30,
  alliance: 20,
  freelancer: 10,
};

export const TEAM_TYPE_LABEL: Record<InstallerTeamType, string> = {
  owned: "Our Owned Team",
  alliance: "Tied-up / Alliance",
  freelancer: "Freelancer",
};

export const TEAM_TYPE_SHORT_LABEL: Record<InstallerTeamType, string> = {
  owned: "Owned",
  alliance: "Alliance",
  freelancer: "Freelancer",
};

export type DispatchJobType = "survey" | "install" | "service" | "amc" | "warranty";

export type ShiftFeasibilityStatus =
  | "fits_today"
  | "needs_overtime_consent"
  | "next_day_queued"
  | "out_of_coverage";

export type SchedulingRecommendation = "same_day" | "next_day" | "unmapped";

export interface ISTClockSnapshot {
  dateStr: string;           // YYYY-MM-DD in Asia/Kolkata
  dayOfWeek: number;         // 0 (Sun) .. 6 (Sat)
  minutesFromMidnight: number; // 0 .. 1439
}

export function normalizeInstallerTeamType(installer: Partial<Installer>): InstallerTeamType {
  if (installer.team_type === "owned" || installer.team_type === "alliance" || installer.team_type === "freelancer") {
    return installer.team_type;
  }
  if (installer.entity_type === "firm") return "alliance";
  return "freelancer";
}

/**
 * Returns an optional explicit hard job-count cap set by Admin.
 * Returns null by default so capacity is governed dynamically by
 * Scope of Work + Distance + Workforce (`team_size`) person-minutes!
 */
export function getOptionalDailyJobCap(member: Partial<Installer | Salesperson>): number | null {
  const explicit = Number((member as any).daily_capacity);
  if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
  return null;
}

/**
 * Backward-compat helper retained for callers expecting a number or null.
 * Returns explicit cap when set, or 0 meaning "dynamic (effort + distance + crew)".
 */
export function getEffectiveDailyCapacity(member: Partial<Installer | Salesperson>): number {
  return getOptionalDailyJobCap(member) ?? 0;
}

export function normalizeWorkingHours(hours?: Partial<FieldWorkingHours> | null): Required<FieldWorkingHours> {
  const start = isValidHHMM(hours?.start_time) ? String(hours!.start_time) : DEFAULT_WORKING_HOURS.start_time;
  const end = isValidHHMM(hours?.end_time) ? String(hours!.end_time) : DEFAULT_WORKING_HOURS.end_time;
  const offDays = Array.isArray(hours?.weekly_off_days)
    ? Array.from(new Set(hours!.weekly_off_days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
    : [];
  const buffer = Number.isFinite(Number(hours?.slot_buffer_minutes))
    ? Math.max(0, Math.min(180, Math.round(Number(hours!.slot_buffer_minutes))))
    : DEFAULT_WORKING_HOURS.slot_buffer_minutes;

  return {
    start_time: start,
    end_time: end,
    weekly_off_days: offDays,
    slot_buffer_minutes: buffer,
    accepts_after_hours: Boolean(hours?.accepts_after_hours),
    overtime_consent_required: hours?.overtime_consent_required !== false,
  };
}

export function isValidHHMM(val?: string | null): boolean {
  if (!val || typeof val !== "string") return false;
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(val.trim());
}

export function parseHHMMToMinutes(val: string, fallbackMinutes: number): number {
  if (!isValidHHMM(val)) return fallbackMinutes;
  const [hh, mm] = val.trim().split(":").map(Number);
  return hh * 60 + mm;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function getISTClockSnapshot(now: Date = new Date()): ISTClockSnapshot {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    }).formatToParts(now);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    const year = get("year");
    const month = get("month");
    const day = get("day");
    const rawHour = Number(get("hour"));
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(get("minute"));
    const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      dateStr: `${year}-${month}-${day}`,
      dayOfWeek: wdMap[get("weekday")] ?? 0,
      minutesFromMidnight: hour * 60 + minute,
    };
  } catch {
    const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
    const d = new Date(istMs);
    return {
      dateStr: d.toISOString().slice(0, 10),
      dayOfWeek: d.getUTCDay(),
      minutesFromMidnight: d.getUTCHours() * 60 + d.getUTCMinutes(),
    };
  }
}

export function getDayOfWeekForDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function getNextWorkingDayIST(fromDateStr: string, weeklyOffDays: number[] = []): string {
  const offSet = new Set(weeklyOffDays);
  for (let offset = 1; offset <= 7; offset++) {
    const candidate = addDaysToDateStr(fromDateStr, offset);
    if (!offSet.has(getDayOfWeekForDateStr(candidate))) {
      return candidate;
    }
  }
  return addDaysToDateStr(fromDateStr, 1);
}

export interface JobEffortInput {
  jobType?: DispatchJobType;
  cameraCount?: number;
  technology?: string | null;
  cableMeters?: number | null;
  mountingHeight?: string | null;
  teamSize?: number;
  roadDistanceKm?: number | null;
}

export interface JobEffortEstimate {
  work_person_minutes: number;
  recommended_crew: number;
  effective_crew: number;
  wall_clock_work_minutes: number;
  travel_one_way_minutes: number;
  total_crew_person_minutes: number;
  scope_label: string;
}

/**
 * Dynamic Scope-of-Work + Distance + Workforce effort estimator.
 * Replaces arbitrary fixed daily job counts (like crew × 2).
 */
export function estimateJobEffort(input: JobEffortInput): JobEffortEstimate {
  const jobType = input.jobType || "install";
  const teamSize = Math.max(1, Math.round(Number(input.teamSize || 1)));
  const roadKm = input.roadDistanceKm !== null && input.roadDistanceKm !== undefined && Number.isFinite(input.roadDistanceKm)
    ? Math.max(0, input.roadDistanceKm)
    : null;
  const travelOneWayMin = roadKm !== null ? Math.round((roadKm / AVG_FIELD_SPEED_KMH) * 60) : 25;

  let workPersonMin = 60;
  let recommendedCrew = 1;
  let scopeLabel = "Site Survey";

  if (jobType === "survey") {
    workPersonMin = 60;
    recommendedCrew = 1;
    scopeLabel = "Site Survey (~60m)";
  } else if (jobType === "service" || jobType === "amc" || jobType === "warranty") {
    workPersonMin = 75;
    recommendedCrew = 1;
    scopeLabel = jobType === "amc" ? "AMC Service (~75m)" : "Service Call (~75m)";
  } else {
    const cams = Math.min(Math.max(Number(input.cameraCount) || 4, 1), 64);
    const tech = String(input.technology || "HD").toUpperCase();
    const isWireless = tech.includes("WI") || tech.includes("4G");
    const isIp = tech.includes("IP");

    if (isWireless) {
      workPersonMin = 60 + cams * 20;
      recommendedCrew = cams >= 6 ? 2 : 1;
    } else {
      workPersonMin = 90 + cams * (isIp ? 30 : 25);
      recommendedCrew = cams >= 13 ? 3 : cams >= 5 ? 2 : 1;
    }

    const cableM = Math.max(0, Number(input.cableMeters || 0));
    if (cableM > 90) {
      workPersonMin += Math.round(((cableM - 90) / 100) * 35);
    }

    if (String(input.mountingHeight || "").toLowerCase().includes("high")) {
      workPersonMin = Math.round(workPersonMin * 1.2);
    }

    scopeLabel = `${cams}-Cam ${isWireless ? "Wireless" : isIp ? "IP" : "HD"} Install`;
  }

  const effectiveCrew = Math.min(teamSize, recommendedCrew);
  const wallClockWorkMin = Math.ceil(workPersonMin / effectiveCrew);
  const totalCrewPersonMin = wallClockWorkMin * effectiveCrew + travelOneWayMin * 2 * effectiveCrew;

  return {
    work_person_minutes: workPersonMin,
    recommended_crew: recommendedCrew,
    effective_crew: effectiveCrew,
    wall_clock_work_minutes: wallClockWorkMin,
    travel_one_way_minutes: travelOneWayMin,
    total_crew_person_minutes: totalCrewPersonMin,
    scope_label: scopeLabel,
  };
}

export function estimateJobDurationMinutes(jobType: DispatchJobType = "install", cameraCount: number = 4): number {
  return estimateJobEffort({ jobType, cameraCount, teamSize: 1 }).wall_clock_work_minutes;
}

export interface TravelFeeEstimate {
  in_free_ring: boolean;
  road_distance_km: number;
  free_radius_km: number;
  chargeable_one_way_km: number;
  round_trip_rate_per_km: number;
  customer_travel_surcharge: number;
  installer_travel_payout: number;
}

export function calculateTravelSurcharge(
  roadDistanceKm: number | null,
  territory?: Partial<FieldTerritoryConfig> | null,
  payoutPercent: number = DEFAULT_TRAVEL_PAYOUT_PERCENT
): TravelFeeEstimate {
  const freeRadiusKm = Math.max(0, Number(territory?.free_radius_km ?? DEFAULT_FREE_RADIUS_KM));
  const ratePerKm = Math.max(0, Number(territory?.travel_rate_per_km ?? DEFAULT_TRAVEL_RATE_PER_KM));

  if (roadDistanceKm === null || !Number.isFinite(roadDistanceKm)) {
    return {
      in_free_ring: true,
      road_distance_km: 0,
      free_radius_km: freeRadiusKm,
      chargeable_one_way_km: 0,
      round_trip_rate_per_km: ratePerKm,
      customer_travel_surcharge: 0,
      installer_travel_payout: 0,
    };
  }

  const cleanRoad = Math.max(0, Number(roadDistanceKm.toFixed(1)));
  if (cleanRoad <= freeRadiusKm) {
    return {
      in_free_ring: true,
      road_distance_km: cleanRoad,
      free_radius_km: freeRadiusKm,
      chargeable_one_way_km: 0,
      round_trip_rate_per_km: ratePerKm,
      customer_travel_surcharge: 0,
      installer_travel_payout: 0,
    };
  }

  const excessOneWay = Number((cleanRoad - freeRadiusKm).toFixed(1));
  const rawSurcharge = excessOneWay * 2 * ratePerKm;
  // Round cleanly to nearest ₹50 (minimum ₹100 when outside free ring & rate > 0)
  const customerSurcharge = ratePerKm > 0 ? Math.max(100, Math.round(rawSurcharge / 50) * 50) : 0;
  const installerPayout = Math.round((customerSurcharge * payoutPercent) / 100);

  return {
    in_free_ring: false,
    road_distance_km: cleanRoad,
    free_radius_km: freeRadiusKm,
    chargeable_one_way_km: excessOneWay,
    round_trip_rate_per_km: ratePerKm,
    customer_travel_surcharge: customerSurcharge,
    installer_travel_payout: installerPayout,
  };
}

export interface ShiftFeasibilityInput {
  workingHours?: Partial<FieldWorkingHours> | null;
  availabilityStatus?: "available" | "busy" | "on_leave";
  /** Optional explicit hard cap; 0/null/undefined = dynamic (effort + distance + crew). */
  dailyCapacity?: number | null;
  teamSize?: number;
  openJobsOnDate?: number;
  bookedMinutesOnDate?: number;
  travelMinutes: number;
  jobDurationMinutes: number;
  requiredCrewPersonMinutes?: number;
  targetDateStr?: string;
  now?: Date;
  overtimeAccepted?: boolean;
}

export interface ShiftFeasibilityResult {
  status: Exclude<ShiftFeasibilityStatus, "out_of_coverage">;
  working_hours_label: string;
  estimated_start_hhmm: string;
  estimated_finish_hhmm: string;
  remaining_daytime_minutes: number;
  remaining_crew_minutes: number;
  required_minutes: number;
  required_crew_minutes: number;
  requires_overtime_consent: boolean;
  suggested_date: string;
  suggested_slot: "morning" | "afternoon" | "evening";
  reason: string;
}

export function evaluateShiftFeasibility(input: ShiftFeasibilityInput): ShiftFeasibilityResult {
  const wh = normalizeWorkingHours(input.workingHours);
  const clock = getISTClockSnapshot(input.now);
  const targetDateStr = input.targetDateStr || clock.dateStr;
  const isFutureDate = targetDateStr > clock.dateStr;
  const teamSize = Math.max(1, Math.round(Number(input.teamSize || 1)));

  const workStartMin = parseHHMMToMinutes(wh.start_time, 9 * 60 + 30);
  const workEndMin = Math.max(workStartMin + 60, parseHHMMToMinutes(wh.end_time, 18 * 60 + 30));
  const whLabel = `${wh.start_time}–${wh.end_time} IST`;

  const travelMin = Math.max(0, Math.round(input.travelMinutes || 0));
  const jobMin = Math.max(30, Math.round(input.jobDurationMinutes || 60));
  const requiredMinutes = travelMin + jobMin + wh.slot_buffer_minutes;
  const requiredCrewMinutes = Math.max(
    requiredMinutes,
    Math.round(Number(input.requiredCrewPersonMinutes || requiredMinutes))
  );

  const nextWorkingDay = getNextWorkingDayIST(
    targetDateStr < clock.dateStr ? clock.dateStr : targetDateStr,
    wh.weekly_off_days
  );

  const openJobs = Math.max(0, Number(input.openJobsOnDate || 0));
  const bookedPersonMinutes = Math.max(0, Number(input.bookedMinutesOnDate || 0));
  const hardCap = Number(input.dailyCapacity);
  const hasHardCap = Number.isFinite(hardCap) && hardCap > 0;

  // 1. On leave
  if (input.availabilityStatus === "on_leave") {
    return {
      status: "next_day_queued",
      working_hours_label: whLabel,
      estimated_start_hhmm: wh.start_time,
      estimated_finish_hhmm: formatMinutesToHHMM(workStartMin + requiredMinutes),
      remaining_daytime_minutes: 0,
      remaining_crew_minutes: 0,
      required_minutes: requiredMinutes,
      required_crew_minutes: requiredCrewMinutes,
      requires_overtime_consent: false,
      suggested_date: nextWorkingDay,
      suggested_slot: "morning",
      reason: "Team member is marked on leave — default to next working day.",
    };
  }

  // 2. Weekly off day
  const isWeeklyOff = wh.weekly_off_days.includes(getDayOfWeekForDateStr(targetDateStr));
  if (isWeeklyOff && !input.overtimeAccepted) {
    return {
      status: wh.accepts_after_hours ? "needs_overtime_consent" : "next_day_queued",
      working_hours_label: whLabel,
      estimated_start_hhmm: wh.start_time,
      estimated_finish_hhmm: formatMinutesToHHMM(workStartMin + requiredMinutes),
      remaining_daytime_minutes: 0,
      remaining_crew_minutes: 0,
      required_minutes: requiredMinutes,
      required_crew_minutes: requiredCrewMinutes,
      requires_overtime_consent: wh.accepts_after_hours,
      suggested_date: nextWorkingDay,
      suggested_slot: "morning",
      reason: wh.accepts_after_hours
        ? "Weekly off day — requires team acceptance for same-day visit."
        : "Weekly off day — scheduled for next working day morning.",
    };
  }

  // 3. Optional explicit hard cap (only if Admin manually set one)
  if (hasHardCap && openJobs >= hardCap && !input.overtimeAccepted) {
    return {
      status: wh.accepts_after_hours ? "needs_overtime_consent" : "next_day_queued",
      working_hours_label: whLabel,
      estimated_start_hhmm: wh.start_time,
      estimated_finish_hhmm: formatMinutesToHHMM(workStartMin + requiredMinutes),
      remaining_daytime_minutes: 0,
      remaining_crew_minutes: 0,
      required_minutes: requiredMinutes,
      required_crew_minutes: requiredCrewMinutes,
      requires_overtime_consent: wh.accepts_after_hours,
      suggested_date: nextWorkingDay,
      suggested_slot: "morning",
      reason: `Manual daily cap reached (${openJobs}/${hardCap} jobs) — move to ${nextWorkingDay} morning unless team accepts.`,
    };
  }

  // 4. Dynamic Crew Person-Minutes Budget + Daytime Wall-Clock Check (IST)
  const fullShiftDaytime = workEndMin - workStartMin;
  const bookedPerTechAvg = Math.ceil(bookedPersonMinutes / teamSize);
  const rawWindowStart = isFutureDate
    ? Math.min(workEndMin, workStartMin + bookedPerTechAvg)
    : Math.max(workStartMin, clock.minutesFromMidnight);
  const remainingDaytime = Math.max(0, workEndMin - rawWindowStart);
  const totalCrewBudget = (isFutureDate ? fullShiftDaytime : Math.max(0, workEndMin - Math.max(workStartMin, clock.minutesFromMidnight))) * teamSize;
  const remainingCrewMinutes = Math.max(0, totalCrewBudget - bookedPersonMinutes);

  const effectiveStartMin = rawWindowStart;
  const estimatedFinishMin = effectiveStartMin + requiredMinutes;

  const slotForStart = (min: number): "morning" | "afternoon" | "evening" => {
    if (min < 13 * 60) return "morning";
    if (min < 16 * 60 + 30) return "afternoon";
    return "evening";
  };

  const fitsWallClock = estimatedFinishMin <= workEndMin;
  const fitsCrewBudget = remainingCrewMinutes >= requiredCrewMinutes;

  if (fitsWallClock && fitsCrewBudget) {
    return {
      status: "fits_today",
      working_hours_label: whLabel,
      estimated_start_hhmm: formatMinutesToHHMM(effectiveStartMin),
      estimated_finish_hhmm: formatMinutesToHHMM(estimatedFinishMin),
      remaining_daytime_minutes: remainingDaytime,
      remaining_crew_minutes: remainingCrewMinutes,
      required_minutes: requiredMinutes,
      required_crew_minutes: requiredCrewMinutes,
      requires_overtime_consent: false,
      suggested_date: targetDateStr < clock.dateStr ? clock.dateStr : targetDateStr,
      suggested_slot: slotForStart(effectiveStartMin),
      reason: `Fits crew budget (${remainingCrewMinutes}m free / ${requiredCrewMinutes}m needed, ends ${formatMinutesToHHMM(estimatedFinishMin)} of ${wh.end_time} IST).`,
    };
  }

  // 5. Explicitly accepted overtime overrides spillover
  if (input.overtimeAccepted) {
    return {
      status: "fits_today",
      working_hours_label: whLabel,
      estimated_start_hhmm: formatMinutesToHHMM(effectiveStartMin),
      estimated_finish_hhmm: formatMinutesToHHMM(estimatedFinishMin),
      remaining_daytime_minutes: remainingDaytime,
      remaining_crew_minutes: remainingCrewMinutes,
      required_minutes: requiredMinutes,
      required_crew_minutes: requiredCrewMinutes,
      requires_overtime_consent: false,
      suggested_date: targetDateStr < clock.dateStr ? clock.dateStr : targetDateStr,
      suggested_slot: "evening",
      reason: "Team explicitly accepted after-hours assignment.",
    };
  }

  // 6. Beyond daytime hours OR crew person-minutes budget -> Next Day default (unless team opts in!)
  const overflowMins = Math.max(0, estimatedFinishMin - workEndMin);
  const shortReason = !fitsCrewBudget
    ? `Scope + distance needs ${requiredCrewMinutes}m crew effort (${remainingCrewMinutes}m left today across ${teamSize} tech${teamSize > 1 ? "s" : ""})`
    : `Goes ${overflowMins}m past daytime shift end (${wh.end_time} IST)`;

  return {
    status: wh.accepts_after_hours ? "needs_overtime_consent" : "next_day_queued",
    working_hours_label: whLabel,
    estimated_start_hhmm: formatMinutesToHHMM(effectiveStartMin),
    estimated_finish_hhmm: formatMinutesToHHMM(estimatedFinishMin),
    remaining_daytime_minutes: remainingDaytime,
    remaining_crew_minutes: remainingCrewMinutes,
    required_minutes: requiredMinutes,
    required_crew_minutes: requiredCrewMinutes,
    requires_overtime_consent: true,
    suggested_date: nextWorkingDay,
    suggested_slot: "morning",
    reason: `${shortReason} — next-day (${nextWorkingDay} morning) unless team accepts.`,
  };
}

export interface DispatchCandidateMember {
  id: string;
  name: string;
  mobile_number: string;
  role_kind: "installer" | "salesperson";
  team_type: InstallerTeamType | "in_house_sales";
  team_label: string;
  alliance_partner_name?: string;
  team_size: number;
  entity_type?: "individual" | "firm";
  is_active: boolean;
  kyc_status?: string;
  skills: string[];
  sla_score: number;
  avg_rating: number;
  base_coordinates: LatLng | null;
  live_coordinates: LatLng | null;
  match_reason: string;
  distance_km: number | null;
  road_distance_km: number | null;
  travel_minutes: number;
  travel_fee: TravelFeeEstimate;
  shift: ShiftFeasibilityResult;
  open_jobs_today: number;
  /** Optional explicit hard cap; 0 means dynamic effort/distance/crew mode. */
  daily_capacity: number;
  effort: JobEffortEstimate;
  cluster_bonus_applied: boolean;
  score: number;
  paired_hub?: { id: string; name: string; detour_km: number } | null;
}

export interface DispatchScoringInput {
  customerCoords: LatLng | null;
  pincode?: string;
  requiredSkills?: string[];
  jobType?: DispatchJobType;
  cameraCount?: number;
  technology?: string | null;
  cableMeters?: number | null;
  mountingHeight?: string | null;
  assignedInstallerId?: string | null;
  targetDateStr?: string;
  now?: Date;
  installers: Array<Installer & { id: string }>;
  hubs?: Array<Hub & { id: string }>;
  liveLocationsByAgentId?: Record<string, { lat: number; lng: number; updatedAtMs?: number }>;
  workloadByInstallerId?: Record<string, { openJobs: number; bookedMinutes?: number; stopCoords?: LatLng[] }>;
  overtimeAcceptedByInstallerId?: Record<string, boolean>;
  payoutPercent?: number;
}

export interface DispatchScoringResult {
  scheduling_recommendation: SchedulingRecommendation;
  suggested_date: string;
  suggested_slot: "morning" | "afternoon" | "evening";
  requires_overtime_consent: boolean;
  recommended_member: DispatchCandidateMember | null;
  same_day_matches: DispatchCandidateMember[];
  overtime_consent_matches: DispatchCandidateMember[];
  next_day_matches: DispatchCandidateMember[];
  /** Complete distance-ranked backup bench (excludes assignedInstallerId if provided). */
  backup_bench: DispatchCandidateMember[];
  nearest_hub: { id: string; name: string; distance_km: number } | null;
  summary_line: string;
}

function getEffectiveMaxRadiusKm(territory?: Partial<FieldTerritoryConfig> | null): number {
  const maxR = Number(territory?.max_radius_km);
  if (Number.isFinite(maxR) && maxR > 0) return maxR;
  const legacyR = Number(territory?.operating_radius_km);
  if (Number.isFinite(legacyR) && legacyR > 0) return legacyR;
  return 0;
}

function getEffectiveMemberBaseCoords(member: Partial<Installer | Salesperson>): LatLng | null {
  const tc = member.territory?.base_coordinates;
  if (tc && typeof tc.lat === "number" && typeof tc.lng === "number" && !Number.isNaN(tc.lat) && !Number.isNaN(tc.lng)) {
    return { lat: tc.lat, lng: tc.lng };
  }
  const legacy = (member as any).base_coordinates;
  if (legacy && typeof legacy.lat === "number" && typeof legacy.lng === "number" && !Number.isNaN(legacy.lat) && !Number.isNaN(legacy.lng)) {
    return { lat: legacy.lat, lng: legacy.lng };
  }
  return null;
}

function findOptimalPairedHub(
  memberCoords: LatLng | null,
  customerCoords: LatLng | null,
  hubs: Array<Hub & { id: string }>
): { id: string; name: string; detour_km: number } | null {
  if (!customerCoords || hubs.length === 0) return null;
  let best: { id: string; name: string; detour_km: number } | null = null;
  for (const h of hubs) {
    if (h.is_active === false) continue;
    const hLat = Number((h as any).latitude ?? h.location?.coordinates?.lat);
    const hLng = Number((h as any).longitude ?? h.location?.coordinates?.lng);
    if (!Number.isFinite(hLat) || !Number.isFinite(hLng)) continue;
    const hCoords: LatLng = { lat: hLat, lng: hLng };
    const dist = memberCoords
      ? calculateRoadDistanceKm(memberCoords, hCoords) + calculateRoadDistanceKm(hCoords, customerCoords)
      : calculateRoadDistanceKm(hCoords, customerCoords);
    if (!best || dist < best.detour_km) {
      best = { id: h.id, name: h.name, detour_km: Number(dist.toFixed(1)) };
    }
  }
  return best;
}

function evaluateGeoMatch(
  member: Partial<Installer | Salesperson>,
  pincode: string,
  customerCoords: LatLng | null
): { matched: boolean; reason: string; baseCoords: LatLng | null; airDistanceKm: number | null } {
  const territory = member.territory;
  const baseCoords = getEffectiveMemberBaseCoords(member);
  const airDistanceKm =
    baseCoords && customerCoords ? Number(calculateHaversineKm(baseCoords, customerCoords).toFixed(2)) : null;

  const pinList = new Set<string>([
    ...(((member as Installer).serviceable_pincodes || []) as string[]),
    ...(((member as Salesperson).assigned_pincodes || []) as string[]),
    ...(territory?.allowed_pincodes || []),
  ]);

  const hasStrictPolygon =
    territory?.coverage_type === "polygon" &&
    Array.isArray(territory.polygon_coordinates) &&
    territory.polygon_coordinates.length >= 3;

  // Strict Custom Polygon Split mode (e.g. splitting one big PIN across highway/railway line):
  // When customer GPS coordinates exist, ONLY the drawn polygon decides membership.
  // If GPS coordinates are missing (PIN-only lead), fall back cleanly to exact_pincode so leads aren't dropped.
  if (hasStrictPolygon && customerCoords) {
    if (isPointInPolygon(customerCoords, territory!.polygon_coordinates!)) {
      return { matched: true, reason: "member_polygon", baseCoords, airDistanceKm };
    }
    return { matched: false, reason: "outside_member_polygon", baseCoords, airDistanceKm };
  }

  if (pincode && pinList.has(pincode)) {
    return { matched: true, reason: `exact_pincode:${pincode}`, baseCoords, airDistanceKm };
  }

  if (territory?.polygon_coordinates && territory.polygon_coordinates.length >= 3 && customerCoords) {
    if (isPointInPolygon(customerCoords, territory.polygon_coordinates)) {
      return { matched: true, reason: "member_polygon", baseCoords, airDistanceKm };
    }
  }

  const maxRadiusKm = getEffectiveMaxRadiusKm(territory);
  if (maxRadiusKm > 0 && baseCoords && customerCoords && airDistanceKm !== null) {
    const roadKm = airDistanceKm * 1.35;
    // Allow matching within maxRadiusKm (air radius on map matches the visual circle!)
    if (airDistanceKm <= maxRadiusKm) {
      const freeKm = Math.max(0, Number(territory?.free_radius_km ?? DEFAULT_FREE_RADIUS_KM));
      return {
        matched: true,
        reason: roadKm <= freeKm ? "inner_free_ring" : "outer_extended_ring",
        baseCoords,
        airDistanceKm,
      };
    }
  }

  return { matched: false, reason: "out_of_coverage", baseCoords, airDistanceKm };
}

/**
 * Ranks all active service/installer team members (Owned > Alliance > Freelancer)
 * factoring in:
 * - Member-pinned base location + 2-ring radius / PINs / polygon
 * - Daytime working hours (IST) & weekly off days -> next-day spillover
 * - Live shift GPS override (if fresher than 30 mins)
 * - Same-day route clustering bonus (<= 4 km from an existing stop)
 * - Daily crew capacity & SLA/rating
 * - Optimal paired hardware Stock Hub
 */
export function scoreAndRankTeamMembers(input: DispatchScoringInput): DispatchScoringResult {
  const clock = getISTClockSnapshot(input.now);
  const targetDateStr = input.targetDateStr || clock.dateStr;
  const cleanPin = String(input.pincode || "").replace(/\D/g, "").slice(0, 6);
  const hubs = input.hubs || [];

  // Nearest stock hub directly to customer
  let nearestHub: { id: string; name: string; distance_km: number } | null = null;
  if (input.customerCoords && hubs.length > 0) {
    for (const h of hubs) {
      if (h.is_active === false) continue;
      const hLat = Number((h as any).latitude ?? h.location?.coordinates?.lat);
      const hLng = Number((h as any).longitude ?? h.location?.coordinates?.lng);
      if (!Number.isFinite(hLat) || !Number.isFinite(hLng)) continue;
      const roadKm = Number(calculateRoadDistanceKm({ lat: hLat, lng: hLng }, input.customerCoords).toFixed(1));
      if (!nearestHub || roadKm < nearestHub.distance_km) {
        nearestHub = { id: h.id, name: h.name, distance_km: roadKm };
      }
    }
  }

  const sameDay: DispatchCandidateMember[] = [];
  const overtimeConsent: DispatchCandidateMember[] = [];
  const nextDay: DispatchCandidateMember[] = [];

  for (const inst of input.installers) {
    if (!inst.is_active || inst.kyc_status === "suspended") continue;

    // Required skill gate (soft fallback if technician has empty skills array)
    const instSkills = Array.isArray(inst.skills) ? inst.skills : [];
    if (
      input.requiredSkills &&
      input.requiredSkills.length > 0 &&
      instSkills.length > 0 &&
      !input.requiredSkills.every((req) => instSkills.includes(req))
    ) {
      continue;
    }

    const geo = evaluateGeoMatch(inst, cleanPin, input.customerCoords);
    if (!geo.matched) continue;

    const liveEntry = input.liveLocationsByAgentId?.[inst.id];
    const nowMs = (input.now || new Date()).getTime();
    const hasFreshLive =
      liveEntry &&
      typeof liveEntry.lat === "number" &&
      typeof liveEntry.lng === "number" &&
      (!liveEntry.updatedAtMs || nowMs - liveEntry.updatedAtMs <= 30 * 60 * 1000);
    const liveCoords = hasFreshLive ? { lat: liveEntry!.lat, lng: liveEntry!.lng } : null;

    const originForDistance = liveCoords || geo.baseCoords;
    const airKm =
      originForDistance && input.customerCoords
        ? Number(calculateHaversineKm(originForDistance, input.customerCoords).toFixed(2))
        : geo.airDistanceKm;
    const roadKm = airKm !== null ? Number((airKm * 1.35).toFixed(1)) : null;
    const travelMin = roadKm !== null ? Math.round((roadKm / AVG_FIELD_SPEED_KMH) * 60) : 25;

    const teamType = normalizeInstallerTeamType(inst);
    const teamSize = Math.max(1, Math.round(Number(inst.team_size || 1)));
    const dailyCapOptional = getOptionalDailyJobCap(inst);
    const load = input.workloadByInstallerId?.[inst.id] || { openJobs: 0, bookedMinutes: 0, stopCoords: [] };

    const effort = estimateJobEffort({
      jobType: input.jobType || "install",
      cameraCount: input.cameraCount || 4,
      technology: input.technology,
      cableMeters: input.cableMeters,
      mountingHeight: input.mountingHeight,
      teamSize,
      roadDistanceKm: roadKm,
    });

    const clusterBonus = Boolean(
      input.customerCoords &&
        Array.isArray(load.stopCoords) &&
        load.stopCoords.some((pt) => calculateRoadDistanceKm(pt, input.customerCoords!) <= CLUSTER_BONUS_KM)
    );

    // Customer travel surcharge MUST stay anchored to the member's pinned Base Location
    // so live technician movement across town never causes unfair price fluctuations.
    // ETA & shift feasibility above still use liveCoords for realistic arrival timing.
    const billingRoadKm =
      geo.airDistanceKm !== null ? Number((geo.airDistanceKm * 1.35).toFixed(1)) : null;
    const travelFee = calculateTravelSurcharge(
      billingRoadKm,
      inst.territory,
      input.payoutPercent ?? DEFAULT_TRAVEL_PAYOUT_PERCENT
    );
    const shift = evaluateShiftFeasibility({
      workingHours: inst.working_hours,
      availabilityStatus: inst.availability_status,
      dailyCapacity: dailyCapOptional,
      teamSize,
      openJobsOnDate: load.openJobs,
      bookedMinutesOnDate: load.bookedMinutes,
      travelMinutes: effort.travel_one_way_minutes,
      jobDurationMinutes: effort.wall_clock_work_minutes,
      requiredCrewPersonMinutes: effort.total_crew_person_minutes,
      targetDateStr,
      now: input.now,
      overtimeAccepted: Boolean(input.overtimeAcceptedByInstallerId?.[inst.id]),
    });

    // Composite score (higher = better)
    let score = TEAM_TYPE_PRIORITY[teamType]; // owned=30, alliance=20, freelancer=10
    if (travelFee.in_free_ring) score += 25;
    if (roadKm !== null) score += Math.max(0, 30 - roadKm * 1.2);
    if (clusterBonus) score += 15;
    // Reward crews that actually have enough remaining person-minutes bandwidth
    score += Math.min(12, Math.round(shift.remaining_crew_minutes / 90));
    if (teamSize >= effort.recommended_crew) score += 6;
    score += ((Number(inst.sla_score) || 90) / 100) * 8;
    score += ((Number(inst.avg_rating) || 4.5) / 5) * 4;
    if (teamType === "owned" && travelFee.in_free_ring) score += 8;

    const candidate: DispatchCandidateMember = {
      id: inst.id,
      name: inst.name || inst.id,
      mobile_number: inst.mobile_number || "",
      role_kind: "installer",
      team_type: teamType,
      team_label: TEAM_TYPE_SHORT_LABEL[teamType],
      alliance_partner_name: inst.alliance_partner_name,
      team_size: teamSize,
      entity_type: inst.entity_type,
      is_active: true,
      kyc_status: inst.kyc_status,
      skills: instSkills,
      sla_score: Number(inst.sla_score ?? 100),
      avg_rating: Number(inst.avg_rating ?? 5),
      base_coordinates: geo.baseCoords,
      live_coordinates: liveCoords,
      match_reason: geo.reason,
      distance_km: airKm,
      road_distance_km: roadKm,
      travel_minutes: effort.travel_one_way_minutes,
      travel_fee: travelFee,
      shift,
      open_jobs_today: load.openJobs,
      daily_capacity: dailyCapOptional ?? 0,
      effort,
      cluster_bonus_applied: clusterBonus,
      score: Number(score.toFixed(1)),
      paired_hub: findOptimalPairedHub(originForDistance, input.customerCoords, hubs),
    };

    if (shift.status === "fits_today") {
      sameDay.push(candidate);
    } else if (shift.status === "needs_overtime_consent") {
      overtimeConsent.push(candidate);
    } else {
      nextDay.push(candidate);
    }
  }

  const byScoreDesc = (a: DispatchCandidateMember, b: DispatchCandidateMember) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.road_distance_km ?? 999) - (b.road_distance_km ?? 999);
  };

  sameDay.sort(byScoreDesc);
  overtimeConsent.sort(byScoreDesc);
  nextDay.sort(byScoreDesc);

  const byDistanceBackup = (a: DispatchCandidateMember, b: DispatchCandidateMember) => {
    const aFit = a.shift.status === "fits_today" ? 0 : a.shift.status === "needs_overtime_consent" ? 1 : 2;
    const bFit = b.shift.status === "fits_today" ? 0 : b.shift.status === "needs_overtime_consent" ? 1 : 2;
    if (aFit !== bFit) return aFit - bFit;
    const distDiff = (a.road_distance_km ?? 999) - (b.road_distance_km ?? 999);
    if (Math.abs(distDiff) > 0.5) return distDiff;
    return b.score - a.score;
  };

  const backupBench = [...sameDay, ...overtimeConsent, ...nextDay]
    .filter((m) => !input.assignedInstallerId || m.id !== input.assignedInstallerId)
    .sort(byDistanceBackup);

  const defaultNextDate = getNextWorkingDayIST(targetDateStr < clock.dateStr ? clock.dateStr : targetDateStr, []);

  if (sameDay.length > 0) {
    const top = sameDay[0];
    const distPart = top.road_distance_km !== null ? `${top.road_distance_km} km road` : "PIN match";
    const hubPart = top.paired_hub ? ` · Hub: ${top.paired_hub.name}` : "";
    const travelPart = top.travel_fee.in_free_ring
      ? "₹0 travel"
      : `+₹${top.travel_fee.customer_travel_surcharge} travel`;
    return {
      scheduling_recommendation: "same_day",
      suggested_date: top.shift.suggested_date,
      suggested_slot: top.shift.suggested_slot,
      requires_overtime_consent: false,
      recommended_member: top,
      same_day_matches: sameDay,
      overtime_consent_matches: overtimeConsent,
      next_day_matches: nextDay,
      backup_bench: backupBench,
      nearest_hub: nearestHub,
      summary_line: `${top.name} [${top.team_label}] · ${distPart}${hubPart} · ${travelPart} · Fits shift (${top.shift.estimated_finish_hhmm} IST)`,
    };
  }

  const fallbackTop = overtimeConsent[0] || nextDay[0] || null;
  if (fallbackTop) {
    const distPart = fallbackTop.road_distance_km !== null ? `${fallbackTop.road_distance_km} km road` : "PIN match";
    const hubPart = fallbackTop.paired_hub ? ` · Hub: ${fallbackTop.paired_hub.name}` : "";
    const hasConsentOption = overtimeConsent.length > 0;
    return {
      scheduling_recommendation: "next_day",
      suggested_date: fallbackTop.shift.suggested_date || defaultNextDate,
      suggested_slot: "morning",
      requires_overtime_consent: hasConsentOption,
      recommended_member: fallbackTop,
      same_day_matches: [],
      overtime_consent_matches: overtimeConsent,
      next_day_matches: nextDay,
      backup_bench: backupBench,
      nearest_hub: nearestHub,
      summary_line: `${fallbackTop.name} [${fallbackTop.team_label}] · ${distPart}${hubPart} · Past daytime shift → Next Day (${fallbackTop.shift.suggested_date} AM)${hasConsentOption ? " or request team acceptance" : ""}`,
    };
  }

  return {
    scheduling_recommendation: "unmapped",
    suggested_date: defaultNextDate,
    suggested_slot: "morning",
    requires_overtime_consent: false,
    recommended_member: null,
    same_day_matches: [],
    overtime_consent_matches: [],
    next_day_matches: [],
    backup_bench: [],
    nearest_hub: nearestHub,
    summary_line: nearestHub
      ? `No active team covers this location yet (Nearest Hub: ${nearestHub.name}, ${nearestHub.distance_km} km). Backend review needed.`
      : "No active team covers this location yet — assign an alliance partner or review manually.",
  };
}

export interface EffectiveServiceabilityInput {
  pincode?: string | null;
  coords?: LatLng | null;
  installers: Array<Partial<Installer> & { id?: string }>;
  salespersons?: Array<Partial<Salesperson> & { id?: string }>;
  adminPausedPincodes?: string[] | Set<string>;
  adminForceActivePincodes?: string[] | Set<string>;
  legacyFallbackActivePincodes?: string[] | Set<string>;
}

export interface EffectiveServiceabilityResult {
  in_coverage: boolean;
  source: "admin_paused" | "admin_override" | "team_derived" | "legacy_fallback" | "uncovered";
  owned_count: number;
  alliance_count: number;
  freelancer_count: number;
  sales_count: number;
  nearest_distance_km: number | null;
  estimated_travel_surcharge: number;
}

/**
 * Single Source of Truth serviceability resolver:
 * Effective Coverage = Admin Overrides ∪ Union(Active Approved Field Members).
 */
export function resolveEffectiveServiceability(
  input: EffectiveServiceabilityInput
): EffectiveServiceabilityResult {
  const cleanPin = String(input.pincode || "").replace(/\D/g, "").slice(0, 6);
  const paused = input.adminPausedPincodes instanceof Set
    ? input.adminPausedPincodes
    : new Set(input.adminPausedPincodes || []);
  const forced = input.adminForceActivePincodes instanceof Set
    ? input.adminForceActivePincodes
    : new Set(input.adminForceActivePincodes || []);
  const legacy = input.legacyFallbackActivePincodes instanceof Set
    ? input.legacyFallbackActivePincodes
    : new Set(input.legacyFallbackActivePincodes || []);

  if (cleanPin && paused.has(cleanPin)) {
    return {
      in_coverage: false,
      source: "admin_paused",
      owned_count: 0,
      alliance_count: 0,
      freelancer_count: 0,
      sales_count: 0,
      nearest_distance_km: null,
      estimated_travel_surcharge: 0,
    };
  }

  let ownedCount = 0;
  let allianceCount = 0;
  let freelancerCount = 0;
  let salesCount = 0;
  let nearestRoadKm: number | null = null;
  let bestSurcharge = 0;

  for (const inst of input.installers) {
    if (inst.is_active === false || inst.kyc_status === "suspended") continue;
    const g = evaluateGeoMatch(inst, cleanPin, input.coords || null);
    if (!g.matched) continue;
    const tt = normalizeInstallerTeamType(inst);
    if (tt === "owned") ownedCount++;
    else if (tt === "alliance") allianceCount++;
    else freelancerCount++;

    if (g.airDistanceKm !== null) {
      const roadKm = Number((g.airDistanceKm * 1.35).toFixed(1));
      if (nearestRoadKm === null || roadKm < nearestRoadKm) {
        nearestRoadKm = roadKm;
        bestSurcharge = calculateTravelSurcharge(roadKm, inst.territory).customer_travel_surcharge;
      }
    }
  }

  for (const sp of input.salespersons || []) {
    if (sp.is_active === false) continue;
    const g = evaluateGeoMatch(sp, cleanPin, input.coords || null);
    if (g.matched) salesCount++;
  }

  const totalTech = ownedCount + allianceCount + freelancerCount;
  if (totalTech > 0) {
    return {
      in_coverage: true,
      source: "team_derived",
      owned_count: ownedCount,
      alliance_count: allianceCount,
      freelancer_count: freelancerCount,
      sales_count: salesCount,
      nearest_distance_km: nearestRoadKm,
      estimated_travel_surcharge: bestSurcharge,
    };
  }

  if (cleanPin && forced.has(cleanPin)) {
    return {
      in_coverage: true,
      source: "admin_override",
      owned_count: 0,
      alliance_count: 0,
      freelancer_count: 0,
      sales_count: salesCount,
      nearest_distance_km: null,
      estimated_travel_surcharge: 0,
    };
  }

  if (input.installers.length === 0 && cleanPin && legacy.has(cleanPin)) {
    return {
      in_coverage: true,
      source: "legacy_fallback",
      owned_count: 0,
      alliance_count: 0,
      freelancer_count: 0,
      sales_count: salesCount,
      nearest_distance_km: null,
      estimated_travel_surcharge: 0,
    };
  }

  return {
    in_coverage: false,
    source: "uncovered",
    owned_count: 0,
    alliance_count: 0,
    freelancer_count: 0,
    sales_count: salesCount,
    nearest_distance_km: null,
    estimated_travel_surcharge: 0,
  };
}

/**
 * Generates a closed GeoJSON-style [lat, lng] circle polygon so 2-ring radii
 * render cleanly and identically on BOTH Google Dynamic Maps and Leaflet OSM fallback.
 */
export function buildCirclePolygonRing(
  center: LatLng,
  radiusKm: number,
  segments: number = 48
): [number, number][] {
  if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng) || radiusKm <= 0) {
    return [];
  }
  const earthKm = 6371;
  const latRad = (center.lat * Math.PI) / 180;
  const lngRad = (center.lng * Math.PI) / 180;
  const angDist = radiusKm / earthKm;
  const pts: [number, number][] = [];

  for (let i = 0; i <= segments; i++) {
    const brg = (2 * Math.PI * i) / segments;
    const lat2 = Math.asin(
      Math.sin(latRad) * Math.cos(angDist) + Math.cos(latRad) * Math.sin(angDist) * Math.cos(brg)
    );
    const lng2 =
      lngRad +
      Math.atan2(
        Math.sin(brg) * Math.sin(angDist) * Math.cos(latRad),
        Math.cos(angDist) - Math.sin(latRad) * Math.sin(lat2)
      );
    pts.push([(lat2 * 180) / Math.PI, (lng2 * 180) / Math.PI]);
  }
  return pts;
}
