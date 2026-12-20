import { NextRequest } from "next/server";
import {
  handleWhatsAppApiError,
  resolveAdminWhatsAppActor,
  respondInboxList,
} from "@/lib/whatsapp/inbox-http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await resolveAdminWhatsAppActor();
    const lite = req.nextUrl.searchParams.get("lite") === "1";
    return await respondInboxList(actor, { lite });
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}
