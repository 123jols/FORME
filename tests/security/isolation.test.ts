import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { BodyProfile, ClosetItem, SavedLook } from "@/contracts";
import { closeDb, systemTx } from "@/server/db";
import { enqueue } from "@/server/jobs";

/** Drives every route handler under src/app/api as two people and a visitor. New routes are picked up by themselves. */
const ORIGIN = "http://forme.test", API = join(import.meta.dirname, "..", "..", "src", "app", "api");
/** Routes a visitor may use. Everything else must answer 401 without a session. */
const OPEN = new Set([
  "GET auth/session", "POST auth/sign-in", "POST auth/sign-up", "POST auth/sign-out", "POST auth/password", "GET auth/confirm", "POST auth/verify", "POST auth/service", "GET auth/callback", "GET auth/dev-mail", "GET cron", "GET media/[...path]", "GET shared/[token]",
  "GET posts", "GET posts/[id]", "GET posts/[id]/comments", "GET people/[who]", "GET jobs", "GET jobs/[id]", "POST jobs/[id]", "DELETE jobs/[id]",
  // Shop to Closet works for guests: limited per address, and pictures only through links this server signed.
  "GET shop/image", "POST shop/link",
]);
type Handler = (request: Request, context: { params: Promise<object> }) => Promise<Response>;
interface Route { path: string; method: string; handler: Handler }
interface Call { cookie?: string; params?: Record<string, string | string[]>; body?: unknown; query?: string; origin?: string; raw?: BodyInit; type?: string }

const routes: Route[] = [];
const folder = mkdtempSync(join(tmpdir(), "forme-test-"));
const id = "00000000-0000-4000-8000-000000000000";

async function call(name: string, c: Call = {}): Promise<Response> {
  const route = routes.find((r) => `${r.method} ${r.path}` === name);
  if (!route) throw new Error(`There is no ${name}`);
  const url = `${ORIGIN}/api/${route.path.replace(/\[(?:\.\.\.)?(\w+)\]/g, (_, key: string) => [c.params?.[key] ?? id].flat().join("/"))}${c.query ?? ""}`;
  const headers = new Headers({ host: "forme.test" });
  if (route.method !== "GET") headers.set("origin", c.origin ?? ORIGIN);
  if (c.cookie) headers.set("cookie", c.cookie);
  if (c.body !== undefined) headers.set("content-type", "application/json");
  if (c.type) headers.set("content-type", c.type);
  const body = c.raw ?? (c.body !== undefined ? JSON.stringify(c.body) : undefined);
  return route.handler(new Request(url, { method: route.method, headers, body }), { params: Promise.resolve(c.params ?? {}) });
}
async function person(email: string) {
  const r = await call("POST auth/sign-up", { body: { email, password: "a long password" } });
  expect(r.status).toBe(200);
  const { mails } = (await (await call("GET auth/dev-mail", { query: `?email=${email}` })).json()) as { mails: { link: string }[] };
  const signedUp = r.headers.getSetCookie()[0].split(";")[0], opened = await call("GET auth/confirm", { cookie: signedUp, query: new URL(mails[0].link).search });
  const cookie = opened.headers.getSetCookie().find((c) => c.startsWith("forme_session="))!.split(";")[0];
  return { cookie, id: ((await (await call("GET auth/session", { cookie })).json()) as { user: { id: string } }).user.id };
}

const now = "2026-06-01T00:00:00.000Z", SECRET = "ana-only";
const measurements = { height: 172, weight: 63.5, shoulder: 44, chest: 92, waist: 77, hip: 94, arm: 60, leg: 80, inseam: 78, torso: 50, thigh: 54, calf: 36, neck: 37, shoe: 42, proportion: 0.2 };
const profile: BodyProfile = { id: "ana-body", name: SECRET, silhouette: "regular", measurements, overrides: ["weight"], finish: "porcelain", updatedAt: now };
const look: SavedLook = {
  id: "ana-look", number: 1, name: "Shared name", note: SECRET, pose: "pocket", appearance: "porcelain", tags: [], occasions: [], createdAt: now, updatedAt: now, scene: null,
  items: [{ garmentId: "tee-heavyweight", colorId: "white", fabric: "jersey", fit: "regular", controls: {}, size: SECRET, closetItemId: SECRET }],
  lighting: { azimuth: 0, elevation: 40, intensity: 1, softness: 0.5 }, bodyProfileId: SECRET, favorite: true, source: { kind: "stylist", prompt: SECRET },
};
const closetItem: ClosetItem = { id: "ana-item", name: SECRET, slot: "top", type: "T-shirt", colors: ["#ffffff"], season: [], occasions: [], worn: [], laundry: "clean", favorite: false, notes: SECRET, createdAt: now, updatedAt: now };

