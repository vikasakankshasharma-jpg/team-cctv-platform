import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase-admin";

const PWA_SESSION_EXPIRATION_MS = 1000 * 60 * 60 * 24 * 14; // 14 Days for installed PWA
const BROWSER_SESSION_EXPIRATION_MS = 1000 * 60 * 60 * 24 * 5; // 5 Days for web browser

export async function POST(request: Request) {
  try {
    const { idToken, clientType } = await request.json();
    
    if (!idToken) {
      return NextResponse.json({ error: "Missing ID token" }, { status: 400 });
    }

    const isPwa = clientType === "pwa";
    const expiresIn = isPwa ? PWA_SESSION_EXPIRATION_MS : BROWSER_SESSION_EXPIRATION_MS;

    // Create the session cookie. This will also verify the ID token in the process.
    // The session cookie will have the same claims as the ID token.
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

    const response = NextResponse.json({ status: "success" }, { status: 200 });

    // Set the cookie in the response header with HttpOnly and Secure flags
    response.cookies.set({
      name: "partner_session",
      value: sessionCookie,
      maxAge: expiresIn / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
    });

    if (isPwa) {
      response.cookies.set({
        name: "cctv_pwa_app",
        value: "1",
        maxAge: expiresIn / 1000,
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        path: "/",
        sameSite: "lax",
      });
    }

    return response;
  } catch (error: unknown) {
    console.error("Partner Session creation error:", error);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ status: "success" }, { status: 200 });

  response.cookies.set({ name: "cctv_pwa_app", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "cctv_session_id", value: "", maxAge: 0, path: "/" });
  // Clear the cookie
  response.cookies.set({
    name: "partner_session",
    value: "",
    maxAge: 0,
    path: "/",
  });

  return response;
}
