import { NextResponse, type NextRequest } from "next/server";
import { protectedMode, sameOrigin, sessionName, validSession } from "@/lib/ops/auth";

// Keep the existing standalone document deployment compatible until OPS_ADMIN_KEY is set.
export function proxy(request: NextRequest) {
  if (!protectedMode()) return NextResponse.next();
  if (!validSession(request.cookies.get(sessionName)?.value)) {
    if (request.nextUrl.pathname.startsWith("/api/"))
      return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (request.method === "POST" && !sameOrigin(request)) return new NextResponse(null, { status: 403 });
  return NextResponse.next();
}
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/process/:path*",
    "/suppliers/:path*",
    "/workflows/:path*",
    "/api/process/:path*",
  ],
};
