import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { FollowUpTask } from "@/types";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import { assertPaidFeatureAllowed } from "@/lib/billing/budget-tracker";

// Mocking WhatsApp Delivery Service
async function sendWhatsAppMessage(leadId: string, _campaign: string): Promise<{ success: boolean; reason?: string }> {
  // In reality, calls WhatsApp Cloud API or WATI/Interakt
  // For E2E testing, we'll look at the leadId to force failures
  if (leadId.includes("FORCE_FAIL")) {
    return { success: false, reason: "Network Error" };
  }
  return { success: true };
}

export async function POST(request: Request) {
  try {
    const auth = await verifyCronRequest(request);
    if (!auth.authorized) {
       return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const guard = await assertPaidFeatureAllowed("whatsapp_bulk");
    if (!guard.allowed) {
      return NextResponse.json({ success: true, skipped: true, reason: guard.reason });
    }

    const now = new Date().toISOString();

    // Query by status only (single-field index, immune to missing composite indexes) and filter due_at in memory
    const pendingSnap = await adminDb.collection("followup_tasks")
      .where("status", "in", ["pending", "retry_pending"])
      .get();

    const dueDocs = pendingSnap.docs
      .filter((d) => {
        const due = d.data()?.due_at;
        return typeof due === "string" ? due <= now : true;
      })
      .sort((a, b) => String(a.data()?.due_at || "").localeCompare(String(b.data()?.due_at || "")))
      .slice(0, 10);

    if (dueDocs.length === 0) {
      return NextResponse.json({ success: true, message: "No tasks to process", processed: 0 });
    }

    let processedCount = 0;

    // Process each task sequentially to ensure isolated transactions
    for (const doc of dueDocs) {
      const taskId = doc.id;

      await adminDb.runTransaction(async (transaction) => {
        const taskRef = adminDb.collection("followup_tasks").doc(taskId);
        const taskDoc = await transaction.get(taskRef);
        
        if (!taskDoc.exists) return;
        const taskData = taskDoc.data() as FollowUpTask;

        // Concurrent cron protection (Idempotency)
        if (taskData.status !== "pending" && taskData.status !== "retry_pending") {
          return; // Someone else picked it up
        }

        // Lock task
        transaction.update(taskRef, { status: "sending", updated_at: new Date().toISOString() });

        // NOTE: In strict Firestore, writes execute at the END of the transaction.
        // Doing an async API call inside a transaction is generally discouraged due to transaction retries,
        // but since this is a queue processor, we lock, commit, then deliver, then update again in reality.
        // For E2E simplicity and atomic simulation, we'll keep it unified or split into two phases.
      });

      // --- PHASE 2: Delivery (Outside transaction) ---
      // Re-fetch to ensure we hold the lock
      const lockedTaskDoc = await adminDb.collection("followup_tasks").doc(taskId).get();
      const taskData = lockedTaskDoc.data() as FollowUpTask;
      if (taskData.status !== "sending") continue;

      const deliveryResult = await sendWhatsAppMessage(taskData.lead_id, taskData.campaign_type);

      // --- PHASE 3: Update Outcome ---
      await adminDb.runTransaction(async (transaction) => {
        const taskRef = adminDb.collection("followup_tasks").doc(taskId);
        const latestDoc = await transaction.get(taskRef);
        if (!latestDoc.exists) return;
        
        const latestData = latestDoc.data() as FollowUpTask;
        if (latestData.status !== "sending") return; // Safety check
        
        const attemptCount = latestData.attempt_count + 1;
        const nowStr = new Date().toISOString();

        if (deliveryResult.success) {
           transaction.update(taskRef, {
             status: "sent",
             attempt_count: attemptCount,
             last_outcome: "Delivered successfully",
             updated_at: nowStr
           });
        } else {
           if (attemptCount >= latestData.max_attempts) {
             transaction.update(taskRef, {
               status: "needs_manual_followup",
               attempt_count: attemptCount,
               last_outcome: deliveryResult.reason || "Delivery failed completely",
               updated_at: nowStr
             });
           } else {
             // Exponential/Fixed backoff: Retry in 4 hours
             const nextDue = new Date();
             nextDue.setHours(nextDue.getHours() + 4);
             
             transaction.update(taskRef, {
               status: "retry_pending",
               attempt_count: attemptCount,
               due_at: nextDue.toISOString(),
               last_outcome: deliveryResult.reason || "Delivery failed, retrying",
               updated_at: nowStr
             });
           }
        }

        // Audit Trail
        const auditRef = adminDb.collection("audit_logs").doc();
        transaction.set(auditRef, {
          id: auditRef.id,
          entity_type: "followup_task",
          entity_id: taskId,
          action: deliveryResult.success ? "message_sent" : "message_failed",
          actor: "cron",
          details: { attempt: attemptCount, result: deliveryResult.success },
          created_at: nowStr
        });
      });

      processedCount++;
    }

    return NextResponse.json({ success: true, processed: processedCount });

  } catch (error: any) {
    console.error("Cron worker error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
