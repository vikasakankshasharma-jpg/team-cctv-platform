import {
  Auth,
  GoogleAuthProvider,
  getRedirectResult,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  UserCredential,
} from "firebase/auth";
import { extractErrorMessage } from "@/lib/utils";
import { isStandaloneDisplayMode } from "@/lib/auth-lock-policy";

export type StaffPortal = "admin" | "installer" | "partner";

const REDIRECT_PORTAL_KEY = "team_google_auth_portal";

const SESSION_ENDPOINTS: Record<StaffPortal, string> = {
  admin: "/api/auth/session",
  installer: "/api/installer/auth/session",
  partner: "/api/partner/auth/session",
};

const PORTAL_NOT_AUTHORIZED: Record<StaffPortal, string> = {
  admin: "Google account is not authorized for staff access.",
  installer: "Google account is not registered as an active installer.",
  partner: "Google account is not registered as an active partner.",
};

export function isPwaStandalone(): boolean {
  return isStandaloneDisplayMode();
}

function isIosStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const isIosUa = /iPad|iPhone|iPod/.test(window.navigator.userAgent);
  return iosStandalone && isIosUa;
}

async function finalizeGoogleCredential(
  auth: Auth,
  credential: UserCredential,
  portal: StaffPortal
): Promise<void> {
  const win = typeof window !== "undefined" ? (window as unknown as { __teamGoogleAuthBusy?: boolean }) : null;
  if (win) win.__teamGoogleAuthBusy = true;
  try {
    const idToken = await credential.user.getIdToken();

    const verifyRes = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, portal }),
    });

    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok) {
      await signOut(auth).catch(() => {});
      throw new Error(extractErrorMessage(verifyData, PORTAL_NOT_AUTHORIZED[portal]));
    }

    if (verifyData.customToken) {
      await signInWithCustomToken(auth, verifyData.customToken);
    }

    const finalIdToken = await auth.currentUser?.getIdToken(true);
    if (!finalIdToken) {
      await signOut(auth).catch(() => {});
      throw new Error("Could not establish verified session token.");
    }

    const sessionBody = {
      idToken: finalIdToken,
      clientType: isPwaStandalone() ? "pwa" : "browser",
    };

    const sessionRes = await fetch(SESSION_ENDPOINTS[portal], {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sessionBody),
    });

    if (!sessionRes.ok) {
      const errData = await sessionRes.json().catch(() => ({}));
      await signOut(auth).catch(() => {});
      throw new Error(extractErrorMessage(errData, "Failed to create secure session."));
    }
  } finally {
    if (win) win.__teamGoogleAuthBusy = false;
  }
}

/**
 * Primary Google Sign-In handler for Admin/Sales, Installer, and Partner portals.
 * Automatically falls back to signInWithRedirect on blocked popups or iOS Home-Screen PWAs.
 * Returns true when sign-in completed synchronously, or false if browser navigated for redirect.
 */
export async function signInWithGoogleForPortal(auth: Auth, portal: StaffPortal): Promise<boolean> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  if (isIosStandalonePwa()) {
    sessionStorage.setItem(REDIRECT_PORTAL_KEY, portal);
    await signInWithRedirect(auth, provider);
    return false;
  }

  try {
    const credential = await signInWithPopup(auth, provider);
    await finalizeGoogleCredential(auth, credential, portal);
    return true;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      sessionStorage.setItem(REDIRECT_PORTAL_KEY, portal);
      await signInWithRedirect(auth, provider);
      return false;
    }
    throw err;
  }
}

/**
 * Completes a Google OAuth redirect return if this portal initiated signInWithRedirect.
 * Returns true if a redirect sign-in finished and session cookie was created.
 */
export async function completeGoogleRedirectForPortal(
  auth: Auth,
  portal: StaffPortal
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const pendingPortal = sessionStorage.getItem(REDIRECT_PORTAL_KEY);
  if (pendingPortal !== portal) return false;

  const result = await getRedirectResult(auth);
  sessionStorage.removeItem(REDIRECT_PORTAL_KEY);
  if (!result) return false;

  await finalizeGoogleCredential(auth, result, portal);
  return true;
}
