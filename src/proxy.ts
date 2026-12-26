import { NextResponse, type NextRequest } from "next/server";
import { API_POLICY, commonHeaders, contentSecurityPolicy } from "@/server/security/headers";

/** Adds security headers to every page and API response. Authorization lives in the route handlers, never here. */
export function proxy(request: NextRequest) {
  const secure = !!process.env.VERCEL || request.headers.get("x-forwarded-proto") === "https";
  const api = request.nextUrl.pathname.startsWith("/api/");
  const headers = new Headers(request.headers);
  let policy = API_POLICY;
  if (!api) {
    const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
    policy = contentSecurityPolicy({ nonce, dev: process.env.NODE_ENV === "development", secure, mediaOrigin: supabaseOrigin() });
    // Next reads the nonce from the request's policy and puts it on its own scripts.
    headers.set("Content-Security-Policy", policy);
    headers.set("x-nonce", nonce);
  }
  // The development mailbox holds sign-in links. Another site could point its own name at this computer and read them, so only the local names count.
  const mailbox = /^\/api\/auth\/dev-mail\/*$/i.test(request.nextUrl.pathname) && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(request.headers.get("host") ?? "");
  const response = mailbox ? NextResponse.json({ error: { code: "not_found", message: "Not found." } }, { status: 404 }) : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  // Links with a secret token must not end up in a search engine.
  if (/^\/(s|api)\//.test(request.nextUrl.pathname)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  for (const [name, value] of Object.entries(commonHeaders(secure))) response.headers.set(name, value);
  return response;
}

function supabaseOrigin(): string | undefined {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url && URL.canParse(url) ? new URL(url).origin : undefined;
}

/** Everything except hashed build files and public assets, which need no policy. */
export const config = { matcher: ["/((?!_next/static|_next/image|assets/|icons/|favicon.ico|sw.js).*)"] };
