import { NextResponse, type NextRequest } from "next/server";

/**
 * CSRF protection: state-changing API requests must come from this site.
 * Browsers always send Origin on cross-site POSTs, so a mismatch means another site is submitting.
 * The one-click unsubscribe endpoint is exempt because mail providers call it directly.
 */
export function middleware(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return NextResponse.next();
  if (req.nextUrl.pathname === "/api/unsubscribe") return NextResponse.next();

  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      /* malformed origin */
    }
    if (!host || originHost !== host) {
      return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
    }
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
