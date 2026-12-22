import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { COLLECTIONS } from "@/lib/constants";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import { getTodayIST } from "@/lib/date-utils";

export async function GET(req: Request) {
  try {
    const session = await verifyInstallerSession();
    if (!session.isAuthenticated || !session.installerId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const selectedDate = searchParams.get("date") || getTodayIST();

    // Fetch leads assigned to this installer (dual-pointer safe: assigned_to_installer_id + assigned_installer_id)
    const [primarySnap, fallbackSnap] = await Promise.all([
      adminDb
        .collection(COLLECTIONS.LEADS)
        .where("assigned_to_installer_id", "==", session.installerId)
        .limit(150)
        .get(),
      adminDb
        .collection(COLLECTIONS.LEADS)
        .where("assigned_installer_id", "==", session.installerId)
        .limit(150)
        .get(),
    ]);
    const leadsById = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    primarySnap.docs.forEach((d) => leadsById.set(d.id, d));
    fallbackSnap.docs.forEach((d) => leadsById.set(d.id, d));

    const allLeads: any[] = [];
    leadsById.forEach((doc) => {
      const data = doc.data();
      const pincode = data.location?.pincode || data.address?.pincode || data.billing_details?.pincode || "";
      const defaultCoords = pincode ? getPincodeCoordinates(pincode) : null;
      const coords = data.location?.lat && data.location?.lng
        ? { lat: data.location.lat, lng: data.location.lng }
        : data.address?.coordinates || data.billing_details?.coordinates || defaultCoords;

      allLeads.push({
        id: doc.id,
        ...data,
        coordinates: coords,
        map_url: data.location?.map_url || data.address?.map_url || (coords ? `https://maps.google.com/?q=${coords.lat},${coords.lng}` : null),
      });
    });

    // Separate into scheduled for this date vs unscheduled / pending pool
    const scheduledStops = allLeads
      .filter((l) => l.scheduled_date === selectedDate)
      .sort((a, b) => (Number(a.route_order) || 999) - (Number(b.route_order) || 999));

    const pendingPool = allLeads.filter(
      (l) => l.scheduled_date !== selectedDate && l.status !== "won" && l.status !== "lost"
    );

    return NextResponse.json({
      success: true,
      selectedDate,
      scheduledStops,
      pendingPool,
    });
  } catch (error: any) {
    console.error("[Installer Route GET Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await verifyInstallerSession();
    if (!session.isAuthenticated || !session.installerId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { action, leadId, scheduledDate, timeSlot, routeOrder, reorderedStops } = body;

    const assertInstallerOwnsLead = async (id: string) => {
      const snap = await adminDb.collection(COLLECTIONS.LEADS).doc(id).get();
      if (!snap.exists) return false;
      const d = snap.data() || {};
      return (
        d.assigned_to_installer_id === session.installerId ||
        d.assigned_installer_id === session.installerId
      );
    };

    const batch = adminDb.batch();

    if (action === "reorder" && Array.isArray(reorderedStops)) {
      const checks = await Promise.all(
        reorderedStops.map((stop: { id: string }) => assertInstallerOwnsLead(String(stop?.id || "")))
      );
      if (checks.some((ok) => !ok)) {
        return NextResponse.json({ success: false, error: "Forbidden: one or more jobs are not assigned to you" }, { status: 403 });
      }
      // Batch update the route sequence
      reorderedStops.forEach((stop: { id: string; route_order: number; time_slot?: string }) => {
        const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(stop.id);
        batch.update(leadRef, {
          route_order: stop.route_order,
          ...(stop.time_slot ? { time_slot: stop.time_slot } : {}),
          updated_at: serverTimestamp(),
        });
      });

      await batch.commit();
      return NextResponse.json({ success: true, message: "Route reordered successfully" });
    }

    if (action === "schedule" && leadId && scheduledDate) {
      if (!(await assertInstallerOwnsLead(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      await leadRef.update({
        scheduled_date: scheduledDate,
        time_slot: timeSlot || "morning",
        route_order: Number(routeOrder) || 1,
        updated_at: serverTimestamp(),
      });

      return NextResponse.json({ success: true, message: "Stop scheduled successfully" });
    }

    if (action === "unschedule" && leadId) {
      if (!(await assertInstallerOwnsLead(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      await leadRef.update({
        scheduled_date: null,
        time_slot: null,
        route_order: null,
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: "Stop moved back to pending pool" });
    }

    if (action === "update_status" && leadId && body.status) {
      if (!(await assertInstallerOwnsLead(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      const updatePayload: any = {
        status: body.status,
        updated_at: serverTimestamp(),
      };
      if (body.status === "site_visit") {
        updatePayload.site_visit_date = new Date().toISOString();
      }
      await leadRef.update(updatePayload);
      return NextResponse.json({ success: true, message: `Status updated to ${body.status}` });
    }

    if (action === "respond_assignment" && leadId && (body.decision === "accept" || body.decision === "decline")) {
      if (!(await assertInstallerOwnsLead(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      const leadSnap = await leadRef.get();
      const leadData = leadSnap.data() || {};
      const accepted = body.decision === "accept";
      const declineReason = body.reason ? String(body.reason).slice(0, 200) : "Unavailable";
      const nowIso = new Date().toISOString();

      const updateFields: Record<string, any> = {
        acceptance_status: accepted ? "accepted" : "declined",
        acceptance_escalated: !accepted,
        ...(accepted ? { accepted_at: serverTimestamp(), decline_reason: null } : { declined_at: serverTimestamp(), decline_reason: declineReason }),
        updated_at: serverTimestamp(),
      };
      await leadRef.update(updateFields);

      // Sync linked Job(s) assigned to this installer
      const jobsSnap = await adminDb
        .collection("jobs")
        .where("lead_id", "==", leadId)
        .get()
        .catch(() => ({ docs: [] as any[] }));

      await Promise.all(
        jobsSnap.docs.map(async (jDoc: any) => {
          const jData = jDoc.data() || {};
          if (jData.installer_id && jData.installer_id !== session.installerId) return;
          const attempts = Array.isArray(jData.assignment_attempts) ? jData.assignment_attempts : [];
          await jDoc.ref.update({
            ...updateFields,
            assignment_attempts: [
              ...attempts,
              {
                installer_id: session.installerId,
                name: leadData.assigned_installer_name || session.installerId,
                status: accepted ? "accepted" : "declined",
                at: nowIso,
                ...(accepted ? {} : { reason: declineReason }),
              },
            ].slice(-20),
          });
        })
      );

      if (!accepted) {
        const { sendAdminNotification } = await import("@/lib/notification-service");
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
        const custName = leadData.customer_name || "Customer";
        const pin = leadData.address?.pincode || leadData.detected_pincode || "N/A";
        await sendAdminNotification(
          `🚨 *HIGH ALERT — Assigned Tech Declined Job*\n` +
            `Customer: ${custName} (PIN ${pin})\n` +
            `Tech: ${leadData.assigned_installer_name || session.installerId}\n` +
            `Reason: ${declineReason}\n` +
            `Open Dispatch immediately to reassign to the nearest backup team:\n${appUrl}/admin/dispatch?tab=jobs`
        ).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        acceptance_status: accepted ? "accepted" : "declined",
        message: accepted
          ? "Job accepted! Customer & Admin confirmed."
          : "Job declined — Admin alerted immediately to reassign to backup team.",
      });
    }

    if (action === "respond_overtime" && leadId && (body.decision === "accept_today" || body.decision === "keep_tomorrow")) {
      if (!(await assertInstallerOwnsLead(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      const leadSnap = await leadRef.get();
      const leadData = leadSnap.data() || {};
      const accepted = body.decision === "accept_today";
      const targetDate = accepted ? getTodayIST() : (leadData.suggested_service_date || getTodayIST());

      await leadRef.update({
        overtime_status: accepted ? "accepted" : "declined",
        overtime_consent_needed: false,
        overtime_responded_at: serverTimestamp(),
        scheduling_recommendation: accepted ? "same_day" : "next_day",
        scheduled_date: targetDate,
        scheduled_visit_date: targetDate,
        time_slot: accepted ? "evening" : "morning",
        updated_at: serverTimestamp(),
      });

      return NextResponse.json({
        success: true,
        decision: body.decision,
        scheduled_date: targetDate,
        message: accepted
          ? "After-hours job accepted for today."
          : `Kept safely scheduled for ${targetDate} morning.`,
      });
    }

    return NextResponse.json({ success: false, error: "Invalid action or parameters" }, { status: 400 });
  } catch (error: any) {
    console.error("[Installer Route POST Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
