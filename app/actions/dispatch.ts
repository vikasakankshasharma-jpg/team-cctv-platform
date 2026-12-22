"use server";

import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin, verifySession } from "@/lib/auth-server";
import { revalidatePath } from "next/cache";
import { sendAdminNotification, sendCustomerWhatsApp } from "@/lib/notification-service";
import { getAcceptanceSlaMinutes } from "@/lib/geo/field-dispatch";
import { getTodayIST } from "@/lib/date-utils";

/**
 * Assigns a Job to a Hub or Installer
 */
export async function assignJob(
  jobId: string, 
  payload: {
    hub_id?: string;
    installer_id?: string;
    backup_installer_ids?: string[];
    reassign_reason?: string;
    acceptance_sla_minutes?: number;
    is_urgent?: boolean;
  }
) {
  try {
    await requireAdmin();

    const jobRef = adminDb.collection("jobs").doc(jobId);
    const jobDoc = await jobRef.get();

    if (!jobDoc.exists) {
      return { success: false, error: "Job not found" };
    }

    const existingJob = jobDoc.data() || {};
    const updates: any = { updated_at: new Date() };
    if (payload.hub_id !== undefined) updates.hub_id = payload.hub_id;
    if (Array.isArray(payload.backup_installer_ids)) {
      updates.backup_installer_ids = payload.backup_installer_ids.filter(Boolean).slice(0, 10);
    }

    let acceptanceDeadline: Date | null = null;
    let acceptanceSlaMinutes = 30;
    let assignedInstallerName = "Installer";

    // If we're assigning (or reassigning to a backup) an installer, reset acceptance handshake & SLA timer
    if (payload.installer_id !== undefined && payload.installer_id) {
      const installerSnap = await adminDb.collection("installers").doc(payload.installer_id).get();
      const instData = installerSnap.data() || {};
      assignedInstallerName = instData.name || "Installer";

      const todayStr = getTodayIST();
      const schedRaw = String(existingJob.scheduled_at || existingJob.scheduled_date || "");
      const isSameDay = !schedRaw || schedRaw.slice(0, 10) <= todayStr;
      acceptanceSlaMinutes = getAcceptanceSlaMinutes({
        isSameDay,
        isUrgent: Boolean(payload.is_urgent),
        memberOverrideMinutes: payload.acceptance_sla_minutes ?? instData.acceptance_sla_minutes,
      });
      acceptanceDeadline = new Date(Date.now() + acceptanceSlaMinutes * 60 * 1000);

      const priorAttempts = Array.isArray(existingJob.assignment_attempts) ? existingJob.assignment_attempts : [];
      const nextAttempts = [
        ...priorAttempts,
        {
          installer_id: payload.installer_id,
          name: assignedInstallerName,
          status: payload.reassign_reason ? "reassigned" : "assigned",
          at: new Date().toISOString(),
          ...(payload.reassign_reason ? { reason: payload.reassign_reason } : {}),
        },
      ].slice(-20);

      updates.installer_id = payload.installer_id;
      updates.status = "dispatched";
      updates.dispatched_at = new Date();
      updates.sla_breach_at = new Date(Date.now() + 48 * 60 * 60 * 1000);
      updates.is_escalated = false;
      updates.acceptance_status = "pending";
      updates.acceptance_deadline_at = acceptanceDeadline;
      updates.acceptance_escalated = false;
      updates.decline_reason = null;
      updates.assignment_attempts = nextAttempts;
    } else if (payload.installer_id !== undefined) {
      updates.installer_id = payload.installer_id;
    }

    await jobRef.update(updates);

    // If an installer was assigned, notify them (including acceptance deadline) and sync the lead.
    if (payload.installer_id) {
      const installerDoc = await adminDb.collection("installers").doc(payload.installer_id).get();
      if (installerDoc.exists) {
        const installerName = installerDoc.data()?.name || assignedInstallerName;
        
        // Sync to Lead
        const jobData = jobDoc.data();
        if (jobData?.lead_id) {
          const leadRef = adminDb.collection("leads").doc(jobData.lead_id);
          const leadSnap = await leadRef.get();
          const leadData = leadSnap.data();
          
          let pin = leadData?.completion_pin;
          if (!pin) {
            pin = Math.floor(1000 + Math.random() * 9000).toString(); // 4-digit PIN
          }

          await leadRef.update({
            assigned_to_installer_id: payload.installer_id,
            assigned_installer_id: payload.installer_id,
            assigned_installer_name: installerName,
            acceptance_status: "pending",
            acceptance_deadline_at: acceptanceDeadline,
            acceptance_escalated: false,
            ...(Array.isArray(payload.backup_installer_ids) ? { backup_installer_ids: payload.backup_installer_ids.slice(0, 10) } : {}),
            completion_pin: pin,
            updated_at: new Date()
          });

          // Notify Customer
          if (leadData?.mobile_number) {
            const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
            const custLocale = await resolveCustomerLocale({ leadData, leadId: jobData.lead_id, phone: leadData.mobile_number });
            const notif = getCustomerNotifications(custLocale);
            const trackingUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/track/${jobData.lead_id}`;
            await sendCustomerWhatsApp(
              leadData.mobile_number,
              notif.installerAssigned({ name: leadData.customer_name || "", installerName, trackingUrl })
            );
          }
        }

        const mobile = installerDoc.data()?.mobile_number;
        const deadlineLabel = acceptanceDeadline
          ? acceptanceDeadline.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }) + " IST"
          : `within ${acceptanceSlaMinutes} mins`;
        
        if (mobile) {
          const { msg91 } = await import("@/lib/whatsapp/msg91-provider");
          const jobData = jobDoc.data();
          let address = "Customer Address";
          let custPhone = "Customer Phone";
          let customerName = "Customer";
          if (jobData?.lead_id) {
            const leadSnap = await adminDb.collection("leads").doc(jobData.lead_id).get();
            const lData = leadSnap.data();
            if (lData) {
              address = lData.installation_address || "Customer Address";
              custPhone = lData.mobile_number || "Customer Phone";
              customerName = lData.customer_name || "Customer";
            }
          }
          
          let scheduledDate = "As scheduled";
          if (jobData?.scheduled_at) {
             scheduledDate = typeof jobData.scheduled_at === "string" ? jobData.scheduled_at : "Scheduled date";
             if (jobData?.time_slot) scheduledDate += ` (${jobData.time_slot})`;
          }

          const jobTypeLabel = jobData?.type === "survey" ? "Site Survey Visit"
            : jobData?.type === "WARRANTY_SERVICE" ? "Warranty Service"
            : jobData?.type === "AMC_SERVICE" ? "AMC Service Visit"
            : "CCTV Installation";
          
          await msg91.sendJobAlert({
            phone: mobile,
            recipientName: installerName,
            jobType: jobTypeLabel,
            customer: `${customerName} (${custPhone})`,
            customerAddress: address,
            scheduledDate: scheduledDate
          });

          // Explicit acceptance handshake request with SLA deadline
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
          await sendCustomerWhatsApp(
            String(mobile),
            `⏳ *Action Required — Confirm Job Acceptance*\nJob: #${jobId.substring(0, 8).toUpperCase()} (${jobTypeLabel})\nCustomer: ${customerName}\nPlease tap *Accept* or *Decline* by *${deadlineLabel}* so we can confirm on-time service or pass to backup:\n${appUrl}/installer/dashboard`
          ).catch(() => {});
        }
        await sendAdminNotification(
          `📦 Job ${jobId.substring(0,8).toUpperCase()} ${payload.reassign_reason ? "reassigned" : "dispatched"} to ${installerName}. Acceptance due by ${deadlineLabel}.`
        );
      }
    }

    revalidatePath("/admin/dispatch");
    revalidatePath("/installer/jobs");
    
    return { success: true };
  } catch (err: any) {
    console.error("Assign Job Error:", err);
    return { success: false, error: err.message || "Failed to assign job." };
  }
}


