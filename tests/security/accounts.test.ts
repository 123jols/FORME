import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readMail } from "@/server/auth/outbox";
import { giveTicket, hasTicket } from "@/server/auth/ticket";
import { systemTx } from "@/server/db";
import { redact, sign } from "@/server/security";
import { freshBackend, START_MS } from "../backend/harness";

/** Attacks on accounts, driven through the real routes. Mallory never sees Vera's mail, only what the routes answer her. */
const ORIGIN = "http://forme.test", VERAS = "vera's own password", MALLORYS = "mallory's password";
let stop: () => Promise<void>, n = 0, vera = "";
beforeAll(async () => { stop = await freshBackend(); }, START_MS);
afterAll(() => stop());
const fresh = () => systemTx((q) => q("delete from app_private.rate_limits"));
beforeEach(async () => { vera = `vera${n++}@example.com`; await fresh(); });

class Browser {
  cookies = new Map<string, string>();
  async ask(path: string, method = "GET", body?: object, extra: Record<string, string> = {}) {
    const url = new URL(path, ORIGIN), file = pathToFileURL(join(import.meta.dirname, "..", "..", "src", "app", url.pathname, "route.ts")).href;
    const route = (await import(/* @vite-ignore */ file)) as Record<string, (r: Request, c: object) => Promise<Response>>;
    const headers = { host: "forme.test", origin: ORIGIN, "content-type": "application/json", cookie: [...this.cookies].map((c) => c.join("=")).join("; "), ...extra };
    const r = await route[method](new Request(url, { method, headers, body: body && JSON.stringify(body) }), { params: Promise.resolve({}) });
    for (const c of r.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(c)!; if (/Max-Age=0/.test(c)) this.cookies.delete(name); else this.cookies.set(name, value); }
    return { status: r.status, to: r.headers.get("location") ?? "", text: await r.text() };
  }
  up = (password: string, email = vera) => this.ask("/api/auth/sign-up", "POST", { email, password });
  in = async (password: string, email = vera) => (await this.ask("/api/auth/sign-in", "POST", { email, password })).status;
  forgot = (email = vera) => this.ask("/api/auth/password", "POST", { email });
  who = async () => (JSON.parse((await this.ask("/api/auth/session")).text) as { user: { email: string } | null }).user?.email ?? null;
}
const links = async (kind: string, email = vera) => (await readMail(email)).filter((m) => m.kind === kind).map((m) => m.link!);
/** Lets the pause between two mails pass. */
const later = () => systemTx((q) => q("update auth.local_links set created_at = created_at - interval '2 minutes'"));
async function account(email = vera, password = VERAS) {
  const b = new Browser();
  await b.up(password, email);
  await b.ask((await links("email", email))[0]);
  expect(await b.who()).toBe(email);
  return b;
}

describe("taking over an address that is not confirmed yet", () => {
  // Both mails reach Vera and look alike, so whichever she opens, no password from before counts and she chooses one herself.
  it.each([
    ["after Vera, who opens the link of her own mail", false, 1], ["after Vera, who opens the link Mallory caused", false, 0],
    ["before Vera, who opens the link of her own mail", true, 0], ["before Vera, who opens the link Mallory caused", true, 1],
  ])("Mallory signs up %s", async (_, first, at) => {
    const her = new Browser(), chosen = "chosen by vera herself";
    if (first) await new Browser().up(MALLORYS); else await her.up(VERAS);
    await links("email");
    await later();
    if (first) await her.up(VERAS); else await new Browser().up(MALLORYS);
    const mails = await links("email");
    expect(mails).toHaveLength(2);
    expect((await her.ask(mails[at])).to).toContain("recovery");
    await fresh();
    expect(await new Browser().in(MALLORYS)).toBe(401);
    expect((await her.ask("/api/auth/password", "PUT", { next: chosen })).status).toBe(200);
    // The other mail is worth nothing any more.
    await her.ask(mails[1 - at]);
    expect([await new Browser().in(MALLORYS), await new Browser().in(chosen)]).toEqual([401, 200]);
  });
  it("Mallory's link, opened where nobody signed up, gives her password no account either", async () => {
    await new Browser().up(VERAS);
    await links("email");
    await later();
    await new Browser().up(MALLORYS);
    for (const link of await links("email")) await new Browser().ask(link);
    await fresh();
    expect(await new Browser().in(MALLORYS)).toBe(401);
  });
  it("Vera opens a reset link but has not chosen a password yet", async () => {
    await new Browser().up(MALLORYS);
    const her = new Browser();
    await her.forgot();
    await her.ask((await links("recovery"))[0]);
    expect(await new Browser().in(MALLORYS)).not.toBe(200);
  });
});

