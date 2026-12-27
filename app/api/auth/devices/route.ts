import { NextResponse } from "next/server";
import { invalidateSessionRevocationCache, verifySession } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";
import type { UserDeviceSession } from "@/types";

export async function GET() {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated || !session.user?.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = await cookies();
    const currentSessionId = cookieStore.get("cctv_session_id")?.value;

    const snapshot = await adminDb
      .collection("user_sessions")
      .where("uid", "==", session.user.uid)
      .get();

    const sessions: UserDeviceSession[] = [];
    snapshot.forEach((doc) => {
      const data = doc.data() as UserDeviceSession;
      if (data.status === "active") {
        sessions.push({
          ...data,
          id: doc.id,
          is_current: Boolean(currentSessionId && doc.id === currentSessionId),
        });
      }
    });

    // Sort: current session first, then newest last_active_at descending
    sessions.sort((a, b) => {
      if (a.is_current) return -1;
      if (b.is_current) return 1;
      return (
        new Date(b.last_active_at || 0).getTime() -
        new Date(a.last_active_at || 0).getTime()
      );
    });

    return NextResponse.json({ status: "success", sessions }, { status: 200 });
  } catch (error) {
    console.error("Fetch device sessions error:", error);
    return NextResponse.json(
      { error: "Failed to fetch device sessions" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated || !session.user?.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = await cookies();
    const currentSessionId = cookieStore.get("cctv_session_id")?.value;
    const { sessionId, revokeAllOthers } = await request.json();

    if (revokeAllOthers) {
      const snapshot = await adminDb
        .collection("user_sessions")
        .where("uid", "==", session.user.uid)
        .get();

      const batch = adminDb.batch();
      let revokedCount = 0;

      snapshot.forEach((doc) => {
        if (doc.id !== currentSessionId && doc.data()?.status === "active") {
          batch.update(doc.ref, {
            status: "revoked",
            revoked_at: new Date().toISOString(),
          });
          invalidateSessionRevocationCache(doc.id);
          revokedCount++;
        }
      });

      if (revokedCount > 0) {
        await batch.commit();
      }

      return NextResponse.json(
        {
          status: "success",
          message: `सफलतापूर्वक अन्य सभी ${revokedCount} डिवाइसेज से लॉगआउट कर दिया गया है। (Logged out of ${revokedCount} other sessions)`,
          revokedCount,
        },
        { status: 200 }
      );
    }

    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing sessionId parameter" },
        { status: 400 }
      );
    }

    const sessionDocRef = adminDb.collection("user_sessions").doc(sessionId);
    const sessionDoc = await sessionDocRef.get();

    if (!sessionDoc.exists) {
      return NextResponse.json(
        { error: "Session not found" },
        { status: 404 }
      );
    }

    const sessionData = sessionDoc.data() as UserDeviceSession;
    if (sessionData.uid !== session.user.uid) {
      return NextResponse.json(
        { error: "Forbidden: Cannot revoke sessions of another user" },
        { status: 403 }
      );
    }

    await sessionDocRef.set(
      {
        status: "revoked",
        revoked_at: new Date().toISOString(),
      },
      { merge: true }
    );
    invalidateSessionRevocationCache(sessionId);

    const isCurrentRevoked = Boolean(
      currentSessionId && sessionId === currentSessionId
    );

    const response = NextResponse.json(
      {
        status: "success",
        message: "सत्र सफलतापूर्वक समाप्त कर दिया गया (Session revoked)",
        isCurrentRevoked,
      },
      { status: 200 }
    );

    if (isCurrentRevoked) {
      // Clear cookies for the current session
      response.cookies.set({ name: "cctv_session_id", value: "", maxAge: 0, path: "/" });
      response.cookies.set({ name: "admin_session", value: "", maxAge: 0, path: "/" });
      response.cookies.set({ name: "customer_session", value: "", maxAge: 0, path: "/" });
      response.cookies.set({ name: "partner_session", value: "", maxAge: 0, path: "/" });
      response.cookies.set({ name: "installer_session", value: "", maxAge: 0, path: "/" });
    }

    return response;
  } catch (error) {
    console.error("Revoke device session error:", error);
    return NextResponse.json(
      { error: "Failed to revoke device session" },
      { status: 500 }
    );
  }
}
