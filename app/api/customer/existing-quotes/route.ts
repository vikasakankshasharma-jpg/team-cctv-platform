import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";
import {
  isActiveUnmergedLead,
  isProtectedPaidLead,
  queryLeadsByPhone,
  toMobile10,
} from "@/lib/leads/lead-dedup";
import { toIsoStringSafe } from "@/lib/date-utils";

export const dynamic = "force-dynamic";

/**
 * STRICTLY AUTHENTICATED returning-customer quote lookup.
 * Accepts either a verified `customer` session cookie OR a Firebase ID token
 * (`Authorization: Bearer <idToken>`) obtained right after OTP verification.
 * NEVER accepts an unauthenticated phone query param (zero PII leak).
 */
export async function GET(request: NextRequest) {
  try {
    let uid = "";
    let verifiedPhone = "";

    const authHeader = request.headers.get("authorization") || "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        return NextResponse.json({ success: false, message: "Missing token" }, { status: 401 });
      }
      const decoded = await adminAuth.verifyIdToken(idToken);
      uid = decoded.uid || "";
      verifiedPhone = decoded.phone_number || "";
      if (!verifiedPhone && uid) {
        // Check custom-token UID convention (`wa_9834429288` or `customer_9834429288`) or Firebase UserRecord
        const uidPhone = toMobile10(uid);
        if (uidPhone) {
          verifiedPhone = uidPhone;
        } else {
          const userRec = await adminAuth.getUser(uid).catch(() => null);
          verifiedPhone = userRec?.phoneNumber || "";
        }
      }
    } else {
      const session = await verifySession("customer");
      if (!session.isAuthenticated) {
        return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
      }
      uid = session.user?.uid || session.uid || "";
      verifiedPhone = session.user?.phone_number || "";
      if (!verifiedPhone && uid) {
        const uidPhone = toMobile10(uid);
        if (uidPhone) {
          verifiedPhone = uidPhone;
        } else {
          const userRec = await adminAuth.getUser(uid).catch(() => null);
          verifiedPhone = userRec?.phoneNumber || "";
        }
      }
    }

    const mobile10 = toMobile10(verifiedPhone);
    if (!mobile10 && !uid) {
      return NextResponse.json({ success: true, mobile: "", quotes: [] });
    }

    const leadMap = new Map<string, Record<string, any>>();
    if (mobile10) {
      const byPhone = await queryLeadsByPhone(adminDb, mobile10);
      byPhone.forEach((l) => leadMap.set(l.id, l));
    }
    if (uid) {
      const byUid = await adminDb
        .collection("leads")
        .where("firebase_uid", "==", uid)
        .limit(20)
        .get()
        .catch(() => null);
      byUid?.docs.forEach((d) => {
        const data = { id: d.id, ...(d.data() as Record<string, any>) };
        if (isActiveUnmergedLead(data) && !leadMap.has(d.id)) {
          leadMap.set(d.id, data);
        }
      });
    }

    const excludeLeadId = (request.nextUrl.searchParams.get("excludeLeadId") || "").trim();
    const candidates = [...leadMap.values()]
      .filter((l) => {
        if (!isActiveUnmergedLead(l)) return false;
        if (excludeLeadId && l.id === excludeLeadId) return false;
        if (String(l.status || "").toLowerCase() === "partial") return false;
        if (l.is_demo === true || String(l.id).startsWith("DEMO_")) return false;
        return true;
      })
      .sort((a, b) => {
        const tA = new Date(toIsoStringSafe(a.updated_at || a.created_at) || 0).getTime();
        const tB = new Date(toIsoStringSafe(b.updated_at || b.created_at) || 0).getTime();
        return tB - tA;
      })
      .slice(0, 10);

    // Fetch latest quote versions cleanly in parallel
    const quoteSnaps: Array<Record<string, any> | null> = await Promise.all(
      candidates.map(async (l) => {
        const qId = String(l.latest_quote_id || l.last_quote_id || l.won_quote_id || l.quote_id || l.id);
        const snap = await adminDb.collection("quotes").doc(qId).get().catch(() => null);
        return snap?.exists ? ({ id: snap.id, ...(snap.data() as Record<string, any>) } as Record<string, any>) : null;
      })
    );

    const quotes = candidates.map((l, idx) => {
      const q = quoteSnaps[idx];
      const wiz = (l.wizard_answers || {}) as Record<string, any>;
      const pincode = String(l.detected_pincode || l.address?.pincode || wiz.customer_pincode || wiz.pincode || "");
      const recDays = Number(q?.selection?.recording_days ?? wiz.recording_days ?? 7);
      return {
        leadId: l.id,
        quoteId: q?.id || String(l.latest_quote_id || l.quote_id || l.id),
        version: Number(q?.version || 1),
        customer_name: l.customer_name || "",
        pincode,
        city: l.detected_city || l.address?.city || "",
        state: l.detected_state || l.address?.state || "",
        site_label: l.site_label || null,
        camera_count: Number(l.camera_count || q?.selection?.camera_count || wiz.camera_count || 4),
        technology_choice: String(q?.technology || l.technology_choice || wiz.technology_preference || "HD"),
        recording_days: Number.isFinite(recDays) ? recDays : 7,
        total_payable: Math.round(Number(q?.total_payable ?? l.total_payable ?? 0)),
        status: String(l.status || "new"),
        isProtectedPaid: isProtectedPaidLead(l),
        created_at: toIsoStringSafe(l.created_at),
        updated_at: toIsoStringSafe(l.updated_at || l.created_at),
        copied_from_lead_id: l.copied_from_lead_id || null,
        template_answers: {
          property_type: l.property_type || wiz.property_type || "home",
          technology_preference: String(q?.technology || l.technology_choice || wiz.technology_preference || "HD"),
          camera_count: Number(l.camera_count || wiz.camera_count || 4),
          outdoor_camera_count: Number(wiz.outdoor_camera_count ?? 0),
          indoor_camera_count: Number(wiz.indoor_camera_count ?? 0),
          wifi_camera_count: Number(wiz.wifi_camera_count ?? 0),
          recording_days: Number.isFinite(recDays) ? recDays : 7,
          cabling_done: Boolean(l.cabling_done ?? wiz.cabling_done ?? false),
          cabling_mode: wiz.cabling_mode || (l.cabling_done ? "all_existing" : "all_new"),
          total_cable_length_meters:
            Number(q?.selection?.total_cable_length_meters ?? wiz.total_cable_length_meters ?? 0) || null,
          cable_length_meters:
            Number(q?.selection?.cable_length_meters ?? wiz.cable_length_meters ?? 0) || null,
          total_power_cable_meters:
            Number(q?.selection?.total_power_cable_meters ?? wiz.total_power_cable_meters ?? 0) || null,
          power_wiring_option: q?.selection?.power_wiring_option || wiz.power_wiring_option || null,
          wiring_type: q?.selection?.wiring_type || wiz.wiring_type || "open",
          brand_preference: wiz.brand_preference || "Mixed (Best Price)",
          resolution_preference: wiz.resolution_preference || "2MP",
        },
      };
    });

    return NextResponse.json({
      success: true,
      mobile: mobile10,
      quotes,
    });
  } catch (err: any) {
    console.error("[existing-quotes] Error:", err?.message || err);
    return NextResponse.json({ success: false, message: "Could not verify session" }, { status: 401 });
  }
}
