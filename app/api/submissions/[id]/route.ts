import { NextRequest } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";
import { ApiResponse } from "@/lib/api-response";

/**
 * Partial Lead Update endpoint.
 * Used exclusively for saving 'partial' cart abandonment data mid-wizard
 * or transitioning a 'partial' lead to 'completed' / 'new'.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { success } = await rateLimit(request);
  if (!success) {
    return ApiResponse.error("Too many requests", "RATE_LIMIT_EXCEEDED", 429);
  }

  try {
    const { id } = await params;
    if (!id) return ApiResponse.badRequest("Lead ID is required");

    const body = await request.json();

    const leadRef = adminDb.collection("leads").doc(id);
    const leadDoc = await leadRef.get();
    
    if (!leadDoc.exists) {
      return ApiResponse.error("Lead not found", "NOT_FOUND", 404);
    }

    const existingLead = leadDoc.data() || {};

    // Security: Only allow updating leads that are currently 'partial'
    const currentStatus = existingLead.status;
    if (currentStatus !== "partial") {
      return ApiResponse.error("Only partial leads can be updated from this endpoint", "FORBIDDEN", 403);
    }

    // Ensure we are only updating safe fields from the wizard flow
    const updateData: any = {
      updated_at: serverTimestamp(),
    };

    if (body.wizard_answers) {
      updateData.wizard_answers = body.wizard_answers;
    }
    
    // When final step is completed, it transitions to "new" so sales can see it
    if (body.status === "completed") {
      updateData.status = "new"; // "completed" the wizard, so it is a "new" lead to the system
      
      // Update metadata extracted from wizard
      if (body.property_type) updateData.property_type = body.property_type;
      if (body.technology_choice) updateData.technology_choice = body.technology_choice;
      if (typeof body.cabling_done === "boolean") {
        updateData.cabling_done = body.cabling_done;
        const mergedAnswers = (body.wizard_answers || existingLead.wizard_answers || {}) as Record<string, any>;
        const timelineVal = body.timeline || existingLead.timeline || mergedAnswers.installation_timeline || mergedAnswers.q_timeline || mergedAnswers.timeline || "";
        const techUpper = String(body.technology_choice || existingLead.technology_choice || mergedAnswers.technology_preference || "").toUpperCase();
        const isPureWirelessLead =
          techUpper === "WIRELESS" ||
          techUpper === "WIFI" ||
          techUpper === "4G" ||
          techUpper === "4G_SOLAR" ||
          Boolean(mergedAnswers.is_4g) ||
          (Number(mergedAnswers.wifi_camera_count || 0) > 0 &&
            Number(mergedAnswers.wifi_camera_count || 0) >= Number(mergedAnswers.camera_count || existingLead.camera_count || 0));
        const isWaitlistLead =
          Boolean(existingLead.is_waitlist) ||
          String(body.service_status || existingLead.service_status || "").toLowerCase() === "waitlist" ||
          (Array.isArray(existingLead.eligible_installers) &&
            existingLead.eligible_installers.length === 0 &&
            Array.isArray(existingLead.eligible_salespersons) &&
            existingLead.eligible_salespersons.length === 0);
        const isPriorityHot = existingLead.priority === "HOT" || body.priority === "HOT";
        updateData.is_hot_lead =
          isPriorityHot ||
          (body.cabling_done === true && !isPureWirelessLead && !isWaitlistLead && timelineVal !== "research");
      }
    }

    await leadRef.update(updateData);

    // --- NOTIFICATIONS TRIGGER ---
    if (body.status === "completed") {
      try {
        const { sendCustomerWhatsApp, sendAdminNotification } = await import("@/lib/notification-service");
        const leadData = leadDoc.data();
        const customerName = leadData?.customer_name || "Customer";
        const mobileNumber = leadData?.mobile_number;
        
        // 1. Send Link to Customer
        if (mobileNumber) {
          const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
          const custLocale = await resolveCustomerLocale({ leadData, leadId: id, phone: mobileNumber });
          const notif = getCustomerNotifications(custLocale);
          const quoteLink = `${process.env.NEXT_PUBLIC_APP_URL || "https://teamcctv.in"}/quote/${id}`;
          await sendCustomerWhatsApp(
            mobileNumber,
            notif.quoteReady({ name: customerName, link: quoteLink })
          );
        }

        // 2. Alert Admin/Sales that a partial lead just finished the wizard!
        const targetSpId = leadData?.assigned_salesperson_id || leadData?.assigned_to_salesperson_id;
        if (targetSpId) {
          const { findSalespersonById } = await import("@/lib/salesperson-utils");
          const spDoc = await findSalespersonById(targetSpId);
          if (spDoc && spDoc.mobile_number) {
            await sendCustomerWhatsApp(
              spDoc.mobile_number,
              `🔥 *Hot Lead Completed Wizard!*\n${customerName} just finished their setup and generated quotes.\nLead ID: ${id}`
            );
          }
        } else {
          await sendAdminNotification(`🔥 *Hot Lead Completed Wizard!*\n${customerName} just generated quotes (Lead ID: ${id}). No specific salesperson is assigned.`);
        }
      } catch (notifyErr) {
        console.error("Failed to send completion notifications:", notifyErr);
      }
    }

    return ApiResponse.success({ message: "Lead updated successfully" });

  } catch (error: any) {
    console.error("Error updating lead:", error);
    return ApiResponse.error("Internal server error", "INTERNAL_ERROR", 500, error.message);
  }
}