describe("links in mails", () => {
  it("a confirmation link that was used signs nobody in again", async () => {
    await account();
    await fresh();
    const [used] = await links("email"), mallory = new Browser();
    // Anyone may ask for the mail again, and gets the cookie that belongs to that.
    await mallory.ask("/api/auth/verify", "POST", { email: vera });
    await mallory.ask(used);
    expect(await mallory.who()).toBeNull();
  });
  it("a second, unused confirmation link does not sign in to a confirmed account", async () => {
    const her = new Browser();
    await her.up(VERAS);
    await later();
    await her.ask("/api/auth/verify", "POST", { email: vera });
    const [newer, older] = await links("email");
    expect(older).toBeTruthy();
    await her.ask(newer);
    const mallory = new Browser();
    await mallory.ask("/api/auth/verify", "POST", { email: vera });
    await mallory.ask(older);
    expect(await mallory.who()).toBeNull();
  });
  it("a reset link opened many times at once works once", async () => {
    await account();
    await new Browser().forgot();
    const [link] = await links("recovery"), all = await Promise.all(Array.from({ length: 5 }, async () => { const b = new Browser(); await b.ask(link); return b.who(); }));
    expect(all.filter(Boolean)).toEqual([vera]);
  });
  it("a reset link runs out within the hour, and a new password ends the ones still open", async () => {
    const her = await account();
    await new Browser().forgot();
    const [link] = await links("recovery");
    const [{ minutes }] = await systemTx((q) => q<{ minutes: number }>("select max(extract(epoch from l.expires_at - l.created_at) / 60)::int as minutes from auth.local_links l join auth.users u on u.id = l.user_id where kind = 'recovery' and lower(email) = lower($1)", [vera]));
    expect(minutes).toBeLessThanOrEqual(60);
    expect((await her.ask("/api/auth/password", "PUT", { current: VERAS, next: "another long password" })).status).toBe(200);
    const mallory = new Browser();
    expect((await mallory.ask(link)).to).toContain("expired");
    expect(await mallory.who()).toBeNull();
  });
  it("the kinds do not pass for each other", async () => {
    await account();
    await new Browser().forgot();
    const b = new Browser(), [link] = await links("recovery");
    expect((await b.ask(link.replace("type=recovery", "type=email"))).to).toContain("expired");
    expect((await b.ask(link.replace("type=recovery", "type=exists"))).status).toBe(400);
    expect(await b.who()).toBeNull();
  });
  it("Mallory's own reset link does not put Vera, who is signed in, into Mallory's account", async () => {
    const her = await account(), mallory = `mallory${n}@example.com`;
    await account(mallory, MALLORYS);
    await new Browser().forgot(mallory);
    await her.ask((await links("recovery", mallory))[0]);
    expect(await her.who()).toBe(vera);
  });
  it("lead to pages of this site only, whatever else the address says", async () => {
    const more = "&next=https://evil.test&redirect_to=//evil.test&code=x";
    for (const path of [`/api/auth/confirm?type=email&token_hash=${"x".repeat(43)}${more}`, `/api/auth/confirm?type=recovery&token_hash=${"x".repeat(43)}${more}`])
      expect((await new Browser().ask(path)).to).toMatch(/^\/(?!\/)[\w?=-]+$/);
    // Without Supabase nobody comes back from Google.
    expect((await new Browser().ask(`/api/auth/callback?next=https://evil.test&code=x`)).status).toBe(404);
  });
  it("name the site's own address, not one the request brought along", async () => {
    vi.stubEnv("APP_ORIGIN", ORIGIN);
    try {
      const file = pathToFileURL(join(import.meta.dirname, "..", "..", "src", "app", "api", "auth", "sign-up", "route.ts")).href;
      const { POST } = (await import(/* @vite-ignore */ file)) as { POST: (r: Request, c: object) => Promise<Response> };
      const headers = { host: "evil.test", origin: ORIGIN, "content-type": "application/json" };
      await POST(new Request("http://evil.test/api/auth/sign-up", { method: "POST", headers, body: JSON.stringify({ email: vera, password: VERAS }) }), { params: Promise.resolve({}) });
      expect(new URL((await links("email"))[0]).origin).toBe(ORIGIN);
    } finally { vi.stubEnv("APP_ORIGIN", undefined); }
  });
});

describe("the short-lived cookies", () => {
  const request = (cookie: string) => new Request(ORIGIN, { headers: { cookie } });
  it("cannot be forged, moved to another person or kind, or kept", () => {
    const own = giveTicket(request(""), "recovery", "me").split(";")[0];
    expect(hasTicket(request(own), "recovery", "me")).toBe(true);
    expect(hasTicket(request(own), "recovery", "vera")).toBe(false);
    expect(hasTicket(request(own.replace("recovery", "signup")), "signup", "me")).toBe(false);
    expect(hasTicket(request(own.replace(/=(\d+)/, (_, t: string) => `=${Number(t) + 9999}`)), "recovery", "me")).toBe(false);
    const until = String(Math.floor(Date.now() / 1000) + 60);
    expect(hasTicket(request(`forme_recovery=${until}.${sign(`ticket\nrecovery\nme\n${until}`, "media")}`), "recovery", "me")).toBe(false);
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
    try { expect(hasTicket(request(own), "recovery", "me")).toBe(false); } finally { vi.useRealTimers(); }
  });
});