let ana: { cookie: string; id: string }, ben: { cookie: string; id: string };
let image: { id: string; path: string; url: string }, share: { id: string; token: string }, job: string, inspiration: string;

beforeAll(async () => {
  vi.stubEnv("FORME_DATA_DIR", folder);
  vi.stubEnv("CRON_SECRET", "");
  const files = readdirSync(API, { recursive: true, withFileTypes: true }).filter((e) => e.name === "route.ts").map((e) => e.parentPath);
  for (const dir of files) {
    const handlers = (await import(/* @vite-ignore */ pathToFileURL(join(dir, "route.ts")).href)) as Record<string, unknown>;
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"])
      if (typeof handlers[method] === "function") routes.push({ path: relative(API, dir).split(sep).join("/"), method, handler: handlers[method] as Handler });
  }
  ana = await person("ana@example.com");
  ben = await person("ben@example.com");
  const as = { cookie: ana.cookie };
  for (const [kind, record] of [["profiles", profile], ["looks", look], ["closet", closetItem]] as const) {
    expect((await call("PUT library/[kind]/[id]", { ...as, params: { kind, id: record.id }, body: record })).status, kind).toBe(200);
  }
  const photo = new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#888" } }).png().toBuffer());
  image = (await (await call("POST uploads", { ...as, raw: photo, type: "image/png", query: "?kind=closet&key=k1" })).json()) as typeof image;
  share = (await (await call("POST share", { ...as, body: { kind: "look", id: look.id } })).json()) as typeof share;
  inspiration = ((await (await call("POST inspirations", { ...as, body: { source: "text", description: SECRET } })).json()) as { id: string }).id;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  job = (await enqueue({ owner: { userId: ana.id }, kind: "none", provider: "test", input: { note: SECRET } })).id;
}, 90_000);
afterAll(async () => { await closeDb(); rmSync(folder, { recursive: true, force: true }); });

describe("every route", () => {
  it("asks visitors to sign in unless it is on the open list", async () => {
    expect(routes.length).toBeGreaterThan(40);
    const wrong: string[] = [];
    for (const { method, path } of routes) {
      const name = `${method} ${path}`;
      if (OPEN.has(name) || /^(ai|import)\b/.test(path)) continue;
      const { status } = await call(name, method === "GET" ? {} : { body: {} });
      if (status !== 401) wrong.push(`${name}: ${status}`);
    }
    expect(wrong).toEqual([]);
  });
  it("refuses changes sent by another site, even with a valid session", async () => {
    const wrong: string[] = [];
    for (const { method, path } of routes.filter((r) => r.method !== "GET")) {
      const { status } = await call(`${method} ${path}`, { cookie: ana.cookie, body: {}, origin: "https://evil.test" });
      if (status !== 403) wrong.push(`${method} ${path}: ${status}`);
    }
    expect(wrong).toEqual([]);
  });
  it("shows Ben nothing of Ana's on any list", async () => {
    for (const { path } of routes.filter((r) => r.method === "GET" && !r.path.includes("[") && r.path !== "account/export")) {
      const text = await (await call(`GET ${path}`, { cookie: ben.cookie })).text();
      expect(text.includes(SECRET) || text.includes(ana.id) || text.includes("63.5"), path).toBe(false);
    }
  });
});

describe("Ben with Ana's ids", () => {
  it.each(["profiles", "looks", "closet"])("cannot open or delete her %s", async (kind) => {
    const target = { profiles: profile.id, looks: look.id, closet: closetItem.id }[kind]!, c = { cookie: ben.cookie, params: { kind, id: target } };
    expect((await call("GET library/[kind]/[id]", c)).status).toBe(404);
    expect((await call("DELETE library/[kind]/[id]", c)).status).toBe(404);
    expect((await call("GET library/[kind]/[id]", { ...c, cookie: ana.cookie })).status).toBe(200);
  });
  it("cannot overwrite her record by using its id", async () => {
    const params = { kind: "closet", id: closetItem.id };
    await call("PUT library/[kind]/[id]", { cookie: ben.cookie, params, body: { ...closetItem, name: "taken over", updatedAt: "2027-01-01T00:00:00.000Z" } });
    const hers = (await (await call("GET library/[kind]/[id]", { cookie: ana.cookie, params })).json()) as { record: ClosetItem };
    expect(hers.record.name).toBe(SECRET);
  });
  it("cannot sign, use or delete her images", async () => {
    const signed = (await (await call("POST uploads/urls", { cookie: ben.cookie, body: { paths: [image.path] } })).json()) as { urls: object };
    expect(signed.urls).toEqual({});
    expect((await call("DELETE uploads/[id]", { cookie: ben.cookie, params: { id: image.id } })).status).toBe(404);
    const stolen = { ...closetItem, id: "ben-item", name: "x", notes: "", image: { kind: "remote", path: image.path } };
    const saved = await call("PUT library/[kind]/[id]", { cookie: ben.cookie, params: { kind: "closet", id: "ben-item" }, body: stolen });
    expect(await saved.text()).not.toContain(image.path);
  });
  it("cannot touch her jobs, links or imports", async () => {
    const cookie = ben.cookie;
    for (const [name, target] of [
      ["GET jobs/[id]", job], ["DELETE jobs/[id]", job], ["POST jobs/[id]", job], ["DELETE share/[id]", share.id], ["DELETE inspirations/[id]", inspiration],
    ]) expect((await call(name, { cookie, params: { id: target } })).status, name).toBe(404);
    expect((await call("GET jobs/[id]", { params: { id: job } })).status).toBe(404);
  });
  it("cannot see her profile while it is private, or moderate", async () => {
    expect((await call("GET people/[who]", { cookie: ben.cookie, params: { who: ana.id } })).status).toBe(404);
    expect((await call("GET moderation", { cookie: ben.cookie })).status).toBe(404);
    expect((await call("POST moderation", { cookie: ben.cookie, body: { target: "profile", id: ana.id, action: "approve" } })).status).toBe(404);
  });
});

