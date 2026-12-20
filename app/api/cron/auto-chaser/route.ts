import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { Msg91WhatsAppProvider } from "@/lib/whatsapp/msg91-provider";
import { nudgeExpiringFreeWindows } from "@/lib/whatsapp/inbox-service";
import { addLeadActivity } from "@/app/actions/leads";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import { assertPaidFeatureAllowed } from "@/lib/billing/budget-tracker";
import { getTodayIST } from "@/lib/date-utils";

export async function GET(req: Request) {
  try {
    const auth = await verifyCronRequest(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const guard = await assertPaidFeatureAllowed("whatsapp_bulk");
    if (!guard.allowed) {
      return NextResponse.json({ success: true, skipped: true, reason: guard.reason });
    }

    const msg91 = new Msg91WhatsAppProvider();
    const today = getTodayIST();

    const leadsRef = adminDb.collection("leads");
    const preSaleQuery = await leadsRef
      .where("status", "in", ["contacted", "negotiating"])
      .where("next_followup_date", "==", today)
      .where("do_not_disturb", "!=", true) // Respect opt-outs!
      .get();

    let followedUpCount = 0;
    let staledCount = 0;

    for (const doc of preSaleQuery.docs) {
      const lead = doc.data();
      const leadId = doc.id;
      
      const leadPhone = lead.mobile_number || lead.phone;
      const leadName = lead.customer_name || lead.name || "Customer";
      if (!leadPhone) continue;

      // Check the 3-Strike Limit
      const currentCount = lead.followup_count || 0;
      if (currentCount >= 3) {
        // Customer ghosted us after 3 automated attempts. Mark as stale/lost.
        await doc.ref.update({
          status: "lost", // or 'stale'
          next_followup_date: null,
          updated_at: new Date()
        });
        await addLeadActivity(leadId, "system", "System stopped follow-ups (Customer ghosted after 3 attempts). Status marked as LOST.");
        staledCount++;
        continue; 
      }

      // STAGE-BASED ROUTING
      let templateSent = false;
      let activityLog = "";

      if (lead.status === "contacted") {
        // Stage 1: Just got the quote
        
        let quoteAmount = lead.total_payable || "your custom price";
        if (!lead.total_payable) {
           // Try to find the latest quote
           const qs = await adminDb.collection("quotes").where("lead_id", "==", leadId).limit(5).get();
           if (!qs.empty) {
             const sorted = qs.docs.sort((a, b) => {
               const ta = new Date(a.data().createdAt || a.data().created_at || 0).getTime();
               const tb = new Date(b.data().createdAt || b.data().created_at || 0).getTime();
               return tb - ta;
             });
             quoteAmount = sorted[0].data().total_payable || quoteAmount;
           }
        }

        const res = await msg91.sendQuoteFollowup({
          phone: leadPhone,
          customerName: leadName,
          amount: quoteAmount
        });

        templateSent = res.success;
        activityLog = "System automatically sent Stage 1 Follow-up (Quote Review).";

      } else if (lead.status === "negotiating") {
        let quoteAmount = lead.total_payable || "your custom price";
        if (!lead.total_payable) {
           const qs = await adminDb.collection("quotes").where("lead_id", "==", leadId).limit(5).get();
           if (!qs.empty) {
             const sorted = qs.docs.sort((a, b) => {
               const ta = new Date(a.data().createdAt || a.data().created_at || 0).getTime();
               const tb = new Date(b.data().createdAt || b.data().created_at || 0).getTime();
               return tb - ta;
             });
             quoteAmount = sorted[0].data().total_payable || quoteAmount;
           }
        }

        const res = await msg91.sendNegotiationNudge({
          phone: leadPhone,
          customerName: leadName,
          amount: quoteAmount
        });

        templateSent = res.success;
        activityLog = "System automatically sent Stage 2 Follow-up (Negotiation Nudge).";
      }

      if (templateSent) {
        followedUpCount++;
        await addLeadActivity(leadId, "system", activityLog);
        
        // Increment the strike counter and clear today's date
        await doc.ref.update({
          followup_count: currentCount + 1,
          next_followup_date: null,
          updated_at: new Date()
        });
      }
    }

    
    // ==============================================================================
    // POST-SALE FEEDBACK REQUEST (REVIEW GATING)
    // ==============================================================================
    const completedQuery = await leadsRef
      .where("status", "==", "completed")
      .where("feedback_requested", "==", false)
      .get();

    let feedbackSentCount = 0;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const now = new Date().getTime();

    for (const doc of completedQuery.docs) {
      const lead = doc.data();
      
      // Only send if it's been at least 24 hours since completion (updated_at)
      // If we don't have updated_at, we might just send it immediately, but let's be safe.
      const completedTime = lead.updated_at ? new Date(lead.updated_at.toDate ? lead.updated_at.toDate() : lead.updated_at).getTime() : now - ONE_DAY_MS;
      
      if (now - completedTime >= ONE_DAY_MS) {
        const feedbackPhone = lead.mobile_number || lead.phone;
        if (feedbackPhone) {
          const res = await msg91.sendFeedbackRequest({
            phone: feedbackPhone,
            customerName: lead.customer_name || lead.name || "Customer",
            leadId: doc.id
          });

          if (res.success) {
            feedbackSentCount++;
            await addLeadActivity(doc.id, "system", "System automatically sent 24-hour Post-Sale Feedback/Review Request via WhatsApp.");
            await doc.ref.update({
              feedback_requested: true,
              updated_at: new Date()
            });
          }
        }
      }
    }


    const freeWindowStats = await nudgeExpiringFreeWindows().catch(() => ({
      checked: 0,
      nudged: 0,
    }));

    return NextResponse.json({
      success: true,
      freeWindowNudged: freeWindowStats.nudged,
      message: `Auto-Chaser complete. Sent ${followedUpCount} messages, ${freeWindowStats.nudged} free-window nudges. Staled ${staledCount} ghosted leads.`,
    });

  } catch (error: any) {
    console.error("Auto-Chaser Cron Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
