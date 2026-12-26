import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { localAuth, verifyPassword } from "@/server/auth/local";
import { readMail } from "@/server/auth/outbox";
import { systemTx } from "@/server/db";
import { ApiError } from "@/lib/sync/api";
import { authMessage } from "@/lib/sync/messages";
import { freshBackend, START_MS } from "./harness";

const OLD = "correct horse battery", NEW = "a brand new password", ORIGIN = "http://forme.test";
let stop: () => Promise<void>, n = 0, who = "";
beforeAll(async () => { stop = await freshBackend(); }, START_MS);
afterAll(() => stop());
beforeEach(async () => { who = `Ana${n++}@example.com`; await systemTx((q) => q("delete from app_private.rate_limits")); });

/** A browser at the routes themselves. */
class Tab {
  cookies = new Map<string, string>();
  async ask(path: string, method = "GET", body?: object) {
    const url = new URL(path, ORIGIN), route = (await import(/* @vite-ignore */ pathToFileURL(join(import.meta.dirname, "..", "..", "src", "app", url.pathname, "route.ts")).href)) as Record<string, (r: Request, c: object) => Promise<Response>>;
    const r = await route[method](new Request(url, { method, headers: { host: "forme.test", origin: ORIGIN, "content-type": "application/json", cookie: [...this.cookies].map((c) => c.join("=")).join("; ") }, body: body && JSON.stringify(body) }), { params: Promise.resolve({}) });
    for (const c of r.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(c)!; if (/Max-Age=0/.test(c)) this.cookies.delete(name); else this.cookies.set(name, value); }
    return { status: r.status, to: r.headers.get("location"), text: r.status === 303 ? "" : await r.text() };
  }
  user = async () => (JSON.parse((await this.ask("/api/auth/session")).text) as { user: { id: string; name: string; recovering?: boolean } | null }).user;
  up = (email = who, password = OLD, name?: string) => this.ask("/api/auth/sign-up", "POST", { email, password, name });
  in = (password = OLD, email = who) => this.ask("/api/auth/sign-in", "POST", { email, password });
  open = async (kind: string) => this.ask((await readMail(who)).find((m) => m.kind === kind)!.link!);
}
const joined = async () => { const t = new Tab(); await t.up(); await t.open("email"); return t; };

describe("signing up", () => {
  it("needs the link from the mail, and signs in where the person signed up", async () => {
    const t = new Tab();
    expect(JSON.parse((await t.up(who, OLD, "Ana")).text)).toEqual({ user: null, needsConfirmation: true });
    expect(await t.user()).toBeNull();
    expect((await t.in()).status).toBe(403);
    expect((await t.in("wrong password")).status).toBe(401);
    expect((await t.open("email")).to).toContain("confirmed");
    expect(await t.user()).toMatchObject({ name: "Ana" });
  });
  it("confirms but does not sign in when the link opens in another browser", async () => {
    await new Tab().up();
    const phone = new Tab();
    expect((await phone.open("email")).to).toContain("confirmed");
    expect(await phone.user()).toBeNull();
    expect((await phone.in()).status).toBe(200);
  });
  it("answers the same for an address that has an account, and tells only its owner", async () => {
    const owner = await joined(), a = await new Tab().up(who, "somebody else 1"), b = await new Tab().up(`new-${who}`, "somebody else 1");
    expect(a).toEqual(b);
    expect((await readMail(who))[0]).toMatchObject({ kind: "exists" });
    expect((await readMail(who))[0].link).toBeUndefined();
    expect((await new Tab().in("somebody else 1")).status).toBe(401);
    expect(await owner.user()).not.toBeNull();
  });
  it("makes one account and sends one mail when the button is pressed twice", async () => {
    const t = new Tab(), both = await Promise.all([t.up(), t.up(), t.up(who.toUpperCase())]);
    expect(both.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await systemTx((q) => q("select count(*)::int as n from auth.users where lower(email) = lower($1)", [who]))).toEqual([{ n: 1 }]);
    expect(await readMail(who)).toHaveLength(1);
  });
  it("sends the mail again, but to nobody unknown or confirmed, with one answer", async () => {
    await new Tab().up();
    await systemTx((q) => q("update auth.local_links set created_at = now() - interval '2 minutes'"));
    const again = (email: string) => new Tab().ask("/api/auth/verify", "POST", { email });
    const answers = [await again(who), await again(`nobody-${who}`)];
    expect(answers[0]).toEqual(answers[1]);
    expect(await readMail(who)).toHaveLength(2);
    expect(await readMail(`nobody-${who}`)).toEqual([]);
    await new Tab().open("email");
    await systemTx((q) => q("update auth.local_links set created_at = now() - interval '2 minutes'"));
    await again(who);
    expect(await readMail(who)).toHaveLength(2);
  });
  it("refuses links that are old or made up", async () => {
    const t = new Tab();
    await t.up();
    await systemTx((q) => q("update auth.local_links set expires_at = now() - interval '1 second'"));
    expect((await t.open("email")).to).toContain("expired");
    expect((await t.ask(`/api/auth/confirm?type=email&token_hash=${"x".repeat(43)}`)).to).toContain("expired");
    expect(await t.user()).toBeNull();
  });
});

