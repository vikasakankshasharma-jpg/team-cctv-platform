import { NextRequest, NextResponse } from "next/server";
import {
  handleWhatsAppApiError,
  resolveSalespersonWhatsAppActor,
  respondThreadGet,
  respondThreadPatch,
  respondThreadPost,
} from "@/lib/whatsapp/inbox-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ phone: string }> }
) {
  try {
    const actor = await resolveSalespersonWhatsAppActor();
    if (actor instanceof NextResponse) return actor;
    const { phone } = await context.params;
    return await respondThreadGet(phone, actor);
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ phone: string }> }
) {
  try {
    const actor = await resolveSalespersonWhatsAppActor();
    if (actor instanceof NextResponse) return actor;
    const { phone } = await context.params;
    return await respondThreadPost(req, phone, actor);
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ phone: string }> }
) {
  try {
    const actor = await resolveSalespersonWhatsAppActor();
    if (actor instanceof NextResponse) return actor;
    const { phone } = await context.params;
    return await respondThreadPatch(req, phone, actor);
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}
