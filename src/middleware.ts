import { NextRequest, NextResponse } from "next/server";

/** Password-protects every page and API. Webhooks verify their own signatures. */
export function middleware(req: NextRequest) {
  const user = process.env.APP_USERNAME;
  const pass = process.env.APP_PASSWORD;
  if (!user || !pass) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Set APP_USERNAME and APP_PASSWORD.", { status: 503 });
  }
  if (req.headers.get("authorization") === `Basic ${btoa(`${user}:${pass}`)}`) {
    return NextResponse.next();
  }
  return new NextResponse("Login required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="HR Recruitment"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/webhooks/|api/health).*)"],
};
