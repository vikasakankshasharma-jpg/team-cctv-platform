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

    if (escalatedCount === 0) {
      return NextResponse.json({ success: true, message: "No leads to escalate", escalatedCount: 0 });
    }

    // Commit DB updates
    await batch.commit();
    
    // Send notifications in parallel
    await Promise.all(notificationPromises);

    return NextResponse.json({ 
      success: true, 
      message: `Escalated ${escalatedCount} leads.`,
      escalatedCount 
    });

  } catch (error: any) {
    console.error("SLA Escalation Cron Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
