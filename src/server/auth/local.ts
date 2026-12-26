/** Email and password on this computer, for development and private single-machine use. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { localDir } from "../config";
import { systemTx, type Q } from "../db";
import { notFound } from "../security";
import { putMail, type LocalMail } from "./outbox";
import { hasTicket } from "./ticket";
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

const SUBJECT = { email: "Confirm your address", recovery: "Choose a new password", exists: "You already have an account" };
/** A repeated request within a minute sends nothing new, so the link that is already on its way stays the one that counts. */
async function mail(q: Q, request: Request, user: SessionUser, kind: LocalMail["kind"]): Promise<void> {
  const [recent] = await q("select 1 as n from auth.local_links where user_id = $1 and kind = $2 and used_at is null and created_at > now() - interval '1 minute'", [user.id, kind]);
  if (recent) return;
  const token = randomBytes(32).toString("base64url");
  await q("insert into auth.local_links (token_hash, user_id, kind, expires_at) values ($1, $2, $3, now() + make_interval(hours => $4))", [hashToken(token), user.id, kind, kind === "email" ? 24 : 1]);
  const link = `${new URL(request.url).origin}/api/auth/confirm?token_hash=${token}&type=${kind}`;
  await putMail({ to: user.email, kind, subject: SUBJECT[kind], ...(kind === "exists" ? {} : { link }), at: new Date().toISOString() });
}
const byEmail = async (q: Q, email: string) => (await q<SessionUser & { hash: string; confirmed: boolean }>(
  "select id, email, encrypted_password as hash, email_confirmed_at is not null as confirmed from auth.users where lower(email) = lower($1)", [email]))[0];

let decoy: Promise<string> | undefined;
export const localAuth: AuthAdapter = {
  async signUp(request, email, password) {
    const hash = await hashPassword(password);
    return systemTx(async (q) => {
      const [made] = await q<SessionUser>("insert into auth.users (email, encrypted_password) values ($1, $2) on conflict do nothing returning id, email", [email, hash]);
      const user = made ?? (await byEmail(q, email));
      // Whoever has not confirmed the address does not own it yet, so the newest password counts.
      if (!made) await q("update auth.users set encrypted_password = $2 where id = $1 and email_confirmed_at is null", [user.id, hash]);
      await mail(q, request, user, !made && (user as { confirmed?: boolean }).confirmed ? "exists" : "email");
      return { user: null, cookies: [], needsConfirmation: true, ...(made ? { madeId: made.id } : {}) };
    });
  },
  async resend(request, email) {
    await systemTx(async (q) => { const user = await byEmail(q, email); if (user && !user.confirmed) await mail(q, request, user, "email"); });
  },
  async signIn(request, email, password) {
    const row = await systemTx((q) => byEmail(q, email));
    // An unknown address takes as long as a wrong password.
    const ok = await verifyPassword(password, row?.hash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex")))));
    if (!row || !ok) return { user: null, cookies: [] };
    if (!row.confirmed) return { user: null, cookies: [], needsConfirmation: true };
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
    const [row] = await systemTx((q) => q<SessionUser & { old: boolean }>(
      `select u.id, u.email, s.expires_at < now() + make_interval(days => ${DAYS / 2}) as old from auth.local_sessions s join auth.users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]));
    if (!row) return { user: null, cookies: [cookie(request, "", 0)] };
    // Someone who keeps coming back stays signed in.
    if (row.old) await systemTx((q) => q("update auth.local_sessions set expires_at = now() + make_interval(days => $2) where token_hash = $1", [hashToken(token), DAYS]));
    return { user: { id: row.id, email: row.email, ...(hasTicket(request, "recovery", row.id) ? { recovering: true } : {}) }, cookies: row.old ? [cookie(request, token, DAYS * 86400)] : [] };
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
      await q("delete from auth.local_links where user_id = $1", [user.id]);
      return [await openSession(q, request, user.id)];
    });
  },
  async requestReset(request, email) {
    await systemTx(async (q) => { const user = await byEmail(q, email); if (user) await mail(q, request, user, "recovery"); });
    return [];
  },
  async confirm(request, token, type, here) {
    return systemTx(async (q) => {
      const [link] = await q<{ user_id: string; used: boolean }>("select user_id, used_at is not null as used from auth.local_links where token_hash = $1 and kind = $2 and expires_at > now() for update", [hashToken(token), type]);
      if (!link || (link.used && type === "recovery")) return { user: null, cookies: [] };
      await q("update auth.local_links set used_at = now() where user_id = $1 and (token_hash = $2 or kind = 'recovery' and $3 = 'recovery')", [link.user_id, hashToken(token), type]);
      const [user] = await q<SessionUser>("update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1 returning id, email", [link.user_id]);
      return { user, cookies: type === "recovery" || here(user.email) ? [await openSession(q, request, user.id)] : [] };
    });
  },
  services: async () => [],
  async startService() { throw notFound(); },
  async finishService() { throw notFound(); },
  async deleteUser(user) { await systemTx((q) => q("delete from auth.users where id = $1", [user.id])); },
};
