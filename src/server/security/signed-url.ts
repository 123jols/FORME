import { sign, verify } from "./secret";

const MAX_SECONDS = 60 * 60;

/** Adds an expiry and a signature to a path on this site, e.g. signPath("/api/media/u1/photo.webp", 300). */
export function signPath(path: string, seconds: number, now = Date.now()): string {
  if (!path.startsWith("/") || /[?#]/.test(path)) throw new Error("signPath takes a bare path.");
  const expires = Math.floor(now / 1000) + Math.min(Math.max(1, Math.floor(seconds)), MAX_SECONDS);
  return `${path}?exp=${expires}&sig=${sign(`${path}\n${expires}`, "media")}`;
}

/** True only for an unexpired signature made by signPath for exactly this path. Takes a full URL or path and query. */
export function verifySignedPath(url: string, now = Date.now()): boolean {
  const { pathname, searchParams } = new URL(url, "http://local");
  const expires = searchParams.get("exp") ?? "";
  if (!/^\d{1,12}$/.test(expires)) return false;
  return verify(`${pathname}\n${expires}`, searchParams.get("sig") ?? "", "media") && Number(expires) * 1000 > now;
}

/** Storage keys are `segment/segment/name.ext` in a small alphabet: no traversal, no drive letters, no hidden files. */
export function isStorageKey(key: string): boolean {
  return key.length <= 200 && /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*(?:\.[a-z0-9]{2,5})?$/i.test(key);
}
