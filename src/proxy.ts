import { NextResponse, userAgent, type NextRequest } from "next/server";
import {
  SAMPLE_COOKIE,
  WORKSPACE_COOKIE,
  WORKSPACE_COOKIE_MAX_AGE,
  formatSampleTime,
  isWorkspaceId,
  nextSampleTime,
} from "@/core/workspace/constants";

/**
 * Gives every visitor a workspace (anonymous tenant) on their first request, and the hour their
 * sample data is laid out around. Both are also written onto the forwarded request so the very
 * first render already sees them. Crawlers never send cookies back: they share the fallback
 * workspace instead of getting a new one per hit.
 */
export function proxy(request: NextRequest) {
  const known = isWorkspaceId(request.cookies.get(WORKSPACE_COOKIE)?.value);
  if (!known && userAgent(request).isBot) return NextResponse.next();

  const cookies: [name: string, value: string][] = [];
  if (!known) cookies.push([WORKSPACE_COOKIE, crypto.randomUUID()]);
  // Links and forms on an open page name rows of its sample, so only a full page load may move it.
  const pageLoad = request.method === "GET" && !request.headers.has("rsc");
  const time = nextSampleTime(request.cookies.get(SAMPLE_COOKIE)?.value, known, Date.now());
  if (time && (pageLoad || !request.cookies.has(SAMPLE_COOKIE))) cookies.push([SAMPLE_COOKIE, formatSampleTime(time)]);
  if (cookies.length === 0) return NextResponse.next();

  for (const [name, value] of cookies) request.cookies.set(name, value);
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const [name, value] of cookies) {
    response.cookies.set({
      name,
      value,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: WORKSPACE_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  // Pages and server actions only: skip static assets, images, API and metadata files.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon|opengraph-image|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?)$).*)",
  ],
};
