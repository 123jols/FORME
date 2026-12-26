import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BlobRef, ClosetItem, ProductInfo } from "@/contracts";
import { DEFAULT_LOOK } from "@/data/looks";
import { photoGarmentId } from "@/lib/photo-garment";
import { collect, combine, joinSamples, newShadow, refill, settingsOf, type Snapshot } from "@/lib/sync/diff";
import { systemTx } from "@/server/db";
import { emptyLibrary } from "@/state/schema";
import { freshBackend, look, owned, START_MS, T } from "./harness";

/** The app's own stores and sync code, its own route handlers and a real database. Only the network and the page itself are stood in for. */
const ORIGIN = "http://forme.test", API = join(import.meta.dirname, "..", "..", "src", "app", "api"), PASSWORD = "a long password";
type Handler = (r: Request, c: { params: Promise<object> }) => Promise<Response>;
const routes: { parts: string[]; handlers: Record<string, unknown> }[] = [];
let stop: () => Promise<void>, n = 0, mail = "";

beforeAll(async () => {
  stop = await freshBackend();
  for (const f of readdirSync(API, { recursive: true, withFileTypes: true }).filter((e) => e.name === "route.ts" && !/[\\/](ai|import|shop)([\\/]|$)/.test(relative(API, e.parentPath) + sep)))
    routes.push({ parts: relative(API, f.parentPath).split(sep), handlers: (await import(/* @vite-ignore */ pathToFileURL(join(f.parentPath, "route.ts")).href)) as Record<string, unknown> });
  // Names before parameters, as Next does it.
  routes.sort((a, b) => a.parts.filter((p) => p[0] === "[").length - b.parts.filter((p) => p[0] === "[").length);
}, START_MS);
afterAll(() => stop());
beforeEach(() => { mail = `person${n++}@example.com`; });

