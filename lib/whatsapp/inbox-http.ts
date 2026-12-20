import { NextRequest, NextResponse } from "next/server";
import { verifySession, requireAdminApi } from "../auth-server";
import { findSalespersonByUid } from "../salesperson-utils";
import { extractErrorMessage } from "../utils";
import {
  getWhatsAppThread,
  InboxScope,
  listWhatsAppInbox,
  sendAgentWhatsAppReply,
  toggleSessionBotPause,
} from "./inbox-service";

export interface ResolvedWhatsAppActor {
  scope: InboxScope;
  actorName: string;
  actorId?: string;
}

export async function resolveAdminWhatsAppActor(): Promise<ResolvedWhatsAppActor> {
  const session = await requireAdminApi();
  return {
    scope: { isAdmin: true },
    actorName: session.user?.email?.split("@")[0] || "Admin Desk",
    actorId: session.user?.uid,
  };
}

export async function resolveSalespersonWhatsAppActor(): Promise<
  ResolvedWhatsAppActor | NextResponse
> {
  const session = await verifySession();
  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = String(session.role || "").toLowerCase();
  if (!["sales_staff", "sales_manager", "admin", "super_admin"].includes(role)) {
    return NextResponse.json(
      { error: "Forbidden: Sales staff or Admin access required" },
      { status: 403 }
    );
  }
  if (role === "sales_staff") {
    const sp = await findSalespersonByUid(session.user.uid);
    return {
      scope: { isAdmin: false, salespersonId: sp?.id || session.user.uid },
      actorName: sp?.name || session.user.email?.split("@")[0] || "Sales Agent",
      actorId: session.user.uid,
    };
  }
  return {
    scope: { isAdmin: true },
    actorName: session.user.email?.split("@")[0] || "Sales Manager",
    actorId: session.user.uid,
  };
}

export function handleWhatsAppApiError(err: unknown): NextResponse {
  const msg = extractErrorMessage(err);
  const status = msg.includes("Unauthorized")
    ? 401
    : msg.includes("Forbidden")
      ? 403
      : 500;
  return NextResponse.json({ error: msg }, { status });
}

export async function respondInboxList(
  actor: ResolvedWhatsAppActor,
  options?: { lite?: boolean }
): Promise<NextResponse> {
  const data = await listWhatsAppInbox(actor.scope, { lite: options?.lite });
  return NextResponse.json(
    actor.scope.isAdmin && !options?.lite
      ? data
      : { conversations: data.conversations, liveDeliveryConfigured: data.liveDeliveryConfigured }
  );
}

export async function respondThreadGet(
  rawPhone: string,
  actor: ResolvedWhatsAppActor
): Promise<NextResponse> {
  const thread = await getWhatsAppThread(decodeURIComponent(rawPhone), actor.scope);
  if ("errorStatus" in thread && thread.errorStatus) {
    return NextResponse.json({ error: thread.error }, { status: thread.errorStatus });
  }
  return NextResponse.json(thread);
}

export async function respondThreadPost(
  req: NextRequest,
  rawPhone: string,
  actor: ResolvedWhatsAppActor
): Promise<NextResponse> {
  const body = await req.json().catch(() => ({}));
  const result = await sendAgentWhatsAppReply(
    decodeURIComponent(rawPhone),
    {
      text: body?.text,
      quoteId: body?.quoteId,
      sendQuotePdf: Boolean(body?.sendQuotePdf),
      pauseBot: body?.pauseBot !== false,
      senderName: actor.actorName,
      senderId: actor.actorId,
    },
    actor.scope
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status || 400 }
    );
  }
  return NextResponse.json({ success: true, simulated: Boolean(result.simulated) });
}

export async function respondThreadPatch(
  req: NextRequest,
  rawPhone: string,
  actor: ResolvedWhatsAppActor
): Promise<NextResponse> {
  const body = await req.json().catch(() => ({}));
  const action = body?.action;
  if (!["pause_bot", "resume_bot", "mark_handled"].includes(action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }
  const result = await toggleSessionBotPause(
    decodeURIComponent(rawPhone),
    action,
    actor.actorName,
    actor.scope
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ success: true, state: result.state });
}
