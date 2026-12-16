import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect /admin routes (except /admin/login)
  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) {
    const token =
      request.cookies.get("access_token")?.value ||
      request.cookies.get("refresh_token")?.value ||
      request.cookies.get("auth_token")?.value;
    const role = (request.cookies.get("auth_role")?.value || "").trim().toLowerCase();

    if (!token || role !== "admin") {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};

export default proxy;

