import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCirclePolygonRing,
  calculateTravelSurcharge,
  estimateJobEffort,
  evaluateShiftFeasibility,
  getAcceptanceSlaMinutes,
  getEffectiveDailyCapacity,
  getNextWorkingDayIST,
  getOptionalDailyJobCap,
  normalizeInstallerTeamType,
  resolveEffectiveServiceability,
  scoreAndRankTeamMembers,
} from "../lib/geo/field-dispatch";
import type { Hub, Installer } from "../types";

// Helper: 2026-12-22 11:00 IST == 2026-12-22T05:30:00Z (Tuesday)
const IST_1100_AM = new Date("2026-12-22T05:30:00Z");
// Helper: 2026-12-22 17:15 IST == 2026-12-22T11:45:00Z (Tuesday, late afternoon)
const IST_1715_PM = new Date("2026-12-22T11:45:00Z");
// Helper: 2026-12-27 10:00 IST == 2026-12-27T04:30:00Z (Sunday)
const IST_SUN_1000 = new Date("2026-12-27T04:30:00Z");

const baseInstaller = (overrides: Partial<Installer> & { id: string }): Installer & { id: string } => ({
  name: overrides.id,
  mobile_number: "9876543210",
  kyc_status: "verified",
  is_active: true,
  skills: ["cctv_installation", "analog_hd", "ip_cameras"],
  sla_score: 95,
  avg_rating: 4.8,
  jobs_completed: 20,
  sla_breaches: 0,
  wallet_balance: 0,
  serviceable_pincodes: [],
  territory: {
    base_coordinates: { lat: 26.9124, lng: 75.7873 },
    free_radius_km: 10,
    max_radius_km: 25,
    travel_rate_per_km: 10,
  },
  working_hours: {
    start_time: "09:30",
    end_time: "18:30",
    weekly_off_days: [0],
    slot_buffer_minutes: 30,
    accepts_after_hours: false,
    overtime_consent_required: true,
  },
  ...overrides,
});

