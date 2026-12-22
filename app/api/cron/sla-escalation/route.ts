import { NextRequest, NextResponse } from "next/server";
import { adminDb, arrayUnion } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import { parseDateSafe } from "@/lib/date-utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  // 1. Verify Cron Secret or Authenticated Admin Trigger
  const auth = await verifyCronRequest(request);
  if (!auth.authorized) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const now = new Date();
    const batch = adminDb.batch();
    const { sendAdminNotification } = await import("@/lib/notification-service");
    
    // We track SLAs for leads sitting in these queues too long
    const statusesToTrack = ["new", "site_visit", "dispatched"];
    let escalatedCount = 0;
    const notificationPromises: Promise<any>[] = [];

    for (const status of statusesToTrack) {
      // Single-field query on status avoids requiring a 3-field composite index in Firestore
      const leadsSnap = await adminDb
        .collection(COLLECTIONS.LEADS)
        .where("status", "==", status)
        .get();

      leadsSnap.docs.forEach((doc: any) => {
        const lead = doc.data();
        if (lead.is_escalated !== false) return;
        const breachAt = parseDateSafe(lead.sla_breach_at);
        if (!breachAt || breachAt.getTime() > now.getTime()) return;
        const leadRef = doc.ref;
        
        batch.update(leadRef, {
          is_escalated: true,
          follow_up_notes: arrayUnion(`[SYSTEM] SLA Breached at ${now.toISOString()} while in '${status}' status. Escalated to Admin queue.`)
        });
        
        escalatedCount++;
        
        // Push notification promise
        const leadName = lead.customer_name || "Unknown Customer";
        const msg = `🚨 *SLA BREACH ALERT*\nLead: ${leadName}\nStatus: ${status}\nThis lead has breached its SLA timeout and requires immediate attention!`;
        notificationPromises.push(sendAdminNotification(msg).catch(() => {}));
      });
    }

    // 2. Check assigned JOBS awaiting installer acceptance past their deadline (single-field query -> no composite index needed)
    let acceptanceEscalatedCount = 0;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
    const pendingJobsSnap = await adminDb
      .collection("jobs")
      .where("acceptance_status", "==", "pending")
      .get()
      .catch(() => ({ docs: [] as any[] }));

    pendingJobsSnap.docs.forEach((doc: any) => {
      const job = doc.data() || {};
      if (job.acceptance_escalated === true) return;
      if (["completed", "audited", "cancelled"].includes(String(job.status || ""))) return;
      const deadlineAt = parseDateSafe(job.acceptance_deadline_at);
      if (!deadlineAt || deadlineAt.getTime() > now.getTime()) return;

      const attempts = Array.isArray(job.assignment_attempts) ? job.assignment_attempts : [];
      batch.update(doc.ref, {
        acceptance_status: "expired",
        acceptance_escalated: true,
        acceptance_expired_at: now.toISOString(),
        assignment_attempts: [
          ...attempts,
          {
            installer_id: job.installer_id || "unknown",
            status: "expired",
            at: now.toISOString(),
            reason: "No response before acceptance deadline",
          },
        ].slice(-20),
        updated_at: now,
      });

      if (job.lead_id) {
        batch.update(adminDb.collection(COLLECTIONS.LEADS).doc(String(job.lead_id)), {
          acceptance_status: "expired",
          acceptance_escalated: true,
          acceptance_expired_at: now.toISOString(),
          updated_at: now,
        });
      }

      acceptanceEscalatedCount++;
      const custName = job.customer?.name || "Customer";
      const pin = job.address?.pincode || "N/A";
      const alertMsg =
        `🚨 *HIGH PRIORITY — Tech Did Not Respond!*\n` +
        `Job: #${doc.id.slice(0, 8).toUpperCase()}\n` +
        `Customer: ${custName} (PIN ${pin})\n` +
        `Status: Acceptance SLA Expired\n` +
        `Immediately reassign to the nearest backup team or in-house crew:\n${appUrl}/admin/dispatch?tab=jobs`;
      notificationPromises.push(sendAdminNotification(alertMsg).catch(() => {}));
    });

    if (escalatedCount === 0 && acceptanceEscalatedCount === 0) {
      return NextResponse.json({
        success: true,
        message: "No leads or job acceptances to escalate",
        escalatedCount: 0,
        acceptanceEscalatedCount: 0,
      });
    }

    // Commit DB updates
    await batch.commit();
    
    // Send notifications in parallel
    await Promise.all(notificationPromises);

    return NextResponse.json({ 
      success: true, 
      message: `Escalated ${escalatedCount} leads and ${acceptanceEscalatedCount} unresponsive job assignments.`,
      escalatedCount,
      acceptanceEscalatedCount,
    });

  } catch (error: any) {
    console.error("SLA Escalation Cron Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
