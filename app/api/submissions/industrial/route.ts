import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { sendAdminNotification } from "@/lib/notification-service";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import { buildSearchTokens } from "@/lib/scale/pan-india-schema";
import { incrementKpiRollups } from "@/lib/scale/kpi-rollups";

export async function POST(request: Request) {
  let locale = resolveRequestLocale(request);
  try {
    const data = await request.json();
    locale = resolveRequestLocale(request, data);
    const { phone, requested_camera_count, property_type, technology, consent } = data;

    if (!phone || !requested_camera_count) {
      return NextResponse.json({ error: getApiMessage(locale, "missing_fields") }, { status: 400 });
    }

    const docRef = adminDb.collection("industrial_leads").doc();
    const newLead = {
      id: docRef.id,
      phone,
      requested_camera_count,
      property_type,
      technology,
      consent,
      status: "new",
      search_tokens: buildSearchTokens({ id: docRef.id, mobile: String(phone), name: String(property_type || "") }),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };

    await docRef.set(newLead);
    incrementKpiRollups({ deltas: { industrial_leads_total: 1 } }).catch(() => {});

    await sendAdminNotification(`🚨 New Industrial Lead!\nPhone: ${phone}\nCameras: ${requested_camera_count}\nType: ${property_type || "N/A"}`);

    return NextResponse.json({ success: true, id: docRef.id });
  } catch (error) {
    console.error("Industrial submission error:", error);
    return NextResponse.json({ error: getApiMessage(locale, "internal_error") }, { status: 500 });
  }
}
