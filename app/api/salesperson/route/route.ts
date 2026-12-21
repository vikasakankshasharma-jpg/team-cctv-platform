import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import { findSalespersonByUid } from "@/lib/salesperson-utils";
import { COLLECTIONS } from "@/lib/constants";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import { getTodayIST, isPastDateIST } from "@/lib/date-utils";

const ALLOWED_SALES_ROUTE_ROLES = [
  "super_admin",
  "admin",
  "sales_manager",
  "sales_staff",
  "salesperson",
  "operations_manager",
  "dispatch_coordinator",
];

const PRIVILEGED_ROLES = new Set([
  "super_admin",
  "admin",
  "sales_manager",
  "operations_manager",
  "dispatch_coordinator",
]);

function isOwnedBySalesperson(data: any, spIds: Set<string>): boolean {
  const assigned = [
    data?.assigned_to_salesperson_id,
    data?.assigned_salesperson_id,
  ].filter(Boolean).map(String);
  return assigned.some((id) => spIds.has(id));
}

async function resolveSalesScope(session: { role?: string | null; uid?: string | null }) {
  const role = String(session.role || "").toLowerCase();
  if (PRIVILEGED_ROLES.has(role)) {
    return { isPrivileged: true, spIds: new Set<string>() };
  }
  const spIds = new Set<string>();
  if (session.uid) {
    spIds.add(session.uid);
    const sp = await findSalespersonByUid(session.uid);
    if (sp?.id) spIds.add(sp.id);
  }
  return { isPrivileged: false, spIds };
}

export async function GET(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(ALLOWED_SALES_ROUTE_ROLES);
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const selectedDate = searchParams.get("date") || getTodayIST();
    const { isPrivileged, spIds } = await resolveSalesScope(session);

    let leadsDocs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
    if (isPrivileged) {
      const snap = await adminDb.collection(COLLECTIONS.LEADS).limit(150).get();
      leadsDocs = snap.docs;
    } else if (spIds.size > 0) {
      const idList = Array.from(spIds).slice(0, 10);
      const [primarySnap, fallbackSnap] = await Promise.all([
        adminDb.collection(COLLECTIONS.LEADS).where("assigned_to_salesperson_id", "in", idList).limit(150).get(),
        adminDb.collection(COLLECTIONS.LEADS).where("assigned_salesperson_id", "in", idList).limit(150).get(),
      ]);
      const byId = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      primarySnap.docs.forEach((d) => byId.set(d.id, d));
      fallbackSnap.docs.forEach((d) => byId.set(d.id, d));
      leadsDocs = Array.from(byId.values());
    }

    const allLeads: any[] = [];

    leadsDocs.forEach((doc) => {
      const data = doc.data();
      if (data.is_deleted) return;
      const pincode = data.address?.pincode || data.billing_details?.pincode || data.location?.pincode || "";
      const defaultCoords = pincode ? getPincodeCoordinates(pincode) : null;
      const coords = data.location?.lat && data.location?.lng
        ? { lat: data.location.lat, lng: data.location.lng }
        : data.address?.coordinates || data.billing_details?.coordinates || defaultCoords;

      allLeads.push({
        id: doc.id,
        customer_name: data.customer_name || data.billing_details?.customer_name || "Customer",
        mobile_number: data.mobile_number || data.phone || data.billing_details?.phone || "",
        property_type: data.property_type || "Residential",
        budget: data.budget || "Standard",
        camera_count: data.camera_count || 4,
        status: data.status || "new",
        scheduled_date: data.scheduled_date || data.scheduled_visit_date || data.survey_date,
        time_slot: data.time_slot || data.scheduled_visit_slot || "morning",
        route_order: data.route_order,
        address: data.address || {
          street: data.billing_details?.address_line1,
          city: data.billing_details?.city || data.location?.district || "",
          pincode: pincode,
        },
        coordinates: coords,
        map_url: data.location?.map_url || data.address?.map_url || (coords ? `https://maps.google.com/?q=${coords.lat},${coords.lng}` : null),
      });
    });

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
    console.error("[Salesperson Route GET Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(ALLOWED_SALES_ROUTE_ROLES);
    } catch {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { isPrivileged, spIds } = await resolveSalesScope(session);
    const body = await req.json();
    const { action, leadId, scheduledDate, timeSlot, routeOrder, reorderedStops, status } = body;

    const assertOwnership = async (id: string) => {
      if (isPrivileged) return true;
      const snap = await adminDb.collection(COLLECTIONS.LEADS).doc(id).get();
      if (!snap.exists) return false;
      return isOwnedBySalesperson(snap.data(), spIds);
    };

    if (action === "reorder" && Array.isArray(reorderedStops)) {
      if (!isPrivileged) {
        const checks = await Promise.all(reorderedStops.map((s: any) => assertOwnership(String(s?.id || ""))));
        if (checks.some((ok) => !ok)) {
          return NextResponse.json({ success: false, error: "Forbidden: one or more leads are not assigned to you" }, { status: 403 });
        }
      }
      const batch = adminDb.batch();
      reorderedStops.forEach((stop: any) => {
        const ref = adminDb.collection(COLLECTIONS.LEADS).doc(stop.id);
        batch.update(ref, {
          route_order: stop.route_order,
          time_slot: stop.time_slot,
          scheduled_visit_slot: stop.time_slot,
          updated_at: serverTimestamp(),
        });
      });
      await batch.commit();
      return NextResponse.json({ success: true, message: "Client visits reordered successfully" });
    }

    if (action === "schedule" && leadId && scheduledDate) {
      if (isPastDateIST(scheduledDate)) {
        return NextResponse.json({ success: false, error: "Cannot schedule visits on past dates." }, { status: 400 });
      }
      if (!(await assertOwnership(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      await leadRef.update({
        scheduled_date: scheduledDate,
        scheduled_visit_date: scheduledDate,
        time_slot: timeSlot || "morning",
        scheduled_visit_slot: timeSlot || "morning",
        route_order: routeOrder || 1,
        status: status || "site_visit",
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: "Visit scheduled" });
    }

    if (action === "unschedule" && leadId) {
      if (!(await assertOwnership(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      await leadRef.update({
        scheduled_date: null,
        scheduled_visit_date: null,
        time_slot: null,
        scheduled_visit_slot: null,
        route_order: null,
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: "Visit unscheduled" });
    }

    if (action === "update_status" && leadId && status) {
      if (!(await assertOwnership(leadId))) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      const leadRef = adminDb.collection(COLLECTIONS.LEADS).doc(leadId);
      await leadRef.update({
        status: status,
        updated_at: serverTimestamp(),
      });
      return NextResponse.json({ success: true, message: `Status updated to ${status}` });
    }

    return NextResponse.json({ success: false, error: "Invalid action or parameters" }, { status: 400 });
  } catch (error: any) {
    console.error("[Salesperson Route POST Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
