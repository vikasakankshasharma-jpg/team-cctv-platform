import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { listWhatsAppInbox } from "@/lib/whatsapp/inbox-service";
import { computeSnapshotEtag, etagMatches, toPlainJson } from "@/lib/snapshot-etag";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const tStart = performance.now();
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tAuth = performance.now();

  try {
    const tDbStart = performance.now();
    const raw = await listWhatsAppInbox({ isAdmin: true });
    const tDbEnd = performance.now();

    const payload = {
      conversations: toPlainJson(raw.conversations || []),
      analytics: toPlainJson(raw.analytics),
      liveDeliveryConfigured: Boolean(raw.liveDeliveryConfigured),
      serverTime: new Date().toISOString(),
    };

    const etag = computeSnapshotEtag({
      liveDeliveryConfigured: payload.liveDeliveryConfigured,
      analytics: payload.analytics,
      conversations: payload.conversations.map((c: any) => [
        c.phone || c.id,
        c.unread_count || 0,
        c.last_message_at || "",
        c.state || "",
      ]),
    });

    const baseHeaders: Record<string, string> = {
      ETag: etag,
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "Server-Timing": `auth;dur=${(tAuth - tStart).toFixed(1)}, db;dur=${(tDbEnd - tDbStart).toFixed(1)}, total;dur=${(tDbEnd - tStart).toFixed(1)}`,
    };

    if (etagMatches(req.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return NextResponse.json(payload, { status: 200, headers: baseHeaders });
  } catch (err: any) {
    console.error("[GET /api/admin/whatsapp/inbox-snapshot] Error:", err?.message || err);
    return NextResponse.json(
      { error: "Failed to load Omnichannel Inbox snapshot." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
