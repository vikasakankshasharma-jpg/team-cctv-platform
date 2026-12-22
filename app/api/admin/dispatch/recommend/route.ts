import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import { getTodayIST } from "@/lib/date-utils";
import { estimateJobEffort, scoreAndRankTeamMembers, type DispatchJobType } from "@/lib/geo/field-dispatch";
import type { Hub, Installer } from "@/types";
import type { LatLng } from "@/lib/routing/optimizer";

const ALLOWED_ROLES = [
  "super_admin",
  "admin",
  "operations_manager",
  "dispatch_coordinator",
  "sales_manager",
  "sales_staff",
  "salesperson",
];

/**
 * POST /api/admin/dispatch/recommend
 * Computes the ranked 3-tier service team recommendation (Owned > Alliance > Freelancer)
 * with 2-ring travel surcharge, paired Stock Hub, and IST daytime working-hours spillover.
 */
export async function POST(req: Request) {
  try {
    await requireRoleApi(ALLOWED_ROLES);
  } catch {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const targetDateStr = String(body?.targetDate || getTodayIST()).slice(0, 10);
    let jobType = (body?.jobType || "install") as DispatchJobType;
    let cameraCount = Number(body?.cameraCount || 4);
    let technology: string | null = body?.technology ? String(body.technology) : null;
    let cableMeters: number | null = Number.isFinite(Number(body?.cableMeters)) ? Number(body.cableMeters) : null;
    let mountingHeight: string | null = body?.mountingHeight ? String(body.mountingHeight) : null;
    let assignedInstallerId: string | null = body?.assignedInstallerId ? String(body.assignedInstallerId) : null;
    let leadId: string | null = body?.leadId ? String(body.leadId) : null;
    let pincode = String(body?.pincode || "").replace(/\D/g, "").slice(0, 6);
    let customerCoords: LatLng | null =
      Number.isFinite(Number(body?.lat)) && Number.isFinite(Number(body?.lng))
        ? { lat: Number(body.lat), lng: Number(body.lng) }
        : null;
    let requiredSkills: string[] = Array.isArray(body?.requiredSkills) ? body.requiredSkills : [];

    // Hydrate from jobId if provided (takes precedence for assignedInstallerId & survey scope)
    if (body?.jobId) {
      const jobSnap = await adminDb.collection("jobs").doc(String(body.jobId)).get();
      if (jobSnap.exists) {
        const j = jobSnap.data() || {};
        if (!assignedInstallerId && j.installer_id) assignedInstallerId = String(j.installer_id);
        if (!leadId && j.lead_id) leadId = String(j.lead_id);
        if (!body?.jobType && j.type) {
          const jt = String(j.type).toLowerCase();
          if (jt === "survey") jobType = "survey";
          else if (jt.includes("amc")) jobType = "amc";
          else if (jt.includes("warranty")) jobType = "warranty";
          else if (jt.includes("service")) jobType = "service";
        }
        if (!pincode) {
          pincode = String(j.address?.pincode || j.location?.pincode || j.pincode || "")
            .replace(/\D/g, "")
            .slice(0, 6);
        }
        if (!customerCoords) {
          const lat = Number(j.address?.coordinates?.lat ?? j.location?.lat);
          const lng = Number(j.address?.coordinates?.lng ?? j.location?.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38) {
            customerCoords = { lat, lng };
          }
        }
        if (j.site_survey) {
          if (cableMeters === null && Number.isFinite(Number(j.site_survey.actual_cable_meters))) {
            cableMeters = Number(j.site_survey.actual_cable_meters);
          }
          if (!mountingHeight && j.site_survey.ladder_required) {
            mountingHeight = "high";
          }
        }
        if (Number.isFinite(Number(j.camera_count))) cameraCount = Number(j.camera_count);
        if (!technology && j.technology) technology = String(j.technology);
      }
    }

    // Hydrate from leadId if provided
    if (leadId) {
      const leadSnap = await adminDb.collection("leads").doc(String(leadId)).get();
      if (leadSnap.exists) {
        const l = leadSnap.data() || {};
        if (!assignedInstallerId && (l.assigned_to_installer_id || l.assigned_installer_id)) {
          assignedInstallerId = String(l.assigned_to_installer_id || l.assigned_installer_id);
        }
        if (!pincode) {
          pincode = String(
            l.location?.pincode || l.address?.pincode || l.detected_pincode || l.pincode || ""
          )
            .replace(/\D/g, "")
            .slice(0, 6);
        }
        if (!customerCoords) {
          const lat = Number(l.location?.lat ?? l.address?.coordinates?.lat ?? l.lat);
          const lng = Number(l.location?.lng ?? l.address?.coordinates?.lng ?? l.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38) {
            customerCoords = { lat, lng };
          }
        }
        const wizard = l.wizard_answers || {};
        const survey = l.site_survey_report || {};
        cameraCount = Number(survey.recommended_camera_count || l.camera_count || wizard.camera_count || cameraCount || 4);
        if (!technology) {
          technology = wizard.technology || wizard.system_type || l.technology || null;
        }
        if (cableMeters === null && Number.isFinite(Number(survey.actual_cable_meters ?? wizard.cable_meters))) {
          cableMeters = Number(survey.actual_cable_meters ?? wizard.cable_meters);
        }
        if (!mountingHeight) {
          mountingHeight = survey.ladder_required ? "high" : (wizard.mounting_height || null);
        }
      }
    }

    // Fallback to authoritative pincode polygon centroid
    if (!customerCoords && pincode.length === 6) {
      customerCoords = getPincodeCoordinates(pincode);
    }

    const [installersSnap, hubsSnap, agentLocsSnap, jobsSnap, leadsSchedSnap] = await Promise.all([
      adminDb.collection("installers").where("is_active", "==", true).get(),
      adminDb.collection("hubs").where("is_active", "==", true).get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("agent_locations").get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("jobs").where("scheduled_date", "==", targetDateStr).get().catch(() => ({ docs: [] as any[] })),
      adminDb.collection("leads").where("scheduled_date", "==", targetDateStr).get().catch(() => ({ docs: [] as any[] })),
    ]);

    const installers = installersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Installer) }));
    const hubs = hubsSnap.docs.map((d: any) => ({ id: d.id, ...(d.data() as Hub) }));

    const liveLocationsByAgentId: Record<string, { lat: number; lng: number; updatedAtMs?: number }> = {};
    agentLocsSnap.docs.forEach((doc: any) => {
      const d = doc.data();
      if (typeof d?.lat === "number" && typeof d?.lng === "number") {
        const updatedMs = d.updated_at?.toDate?.()?.getTime?.() || (typeof d.updated_at === "string" ? new Date(d.updated_at).getTime() : undefined);
        liveLocationsByAgentId[doc.id] = { lat: d.lat, lng: d.lng, updatedAtMs: updatedMs };
      }
    });

    const workloadByInstallerId: Record<string, { openJobs: number; bookedMinutes: number; stopCoords: LatLng[] }> = {};
    const addLoad = (instId: string | undefined, coords: LatLng | null, mins: number) => {
      if (!instId) return;
      if (!workloadByInstallerId[instId]) {
        workloadByInstallerId[instId] = { openJobs: 0, bookedMinutes: 0, stopCoords: [] };
      }
      workloadByInstallerId[instId].openJobs += 1;
      workloadByInstallerId[instId].bookedMinutes += mins;
      if (coords) workloadByInstallerId[instId].stopCoords.push(coords);
    };

    const seenIds = new Set<string>();
    jobsSnap.docs.forEach((doc: any) => {
      const j = doc.data();
      if (["completed", "audited", "cancelled"].includes(String(j.status || ""))) return;
      if (j.lead_id) seenIds.add(j.lead_id);
      const lat = Number(j.address?.coordinates?.lat ?? j.location?.lat);
      const lng = Number(j.address?.coordinates?.lng ?? j.location?.lng);
      const jtRaw = String(j.type || "install").toLowerCase();
      const jEffortType: DispatchJobType =
        jtRaw === "survey" ? "survey" : jtRaw.includes("amc") ? "amc" : jtRaw.includes("warranty") ? "warranty" : jtRaw.includes("service") ? "service" : "install";
      const jEffort = estimateJobEffort({
        jobType: jEffortType,
        cameraCount: Number(j.camera_count || 4),
        technology: j.technology || null,
        cableMeters: Number(j.site_survey?.actual_cable_meters || 0) || null,
        mountingHeight: j.site_survey?.ladder_required ? "high" : null,
        teamSize: 1,
      });
      addLoad(
        j.installer_id,
        Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
        Number(j.estimated_effort_minutes || jEffort.total_crew_person_minutes)
      );
    });
    leadsSchedSnap.docs.forEach((doc: any) => {
      if (seenIds.has(doc.id)) return;
      const l = doc.data();
      if (["won", "lost", "cancelled", "completed"].includes(String(l.status || ""))) return;
      const instId = l.assigned_to_installer_id || l.assigned_installer_id;
      const lat = Number(l.location?.lat ?? l.address?.coordinates?.lat);
      const lng = Number(l.location?.lng ?? l.address?.coordinates?.lng);
      const lEffort = estimateJobEffort({
        jobType: l.status === "site_visit" ? "survey" : "install",
        cameraCount: Number(l.camera_count || l.wizard_answers?.camera_count || 4),
        technology: l.wizard_answers?.technology || l.technology || null,
        teamSize: 1,
      });
      addLoad(instId, Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null, lEffort.total_crew_person_minutes);
    });

    const jobEffort = estimateJobEffort({
      jobType,
      cameraCount,
      technology,
      cableMeters,
      mountingHeight,
      teamSize: 1,
    });

    const result = scoreAndRankTeamMembers({
      customerCoords,
      pincode,
      requiredSkills,
      jobType,
      cameraCount,
      technology,
      cableMeters,
      mountingHeight,
      assignedInstallerId,
      targetDateStr,
      installers,
      hubs,
      liveLocationsByAgentId,
      workloadByInstallerId,
    });

    return NextResponse.json({
      success: true,
      pincode,
      customerCoords,
      targetDateStr,
      assigned_installer_id: assignedInstallerId,
      job_effort: jobEffort,
      ...result,
    });
  } catch (err: any) {
    console.error("[dispatch/recommend] Error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Recommendation failed" }, { status: 500 });
  }
}