describe("3-Tier Field Team Coverage & Daytime Shift Dispatch Engine", () => {
  it("normalizes 3-tier team types accurately (owned > alliance > freelancer)", () => {
    assert.equal(normalizeInstallerTeamType({ team_type: "owned" }), "owned");
    assert.equal(normalizeInstallerTeamType({ team_type: "alliance" }), "alliance");
    assert.equal(normalizeInstallerTeamType({ team_type: "freelancer" }), "freelancer");
    assert.equal(normalizeInstallerTeamType({ entity_type: "firm" }), "alliance");
    assert.equal(normalizeInstallerTeamType({ entity_type: "individual" }), "freelancer");
  });

  it("uses dynamic effort/distance/crew capacity by default instead of fixed crew × 2", () => {
    // No explicit hard cap -> null (auto) / 0 (dynamic mode)
    assert.equal(getOptionalDailyJobCap({ team_type: "alliance", team_size: 3 }), null);
    assert.equal(getEffectiveDailyCapacity({ team_type: "alliance", team_size: 3 }), 0);
    assert.equal(getEffectiveDailyCapacity({ team_type: "owned", team_size: 1 }), 0);
    assert.equal(getEffectiveDailyCapacity({ team_type: "freelancer", team_size: 1 }), 0);
    // Explicit admin override is still respected
    assert.equal(getOptionalDailyJobCap({ team_type: "owned", daily_capacity: 4 }), 4);
  });

  it("estimates dynamic effort from camera count, technology, cable run, height, distance & crew", () => {
    const wifi2 = estimateJobEffort({ jobType: "install", cameraCount: 2, technology: "WiFi", teamSize: 1, roadDistanceKm: 5 });
    const hd4 = estimateJobEffort({ jobType: "install", cameraCount: 4, technology: "HD", teamSize: 1, roadDistanceKm: 5 });
    const ip8HighLong = estimateJobEffort({
      jobType: "install",
      cameraCount: 8,
      technology: "IP",
      cableMeters: 290,
      mountingHeight: "high",
      teamSize: 1,
      roadDistanceKm: 18,
    });
    const ip8Crew2 = estimateJobEffort({
      jobType: "install",
      cameraCount: 8,
      technology: "IP",
      cableMeters: 290,
      mountingHeight: "high",
      teamSize: 2,
      roadDistanceKm: 18,
    });

    assert.ok(hd4.work_person_minutes > wifi2.work_person_minutes);
    assert.ok(ip8HighLong.work_person_minutes > hd4.work_person_minutes);
    assert.ok(ip8Crew2.wall_clock_work_minutes < ip8HighLong.wall_clock_work_minutes);
    assert.equal(ip8Crew2.recommended_crew, 2);
    assert.equal(ip8Crew2.effective_crew, 2);
    assert.ok(ip8HighLong.travel_one_way_minutes > hd4.travel_one_way_minutes);
  });

  it("allows multi-tech alliance crew to absorb larger effort via person-minutes budget", () => {
    // 11:00 IST -> 450m left per tech; 1 tech has 450m budget, 3 techs have 1350m budget!
    const single = evaluateShiftFeasibility({
      workingHours: { start_time: "09:30", end_time: "18:30", slot_buffer_minutes: 30, accepts_after_hours: false },
      teamSize: 1,
      bookedMinutesOnDate: 300,
      travelMinutes: 30,
      jobDurationMinutes: 180,
      requiredCrewPersonMinutes: 240,
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
    });
    assert.equal(single.status, "next_day_queued");
    assert.equal(single.remaining_crew_minutes, 150);

    const crew3 = evaluateShiftFeasibility({
      workingHours: { start_time: "09:30", end_time: "18:30", slot_buffer_minutes: 30, accepts_after_hours: false },
      teamSize: 3,
      bookedMinutesOnDate: 300,
      travelMinutes: 30,
      jobDurationMinutes: 180,
      requiredCrewPersonMinutes: 240,
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
    });
    assert.equal(crew3.status, "fits_today");
    assert.equal(crew3.remaining_crew_minutes, 1050);
  });

  it("builds complete distance-ranked backup_bench excluding the assigned primary team", () => {
    const result = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.9124, lng: 75.7873 },
      pincode: "302001",
      jobType: "install",
      cameraCount: 4,
      assignedInstallerId: "ow1",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({ id: "ow1", name: "Primary Owned", team_type: "owned", territory: { base_coordinates: { lat: 26.9124, lng: 75.7873 }, free_radius_km: 10, max_radius_km: 25 } }),
        baseInstaller({ id: "far1", name: "Far Dealer", team_type: "alliance", territory: { base_coordinates: { lat: 26.99, lng: 75.85 }, free_radius_km: 10, max_radius_km: 25 } }),
        baseInstaller({ id: "near1", name: "Near Freelancer", team_type: "freelancer", territory: { base_coordinates: { lat: 26.92, lng: 75.79 }, free_radius_km: 10, max_radius_km: 25 } }),
        baseInstaller({ id: "mid1", name: "Mid Dealer", team_type: "alliance", territory: { base_coordinates: { lat: 26.95, lng: 75.81 }, free_radius_km: 10, max_radius_km: 25 } }),
      ],
    });

    assert.equal(result.backup_bench.length, 3);
    assert.ok(!result.backup_bench.some((m) => m.id === "ow1"));
    assert.equal(result.backup_bench[0].id, "near1");
    assert.equal(result.backup_bench[1].id, "mid1");
    assert.equal(result.backup_bench[2].id, "far1");
  });

  it("computes mandatory acceptance SLA deadlines for same-day, urgent, future, and override", () => {
    assert.equal(getAcceptanceSlaMinutes({ isSameDay: true }), 30);
    assert.equal(getAcceptanceSlaMinutes({ isSameDay: true, isUrgent: true }), 20);
    assert.equal(getAcceptanceSlaMinutes({ isSameDay: false }), 60);
    assert.equal(getAcceptanceSlaMinutes({ isSameDay: true, memberOverrideMinutes: 15 }), 15);
    assert.equal(getAcceptanceSlaMinutes({ isSameDay: true, memberOverrideMinutes: 2 }), 30); // invalid override ignored
  });

  it("ranks owned > alliance > freelancer when all sit inside free ring & daytime shift", () => {
    const result = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.915, lng: 75.79 },
      pincode: "302001",
      jobType: "install",
      cameraCount: 4,
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({ id: "fr1", name: "Freelancer A", team_type: "freelancer" }),
        baseInstaller({ id: "al1", name: "Alliance Dealer", team_type: "alliance", team_size: 3 }),
        baseInstaller({ id: "ow1", name: "Owned Team", team_type: "owned" }),
      ],
    });

    assert.equal(result.scheduling_recommendation, "same_day");
    assert.equal(result.same_day_matches.length, 3);
    assert.equal(result.same_day_matches[0].id, "ow1");
    assert.equal(result.same_day_matches[1].id, "al1");
    assert.equal(result.same_day_matches[2].id, "fr1");
    assert.equal(result.recommended_member?.travel_fee.customer_travel_surcharge, 0);
  });

  it("computes 2-ring round-trip travel surcharge and 85% tech payout beyond free ring", () => {
    const freeRes = calculateTravelSurcharge(8.5, { free_radius_km: 10, travel_rate_per_km: 10 });
    assert.equal(freeRes.in_free_ring, true);
    assert.equal(freeRes.customer_travel_surcharge, 0);
    assert.equal(freeRes.installer_travel_payout, 0);

    const paidRes = calculateTravelSurcharge(18, { free_radius_km: 10, travel_rate_per_km: 10 });
    assert.equal(paidRes.in_free_ring, false);
    assert.equal(paidRes.chargeable_one_way_km, 8);
    // 8 km * 2-way * ₹10 = ₹160 -> rounded to nearest ₹50 = ₹150; 85% payout = ₹128
    assert.equal(paidRes.customer_travel_surcharge, 150);
    assert.equal(paidRes.installer_travel_payout, 128);
  });

  it("pushes nearby late-day job beyond 18:30 IST to next day unless team accepts overtime", () => {
    // 17:15 IST + 10m travel + 190m (4-cam install) + 30m buffer = 21:05 IST (> 18:30 IST!)
    const nonOptIn = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.915, lng: 75.79 },
      pincode: "302001",
      jobType: "install",
      cameraCount: 4,
      targetDateStr: "2026-12-22",
      now: IST_1715_PM,
      installers: [
        baseInstaller({
          id: "ow1",
          name: "Owned Daytime",
          team_type: "owned",
          working_hours: {
            start_time: "09:30",
            end_time: "18:30",
            weekly_off_days: [],
            slot_buffer_minutes: 30,
            accepts_after_hours: false,
          },
        }),
      ],
    });
    assert.equal(nonOptIn.scheduling_recommendation, "next_day");
    assert.equal(nonOptIn.suggested_date, "2026-12-23");
    assert.equal(nonOptIn.suggested_slot, "morning");
    assert.equal(nonOptIn.requires_overtime_consent, false);

    // Same job when team allows after-hours opt-in requests: STILL next_day default until accepted!
    const optInPending = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.915, lng: 75.79 },
      pincode: "302001",
      jobType: "install",
      cameraCount: 4,
      targetDateStr: "2026-12-22",
      now: IST_1715_PM,
      installers: [
        baseInstaller({
          id: "al1",
          name: "Alliance Dealer",
          team_type: "alliance",
          working_hours: {
            start_time: "09:30",
            end_time: "18:30",
            weekly_off_days: [],
            slot_buffer_minutes: 30,
            accepts_after_hours: true,
          },
        }),
      ],
    });
    assert.equal(optInPending.scheduling_recommendation, "next_day");
    assert.equal(optInPending.requires_overtime_consent, true);
    assert.equal(optInPending.overtime_consent_matches.length, 1);

    // Once team explicitly accepts overtime -> fits_today / same_day!
    const accepted = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.915, lng: 75.79 },
      pincode: "302001",
      jobType: "install",
      cameraCount: 4,
      targetDateStr: "2026-12-22",
      now: IST_1715_PM,
      installers: [
        baseInstaller({
          id: "al1",
          name: "Alliance Dealer",
          team_type: "alliance",
          working_hours: {
            start_time: "09:30",
            end_time: "18:30",
            accepts_after_hours: true,
          },
        }),
      ],
      overtimeAcceptedByInstallerId: { al1: true },
    });
    assert.equal(accepted.scheduling_recommendation, "same_day");
    assert.equal(accepted.recommended_member?.id, "al1");
  });

  it("skips Sunday weekly off to Monday morning in IST", () => {
    const shift = evaluateShiftFeasibility({
      workingHours: { start_time: "09:30", end_time: "18:30", weekly_off_days: [0] },
      dailyCapacity: 3,
      travelMinutes: 15,
      jobDurationMinutes: 60,
      targetDateStr: "2026-12-27",
      now: IST_SUN_1000,
    });
    assert.equal(shift.status, "next_day_queued");
    assert.equal(shift.suggested_date, "2026-12-28");
    assert.equal(shift.suggested_slot, "morning");
    assert.equal(getNextWorkingDayIST("2026-12-26", [0]), "2026-12-28");
  });

  it("pairs optimal Stock Hub (member -> hub -> customer) and applies route cluster bonus", () => {
    const hubs: Array<Hub & { id: string }> = [
      {
        id: "hub-far",
        name: "Sitapura Hub",
        manager_name: "M1",
        mobile_number: "9999999991",
        is_active: true,
        pincode_coverage: ["302022"],
        latitude: 26.78,
        longitude: 75.83,
      } as any,
      {
        id: "hub-near",
        name: "Jaipur Central Hub",
        manager_name: "M2",
        mobile_number: "9999999992",
        is_active: true,
        pincode_coverage: ["302001"],
        latitude: 26.915,
        longitude: 75.792,
      } as any,
    ];

    const result = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.92, lng: 75.795 },
      pincode: "302001",
      jobType: "service",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({ id: "t1", name: "Tech Clustered", team_type: "alliance" }),
        baseInstaller({ id: "t2", name: "Tech Idle", team_type: "alliance" }),
      ],
      hubs,
      workloadByInstallerId: {
        t1: { openJobs: 1, bookedMinutes: 60, stopCoords: [{ lat: 26.921, lng: 75.796 }] },
        t2: { openJobs: 0, bookedMinutes: 0, stopCoords: [] },
      },
    });

    assert.equal(result.recommended_member?.id, "t1");
    assert.equal(result.recommended_member?.cluster_bonus_applied, true);
    assert.equal(result.recommended_member?.paired_hub?.id, "hub-near");
  });

  it("resolves effective serviceability strictly from active field teams + admin overrides", () => {
    const installers = [
      baseInstaller({
        id: "al-dausa",
        team_type: "alliance",
        serviceable_pincodes: ["303303"],
        territory: {
          base_coordinates: { lat: 26.8932, lng: 76.3375 },
          free_radius_km: 10,
          max_radius_km: 25,
        },
      }),
    ];

    const coveredByAlliance = resolveEffectiveServiceability({
      pincode: "303303",
      installers,
    });
    assert.equal(coveredByAlliance.in_coverage, true);
    assert.equal(coveredByAlliance.source, "team_derived");
    assert.equal(coveredByAlliance.alliance_count, 1);

    const pausedByAdmin = resolveEffectiveServiceability({
      pincode: "303303",
      installers,
      adminPausedPincodes: ["303303"],
    });
    assert.equal(pausedByAdmin.in_coverage, false);
    assert.equal(pausedByAdmin.source, "admin_paused");

    const uncovered = resolveEffectiveServiceability({
      pincode: "110001",
      installers,
    });
    assert.equal(uncovered.in_coverage, false);
    assert.equal(uncovered.source, "uncovered");

    const fallbackOnlyWhenEmpty = resolveEffectiveServiceability({
      pincode: "302001",
      installers: [],
      legacyFallbackActivePincodes: ["302001"],
    });
    assert.equal(fallbackOnlyWhenEmpty.in_coverage, true);
    assert.equal(fallbackOnlyWhenEmpty.source, "legacy_fallback");
  });

  it("builds a closed circle polygon ring for both Google Maps and OSM Leaflet", () => {
    const ring = buildCirclePolygonRing({ lat: 26.9124, lng: 75.7873 }, 10, 32);
    assert.equal(ring.length, 33);
    assert.ok(Math.abs(ring[0][0] - ring[32][0]) < 1e-6);
    assert.ok(Math.abs(ring[0][1] - ring[32][1]) < 1e-6);
  });

  it("anchors customer travel fee to pinned Base Location while ETA uses live GPS (zero unfair surge)", () => {
    const customerNearBase = { lat: 26.925, lng: 75.7873 }; // ~1.4 km air (~1.9 km road) from Base
    const techFarOnAnotherJob = { lat: 27.1, lng: 75.7873 }; // ~20 km north of customer right now

    const result = scoreAndRankTeamMembers({
      customerCoords: customerNearBase,
      pincode: "302001",
      jobType: "service",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({
          id: "t-fair",
          name: "Tech Base Fair",
          territory: {
            base_coordinates: { lat: 26.9124, lng: 75.7873 },
            free_radius_km: 10,
            max_radius_km: 25,
            travel_rate_per_km: 10,
          },
        }),
      ],
      liveLocationsByAgentId: {
        "t-fair": { lat: techFarOnAnotherJob.lat, lng: techFarOnAnotherJob.lng },
      },
    });

    const member = result.recommended_member!;
    assert.ok(member, "Member should still match");
    assert.equal(member.travel_fee.in_free_ring, true, "Customer near Base Pin must stay in free ring");
    assert.equal(member.travel_fee.customer_travel_surcharge, 0, "Live GPS drift must not add customer travel fee");
    assert.ok((member.road_distance_km ?? 0) > 20, "Live ETA road distance must reflect tech's live GPS");
  });

  it("charges ₹0 surprise travel fee for PIN-only override installer with no Base Pin", () => {
    const result = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.92, lng: 75.79 },
      pincode: "303007",
      jobType: "service",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({
          id: "t-pinonly",
          name: "PIN Only Partner",
          serviceable_pincodes: ["303007"],
          territory: {
            free_radius_km: 10,
            max_radius_km: 25,
            travel_rate_per_km: 10,
          },
        }),
      ],
      liveLocationsByAgentId: {
        "t-pinonly": { lat: 27.2, lng: 75.9 },
      },
    });

    const member = result.recommended_member!;
    assert.ok(member, "PIN-only member should match exact_pincode");
    assert.equal(member.match_reason, "exact_pincode:303007");
    assert.equal(member.travel_fee.customer_travel_surcharge, 0);
  });

  it("keeps manual outside-ring PIN override matched AND fairly pays base-to-site travel fee", () => {
    // Bagru ~31 km air (~42 km road) from central Jaipur base
    const result = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.812, lng: 75.545 },
      pincode: "303007",
      jobType: "install",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [
        baseInstaller({
          id: "t-override",
          name: "Override Tech",
          serviceable_pincodes: ["303007"],
          territory: {
            base_coordinates: { lat: 26.9124, lng: 75.7873 },
            free_radius_km: 10,
            max_radius_km: 20,
            travel_rate_per_km: 10,
          },
        }),
      ],
    });

    const member = result.recommended_member!;
    assert.ok(member, "Manual override PIN must still match outside max ring");
    assert.equal(member.match_reason, "exact_pincode:303007");
    assert.equal(member.travel_fee.in_free_ring, false);
    assert.ok(member.travel_fee.customer_travel_surcharge > 0, "Customer pays transparent travel beyond free ring");
    assert.ok(member.travel_fee.installer_travel_payout > 0, "Installer receives travel payout");
  });

  it("enforces Strict Custom Polygon Split mode when customer has GPS, and falls back to PIN if no GPS", () => {
    const westHalfJhotwara = [
      { lat: 26.92, lng: 75.68 },
      { lat: 26.98, lng: 75.68 },
      { lat: 26.98, lng: 75.73 },
      { lat: 26.92, lng: 75.73 },
    ];
    const teamWest = baseInstaller({
      id: "t-west",
      name: "West Split Team",
      serviceable_pincodes: ["302012"],
      territory: {
        base_coordinates: { lat: 26.95, lng: 75.70 },
        free_radius_km: 10,
        max_radius_km: 25,
        coverage_type: "polygon",
        polygon_coordinates: westHalfJhotwara,
      },
    });

    // Customer GPS inside West polygon -> MATCH
    const inside = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.95, lng: 75.71 },
      pincode: "302012",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [teamWest],
    });
    assert.equal(inside.recommended_member?.id, "t-west");
    assert.equal(inside.recommended_member?.match_reason, "member_polygon");

    // Customer GPS in East half (still 302012, inside 25 km radius, OUTSIDE split polygon) -> NO MATCH
    const outside = scoreAndRankTeamMembers({
      customerCoords: { lat: 26.95, lng: 75.76 },
      pincode: "302012",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [teamWest],
    });
    assert.equal(outside.recommended_member, null);

    // Customer with NO GPS pin (PIN-only booking for 302012) -> safe fallback MATCH
    const noGps = scoreAndRankTeamMembers({
      customerCoords: null,
      pincode: "302012",
      targetDateStr: "2026-12-22",
      now: IST_1100_AM,
      installers: [teamWest],
    });
    assert.equal(noGps.recommended_member?.id, "t-west");
    assert.equal(noGps.recommended_member?.match_reason, "exact_pincode:302012");
  });
});
