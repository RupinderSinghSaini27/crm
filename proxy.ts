import { NextResponse, type NextRequest } from "next/server";

// The app has no login and is only meant to be used from this computer. The server already
// listens on 127.0.0.1 only; this also refuses requests whose Host header is not a local name,
// which blocks DNS-rebinding attacks from websites open in your browser.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (!LOCAL_HOST.test(host)) {
    return new NextResponse("This app only accepts requests from this computer.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
