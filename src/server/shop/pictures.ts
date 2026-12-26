/** Pictures of a page that was just read. The browser gets an address on this site with our signature, so nobody can use the route to fetch anything else. */
import { checkUrl, HttpError, rateLimit, sanitizeImage, sign, verify, type CleanImage, type Hop } from "../security";
import { deadline, follow, siteOf, type Count } from "./follow";

const SECONDS = 3600, MAX_BYTES = 8 * 1024 * 1024;
const text = (url: string, expires: number) => `shop-image\n${url}\n${expires}`;
/** Null when the address may never be fetched. */
export function pictureSrc(address: string, page: string | URL, now = Date.now()): string | null {
  let url: string;
  try { url = checkUrl(address.replace(/^http:/i, "https:"), "any-public", new URL(page)).href; } catch { return null; }
  if (url.length > 2000) return null;
  const expires = Math.floor(now / 1000) + SECONDS;
  return `/api/shop/image?${new URLSearchParams({ u: url, exp: String(expires), sig: sign(text(url, expires)) })}`;
}
/** The address inside a link made by pictureSrc, or a refusal. */
export function openPictureSrc(q: URLSearchParams, now = Date.now()): string {
  const url = q.get("u") ?? "", expires = Number(q.get("exp"));
  if (!Number.isInteger(expires) || !verify(text(url, expires), q.get("sig") ?? "") || expires * 1000 <= now) throw new HttpError(403, "expired", "This picture link has expired. Read the product again.");
  return url;
}
/** One product may show many pictures, so more than for pages. */
const countPicture: Count = (host) => rateLimit(`foreign-picture:${siteOf(host)}`, { limit: 120, windowSec: 60 });
/** Never from a marketplace. An adapter that is allowed to use its shop's pictures has to name their hosts here. */
export async function fetchPicture(url: string, o: { signal?: AbortSignal; hop?: Hop; count?: Count } = {}): Promise<CleanImage> {
  const r = await follow(url, { count: o.count ?? countPicture, redirects: 2, maxBytes: MAX_BYTES, timeoutMs: 8000, accept: "image/webp,image/avif,image/jpeg,image/png", signal: deadline(12_000, o.signal), hop: o.hop });
  if (r.status !== 200) throw new HttpError(404, "no_picture", "The shop did not hand out this picture.");
  return sanitizeImage(r.bytes, { maxBytes: MAX_BYTES });
}