describe("finding out who has an account", () => {
  it("signing up and then signing in right after answers the same for a taken and a free address", async () => {
    await account();
    const free = `free-${vera}`, answers: string[] = [];
    for (const email of [vera, free]) {
      const mallory = new Browser();
      await mallory.up(MALLORYS, email);
      const { status, text } = await mallory.ask("/api/auth/sign-in", "POST", { email, password: MALLORYS });
      answers.push(`${status} ${text}`);
    }
    expect(answers[0]).toBe(answers[1]);
  });
  it("the time an answer takes tells nothing", async () => {
    await account();
    const best = new Map([[vera, Infinity], ["nobody@example.com", Infinity]]);
    // In turns, and the fastest of each: what else the machine does only ever adds time.
    for (let i = 0; i < 20; i++) for (const [email, least] of best) {
      await fresh();
      await later();
      const t = performance.now();
      expect((await new Browser().forgot(email)).status).toBe(200);
      best.set(email, Math.min(least, performance.now() - t));
    }
    const [known, unknown] = [...best.values()];
    expect(Math.abs(known - unknown), `known ${known.toFixed(1)} ms, unknown ${unknown.toFixed(1)} ms`).toBeLessThan(2.5);
  }, 60_000);
});

describe("the development mailbox", () => {
  it("answers no other site that points its own name at this computer", async () => {
    const { NextRequest } = await import("next/server"), { proxy } = await import("@/proxy");
    const ask = (host: string) => proxy(new NextRequest(`http://${host}/api/auth/dev-mail?email=${vera}`, { headers: { host } })).status;
    expect(["evil.test", "evil.test:3000", "192.168.1.20:3000", "localhost.evil.test:3000"].map(ask)).toEqual([404, 404, 404, 404]);
    expect(["localhost:3000", "127.0.0.1:3000", "[::1]:3000"].map(ask)).toEqual([200, 200, 200]);
  });
});

describe("limits", () => {
  it("do not start anew with a made-up forwarding header", async () => {
    await account();
    await fresh();
    const seen: number[] = [];
    for (let i = 0; i < 90; i++) {
      const ip = `203.0.113.${i}`;
      seen.push((await new Browser().ask("/api/auth/sign-in", "POST", { email: `guess${i}@example.com`, password: "x" }, { "x-forwarded-for": ip, "x-real-ip": ip, "x-vercel-forwarded-for": ip, forwarded: `for=${ip}` })).status);
    }
    expect(seen.filter((s) => s === 401).length).toBeLessThanOrEqual(80);
    expect(seen.at(-1)).toBe(429);
  }, 60_000);
  it("count one address however it is written", async () => {
    await account();
    await fresh();
    const seen: number[] = [];
    for (let i = 0; i < 9; i++) seen.push(await new Browser().in("wrong", i % 2 ? ` ${vera.toUpperCase()} ` : vera));
    expect(seen.at(-1)).toBe(429);
  });
});

describe("what is kept", () => {
  it("signup progress takes no password, measurement, name or token", async () => {
    const her = await account(), secret = "leaked-into-progress";
    const { settingsOf } = await import("@/lib/sync/diff"), { emptyLibrary } = await import("@/state/schema");
    const settings = settingsOf({ library: emptyLibrary(), versions: [], wardrobe: { favorites: [], recent: [], memory: {} } });
    const onboarding = { step: 4, updatedAt: "2026-12-26T00:00:00.000Z", password: secret, email: secret, name: secret, token: secret, measurements: { weight: 63.5 } };
    const r = await her.ask("/api/sync", "POST", { cursor: 0, records: {}, deleted: {}, restored: [], taste: [], pull: true, settings: { ...settings, onboarding } });
    expect(r.status).toBe(200);
    const rows = await systemTx((q) => q<{ onboarding: object }>("select onboarding from public.user_settings where onboarding is not null"));
    expect(rows).toEqual([{ onboarding: { step: 4, updatedAt: onboarding.updatedAt } }]);
  });
  it("nothing of a deleted account, its mails included", async () => {
    const her = await account();
    expect((await her.ask("/api/account", "DELETE", { password: VERAS })).status).toBe(200);
    const dir = join(process.env.FORME_DATA_DIR!, "mail");
    expect(readdirSync(dir).filter((f) => readFileSync(join(dir, f), "utf8").includes(vera))).toEqual([]);
  });
  it("no link, session or cookie in a log line", () => {
    const token = "Abc-_123".repeat(6).slice(0, 43);
    for (const text of [`GET /api/auth/confirm?type=email&token_hash=${token} failed`, `cookie: forme_session=${token}; x=1`, `forme_recovery=1790000000.${token}`, `/api/auth/callback?code=${token}`])
      expect(redact(text), text.slice(0, 40)).not.toContain(token);
  });
});