describe("links", () => {
  const open = (url: string) => { const u = new URL(url, ORIGIN); return call("GET media/[...path]", { params: { path: u.pathname.replace("/api/media/", "").split("/") }, query: u.search }); };
  it("serves an image only with a valid signature", async () => {
    const good = await open(image.url);
    expect([good.status, good.headers.get("content-type")]).toEqual([200, "image/webp"]);
    expect((await open(image.url.split("?")[0])).status).toBe(404);
    expect((await open(image.url.replace(/sig=.{4}/, "sig=AAAA"))).status).toBe(404);
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ["Date"] });
    try { expect((await open(image.url)).status).toBe(404); } finally { vi.useRealTimers(); }
  });
  it("shares a look without anything private, and closes when revoked", async () => {
    const shown = await call("GET shared/[token]", { params: { token: share.token } }), text = await shown.text();
    expect(shown.status).toBe(200);
    expect(text).toContain("Shared name");
    for (const hidden of [SECRET, ana.id, "63.5", "measurements", "bodyProfileId", "prompt"]) expect(text, hidden).not.toContain(hidden);
    expect((await call("GET shared/[token]", { params: { token: "x".repeat(32) } })).status).toBe(404);
    expect((await call("DELETE share/[id]", { cookie: ana.cookie, params: { id: share.id } })).status).toBe(200);
    expect((await call("GET shared/[token]", { params: { token: share.token } })).status).toBe(404);
  });
  it("posts a look without anything private and holds it until it is approved", async () => {
    await call("PATCH profile", { cookie: ana.cookie, body: { handle: "ana_test", isPublic: true } });
    const made = await call("POST posts", { cookie: ana.cookie, body: { title: "Hello", outfit: look } }), text = await made.text();
    expect(made.status).toBe(200);
    for (const hidden of [SECRET, "63.5", "bodyProfileId", "prompt"]) expect(text, hidden).not.toContain(hidden);
    const { id: post } = JSON.parse(text) as { id: string };
    for (const cookie of [ben.cookie, undefined]) expect((await call("GET posts/[id]", { cookie, params: { id: post } })).status).toBe(404);
    for (const name of ["PATCH posts/[id]", "DELETE posts/[id]"]) expect((await call(name, { cookie: ben.cookie, params: { id: post }, body: { title: "x", caption: "" } })).status, name).toBe(404);
  });
});

describe("leaving", () => {
  it("exports a person's own data and no secrets", async () => {
    const zip = Buffer.from(await (await call("GET account/export", { cookie: ana.cookie })).arrayBuffer()).toString("latin1");
    expect(zip).toContain("images/closet/");
    expect(zip).not.toMatch(/token_hash|encrypted_password|scrypt\$/);
    expect(zip).not.toContain(ben.id);
  });
  it("deletes the account, its rows and its files, and ends the session", async () => {
    expect((await call("DELETE account", { cookie: ana.cookie, body: { password: "wrong password" } })).status).toBe(403);
    expect((await call("DELETE account", { cookie: ana.cookie, body: { password: "a long password" } })).status).toBe(200);
    expect((await call("GET library/[kind]", { cookie: ana.cookie, params: { kind: "looks" } })).status).toBe(401);
    const left = await systemTx((q) => q<{ n: number }>("select (select count(*) from public.body_measurements)::int + (select count(*) from public.media)::int + (select count(*) from public.posts)::int as n"));
    expect(left[0].n).toBe(0);
    expect(readdirSync(join(folder, "media"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile())).toEqual([]);
  });
});
