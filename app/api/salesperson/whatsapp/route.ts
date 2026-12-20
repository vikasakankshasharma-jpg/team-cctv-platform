import { NextRequest, NextResponse } from "next/server";
import {
  handleWhatsAppApiError,
  resolveSalespersonWhatsAppActor,
  respondInboxList,
} from "@/lib/whatsapp/inbox-http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await resolveSalespersonWhatsAppActor();
    if (actor instanceof NextResponse) return actor;
    const lite = req.nextUrl.searchParams.get("lite") === "1";
    return await respondInboxList(actor, { lite });
  } catch (err) {
    return handleWhatsAppApiError(err);
  }
}
