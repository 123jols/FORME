import { isIP } from "node:net";
import { forbidden } from "./errors";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** Rejects a state-changing request that did not come from this site's own pages. Reads pass. */
export function assertSameOrigin(request: Request): void {
  if (SAFE.has(request.method)) return;
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  // Browsers send Origin with every mutation. Its absence means a script, so that is refused as well.
  if ((site && site !== "same-origin") || !origin || !expectedOrigins(request).includes(origin)) {
    throw forbidden("That request did not come from this site.");
  }
}

function expectedOrigins(request: Request): string[] {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN.split(",").map((value) => value.trim());
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return process.env.VERCEL ? [`https://${host}`] : [`http://${host}`, `https://${host}`];
}

/**
 * The visitor's address for rate limiting. Forwarding headers can be typed by anyone, so they count only on Vercel,
 * which overwrites them, or behind a proxy the operator declares with TRUST_PROXY=1.
 */
export function clientIp(request: Request): string {
  const header = process.env.VERCEL
    ? (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip"))?.split(",")[0]
    : process.env.TRUST_PROXY === "1"
      ? request.headers.get("x-forwarded-for")?.split(",").at(-1)
      : null;
  const ip = header?.trim() ?? "";
  if (isIP(ip) === 4) return ip;
  // One household or phone holds a whole /64, so a limit per address would limit nothing.
  if (isIP(ip) === 6) return ipv6Prefix(ip);
  return "unknown";
}

function ipv6Prefix(ip: string): string {
  // The URL parser writes every spelling of an address the same way.
  const [head = "", tail] = new URL(`http://[${ip.split("%")[0]}]`).hostname.slice(1, -1).split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  return `${groups.slice(0, 4).join(":")}::/64`;
}
