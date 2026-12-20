import { NextRequest, NextResponse } from "next/server";
import { verifySession } from "@/lib/auth-server";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { verifyPartnerSession } from "@/lib/auth-partner";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";

const COLLECTION = "user_help_preferences";
const MAX_GUIDE_IDS = 100;

interface ResolvedActor {
  docId: string;
  uid: string;
  role: string;
}

async function resolveActor(): Promise<ResolvedActor | null> {
  try {
    const adminOrGlobal = await verifySession();
    if (adminOrGlobal.isAuthenticated && (adminOrGlobal.uid || adminOrGlobal.user?.uid)) {
      const uid = String(adminOrGlobal.uid || adminOrGlobal.user?.uid);
      const role = String(adminOrGlobal.role || "customer").toLowerCase();
      return { docId: `${role}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_"), uid, role };
    }
  } catch {
    // Check portal-specific sessions below
  }

  try {
    const installer = await verifyInstallerSession();
    if (installer?.isAuthenticated && installer.installerId) {
      const uid = String(installer.installerId);
      return { docId: `installer_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_"), uid, role: "installer" };
    }
  } catch {
    // Continue
  }

  try {
    const partner = await verifyPartnerSession();
    if (partner?.isAuthenticated && partner.promoterId) {
      const uid = String(partner.promoterId);
      return { docId: `partner_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_"), uid, role: "partner" };
    }
  } catch {
    // Anonymous visitor
  }

  return null;
}

function sanitizeGuideId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().slice(0, 80);
  if (!cleaned || !/^[a-zA-Z0-9:_-]+$/.test(cleaned)) return null;
  return cleaned;
}

export async function GET() {
  const actor = await resolveActor();
  if (!actor) {
    return NextResponse.json({
      authenticated: false,
      dismissed_guides: [],
      skip_all_guides: false,
    });
  }

  try {
    const snap = await adminDb.collection(COLLECTION).doc(actor.docId).get();
    if (!snap.exists) {
      return NextResponse.json({
        authenticated: true,
        dismissed_guides: [],
        skip_all_guides: false,
      });
    }
    const data = snap.data() || {};
    return NextResponse.json({
      authenticated: true,
      dismissed_guides: Array.isArray(data.dismissed_guides) ? data.dismissed_guides : [],
      skip_all_guides: Boolean(data.skip_all_guides),
    });
  } catch {
    return NextResponse.json({
      authenticated: true,
      dismissed_guides: [],
      skip_all_guides: false,
    });
  }
}

export async function POST(req: NextRequest) {
  const actor = await resolveActor();
  if (!actor) {
    return NextResponse.json({ ok: false, authenticated: false }, { status: 401 });
  }

  let body: {
    dismissPageId?: unknown;
    restorePageId?: unknown;
    skipAll?: unknown;
    resetAll?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }

  try {
    const ref = adminDb.collection(COLLECTION).doc(actor.docId);
    const snap = await ref.get();
    const current = snap.exists ? snap.data() || {} : {};
    const existingSet = new Set<string>(
      Array.isArray(current.dismissed_guides)
        ? current.dismissed_guides.filter((x): x is string => typeof x === "string")
        : [],
    );

    let skipAll = Boolean(current.skip_all_guides);

    if (body.resetAll === true) {
      existingSet.clear();
      skipAll = false;
    } else {
      const dismissId = sanitizeGuideId(body.dismissPageId);
      if (dismissId) existingSet.add(dismissId);

      const restoreId = sanitizeGuideId(body.restorePageId);
      if (restoreId) existingSet.delete(restoreId);

      if (typeof body.skipAll === "boolean") {
        skipAll = body.skipAll;
      }
    }

    const nextIds = Array.from(existingSet).slice(0, MAX_GUIDE_IDS);

    await ref.set(
      {
        uid: actor.uid,
        role: actor.role,
        dismissed_guides: nextIds,
        skip_all_guides: skipAll,
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );

    return NextResponse.json({
      ok: true,
      authenticated: true,
      dismissed_guides: nextIds,
      skip_all_guides: skipAll,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to save help preferences" }, { status: 500 });
  }
}
