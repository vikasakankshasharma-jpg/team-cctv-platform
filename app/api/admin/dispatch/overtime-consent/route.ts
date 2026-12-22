import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { getTodayIST, getTomorrowIST } from "@/lib/date-utils";

/**
 * POST /api/admin/dispatch/overtime-consent
 * Requests explicit after-hours / overtime acceptance from a nearby Owned, Alliance, or Freelancer team.
 * Meanwhile, the job/lead defaults safely to the Next Day Morning until accepted.
 */
export async function POST(req: Request) {
  let session;
  try {
    session = await requireRoleApi([
      "super_admin",
      "admin",
      "operations_manager",
      "dispatch_coordinator",
    ]);
  } catch {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { leadId, jobId, installerId, note, suggestedDate } = body || {};
    if ((!leadId && !jobId) || !installerId) {
      return NextResponse.json(
        { success: false, error: "installerId and leadId or jobId are required" },
        { status: 400 }
      );
    }

    const instSnap = await adminDb.collection("installers").doc(String(installerId)).get();
    if (!instSnap.exists) {
      return NextResponse.json({ success: false, error: "Installer not found" }, { status: 404 });
    }
    const inst = instSnap.data() || {};
    const nextDate = String(suggestedDate || getTomorrowIST()).slice(0, 10);

    let resolvedLeadId = leadId ? String(leadId) : "";
    let customerName = "Customer";
    let locationText = "";

    const consentPayload = {
      overtime_status: "requested",
      overtime_consent_needed: true,
      overtime_requested_installer_id: String(installerId),
      overtime_requested_installer_name: inst.name || "Team Member",
      overtime_requested_at: serverTimestamp(),
      overtime_requested_by: session.uid || "admin",
      overtime_note: note ? String(note).slice(0, 240) : null,
      scheduling_recommendation: "next_day",
      suggested_service_date: nextDate,
      suggested_service_slot: "morning",
      updated_at: serverTimestamp(),
    };

    if (jobId) {
      const jobRef = adminDb.collection("jobs").doc(String(jobId));
      const jobSnap = await jobRef.get();
      if (jobSnap.exists) {
        const jd = jobSnap.data() || {};
        if (!resolvedLeadId && jd.lead_id) resolvedLeadId = String(jd.lead_id);
        customerName = jd.customer?.name || customerName;
        await jobRef.update(consentPayload);
      }
    }

    if (resolvedLeadId) {
      const leadRef = adminDb.collection("leads").doc(resolvedLeadId);
      const leadSnap = await leadRef.get();
      if (leadSnap.exists) {
        const ld = leadSnap.data() || {};
        customerName = ld.customer_name || customerName;
        locationText = ld.address?.pincode || ld.detected_pincode || "";
        await leadRef.update({
          ...consentPayload,
          // Keep assigned dual-pointer synced so the request appears in their portal
          assigned_to_installer_id: ld.assigned_to_installer_id || String(installerId),
          assigned_installer_id: ld.assigned_installer_id || String(installerId),
        });
      }
    }

    // Best-effort WhatsApp notification to team member
    if (inst.mobile_number) {
      try {
        const { sendCustomerWhatsApp } = await import("@/lib/notification-service");
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
        await sendCustomerWhatsApp(
          String(inst.mobile_number),
          `⏰ *After-Hours Job Request (Optional)*\n` +
            `Customer: ${customerName}${locationText ? ` (PIN ${locationText})` : ""}\n` +
            `Default Schedule: Tomorrow Morning (${nextDate})\n` +
            `This job is beyond your daytime hours (${inst.working_hours?.end_time || "18:30"} IST). ` +
            `Open your TEAM app to *Accept Today (${getTodayIST()})* or *Keep Tomorrow Morning*.\n${appUrl}/installer/dashboard`
        );
      } catch {
        // Non-blocking notification
      }
    }

    return NextResponse.json({
      success: true,
      overtime_status: "requested",
      suggested_date: nextDate,
      installer_name: inst.name || "Team Member",
    });
  } catch (err: any) {
    console.error("[dispatch/overtime-consent] Error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Failed to send request" }, { status: 500 });
  }
}