async function send(jar: { cookie: string }, address: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(address, ORIGIN), path = url.pathname.replace("/api/", "").split("/"), params: Record<string, string | string[]> = {};
  const route = routes.find(({ parts }) => {
    const rest = parts.at(-1)!.startsWith("[...");
    return (rest ? path.length >= parts.length : path.length === parts.length) && parts.every((p, i) => p[0] === "[" || p === path[i]);
  });
  if (!route) throw new Error(`There is no ${address}`);
  route.parts.forEach((p, i) => { if (p.startsWith("[...")) params[p.slice(4, -1)] = path.slice(i); else if (p[0] === "[") params[p.slice(1, -1)] = path[i]; });
  const headers = new Headers(init.headers), method = init.method ?? "GET";
  headers.set("host", "forme.test");
  if (method !== "GET") headers.set("origin", ORIGIN);
  if (jar.cookie) headers.set("cookie", jar.cookie);
  const r = await (route.handlers[method] as Handler)(new Request(url, { ...init, method, headers }), { params: Promise.resolve(params) });
  const all = new Map(jar.cookie.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
  for (const c of r.headers.getSetCookie()) { const [pair] = c.split(";"), name = pair.split("=")[0]; if (/max-age=0/i.test(c)) all.delete(name); else all.set(name, pair); }
  jar.cookie = [...all.values()].join("; ");
  return r;
}
type Jar = { cookie: string };
/** Opens the newest link sent to this address, in the browser with these cookies. */
async function openMail(jar: Jar, to: string, kind = "email"): Promise<string> {
  const { mails } = (await (await send({ cookie: "" }, `/api/auth/dev-mail?email=${encodeURIComponent(to)}`)).json()) as { mails: { kind: string; link?: string }[] };
  return (await send(jar, mails.find((m) => m.kind === kind)!.link!)).headers.get("location")!;
}
/** One browser with its own storage and cookies. */
class Browser {
  jar = { cookie: "" }; storage = new IDBFactory(); reloads = 0;
  state!: typeof import("@/state"); sync!: typeof import("@/lib/sync");
  /** Loads the page. Only one browser is in front at a time. */
  async open(): Promise<this> {
    vi.resetModules();
    vi.stubGlobal("indexedDB", this.storage);
    const { cookie } = this.jar;
    vi.stubGlobal("fetch", async (u: string, i?: RequestInit) => (u.startsWith("/api/") ? send(this.jar, u, i) : Response.json({ version: 1, garments: [] })));
    vi.stubGlobal("window", { addEventListener() {}, location: { reload: () => { this.reloads++; } } });
    vi.stubGlobal("document", { addEventListener() {}, visibilityState: "visible" });
    vi.stubGlobal("BroadcastChannel", undefined);
    this.state = await import("@/state");
    this.sync = await import("@/lib/sync");
    await this.state.hydrateAll();
    this.sync.startAccount();
    await vi.waitFor(() => { const { status, sync } = this.sync.useAccount.getState(); if (status === "unknown" || sync === "syncing") throw new Error("busy"); }, 5000);
    if (cookie) await this.sync.syncNow();
    return this;
  }
  /** Creates an account the way a person does: form, mail, link, and the page loads again. */
  async join(to: string, name?: string): Promise<this> {
    expect(await this.sync.signUp(to, PASSWORD, name)).toEqual({ user: null, needsConfirmation: true });
    expect(await openMail(this.jar, to)).toContain("confirmed");
    await this.state.flushAll();
    return this.open();
  }
  get lib() { return this.state.useLibrary.getState(); }
  get outfit() { return this.state.useStudio.getState().outfit; }
  add(...closet: ClosetItem[]) { this.state.useLibrary.setState((s) => ({ closet: [...closet, ...s.closet] })); }
  async picture(color: string): Promise<BlobRef> {
    const png = await sharp({ create: { width: 48, height: 64, channels: 3, background: color } }).png().toBuffer();
    return this.state.putBlob(new Blob([new Uint8Array(png)], { type: "image/png" }));
  }
  async color(ref: BlobRef | undefined): Promise<number[]> {
    const { dominant: d } = await sharp(Buffer.from(await (await this.state.loadBlob(ref!))!.arrayBuffer())).stats();
    return [d.r, d.g, d.b];
  }
  /** Names of everything kept in this browser's own storage. */
  async kept(): Promise<unknown[]> {
    const { createStore, entries } = await import("idb-keyval");
    return [...(await entries(createStore("forme", "state"))), ...(await entries(createStore("forme-blobs", "blobs")))];
  }
}

const marks = { front: { collarLeft: [0.4, 0.1] as [number, number], hemLeft: [0.2, 0.9] as [number, number] }, back: { hemRight: [0.8, 0.9] as [number, number] } };
const wearPhoto = (id: string) => ({ garmentId: photoGarmentId(id), colorId: "own", fabric: "cotton" as const, fit: "regular" as const, controls: {}, closetItemId: id });
async function photoShirt(b: Browser, id = "own-shirt"): Promise<ClosetItem> {
  const print = { image: await b.picture("#00ff00"), side: "front" as const, x: 0.5, y: 0.3, scale: 0.2, rotate: 0, repeat: false };
  const product: ProductInfo = {
    url: "https://shopee.ph/x", currency: "PHP", prices: [{ amount: 499, at: T(1), source: "you" }], sizes: ["M", "L"], sources: { price: "you" }, importedAt: T(1), history: [{ status: "ordered", at: T(1) }], shipping: undefined,
    sizeChart: { unit: "cm", measure: null, rows: [{ size: "M", values: { chest: 50 } }], source: "you" },
    images: [await b.picture("#aa0000"), await b.picture("#00aa00")], variants: [{ id: "red", name: "Red", image: await b.picture("#ff0000"), print, available: true }, { id: "blue", name: "Blue" }],
  };
  return owned(id, {
    name: "Pinstripe shirt", image: await b.picture("#102040"), photos: { back: await b.picture("#405060") }, photoMarks: marks, rackCategory: "jackets", favorite: true, status: "considering", product, inBag: true,
    print, photoCloth: { garmentId: "tee-heavyweight", atlas: await b.picture("#0000ff"), base: "#102040", seen: { front: true, back: false, sleeves: true }, marks },
    measures: { unit: "cm", measure: null, values: { chest: 52 }, sources: { chest: "you" } }, updatedAt: T(5),
  });
}

describe("a person with two devices", () => {
  it("finds the same rack, saved look and worn outfit on the second one, and nobody else can open the pictures", async () => {
    const a = await new Browser().open(), shirt = await photoShirt(a);
    a.add(shirt, owned("sock", { sample: "white-tee", garmentId: "tee-heavyweight" }));
    a.state.useLibrary.setState({ looks: [look("l1", T(6), { items: [wearPhoto(shirt.id), look("x").items[1]], view: "back" })] });
    a.state.useStudio.getState().applyItems([wearPhoto(shirt.id)], { ignoreLocks: true });
    const outfit = a.outfit;
    await a.join(mail);
    expect(a.sync.useAccount.getState()).toMatchObject({ sync: "idle", question: null, report: { waiting: 0, refused: 0, rejected: [] } });
    // The first device keeps its own copies.
    expect(a.lib.closet.find((c) => c.id === shirt.id)).toEqual(shirt);

    const b = await new Browser().open();
    await b.sync.signIn(mail, PASSWORD);
    const got = b.lib.closet.find((c) => c.id === shirt.id)!, remote = { kind: "remote", path: expect.any(String) };
    expect(got).toEqual({
      ...shirt, image: remote, photos: { back: remote }, print: { ...shirt.print, image: remote }, photoCloth: { ...shirt.photoCloth, atlas: remote },
      product: { ...shirt.product, images: [remote, remote], variants: [{ ...shirt.product!.variants[0], image: remote, print: { ...shirt.print, image: remote } }, shirt.product!.variants[1]] },
    });
    expect(b.lib.closet.find((c) => c.id === "sock")?.sample).toBe("white-tee");
    // The pictures themselves, each in its own place.
    const near = async (ref: BlobRef | undefined, want: number[]) => (await b.color(ref)).forEach((v, i) => expect(Math.abs(v - want[i]), `${want}`).toBeLessThan(20));
    await near(got.image, [16, 32, 64]); await near(got.photos!.back, [64, 80, 96]); await near(got.photoCloth!.atlas, [0, 0, 255]);
    await near(got.product!.images[0], [170, 0, 0]); await near(got.product!.images[1], [0, 170, 0]); await near(got.product!.variants[0].image, [255, 0, 0]);
    // It has its 3D shape again, with its points, and both the look and the mannequin wear it.
    const { useGarmentStore } = await import("@/state/garments");
    expect(useGarmentStore.getState().byId[photoGarmentId(shirt.id)]?.photo).toMatchObject({ itemId: shirt.id, marks });
    expect(b.lib.looks).toEqual(a.lib.looks);
    expect(b.outfit).toEqual(outfit);

    // Changing clothes there reaches the first device, and what was on before is one undo away.
    b.state.useStudio.getState().applyItems([look("x").items[1]], { ignoreLocks: true });
    const changed = b.outfit;
    await b.sync.syncNow();
    await a.open();
    expect(a.outfit).toEqual(changed);
    a.state.useStudio.getState().undo();
    expect(a.outfit).toEqual(outfit);

    const ben = { cookie: "" }, visitor = { cookie: "" }, path = (got.image as { path: string }).path, json = { "content-type": "application/json" };
    expect((await send(ben, "/api/auth/sign-up", { method: "POST", headers: json, body: JSON.stringify({ email: `ben-${mail}`, password: PASSWORD }) })).status).toBe(200);
    await openMail(ben, `ben-${mail}`);
    for (const who of [ben, visitor]) {
      expect((await send(who, `/api/media/${path}`)).status).toBe(404);
      expect((await send(who, `/api/media/${path}?exp=9999999999&sig=AAAA`)).status).toBe(404);
    }
    const ask = (jar: { cookie: string }) => send(jar, "/api/uploads/urls", { method: "POST", headers: json, body: JSON.stringify({ paths: [path] }) });
    expect(((await (await ask(ben)).json()) as { urls: object }).urls).toEqual({});
    expect((await ask(visitor)).status).toBe(401);
    expect((await send(ben, `/api/library/closet/${shirt.id}`)).status).toBe(404);
    expect(await (await send(ben, "/api/sync", { method: "POST", headers: json, body: JSON.stringify({ cursor: 0, records: {}, deleted: {}, restored: [], taste: [], pull: true }) })).text()).not.toContain("Pinstripe");
  }, 60_000);

  it("shows a private piece to nobody in links and posts", async () => {
    const a = await new Browser().open(), shirt = await photoShirt(a), json = { "content-type": "application/json" };
    a.add(shirt);
    a.state.useLibrary.setState({ looks: [look("mixed", T(6), { items: [wearPhoto(shirt.id), look("x").items[1]] }), look("own", T(6), { items: [wearPhoto(shirt.id)] })] });
    await a.join(mail);
    const post = (to: string, body: object, method = "POST") => send(a.jar, to, { method, headers: json, body: JSON.stringify(body) });
    const { token } = (await (await post("/api/share", { kind: "look", id: "mixed" })).json()) as { token: string };
    const seen = await (await send({ cookie: "" }, `/api/shared/${token}`)).text();
    expect(JSON.parse(seen)).toMatchObject({ look: { privatePieces: 1, items: [{ garmentId: "wide-denim" }] } });
    expect(seen).not.toContain(shirt.id);
    expect((await post("/api/share", { kind: "look", id: "own" })).status).toBe(422);
    await post("/api/profile", { handle: `p${n}_test`, isPublic: true }, "PATCH");
    const made = await post("/api/posts", { title: "Hello", outfit: a.lib.looks[0] });
    expect(made.status).toBe(200);
    expect(await made.text()).not.toContain(shirt.id);
    expect((await post("/api/posts", { title: "Hello", outfit: a.lib.looks[1] })).status).toBe(422);
    // The database refuses it as well, whoever asks.
    const bare = JSON.stringify({ id: "x", items: [{ garmentId: photoGarmentId(shirt.id) }] });
    expect(await systemTx((q) => q("select app_private.is_public_outfit($1::text::jsonb) as ok", [bare]))).toEqual([{ ok: false }]);
  }, 60_000);
});

describe("a guest and an account", () => {
  it("joins an account once, however often it is sent, and test pieces are not doubled", async () => {
    const a = await new Browser().open();
    a.add(owned("a-tee", { sample: "white-tee", createdAt: T(1) }), await photoShirt(a));
    await a.join(mail);
    await a.sync.syncNow(); await a.open();

    const g = await new Browser().open();
    g.add(owned("g-tee", { sample: "white-tee", createdAt: T(2), favorite: true }), owned("g-sock"));
    g.state.useLibrary.setState({ looks: [look("gl", T(3), { items: [{ ...look("x").items[0], closetItemId: "g-tee" }] })] });
    await g.sync.signIn(mail, PASSWORD);
    expect(g.sync.useAccount.getState().question).toBe("guest-data");
    // Nothing moved before the answer.
    expect(await systemTx((q) => q("select i.id from public.closet_items i join auth.users u on u.id = i.user_id where u.email = $1 and i.id like 'g-%'", [mail]))).toEqual([]);
    await g.sync.bringGuestData(); await g.sync.syncNow(); await a.open();
    for (const d of [a, g]) {
      expect(d.lib.closet.map((c) => c.id).sort()).toEqual(["a-tee", "g-sock", "own-shirt"]);
      expect(d.lib.closet.find((c) => c.id === "a-tee")?.favorite).toBe(true);
      expect(d.lib.looks.map((l) => [l.id, l.items[0].closetItemId])).toEqual([["gl", "a-tee"]]);
    }
  }, 60_000);

  it("leaves nothing in the browser after signing out, and the next account starts empty", async () => {
    const a = await new Browser().open(), shirt = await photoShirt(a);
    a.add(shirt);
    a.state.useStudio.getState().applyItems([wearPhoto(shirt.id)], { ignoreLocks: true });
    await a.join(mail);
    // A change made just before leaving still goes to the account.
    a.add(owned("last-minute"));
    await a.sync.signOut();
    expect(a.reloads).toBe(1);
    // Only the random mark that tells other open windows that this browser was erased.
    expect(await a.kept()).toEqual([["owner", expect.stringMatching(/^[0-9a-f-]{36}$/)]]);
    await a.open();
    expect(a.lib.closet).toEqual([]);
    expect(a.outfit).toEqual(DEFAULT_LOOK);
    await a.join(`next-${mail}`);
    expect(a.sync.useAccount.getState().question).toBeNull();
    expect([a.lib.closet, a.outfit]).toEqual([[], DEFAULT_LOOK]);

    const back = await new Browser().open();
    await back.sync.signIn(mail, PASSWORD);
    expect(back.lib.closet.map((c) => c.id).sort()).toEqual(["last-minute", shirt.id]);
  }, 60_000);

  it("keeps what the account could not store, and never gives it to the next account", async () => {
    const a = await new Browser().open();
    a.add(owned("broken", { createdAt: "not a date" }));
    await a.join(mail);
    await a.sync.signOut();
    expect(a.reloads).toBe(0);
    expect(a.sync.useAccount.getState().message).toContain("stay in this browser");
    await a.open();
    expect(a.lib.closet.map((c) => c.id)).toEqual(["broken"]);
    await a.join(`next-${mail}`);
    expect(a.sync.useAccount.getState().question).toBe("other-account");
    await a.sync.adoptAccountData();
    expect(a.reloads).toBe(1);
    await a.open();
    expect([a.lib.closet, a.outfit]).toEqual([[], DEFAULT_LOOK]);
  }, 60_000);
});

describe("signup", () => {
  it("carries a guest's body, styles, step, rack and look into the account, and to the next device", async () => {
    const a = await new Browser().open(), shirt = await photoShirt(a);
    a.add(shirt);
    a.state.useLibrary.setState((s) => ({
      looks: [look("l1", T(6), { items: [wearPhoto(shirt.id)] })], activeProfileId: "body",
      profiles: [{ ...s.profiles[0], id: "body", name: "Me", model: "female", silhouette: "hourglass", preferredFit: "relaxed", pose: "relaxed", view: "side", lookIds: ["l1"], overrides: ["height", "wrist"], updatedAt: T(7),
        measurements: { ...s.profiles[0].measurements, height: 160, wrist: 15, posture: 0.6 } }],
      preferences: { ...s.preferences, fits: ["oversized"], styles: ["y2k", "sporty"], customStyles: ["harbour"] }, onboarding: { step: 4, lookId: "starter-002", updatedAt: T(8) },
    }));
    const { profiles, preferences, onboarding } = a.lib;
    await a.join(mail, "Ana");
    expect(a.sync.useAccount.getState()).toMatchObject({ question: null, user: { name: "Ana" } });
    const b = await new Browser().open();
    await b.sync.signIn(mail, PASSWORD);
    for (const d of [a, b]) {
      expect(d.lib.profiles.find((p) => p.id === "body")).toEqual(profiles[0]);
      expect(d.lib).toMatchObject({ activeProfileId: "body", preferences, onboarding });
      expect(d.lib.closet.map((c) => c.id)).toEqual([shirt.id]);
      expect(d.lib.looks.map((l) => l.id)).toEqual(["l1"]);
    }
    // Finished there is finished here, even when this device writes an older step later.
    b.state.useLibrary.setState({ onboarding: { step: 6, doneAt: T(20), updatedAt: T(20) } });
    a.state.useLibrary.setState({ onboarding: { step: 5, updatedAt: T(30) } });
    await b.sync.syncNow(); await a.open();
    expect(a.lib.onboarding?.doneAt).toBe(T(20));
    const kept = JSON.stringify([...(await systemTx((q) => q("select onboarding from public.user_settings where onboarding is not null"))), ...(await a.kept())]);
    expect(kept).not.toContain(PASSWORD);
  }, 60_000);

  it("keeps only the fields of the step, whatever a client sends along", async () => {
    const a = await new Browser().open();
    await a.join(mail);
    a.state.useLibrary.setState({ onboarding: { step: 2, updatedAt: T(1), password: "secret-thing", weight: 63 } as never });
    await a.sync.syncNow();
    expect(await systemTx((q) => q("select s.onboarding from public.user_settings s join auth.users u on u.id = s.user_id where u.email = $1", [mail]))).toEqual([{ onboarding: { step: 2, updatedAt: T(1) } }]);
  }, 60_000);

  it("does not ask twice, and leaves another account's data alone", async () => {
    const a = await new Browser().open();
    a.add(owned("mine"));
    const [x, y] = [a.sync.signUp(mail, PASSWORD), a.sync.signUp(mail, PASSWORD)];
    expect(x).toBe(y);
    await x;
    const { mails } = (await (await send({ cookie: "" }, `/api/auth/dev-mail?email=${mail}`)).json()) as { mails: unknown[] };
    expect(mails).toHaveLength(1);
    // Somebody else signs in first, in the same browser.
    const other = await new Browser().open();
    await other.join(`other-${mail}`);
    await a.sync.signIn(`other-${mail}`, PASSWORD);
    expect(a.sync.useAccount.getState().question).toBe("guest-data");
  }, 60_000);

  it("never writes one person's things into another's account from a tab that was left open", async () => {
    const a = await new Browser().open();
    await a.join(mail);
    const b = await new Browser().open();
    await b.join(`other-${mail}`);
    // Somebody else signed in in another tab: the cookie changed, this page did not notice yet.
    await a.open();
    a.add({ ...(await photoShirt(a)), name: "Hers alone" });
    a.jar.cookie = b.jar.cookie;
    await a.sync.syncNow();
    await vi.waitFor(() => expect(a.sync.useAccount.getState().question).toBe("other-account"));
    expect(await systemTx((q) => q("select 1 as n from public.closet_items i join auth.users u on u.id = i.user_id where u.email = $1", [`other-${mail}`]))).toEqual([]);
    expect(await systemTx((q) => q("select 1 as n from public.media m join auth.users u on u.id = m.user_id where u.email = $1", [`other-${mail}`]))).toEqual([]);
  }, 60_000);

  it("keeps pictures of a deleted account in the browser that deleted it", async () => {
    const a = await new Browser().open();
    a.add(await photoShirt(a));
    await a.join(mail);
    const b = await new Browser().open();
    await b.sync.signIn(mail, PASSWORD);
    await expect(b.sync.deleteAccount("wrong password")).rejects.toMatchObject({ status: 403 });
    await b.sync.deleteAccount(PASSWORD);
    await b.open();
    const [c] = b.lib.closet;
    expect([c.image?.kind, c.photos?.back?.kind, c.photoCloth?.atlas.kind, c.product?.images[1].kind]).toEqual(Array(4).fill("idb"));
    expect((await b.color(c.image))[2]).toBeGreaterThan(45);
    expect(b.sync.useAccount.getState()).toMatchObject({ status: "guest", user: null });
  }, 60_000);

  it("says so when the session has ended, and where there is no server", async () => {
    const a = await new Browser().open();
    a.add(owned("mine"));
    await a.join(mail);
    a.jar.cookie = "";
    await a.open();
    expect(a.sync.useAccount.getState()).toMatchObject({ status: "guest", message: expect.stringContaining("session has ended") });
    expect(a.lib.closet).toHaveLength(1);
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 404 }));
    await a.sync.refreshAccount();
    expect(a.sync.useAccount.getState()).toMatchObject({ status: "unavailable", message: expect.stringContaining("no accounts") });
  }, 60_000);
});

