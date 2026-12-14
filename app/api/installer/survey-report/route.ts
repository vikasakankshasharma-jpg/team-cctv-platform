import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { addLeadActivity } from "@/app/actions/leads";
import { sendAdminNotification } from "@/lib/notification-service";

export async function POST(req: Request) {
  try {
    const session = await verifyInstallerSession();
    if (!session.isAuthenticated || !session.installerId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      leadId,
      actual_cable_meters,
      ladder_required,
      surface_type = "standard",
      recommended_camera_count,
      site_photos = [],
      survey_remarks = "",
    } = body;

    if (!leadId) {
      return NextResponse.json({ success: false, error: "leadId is required" }, { status: 400 });
    }

    const leadRef = adminDb.collection("leads").doc(leadId);
    const leadSnap = await leadRef.get();
    if (!leadSnap.exists) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    const lead = leadSnap.data() as any;
    const installerId = session.installerId;
    const isAssigned =
      lead?.assigned_to_installer_id === installerId ||
      lead?.assigned_installer_id === installerId ||
      lead?.broadcasted_to_installer_ids?.includes(installerId);

    // Also allow if an installer is assigned directly on site_surveys
    const surveysSnap = await adminDb
      .collection("site_surveys")
      .where("lead_id", "==", leadId)
      .get()
      .catch(() => null);
    const isSurveyAssigned = Boolean(
      surveysSnap?.docs.some((d) => d.data()?.assigned_installer_id === installerId)
    );

    if (!isAssigned && !isSurveyAssigned) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Lead not assigned to this technician" },
        { status: 403 }
      );
    }

    const instDoc = await adminDb.collection("installers").doc(installerId).get().catch(() => null);
    const installerName = instDoc?.exists ? instDoc.data()?.name || "Technician" : "Technician";

    const cleanCable = Math.max(0, Math.round(Number(actual_cable_meters || 0)));
    const cleanCamCount = recommended_camera_count
      ? Math.max(1, Math.round(Number(recommended_camera_count)))
      : undefined;
    const cleanPhotos = Array.isArray(site_photos) ? site_photos.slice(0, 6) : [];
    const submittedAt = new Date().toISOString();

    const report = {
      actual_cable_meters: cleanCable,
      ladder_required: Boolean(ladder_required),
      surface_type: ["standard", "marble", "metal", "furnished", "heavy_drilling"].includes(surface_type)
        ? surface_type
        : "standard",
      ...(cleanCamCount ? { recommended_camera_count: cleanCamCount } : {}),
      site_photos: cleanPhotos,
      survey_remarks: String(survey_remarks || "").trim(),
      submitted_at: submittedAt,
      submitted_by_installer_id: installerId,
      submitted_by_installer_name: installerName,
    };

    const existingFlags = lead?.site_surcharge_flags || {};
    const mergedFlags = {
      ...existingFlags,
      requiresLadderFee: Boolean(ladder_required),
      requiresMarbleSurcharge: surface_type === "marble",
      requiresMetalSurcharge: surface_type === "metal",
      requiresFurnishedSurcharge: surface_type === "furnished",
      requiresHeavyDrillingSurcharge: surface_type === "heavy_drilling",
    };

    const leadPatch: Record<string, any> = {
      site_survey_report: report,
      site_surcharge_flags: mergedFlags,
      updated_at: serverTimestamp(),
    };
    if (cleanCable > 0) {
      leadPatch.total_cable_length_meters = cleanCable;
    }

    const writes: Promise<any>[] = [leadRef.update(leadPatch)];
    if (surveysSnap && !surveysSnap.empty) {
      surveysSnap.docs.forEach((doc) =>
        writes.push(
          doc.ref.set(
            {
              status: "completed",
              completed_at: submittedAt,
              site_survey_report: report,
              updated_at: serverTimestamp(),
            },
            { merge: true }
          )
        )
      );
    }
    await Promise.all(writes);

    await addLeadActivity(
      leadId,
      installerId,
      `Installer ${installerName} submitted Site Survey Checklist (${cleanCable}m cable, Ladder: ${ladder_required ? "Yes" : "No"}, Surface: ${surface_type}, ${cleanPhotos.length} photo(s)).`
    );

    await sendAdminNotification(
      `📋 Site Survey Report submitted by *${installerName}* for Lead *${lead.customer_name || leadId}*: Cable *${cleanCable}m*, Ladder: *${ladder_required ? "Yes" : "No"}*, Surface: *${surface_type}*. Open Admin Lead to revise quote v2!`
    );

    return NextResponse.json({ success: true, report });
  } catch (error: any) {
    console.error("Installer Survey Report Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to save survey report" },
      { status: 500 }
    );
  }
}
