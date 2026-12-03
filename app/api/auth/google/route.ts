import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { extractErrorMessage } from "@/lib/utils";

type StaffPortal = "admin" | "installer" | "partner";

function isActiveRecord(data: FirebaseFirestore.DocumentData): boolean {
  if (data.kyc_status === "suspended" || data.status === "suspended" || data.status === "rejected") {
    return false;
  }
  if (data.is_active === false) return false;
  if (data.is_active === true) return true;
  return data.status === "active" || data.status === "approved";
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { idToken, portal: rawPortal } = body || {};

    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json({ error: "Missing Google authentication token." }, { status: 400 });
    }

    const portal: StaffPortal = rawPortal === "installer" || rawPortal === "partner" || rawPortal === "admin"
      ? rawPortal
      : rawPortal == null
        ? "admin"
        : (() => {
            throw new Error("UNSUPPORTED_PORTAL");
          })();

    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = decoded.email?.trim().toLowerCase();

    if (!email || !decoded.email_verified) {
      return NextResponse.json(
        { error: "Verified Google email address is required for access." },
        { status: 403 }
      );
    }

    let role: string | null = null;
    let displayName = decoded.name || "";
    let matchedRef: FirebaseFirestore.DocumentReference | null = null;

    if (portal === "admin") {
      const adminSnap = await adminDb
        .collection("admins")
        .where("email", "==", email)
        .where("is_active", "==", true)
        .limit(1)
        .get();

      if (!adminSnap.empty) {
        const doc = adminSnap.docs[0];
        const data = doc.data();
        role = typeof data.role === "string" && data.role ? data.role : "super_admin";
        displayName = data.name || displayName || "Administrator";
        matchedRef = doc.ref;
      } else {
        const spSnap = await adminDb
          .collection(COLLECTIONS.SALESPERSONS)
          .where("email", "==", email)
          .where("is_active", "==", true)
          .limit(1)
          .get();

        if (!spSnap.empty) {
          const doc = spSnap.docs[0];
          const data = doc.data();
          role = "sales_staff";
          displayName = data.name || displayName || "Sales Professional";
          matchedRef = doc.ref;
        }
      }
    } else if (portal === "installer") {
      const installerSnap = await adminDb
        .collection(COLLECTIONS.INSTALLERS)
        .where("email", "==", email)
        .limit(5)
        .get();

      const activeDoc = installerSnap.docs.find((doc) => isActiveRecord(doc.data()));
      if (activeDoc) {
        const data = activeDoc.data();
        role = "installer";
        displayName = data.name || displayName || "Technician";
        matchedRef = activeDoc.ref;
      }
    } else if (portal === "partner") {
      const partnerSnap = await adminDb
        .collection(COLLECTIONS.PROMOTERS)
        .where("email", "==", email)
        .limit(5)
        .get();

      const activeDoc = partnerSnap.docs.find((doc) => isActiveRecord(doc.data()));
      if (activeDoc) {
        const data = activeDoc.data();
        role = "partner";
        displayName = data.name || displayName || "Partner";
        matchedRef = activeDoc.ref;
      }
    }

    if (!role || !matchedRef) {
      const portalLabel =
        portal === "installer"
          ? "installer"
          : portal === "partner"
            ? "partner"
            : "staff";
      return NextResponse.json(
        {
          error: `Google account (${email}) is not registered as an active ${portalLabel}. Use WhatsApp or Email OTP backup, or ask Admin to link this Gmail.`,
        },
        { status: 403 }
      );
    }

    await matchedRef.update({ firebase_uid: decoded.uid });

    const claims = { role };
    await adminAuth.setCustomUserClaims(decoded.uid, claims);
    const customToken = await adminAuth.createCustomToken(decoded.uid, claims);

    return NextResponse.json({
      success: true,
      role,
      name: displayName,
      portal,
      email,
      customToken,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNSUPPORTED_PORTAL") {
      return NextResponse.json({ error: "Google Sign-In is only enabled for authorized non-customer portals." }, { status: 400 });
    }
    console.error("🔥 [Google Auth Verify] Error:", error);
    return NextResponse.json(
      { error: extractErrorMessage(error, "Google sign-in verification failed.") },
      { status: 401 }
    );
  }
}
