import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import { getTodayIST, isPastDateIST } from "@/lib/date-utils";

const ALLOWED_DELIVERY_ROLES = [
  "super_admin",
  "admin",
  "operations_manager",
  "dispatch_coordinator",
  "delivery",
  "delivery_agent",
  "delivery_rider",
  "rider",
  "installer",
  "sales_manager",
  "sales_staff",
  "salesperson",
];

const DISPATCH_ADMIN_ROLES = new Set([
  "super_admin",
  "admin",
  "operations_manager",
  "dispatch_coordinator",
]);

export async function GET(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(ALLOWED_DELIVERY_ROLES);
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const canSeeSecrets = DISPATCH_ADMIN_ROLES.has(String(session.role || "").toLowerCase());

    const { searchParams } = new URL(req.url);
    const selectedDate = searchParams.get("date") || getTodayIST();

    // Fetch quotes that are ready for delivery or dispatched
    const quotesSnap = await adminDb
      .collection("quotes")
      .where("delivery_status", "in", ["PENDING", "ASSIGNED", "DISPATCHED", "PENDING_DELIVERY", "DELIVERED", "SCHEDULED"])
      .limit(100)
      .get();

    // Fallback if none found with delivery_status: fetch BOOKED quotes with COD
    let allQuotesDocs = quotesSnap.docs;
    if (allQuotesDocs.length === 0) {
      const bookedSnap = await adminDb
        .collection("quotes")
        .where("status", "in", ["BOOKED", "CONFIRMED", "PAID"])
        .limit(50)
        .get();
      allQuotesDocs = bookedSnap.docs;
    }

    const deliveryJobs: any[] = [];
    allQuotesDocs.forEach((doc) => {
      const data = doc.data();
      const pincode = data.location?.pincode || data.shipping_address?.pincode || data.address?.pincode || data.billing_details?.pincode || "";
      const defaultCoords = pincode ? getPincodeCoordinates(pincode) : null;
      const coords = data.location?.lat && data.location?.lng
        ? { lat: data.location.lat, lng: data.location.lng }
        : data.shipping_address?.coordinates || data.address?.coordinates || data.billing_details?.coordinates || defaultCoords;

      const totalPayable = data.pricingSnapshot?.total_payable || data.total_payable || 0;
      const amountPaid = data.amount_paid || data.booking_amount || 0;
      const balanceDue = Math.max(0, totalPayable - amountPaid);

      // Summarize hardware items
      const items = (data.hardware_cart || []).map((i: any) => `${i.quantity}x ${i.title || i.name}`).join(", ") || "CCTV Package";

      deliveryJobs.push({
        id: doc.id,
        quote_id: data.quote_id || doc.id,
        customer_name: data.customer_name || data.billing_details?.customer_name || "Customer",
        mobile_number: data.customer_mobile || data.billing_details?.phone || "",
        address: data.address || {
          street: data.billing_details?.address_line1,
          city: data.billing_details?.city || "Jaipur",
          pincode: pincode,
        },
        items_summary: items,
        total_payable: totalPayable,
        amount_paid: amountPaid,
        balance_due: balanceDue,
        payment_preference: data.payment_preference || "cash_on_delivery",
        delivery_status: data.delivery_status || "DISPATCHED",
        delivery_otp: canSeeSecrets ? data.delivery_otp : undefined,
        delivery_token: canSeeSecrets ? data.delivery_token : undefined,
        has_delivery_otp: Boolean(data.delivery_otp),
        has_magic_link: Boolean(data.delivery_token),
        scheduled_date: data.scheduled_delivery_date || data.delivery_scheduled_date || data.scheduled_date,
        time_slot: data.delivery_time_slot || data.time_slot || "morning",
        route_order: data.delivery_route_order || data.route_order,
        coordinates: coords,
        map_url: data.address?.map_url || (coords ? `https://maps.google.com/?q=${coords.lat},${coords.lng}` : null),
      });
    });

    const scheduledStops = deliveryJobs
      .filter((j) => j.scheduled_date === selectedDate)
      .sort((a, b) => (Number(a.route_order) || 999) - (Number(b.route_order) || 999));

    const pendingPool = deliveryJobs.filter(
      (j) => j.scheduled_date !== selectedDate && j.delivery_status !== "DELIVERED"
    );

    return NextResponse.json({
      success: true,
      selectedDate,
      scheduledStops,
      pendingPool,
    });
  } catch (error: any) {
    console.error("[Delivery Route GET Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi([
        "super_admin",
        "admin",
        "operations_manager",
        "dispatch_coordinator",
        "delivery",
        "delivery_agent",
        "delivery_rider",
        "rider",
      ]);
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const role = String(session.role || "").toLowerCase();
    const isAdminOrDispatch = DISPATCH_ADMIN_ROLES.has(role);
    const body = await req.json();
    const { action, quoteId, scheduledDate, timeSlot, routeOrder, reorderedStops, status } = body;

    if (action === "schedule" && quoteId && scheduledDate) {
      if (isPastDateIST(scheduledDate)) {
        return NextResponse.json({ success: false, error: "Cannot schedule deliveries on past dates." }, { status: 400 });
      }
      if (!isAdminOrDispatch) {
        return NextResponse.json({ success: false, error: "Only dispatch coordinators can schedule deliveries." }, { status: 403 });
      }
      const quoteRef = adminDb.collection("quotes").doc(quoteId);
      await quoteRef.update({
        scheduled_delivery_date: scheduledDate,
        delivery_scheduled_date: scheduledDate,
        scheduled_date: scheduledDate,
        delivery_time_slot: timeSlot || "morning",
        time_slot: timeSlot || "morning",
        delivery_route_order: routeOrder || 1,
        route_order: routeOrder || 1,
        delivery_status: "SCHEDULED",
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: "Delivery job scheduled" });
    }

    if (action === "reorder" && Array.isArray(reorderedStops)) {
      const batch = adminDb.batch();
      reorderedStops.forEach((stop: any) => {
        const ref = adminDb.collection("quotes").doc(stop.id);
        batch.update(ref, {
          delivery_route_order: stop.route_order,
          route_order: stop.route_order,
          delivery_time_slot: stop.time_slot,
          updated_at: serverTimestamp(),
        });
      });
      await batch.commit();
      return NextResponse.json({ success: true, message: "Delivery route reordered successfully" });
    }

    if (action === "unschedule" && quoteId) {
      if (!isAdminOrDispatch) {
        return NextResponse.json({ success: false, error: "Only dispatch coordinators can unschedule deliveries." }, { status: 403 });
      }
      const quoteRef = adminDb.collection("quotes").doc(quoteId);
      await quoteRef.update({
        scheduled_delivery_date: null,
        delivery_scheduled_date: null,
        scheduled_date: null,
        delivery_time_slot: null,
        delivery_route_order: null,
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: "Delivery unscheduled" });
    }

    if (action === "update_status" && quoteId && status) {
      const quoteRef = adminDb.collection("quotes").doc(quoteId);
      await quoteRef.update({
        delivery_status: status,
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: `Status updated to ${status}` });
    }

    return NextResponse.json({ success: false, error: "Invalid action or parameters" }, { status: 400 });
  } catch (error: any) {
    console.error("[Delivery Route POST Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
