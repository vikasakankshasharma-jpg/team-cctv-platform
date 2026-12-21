import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import { getTodayIST } from "@/lib/date-utils";

const ALLOWED_DISPATCH_ROLES = new Set([
  "super_admin",
  "admin",
  "operations_manager",
  "dispatch_coordinator",
]);

export async function GET(req: Request) {
  try {
    const session = await verifySession();
    const normalizedRole = String(session.role || "").toLowerCase();
    if (!session.isAuthenticated || !ALLOWED_DISPATCH_ROLES.has(normalizedRole)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todayStr = getTodayIST();

    // Fetch active jobs for today across unified + legacy schedule fields
    const [leadsSnap, leadsVisitSnap, quotesDelivSnap, quotesSchedDelivSnap, quotesSchedDateSnap, agentLocsSnap] = await Promise.all([
      adminDb.collection("leads").where("scheduled_date", "==", todayStr).get(),
      adminDb.collection("leads").where("scheduled_visit_date", "==", todayStr).get(),
      adminDb.collection("quotes").where("delivery_scheduled_date", "==", todayStr).get(),
      adminDb.collection("quotes").where("scheduled_delivery_date", "==", todayStr).get(),
      adminDb.collection("quotes").where("scheduled_date", "==", todayStr).get(),
      adminDb.collection("agent_locations").get().catch(() => ({ docs: [] as any[] })),
    ]);

    const dispatchMarkers: any[] = [];
    const seenLeads = new Set<string>();
    const seenQuotes = new Set<string>();

    // Parse leads (Installations / Surveys)
    [...leadsSnap.docs, ...leadsVisitSnap.docs].forEach((doc) => {
      if (seenLeads.has(doc.id)) return;
      seenLeads.add(doc.id);
      const data = doc.data();
      const pincode = data.location?.pincode || data.address?.pincode || data.billing_details?.pincode || "";
      const defaultCoords = pincode ? getPincodeCoordinates(pincode) : null;
      const coords =
        data.location?.lat && data.location?.lng
          ? { lat: data.location.lat, lng: data.location.lng }
          : data.address?.coordinates || data.billing_details?.coordinates || defaultCoords;

      if (coords) {
        const isSurvey = data.status === "site_visit" || data.status === "survey_scheduled";
        dispatchMarkers.push({
          id: doc.id,
          type: isSurvey ? "survey" : "service",
          status: data.status || "scheduled",
          title: data.customer_name || "Customer",
          pincode,
          hub_name: data.location?.sub_office || data.selected_hub || data.address?.locality || "",
          agent_id: data.assigned_to_installer_id || data.assigned_installer_id || data.assigned_to_salesperson_id || data.assigned_salesperson_id || "Unassigned",
          time_slot: data.time_slot || data.scheduled_visit_slot || "morning",
          route_order: Number(data.route_order) || 999,
          coordinates: coords,
          mobile_number: data.mobile_number || data.phone || "",
        });
      }
    });

    // Parse quotes (Deliveries) — reads unified + legacy address & schedule fields
    [...quotesDelivSnap.docs, ...quotesSchedDelivSnap.docs, ...quotesSchedDateSnap.docs].forEach((doc) => {
      if (seenQuotes.has(doc.id)) return;
      seenQuotes.add(doc.id);
      const data = doc.data();
      const pincode = data.location?.pincode || data.shipping_address?.pincode || data.address?.pincode || data.billing_details?.pincode || "";
      const defaultCoords = pincode ? getPincodeCoordinates(pincode) : null;
      const coords =
        data.location?.lat && data.location?.lng
          ? { lat: data.location.lat, lng: data.location.lng }
          : data.shipping_address?.coordinates || data.address?.coordinates || data.billing_details?.coordinates || defaultCoords;

      if (coords) {
        const totalPayable = Number(data.pricingSnapshot?.total_payable || data.total_payable || 0);
        const amountPaid = Number(data.amount_paid || data.booking_amount || 0);
        const balanceDue = Math.max(0, totalPayable - amountPaid);
        dispatchMarkers.push({
          id: doc.id,
          type: "delivery",
          status: data.delivery_status || "scheduled",
          title: data.customer_name || data.billing_details?.customer_name || "Delivery",
          pincode,
          hub_name: data.location?.sub_office || data.address?.locality || "",
          agent_id: data.assigned_delivery_agent || "Unassigned",
          time_slot: data.delivery_time_slot || data.time_slot || "morning",
          route_order: Number(data.delivery_route_order || data.route_order) || 999,
          payment_locked: balanceDue > 0 && data.payment_status !== "PAID",
          balance_due: balanceDue,
          coordinates: coords,
          mobile_number: data.customer_mobile || data.billing_details?.phone || "",
        });
      }
    });

    // Live agent locations (written by active shifts in Phase 3 heartbeat)
    const agents = agentLocsSnap.docs
      .map((doc: any) => {
        const d = doc.data();
        if (!d?.lat || !d?.lng) return null;
        return {
          id: doc.id,
          name: d.name || "Technician",
          role: d.role || "installer",
          status: d.status || "online",
          lat: Number(d.lat),
          lng: Number(d.lng),
          updated_at: d.updated_at?.toDate?.()?.toISOString?.() || d.updated_at || null,
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      success: true,
      date: todayStr,
      markers: dispatchMarkers,
      agents,
    });
  } catch (error: any) {
    console.error("Dispatch map fetch error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
