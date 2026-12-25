/** Email and password on this computer, for development and private single-machine use. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { localDir } from "../config";
import { systemTx, type Q } from "../db";
import { HttpError, unavailable } from "../security";
import type { AuthAdapter, SessionUser } from "./types";

const COOKIE = "forme_session", DAYS = 30;
const N = 16384, R = 8, P = 5, KEY = 32;

const derive = (password: string, salt: Buffer, n = N, r = R, p = P) => new Promise<Buffer>((done, fail) =>
  scrypt(password.normalize("NFKC"), salt, KEY, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : done(key))));
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return ["scrypt", N, R, P, salt.toString("base64"), (await derive(password, salt)).toString("base64")].join("$");
}
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [name, n, r, p, salt, key] = stored.split("$");
  if (name !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64"), got = await derive(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
  return want.length === got.length && timingSafeEqual(want, got);
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
function readToken(request: Request): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(request.headers.get("cookie") ?? "");
  return m?.[1] ?? null;
}
function cookie(request: Request, value: string, seconds: number): string {
  const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? "; Secure" : ""}`;
}
/** supabase/grant-moderator.mjs cannot open the database while this server has it, so it leaves a note with the address instead. */
async function grantFromNote(q: Q, userId: string): Promise<void> {
  const note = path.join(path.resolve(/* turbopackIgnore: true */ localDir()), "grant-moderator");
  const email = (await readFile(note, "utf8").catch(() => "")).trim();
  if (!email) return;
  const done = await q("insert into app_private.moderators (user_id) select id from auth.users where id = $1 and lower(email) = lower($2) on conflict (user_id) do update set created_at = excluded.created_at returning user_id", [userId, email]);
  if (done.length) await rm(note, { force: true });
}
async function openSession(q: Q, request: Request, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await grantFromNote(q, userId);
  await q("insert into auth.local_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hashToken(token), userId, DAYS]);
  return cookie(request, token, DAYS * 86400);
}

let decoy: Promise<string> | undefined;
export const localAuth: AuthAdapter = {
  async signUp(request, email, password) {
    const hash = await hashPassword(password);
    return systemTx(async (q) => {
      const [user] = await q<SessionUser>("insert into auth.users (email, encrypted_password) values ($1, $2) on conflict do nothing returning id, email", [email, hash]);
      if (!user) throw new HttpError(409, "email_taken", "There is already an account with this email. Sign in instead.");
      return { user, cookies: [await openSession(q, request, user.id)] };
    });
  },
  async signIn(request, email, password) {
    const [row] = await systemTx((q) => q<SessionUser & { hash: string }>("select id, email, encrypted_password as hash from auth.users where lower(email) = lower($1)", [email]));
    // An unknown address takes as long as a wrong password.
    const ok = await verifyPassword(password, row?.hash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex")))));
    if (!row || !ok) return { user: null, cookies: [] };
    return { user: { id: row.id, email: row.email }, cookies: [await systemTx((q) => openSession(q, request, row.id))] };
  },
  async signOut(request) {
    const token = readToken(request);
    if (token) await systemTx((q) => q("delete from auth.local_sessions where token_hash = $1", [hashToken(token)]));
    return [cookie(request, "", 0)];
  },
  async current(request) {
    const token = readToken(request);
    if (!token) return { user: null, cookies: [] };
    const [user] = await systemTx((q) => q<SessionUser>(
      "select u.id, u.email from auth.local_sessions s join auth.users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()", [hashToken(token)]));
    return { user: user ?? null, cookies: user ? [] : [cookie(request, "", 0)] };
  },
  async checkPassword(user, password) {
    const [row] = await systemTx((q) => q<{ hash: string }>("select encrypted_password as hash from auth.users where id = $1", [user.id]));
    return !!row && verifyPassword(password, row.hash);
  },
  async changePassword(request, user, password) {
    const hash = await hashPassword(password);
    return systemTx(async (q) => {
      await q("update auth.users set encrypted_password = $2 where id = $1", [user.id, hash]);
      await q("delete from auth.local_sessions where user_id = $1", [user.id]);
      return [await openSession(q, request, user.id)];
    });
  },
  async requestReset() { throw unavailable("This local server cannot send mail, so a password cannot be reset here."); },
  async confirm() { throw unavailable("This local server does not send mail links."); },
  async deleteUser(user) { await systemTx((q) => q("delete from auth.users where id = $1", [user.id])); },
};
