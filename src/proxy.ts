import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/login", "/setup", "/invite", "/reset"];

/** Cheap first gate: no session cookie means go to the login page. Real checks happen server-side. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  if (pathname === "/") return NextResponse.next();
  if (!request.cookies.has("tm_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health).*)"],
};
