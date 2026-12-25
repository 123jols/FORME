import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/** What a derived key is for. A signature made for one purpose never passes for another. */
export type KeyPurpose = "media" | "identity" | "general";

const store = globalThis as { formeDevSecret?: string };

function masterSecret(): string {
  const secret = process.env.APP_SECRET;
  if (secret) {
    if (secret.length < 32) throw new Error("APP_SECRET must have at least 32 characters.");
    return secret;
  }
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET is not set.");
  // Local work without a .env: a random key that lives as long as the dev server.
  return (store.formeDevSecret ??= randomBytes(32).toString("hex"));
}

/** HMAC-SHA256 in base64url. */
export function sign(value: string, purpose: KeyPurpose = "general"): string {
  const key = Buffer.from(hkdfSync("sha256", masterSecret(), "forme", purpose, 32));
  return createHmac("sha256", key).update(value).digest("base64url");
}

export function verify(value: string, mac: string, purpose: KeyPurpose = "general"): boolean {
  return safeEqual(mac, sign(value, purpose));
}

/** Constant-time comparison that also hides the length. */
export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** For Vercel cron routes: `Authorization: Bearer <CRON_SECRET>`. False when no secret is configured. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`);
}
