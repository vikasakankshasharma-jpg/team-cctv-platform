import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAdsQuery } from "@/lib/ads-mode";

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Zero-flash server redirect when an installed PWA launches `/` while signed into any portal session
  if (pathname === "/" && searchParams.get("preview") !== "1") {
    const isPwaApp = request.cookies.get("cctv_pwa_app")?.value === "1";
    if (isPwaApp) {
      if (request.cookies.has("admin_session")) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      if (request.cookies.has("installer_session")) {
        return NextResponse.redirect(new URL("/installer/dashboard", request.url));
      }
      if (request.cookies.has("partner_session")) {
        return NextResponse.redirect(new URL("/partner/dashboard", request.url));
      }
      if (request.cookies.has("customer_session")) {
        return NextResponse.redirect(new URL("/customer/dashboard", request.url));
      }
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("x-ads-mode", isAdsQuery(searchParams) ? "1" : "0");

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
