import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createJourneyHandoff } from "@/lib/omnichannel/journey-handoff";
import { extractErrorMessage } from "@/lib/utils";

const CreateHandoffSchema = z.object({
  fromChannel: z.enum(["web", "whatsapp"]).default("web"),
  toChannel: z.enum(["web", "whatsapp"]).default("whatsapp"),
  phone: z.string().optional().nullable(),
  leadId: z.string().optional().nullable(),
  quoteId: z.string().optional().nullable(),
  customerName: z.string().max(120).optional().nullable(),
  language: z.string().max(8).optional().nullable(),
  webStep: z.number().min(0).max(6).optional(),
  webPath: z.enum(["wizard", "catalog", "review"]).optional(),
  waState: z.string().max(64).optional().nullable(),
  wizardAnswers: z.record(z.string(), z.any()).optional().nullable(),
});

// Simple per-instance sliding window rate limit (20 handoffs / minute / IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (bucket && bucket.resetAt > now) {
      if (bucket.count >= 25) {
        return NextResponse.json(
          { error: "Too many transfer requests. Please wait a moment." },
          { status: 429 }
        );
      }
      bucket.count++;
    } else {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60000 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = CreateHandoffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid handoff request payload." },
        { status: 400 }
      );
    }

    const result = await createJourneyHandoff(parsed.data);

    return NextResponse.json({
      success: true,
      code: result.code,
      resumeUrl: result.resumeUrl,
      waAppUrl: result.waLinks.appUrl,
      waUniversalUrl: result.waLinks.universalUrl,
      prefilledText: result.waLinks.prefilledText,
      departureStep: result.handoff.departure_step,
      landingStep: result.handoff.landing_step,
      fieldsFilled: result.handoff.fields_filled,
      fieldsTotal: result.handoff.fields_total,
      fieldsPreservedPct: result.handoff.fields_preserved_pct,
      expiresAtIso: result.handoff.expires_at_iso,
    });
  } catch (err) {
    console.error("[Omnichannel Handoff POST]", err);
    return NextResponse.json(
      { error: extractErrorMessage(err) },
      { status: 500 }
    );
  }
}
