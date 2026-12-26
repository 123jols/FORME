import { BlockedUrlError, HttpError, LIMITS, rateLimit, safeHop, type Hop } from "../security";
import type { HopResponse } from "../security/safe-fetch";
import { isMarketplace } from "./links";

/** Counts a request to a foreign site; throws when there were too many. */
export type Count = (host: string) => Promise<void>;
/** a.shop.ph and b.shop.ph are one site, and so are a.shop.com.ph and b.shop.com.ph. */
export function siteOf(host: string): string {
  const parts = host.toLowerCase().replace(/\.$/, "").split("."), two = /^(co|com|net|org|gov|edu|ac)$/.test(parts.at(-2) ?? "") && parts.at(-1)?.length === 2;
  return parts.slice(two ? -3 : -2).join(".");
}
export const countSite: Count = (host) => rateLimit(`foreign:${siteOf(host)}`, LIMITS.foreignSite);
/** One limit for a whole lookup, however many addresses it touches. */
export const deadline = (ms: number, signal?: AbortSignal) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms));

interface Options { count: Count; /** Already counted by the caller. */ counted?: string; redirects: number; maxBytes: number; timeoutMs: number; accept: string; signal?: AbortSignal; hop?: Hop }
/** GET for an address that a page named. Every host on the way is counted, and a marketplace is never asked. */
export async function follow(start: string | URL, { count, counted, redirects, hop, ...options }: Options): Promise<HopResponse & { url: URL }> {
  let url = new URL(start), last = counted;
  for (let i = 0; ; i++) {
    if (isMarketplace(url.hostname)) throw new BlockedUrlError();
    if (url.hostname !== last) await count(last = url.hostname);
    const r = await safeHop(url, { hosts: "any-public", ...options }, hop);
    if (r.status < 300 || r.status > 399 || !r.location) return r;
    const next = URL.parse(r.location, url);
    if (!next || i >= redirects) throw new HttpError(502, "unreachable", "The other site could not be reached.");
    url = next;
  }
}
