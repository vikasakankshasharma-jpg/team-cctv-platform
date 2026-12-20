import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import {
  createJourneyHandoff,
  listChannelHandoffsAndFuzzyFlags,
  normalizeWizardAnswersForSync,
} from "@/lib/omnichannel/journey-handoff";
import { normalizePhoneNumber } from "@/lib/whatsapp/deduplication";
import { extractErrorMessage } from "@/lib/utils";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("dismiss_fuzzy"),
    flagId: z.string().min(3),
  }),
  z.object({
    action: z.literal("manual_link"),
    leadId: z.string().min(2),
    waPhone: z.string().min(8),
  }),
  z.object({
    action: z.literal("push_web_to_bot"),
    leadId: z.string().min(2),
    waPhone: z.string().min(8),
  }),
  z.object({
    action: z.literal("create_resume_link"),
    leadId: z.string().optional().nullable(),
    waPhone: z.string().optional().nullable(),
    toChannel: z.enum(["web", "whatsapp"]).default("web"),
  }),
]);

export async function GET() {
  try {
    await requireAdminApi();
    const data = await listChannelHandoffsAndFuzzyFlags();
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return NextResponse.json({ error: extractErrorMessage(err) }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi();
    const actorEmail = admin.user?.email || admin.uid || "admin";
    const body = await req.json().catch(() => ({}));
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action payload." }, { status: 400 });
    }

    const input = parsed.data;
    const now = new Date();

    if (input.action === "dismiss_fuzzy") {
      await adminDb.collection(COLLECTIONS.FUZZY_MATCH_DISMISSALS).doc(input.flagId).set({
        dismissed_by: actorEmail,
        dismissed_at: now,
      });
      return NextResponse.json({ success: true, message: "Flag dismissed. Records kept separate." });
    }

    if (input.action === "manual_link") {
      const canonical = normalizePhoneNumber(input.waPhone);
      const leadDoc = await adminDb.collection(COLLECTIONS.LEADS).doc(input.leadId).get();
      if (!leadDoc.exists) {
        return NextResponse.json({ error: "CRM Lead not found." }, { status: 404 });
      }
      const leadData = leadDoc.data() || {};
      const usedSet = new Set<string>(Array.isArray(leadData.channels_used) ? leadData.channels_used : [leadData.origin_channel || leadData.channel || "web"]);
      usedSet.add("whatsapp");

      await Promise.all([
        adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(canonical).set(
          {
            lead_id: input.leadId,
            customer_name: leadData.customer_name || undefined,
            manually_linked_by: actorEmail,
            manually_linked_at: now,
          },
          { merge: true }
        ),
        adminDb.collection(COLLECTIONS.LEADS).doc(input.leadId).set(
          {
            linked_whatsapp_phone: canonical,
            channels_used: Array.from(usedSet),
            updated_at: now,
          },
          { merge: true }
        ),
      ]);
      return NextResponse.json({ success: true, message: "Linked WhatsApp session to CRM Lead." });
    }

    if (input.action === "push_web_to_bot") {
      const canonical = normalizePhoneNumber(input.waPhone);
      const leadDoc = await adminDb.collection(COLLECTIONS.LEADS).doc(input.leadId).get();
      if (!leadDoc.exists) {
        return NextResponse.json({ error: "CRM Lead not found." }, { status: 404 });
      }
      const leadData = leadDoc.data() || {};
      const mergedAnswers = normalizeWizardAnswersForSync({
        ...(leadData.wizard_answers || {}),
        property_type: leadData.property_type || leadData.wizard_answers?.property_type,
        camera_count: leadData.camera_count || leadData.wizard_answers?.camera_count,
        technology_choice: leadData.technology_choice || leadData.wizard_answers?.technology_choice,
        customer_pincode: leadData.address?.pincode || leadData.wizard_answers?.lead_pincode,
      });

      await adminDb.collection(COLLECTIONS.WHATSAPP_SESSIONS).doc(canonical).set(
        {
          lead_id: input.leadId,
          customer_name: leadData.customer_name || undefined,
          wizard_answers: mergedAnswers,
          synced_from_web_at_iso: now.toISOString(),
          synced_by: actorEmail,
          updated_at: now,
        },
        { merge: true }
      );
      return NextResponse.json({ success: true, message: "Website requirements synced to WhatsApp Bot session." });
    }

    // create_resume_link
    let leadData: Record<string, any> | null = null;
    if (input.leadId) {
      const lSnap = await adminDb.collection(COLLECTIONS.LEADS).doc(input.leadId).get();
      if (lSnap.exists) leadData = lSnap.data() as Record<string, any>;
    }
    const result = await createJourneyHandoff({
      fromChannel: input.toChannel === "web" ? "whatsapp" : "web",
      toChannel: input.toChannel,
      phone: input.waPhone || leadData?.mobile_number || null,
      leadId: input.leadId || null,
      quoteId: leadData?.latest_quote_id || leadData?.last_quote_id || null,
      customerName: leadData?.customer_name || null,
      language: leadData?.preferred_language || "en",
      webPath: leadData?.latest_quote_id ? "catalog" : "wizard",
      webStep: leadData?.latest_quote_id ? 6 : 3,
      wizardAnswers: leadData?.wizard_answers || {},
    });

    return NextResponse.json({
      success: true,
      code: result.code,
      resumeUrl: result.resumeUrl,
      waUniversalUrl: result.waLinks.universalUrl,
    });
  } catch (err) {
    return NextResponse.json({ error: extractErrorMessage(err) }, { status: 500 });
  }
}
