import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/login", "/setup", "/invite", "/reset", "/unsubscribe", "/r"];

/** Cheap first gate: no session cookie means go to the login page. Real checks happen server-side. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  if (pathname === "/") return NextResponse.next();
  if (!request.cookies.has("tm_session")) {
    const login = new URL("/login", request.url);
    // Come back here after signing in (used by the Claude connection screen and deep links).
    if (!pathname.startsWith("/api/") && pathname !== "/dashboard") login.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|api/health|api/mcp|api/oauth|\\.well-known).*)"],
};
