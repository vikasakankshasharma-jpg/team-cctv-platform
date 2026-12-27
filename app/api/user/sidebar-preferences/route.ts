import { NextRequest, NextResponse } from "next/server";
import { verifySession } from "@/lib/auth-server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import {
  ALL_ADMIN_NAV_ITEMS,
  MAX_ADMIN_SIDEBAR_PINS,
} from "@/lib/admin/admin-nav-config";

const COLLECTION = "user_sidebar_preferences";
const VALID_NAV_IDS = new Set(ALL_ADMIN_NAV_ITEMS.map((item) => item.id));

interface ResolvedAdminActor {
  docId: string;
  uid: string;
  role: string;
}

async function resolveAdminActor(): Promise<ResolvedAdminActor | null> {
  try {
    const session = await verifySession();
    if (session.isAuthenticated && (session.uid || session.user?.uid)) {
      const uid = String(session.uid || session.user?.uid);
      const role = String(session.role || "admin").toLowerCase();
      return {
        docId: `${role}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_"),
        uid,
        role,
      };
    }
  } catch {
    // Unauthenticated
  }
  return null;
}

function sanitizePinnedIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || !/^[a-z0-9_-]{1,40}$/.test(id)) continue;
    if (!VALID_NAV_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
    if (clean.length >= MAX_ADMIN_SIDEBAR_PINS) break;
  }
  return clean;
}

export async function GET() {
  const actor = await resolveAdminActor();
  if (!actor) {
    return NextResponse.json({
      authenticated: false,
      pinned_ids: null,
    });
  }

  try {
    const snap = await adminDb.collection(COLLECTION).doc(actor.docId).get();
    if (!snap.exists) {
      return NextResponse.json({
        authenticated: true,
        pinned_ids: null,
      });
    }
    const data = snap.data() || {};
    const sanitized = Array.isArray(data.pinned_ids)
      ? sanitizePinnedIds(data.pinned_ids) ?? []
      : null;
    return NextResponse.json({
      authenticated: true,
      pinned_ids: sanitized,
    });
  } catch {
    return NextResponse.json({
      authenticated: true,
      pinned_ids: null,
    });
  }
}

export async function POST(req: NextRequest) {
  const actor = await resolveAdminActor();
  if (!actor) {
    return NextResponse.json({ ok: false, authenticated: false }, { status: 401 });
  }

  let body: { pinned_ids?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }

  const pinnedIds = sanitizePinnedIds(body?.pinned_ids);
  if (pinnedIds === null) {
    return NextResponse.json(
      { ok: false, error: "pinned_ids must be an array of nav item IDs" },
      { status: 400 }
    );
  }

  try {
    await adminDb.collection(COLLECTION).doc(actor.docId).set(
      {
        uid: actor.uid,
        role: actor.role,
        pinned_ids: pinnedIds,
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
    return NextResponse.json({ ok: true, pinned_ids: pinnedIds });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to save sidebar preferences" },
      { status: 500 }
    );
  }
}