describe("a forgotten password", () => {
  it("is replaced through the mail, once, and every other session ends", async () => {
    const old = await joined(), t = new Tab();
    const known = await t.ask("/api/auth/password", "POST", { email: who }), unknown = await t.ask("/api/auth/password", "POST", { email: `nobody-${who}` });
    expect(known).toEqual(unknown);
    expect(await readMail(`nobody-${who}`)).toEqual([]);
    // Signed in alone is not enough to skip the current password.
    expect((await old.ask("/api/auth/password", "PUT", { next: NEW })).status).toBe(403);
    expect((await t.open("recovery")).to).toContain("recovery");
    expect(await t.user()).toMatchObject({ recovering: true });
    expect((await new Tab().open("recovery")).to).toContain("expired");
    expect((await t.ask("/api/auth/password", "PUT", { next: "short" })).status).toBe(400);
    expect((await t.ask("/api/auth/password", "PUT", { next: NEW })).status).toBe(200);
    expect(await t.user()).not.toHaveProperty("recovering");
    expect((await t.ask("/api/auth/password", "PUT", { next: OLD })).status).toBe(403);
    expect(await old.user()).toBeNull();
    expect([(await new Tab().in(OLD)).status, (await new Tab().in(NEW)).status]).toEqual([401, 200]);
  });
  it("limits attempts, for known and unknown addresses alike", async () => {
    await joined();
    await systemTx((q) => q("delete from app_private.rate_limits"));
    for (const email of [who, `nobody-${who}`]) {
      const s: number[] = [];
      for (let i = 0; i < 6; i++) s.push((await new Tab().ask("/api/auth/password", "POST", { email })).status);
      expect(s).toEqual([200, 200, 200, 200, 200, 429]);
    }
    const tries: number[] = [];
    for (let i = 0; i < 9; i++) tries.push((await new Tab().in("wrong password")).status);
    expect(tries).toEqual([...Array<number>(8).fill(401), 429]);
  });
});

describe("sessions", () => {
  it("last, renew themselves in use, and end", async () => {
    const t = await joined(), days = () => systemTx((q) => q<{ d: number }>("select round(extract(epoch from s.expires_at - now()) / 86400)::int as d from auth.local_sessions s join auth.users u on u.id = s.user_id where lower(u.email) = lower($1)", [who]));
    const age = (left: string) => systemTx((q) => q("update auth.local_sessions set expires_at = now() + $1::text::interval", [left]));
    await age("10 days");
    expect(await t.user()).not.toBeNull();
    expect(await days()).toEqual([{ d: 30 }]);
    await age("-1 second");
    expect(await t.user()).toBeNull();
    expect(t.cookies.has("forme_session")).toBe(false);
  });
  it("store neither password nor token, and log nothing private", async () => {
    const logs = (["log", "info", "warn", "error"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
    const t = await joined(), token = t.cookies.get("forme_session")!, link = new URL((await readMail(who))[0].link!).searchParams.get("token_hash")!;
    await t.in("wrong password");
    const [u] = await systemTx((q) => q<{ p: string; all: string }>(`select encrypted_password as p, (select string_agg(token_hash, ',') from auth.local_sessions) || (select string_agg(token_hash, ',') from auth.local_links) as all
      from auth.users where lower(email) = lower($1)`, [who]));
    expect(await verifyPassword(OLD, u.p)).toBe(true);
    for (const secret of [token, link, OLD]) expect(u.p + u.all).not.toContain(secret);
    expect(logs.flatMap((l) => l.mock.calls)).toEqual([]);
    logs.forEach((l) => l.mockRestore());
  });
  it("mark cookies as unreadable for scripts, and secure on https", async () => {
    await joined();
    const { cookies } = await localAuth.signIn(new Request("https://forme.test/"), who, OLD);
    expect(cookies[0]).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  });
});

it("deletes an account only with its password, and the address is free again", async () => {
  const t = await joined();
  for (const body of [{}, { password: "wrong password" }]) expect((await t.ask("/api/account", "DELETE", body)).status).toBe(403);
  expect((await t.ask("/api/account", "DELETE", { password: OLD })).status).toBe(200);
  expect(await t.user()).toBeNull();
  expect((await new Tab().in()).status).toBe(401);
});

describe("the development mailbox", () => {
  it("does not exist in production, on Vercel, or beside Supabase", async () => {
    await new Tab().up();
    const read = async () => (await new Tab().ask(`/api/auth/dev-mail?email=${encodeURIComponent(who)}`)).status;
    expect(await read()).toBe(200);
    const supabase = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k", SUPABASE_SECRET_KEY: "s", DATABASE_URL: "postgres://x", APP_ORIGIN: ORIGIN };
    for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "production", FORME_LOCAL_BACKEND: "1" }, { VERCEL: "1" }, supabase]) {
      const before = { ...process.env };
      Object.assign(process.env, env);
      try { expect(await read(), JSON.stringify(Object.keys(env))).toBe(404); } finally { for (const k of Object.keys(env)) if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; }
    }
  });
  it("keeps no password", async () => {
    await new Tab().up();
    const dir = join(process.env.FORME_DATA_DIR!, "mail");
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f), "utf8")).not.toContain(OLD);
  });
});

it("says plainly what went wrong", () => {
  const say = (status: number, code: string, fields?: string[]) => authMessage(new ApiError(status, code, "server text", 0, fields));
  expect(say(400, "invalid", ["email"])).toBe("Please check your email address.");
  expect(say(401, "wrong_credentials")).toBe("We couldn't sign you in. Check your details and try again.");
  expect([say(0, "offline"), say(502, "failed")]).toEqual(Array(2).fill("Your connection was interrupted. Try again."));
  expect(say(404, "not_found")).toBe("server text");
});
