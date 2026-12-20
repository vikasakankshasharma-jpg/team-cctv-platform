import { NextRequest } from "next/server";
import {
  handleWhatsAppApiError,
  resolveAdminWhatsAppActor,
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
    const actor = await resolveAdminWhatsAppActor();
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
    const actor = await resolveAdminWhatsAppActor();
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
    const actor = await resolveAdminWhatsAppActor();
    const { phone } = await context.params;
    return await respondThreadPatch(req, phone, actor);
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}
