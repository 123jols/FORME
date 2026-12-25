import { describe, HttpError } from "./errors";
import { sign } from "./secret";

/** At most `limit` requests in each window of `windowSec` seconds. */
export interface Limit { limit: number; windowSec: number }

/** Every limit in one place, so they can be reviewed together. */
export const LIMITS = {
  /** Count sign-in attempts per address and, separately, per account name. */
  signIn: { limit: 8, windowSec: 15 * 60 },
  signUp: { limit: 5, windowSec: 60 * 60 },
  read: { limit: 240, windowSec: 60 },
  write: { limit: 90, windowSec: 60 },
  sync: { limit: 30, windowSec: 60 },
  /** Signed-in people only, with a storage quota. Wide enough to move a guest closet in one go. */
  upload: { limit: 150, windowSec: 10 * 60 },
  /** Calls that may cost money or reach another service. */
  ai: { limit: 10, windowSec: 10 * 60 },
  /** All visitors together, so that many addresses cannot run up the operator's bill: rateLimit("ai:everyone", LIMITS.aiTotal). */
  aiTotal: { limit: 500, windowSec: 24 * 60 * 60 },
  importLink: { limit: 15, windowSec: 10 * 60 },
  /** Pictures named on a page that was just read, or a pin's preview. */
  linkImage: { limit: 60, windowSec: 10 * 60 },
  /** All visitors together, per foreign site, so that nobody can use this server to press on a shop. */
  foreignSite: { limit: 30, windowSec: 60 },
  social: { limit: 40, windowSec: 10 * 60 },
  report: { limit: 10, windowSec: 60 * 60 },
  shareView: { limit: 60, windowSec: 60 },
  /** Data export and account deletion. */
  account: { limit: 4, windowSec: 60 * 60 },
} satisfies Record<string, Limit>;
export type LimitName = keyof typeof LIMITS;

interface Hit { hits: number; resetAt: number }
/** Counts one hit and returns the total in the current window. */
export type HitCounter = (key: string, windowSec: number) => Promise<Hit>;

/**
 * Counts one request under `key`, e.g. rateLimit(`upload:${userId}`, LIMITS.upload), and throws a 429 with Retry-After
 * once the limit is passed. Only a keyed hash of `key` is stored, so no address or account name ends up in the table.
 */
export async function rateLimit(key: string, { limit, windowSec }: Limit, count: HitCounter = countInDatabase): Promise<void> {
  const hashed = sign(key, "identity");
  let hit: Hit;
  try {
    hit = await count(hashed, windowSec);
  } catch (error) {
    // An outage must neither lock everybody out nor lift the limit: this process counts until the database is back.
    console.error(`Rate limit database: ${describe(error)}`);
    hit = countInMemory(hashed, windowSec);
  }
  if (hit.hits <= limit) return;
  const wait = Math.max(1, Math.ceil((hit.resetAt - Date.now()) / 1000));
  throw new HttpError(429, "rate_limited", "Too many requests. Please wait a moment.", { "Retry-After": String(wait) });
}

/** Shared by all serverless instances. The function belongs to the backend's migrations. */
const countInDatabase: HitCounter = async (key, windowSec) => {
  const { systemTx } = await import("@/server/db");
  const rows = await systemTx((q) => q("select hits, reset_at from app_private.hit_rate_limit($1, $2)", [key, windowSec]));
  const row = rows[0] as { hits: number; reset_at: string | Date } | undefined;
  if (!row) throw new Error("hit_rate_limit returned no row.");
  return { hits: Number(row.hits), resetAt: new Date(row.reset_at).getTime() };
};

const memory = new Map<string, Hit>();

export function countInMemory(key: string, windowSec: number, now = Date.now()): Hit {
  if (memory.size >= 10_000) for (const [old, { resetAt }] of memory) if (resetAt <= now) memory.delete(old);
  const current = memory.get(key);
  const hit = current && current.resetAt > now ? { ...current, hits: current.hits + 1 } : { hits: 1, resetAt: now + windowSec * 1000 };
  memory.set(key, hit);
  return hit;
}