export async function reportDeliveryFailure(quoteId: string, leadId: string, reason: string) {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated) return { success: false, error: 'Unauthorized' };

    const batch = adminDb.batch();
    
    // Update Quote
    if (quoteId) {
      batch.update(adminDb.collection('quotes').doc(quoteId), {
        delivery_status: 'FAILED',
        delivery_failure_reason: reason,
        updated_at: new Date()
      });
    }

    // Update Lead
    if (leadId) {
      batch.update(adminDb.collection('leads').doc(leadId), {
        delivery_status: 'FAILED',
        updated_at: new Date()
      });
      
      // Add a note
      batch.set(adminDb.collection('leads').doc(leadId).collection('notes').doc(), {
        content: `DELIVERY FAILED / RETURN TO HUB: ${reason}`,
        created_at: new Date(),
        created_by: session.uid,
        created_by_name: session.user?.name || 'Delivery Staff',
        created_by_role: session.role
      });
    }

    await batch.commit();
    revalidatePath('/delivery/route');
    revalidatePath(`/delivery/${quoteId}`);
    
    return { success: true };
  } catch (error: any) {
    console.error('Failed to report delivery failure:', error);
    return { success: false, error: error.message };
  }
}

export async function reportPublicDeliveryFailure(token: string, reason: string) {
  try {
    if (!token || !reason) {
      return { success: false, error: "Missing delivery token or failure reason" };
    }

    const quotesSnap = await adminDb.collection("quotes")
      .where("delivery_token", "==", token)
      .limit(1)
      .get();

    if (quotesSnap.empty) {
      return { success: false, error: "Invalid delivery token" };
    }

    const quoteDoc = quotesSnap.docs[0];
    const quoteData = quoteDoc.data();

    if (quoteData.delivery_status === "DELIVERED") {
      return { success: false, error: "Cannot fail a package that has already been delivered." };
    }

    const batch = adminDb.batch();

    batch.update(quoteDoc.ref, {
      delivery_status: "FAILED",
      delivery_failure_reason: reason,
      updated_at: new Date()
    });

    const leadId = quoteData.lead_id || quoteDoc.id;
    const leadRef = adminDb.collection("leads").doc(leadId);
    const leadSnap = await leadRef.get();
    if (leadSnap.exists) {
      batch.update(leadRef, {
        delivery_status: "FAILED",
        updated_at: new Date()
      });

      batch.set(leadRef.collection("notes").doc(), {
        content: `THIRD-PARTY COURIER DELIVERY FAILED: ${reason} (Courier: ${quoteData.assigned_delivery_staff?.name || 'Third-Party'})`,
        created_at: new Date(),
        created_by: "system_third_party_courier",
        created_by_name: quoteData.assigned_delivery_staff?.name || "Third-Party Courier",
        created_by_role: "third_party"
      });
    }

    await batch.commit();
    revalidatePath(`/d/${token}`);
    return { success: true };
  } catch (error: any) {
    console.error("Failed to report third-party delivery failure:", error);
    return { success: false, error: error.message || "Failed to record delivery failure" };
  }
}