describe("the rules", () => {
  const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ library: emptyLibrary(), versions: [], wardrobe: { favorites: [], recent: [], memory: {} }, ...p });
  it("decides which clothes stay on the mannequin", () => {
    const set = (id: string, at = T(1)) => settingsOf(snap({ wearing: look(id, at) })), pick = (...a: [string, string, string | null]) => {
      const [mine, theirs, known] = a;
      return combine(set(mine, T(1)), set(theirs, T(2)), [], known ? set(known, known === mine ? T(1) : T(2)) : null).wearing?.id;
    };
    expect(pick("mine", "theirs", null)).toBe("theirs");
    expect(pick("mine", "theirs", "mine")).toBe("theirs");
    expect(pick("mine", "theirs", "theirs")).toBe("mine");
    expect(pick("mine", "theirs", "older")).toBe("theirs");
    expect(combine(set("mine"), settingsOf(snap({ wearing: DEFAULT_LOOK })), []).wearing?.id).toBe("mine");
  });
  it("sends things again that an earlier version stored without their new fields", () => {
    const shadow = { ...newShadow("u"), fields: undefined, stamps: { "closet/a": T(0), "closet/b": T(0) } };
    const r = refill(snap({ library: { ...emptyLibrary(), closet: [owned("a", { rackCategory: "shirts" }), owned("b")] } }), shadow, T(9));
    expect(collect(r.snapshot, r.shadow).records.map((x) => x.record.id)).toEqual(["a"]);
    expect(refill(r.snapshot, r.shadow).snapshot).toBe(r.snapshot);
  });
  it("leaves things alone that are not test pieces", () => {
    const s = snap({ library: { ...emptyLibrary(), closet: [owned("a"), owned("b")] } });
    expect(joinSamples(s)).toBe(s);
  });
});
