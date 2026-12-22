import { NextResponse, type NextRequest } from "next/server";

/**
 * The workspace frontend reserves /control and /control-api for the control panel, which runs as a
 * separate process on the production site. Requests for those paths that reach the workspace
 * frontend return 404 and are never handled as workspace routes.
 */

export const RESERVED_CONTROL_PATHS = ["/control", "/control-api"];

export function isReservedControlPath(pathname: string): boolean {
  const p = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  return RESERVED_CONTROL_PATHS.some((reserved) => p === reserved || p.startsWith(`${reserved}/`));
}

export function middleware(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_CONTROL_BUILD === "1") return NextResponse.next();
  if (isReservedControlPath(req.nextUrl.pathname)) {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/control", "/control/:path*", "/control-api", "/control-api/:path*"],
};
