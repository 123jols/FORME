import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BodyProfile, ClosetItem, LibraryData, WardrobeLayout } from "@/contracts";
import { DEFAULT_PROFILE } from "@/data/body";
import { stable, type Shadow, type Snapshot } from "@/lib/sync/diff";
import { runSync, type Local, type Remote } from "@/lib/sync/engine";
import { syncRequestSchema } from "@/lib/sync/protocol";
import { withUser, systemTx } from "@/server/db";
import { sync } from "@/server/library/sync";
import { storeImage } from "@/server/media";
import { sanitizeImage } from "@/server/security";
import { emptyLibrary } from "@/state/schema";
import { freshBackend, START_MS, look, newUser, owned, T } from "./harness";

let stop: () => Promise<void>, user: string, n = 0;
beforeAll(async () => { stop = await freshBackend(); }, START_MS);
afterAll(() => stop());
beforeEach(async () => { user = await newUser(`sync${n++}`); });

/** A browser: the real engine talking to the real server code, with JSON in between. */
class Device {
  data: Snapshot = { library: emptyLibrary(), versions: [], wardrobe: { favorites: [], recent: [], memory: {} } };
  shadow: Shadow | null = null;
  images = new Map<string, Blob>();
  requests = 0; uploads = 0; fail: null | "before" | "after" = null; pauseUploads = false;
  constructor(library: Partial<LibraryData> = {}) { this.data = { ...this.data, library: { ...this.data.library, ...library } }; }
  get lib() { return this.data.library; }
  set(p: Partial<LibraryData>) { this.data = { ...this.data, library: { ...this.data.library, ...p } }; }
  local: Local = {
    read: () => this.data, write: async (s) => { this.data = s; },
    readShadow: async () => this.shadow && structuredClone(this.shadow), writeShadow: async (s) => { this.shadow = structuredClone(s); }, readImage: async (k) => this.images.get(k),
  };
  remote: Remote = {
    sync: async (r) => {
      this.requests++;
      if (this.fail === "before") throw new Error("offline");
      const answer = await withUser(user, (q) => sync(q, user, syncRequestSchema.parse(JSON.parse(JSON.stringify(r)))));
      if (this.fail === "after") throw new Error("connection lost");
      return JSON.parse(JSON.stringify(answer));
    },
    upload: async (key, kind, image) => {
      if (this.pauseUploads) return "later";
      this.uploads++;
      return { path: (await storeImage(user, await sanitizeImage(new Uint8Array(await image.arrayBuffer())), { kind: kind as "thumb", clientKey: key })).path };
    },
  };
  sync = () => runSync(this.local, this.remote, user);
}
const body = (id: string, at: string): BodyProfile => ({ ...DEFAULT_PROFILE, id, name: "Mine", overrides: ["waist"], updatedAt: at });
const picture = async () => new Blob([new Uint8Array(await sharp({ create: { width: 32, height: 32, channels: 3, background: "#777" } }).png().toBuffer())], { type: "image/png" });

describe("guest data moves into the account", () => {
  it("arrives complete on another device", async () => {
    const a = new Device({
      looks: [look("l1", T(5), { note: "zero \0 byte", camera: { focal: 50, framing: "full", orthographic: false }, source: { kind: "stylist", prompt: "dinner" } }), look("l2", T(6), { scene: "loft" })],
      collections: [{ id: "c2", name: "Second", lookIds: ["l2", "starter-001", "l1"], createdAt: T(1), updatedAt: T(1) }, { id: "c1", name: "First", lookIds: [], createdAt: T(0), updatedAt: T(0) }],
      closet: [owned("o1", { pricePHP: 1290.5, purchasedAt: "2026-01-02" })], wishlist: [{ id: "w1", name: "Boots", slot: "shoes", type: "boots", url: "https://example.com/a", pricePHP: 3000, bought: false, createdAt: T(0) }],
      calendar: [{ id: "k1", date: "2026-06-03", lookId: "l1", worn: false, updatedAt: T(0) }], wears: [{ id: "e1", date: "2026-06-01", lookId: "l1", closetItemIds: ["o1"], garmentIds: ["tee-heavyweight"], createdAt: T(2) }],
      profiles: [body("b1", T(3))], activeProfileId: "b1", preferences: { likedColors: ["#112233"], avoidedColors: [], fits: ["relaxed"], fabrics: [], occasions: [], notes: "loose", resetAt: T(1) },
      liked: [{ lookId: "l2", at: T(7), outfit: look("l2") }],
    });
    a.data = { ...a.data, versions: [{ id: "v1", outfitId: "l1", label: "Before", outfit: look("l1"), createdAt: T(4) }],
      wardrobe: { favorites: ["wide-denim", "tee-heavyweight"], recent: [{ at: T(3), items: look("l1").items }], memory: { "wide-denim": { colorId: "x", fabric: "denim", fit: "relaxed", controls: { break: 0.7 } } } } };
    const before = structuredClone(a.data);
    await a.sync();
    expect(a.data).toEqual(before);

    const b = new Device();
    await b.sync();
    // The account states the time of the last change even where the browser left it out.
    const stated = <R extends { createdAt: string; updatedAt?: string }>(rows: R[]) => rows.map((r) => ({ updatedAt: r.createdAt, ...r }));
    expect(b.lib.closet).toEqual(stated(before.library.closet));
    expect(b.lib.wishlist).toEqual(stated(before.library.wishlist));
    for (const k of ["collections", "calendar", "wears", "preferences", "activeProfileId"] as const) expect(b.lib[k], k).toEqual(before.library[k]);
    expect(b.lib.looks.find((l) => l.id === "l2")).toEqual(before.library.looks[1]);
    expect(b.lib.looks.find((l) => l.id === "l1")).toEqual({ ...before.library.looks[0], note: "zero  byte" });
    expect(b.lib.profiles.find((p) => p.id === "b1")).toEqual(before.library.profiles[0]);
    expect(b.lib.liked.map((e) => e.lookId)).toEqual(["l2"]);
    expect(b.data.wardrobe).toEqual(before.wardrobe);
    expect(b.data.versions.map((v) => [v.id, v.label])).toEqual([["v1", "Before"]]);
  });

  it("loses and doubles nothing when the connection breaks, before or after the server stored it", async () => {
    const a = new Device({ looks: [look("l1")], closet: [owned("o1")] }), before = structuredClone(a.data);
    for (const fail of ["before", "after"] as const) {
      a.fail = fail;
      await expect(a.sync()).rejects.toThrow();
      expect(a.data).toEqual(before);
    }
    a.fail = null;
    const report = await a.sync();
    expect(report.conflicts).toBe(0);
    expect(a.data).toEqual(before);
    const [c] = await systemTx((q) => q<{ looks: number; items: number }>("select (select count(*)::int from outfits where user_id = $1) as looks, (select count(*)::int from outfit_items where user_id = $1) as items", [user]));
    expect(c).toEqual({ looks: 1, items: 2 });
  });

  it("sends a large library in parts, fetches it in pages, and is then quiet", async () => {
    const looks = Array.from({ length: 650 }, (_, i) => look(`l${i}`, T(i)));
    const a = new Device({ looks });
    await a.sync();
    expect(a.requests).toBeGreaterThan(4);
    const b = new Device();
    await b.sync();
    expect(b.lib.looks).toHaveLength(650);
    a.requests = 0;
    await a.sync();
    expect(a.requests).toBe(1);
  }, 60_000);

  it("keeps a record the server refuses, says so, and sends the rest", async () => {
    const bad = { ...look("bad"), updatedAt: "not a date" };
    const a = new Device({ looks: [bad, look("good")] }), report = await a.sync();
    expect(report.rejected).toEqual(["bad"]);
    expect(a.lib.looks.map((l) => l.id).sort()).toEqual(["bad", "good"]);
    const b = new Device();
    await b.sync();
    expect(b.lib.looks.map((l) => l.id)).toEqual(["good"]);
  });
});

describe("two devices", () => {
  const pair = async (library: Partial<LibraryData>) => { const a = new Device(library), b = new Device(); await a.sync(); await b.sync(); return [a, b] as const; };

  it("takes the newest edit and keeps the other copy as a version", async () => {
    const [a, b] = await pair({ looks: [look("l1")], closet: [owned("o1")] });
    a.set({ looks: [look("l1", T(20), { name: "from a" })], closet: [owned("o1", { name: "sock a", updatedAt: T(20) })] });
    b.set({ looks: [look("l1", T(30), { name: "from b" })], closet: [owned("o1", { name: "sock b", updatedAt: T(10) })] });
    await a.sync();
    expect((await b.sync()).conflicts).toBe(2);
    await a.sync();
    for (const d of [a, b]) {
      expect(d.lib.looks[0].name).toBe("from b");
      expect(d.lib.closet[0].name).toBe("sock a");
      expect(d.data.versions.map((v) => v.outfit.name)).toEqual(["from a"]);
    }
    const kept = await withUser(user, (q) => q<{ data: { name: string } }>("select data from record_versions"));
    expect(kept.map((k) => k.data.name)).toEqual(["sock b"]);
  });
  it("does not call ordinary edits a conflict", async () => {
    const [a, b] = await pair({ looks: [look("l1")] });
    a.set({ looks: [look("l1", T(20))] });
    expect((await a.sync()).conflicts).toBe(0);
    await b.sync();
    b.set({ looks: [look("l1", T(21), { name: "next" })] });
    expect((await b.sync()).conflicts).toBe(0);
  });
  it("deletes everywhere, unless the record was edited later", async () => {
    const [a, b] = await pair({ looks: [look("l1"), look("l2")] });
    a.set({ looks: [], deleted: { l1: T(10), l2: T(10) } });
    b.set({ looks: b.lib.looks.map((l) => (l.id === "l2" ? { ...l, name: "still wanted", updatedAt: T(11) } : l)) });
    await a.sync(); await b.sync(); await a.sync();
    for (const d of [a, b]) expect(d.lib.looks.map((l) => l.name)).toEqual(["still wanted"]);
  });
  it("brings a wear event back after Undo, though its time never changes", async () => {
    const wear = { id: "e1", date: "2026-06-01", closetItemIds: [], garmentIds: [], createdAt: T(2) };
    const [a, b] = await pair({ wears: [wear] });
    a.set({ wears: [], deleted: { e1: T(9) } });
    await a.sync(); await b.sync();
    expect(b.lib.wears).toEqual([]);
    a.set({ wears: [wear], deleted: {} });
    await a.sync(); await b.sync();
    expect(b.lib.wears).toEqual([wear]);
  });
  it("fetches again what a browser lost, instead of deleting it from the account", async () => {
    const [a] = await pair({ looks: [look("l1"), look("l2")] });
    a.data = new Device().data;
    await a.sync();
    expect(a.lib.looks).toHaveLength(2);
    expect(a.lib.deleted).toEqual({});
  });
  it("replaces settings, and joins them only when both sides changed", async () => {
    const [a, b] = await pair({ preferences: { ...emptyLibrary().preferences, likedColors: ["#111111", "#222222"] } });
    a.set({ preferences: { ...a.lib.preferences, likedColors: ["#222222"] } });
    await a.sync(); await b.sync();
    expect(b.lib.preferences.likedColors).toEqual(["#222222"]);
    a.data = { ...a.data, wardrobe: { ...a.data.wardrobe, favorites: ["x"] } };
    b.data = { ...b.data, wardrobe: { ...b.data.wardrobe, favorites: ["y"] } };
    await a.sync(); await b.sync(); await a.sync();
    expect(b.data.wardrobe.favorites).toEqual(["y", "x"]);
    expect(stable(a.data.wardrobe)).toBe(stable(b.data.wardrobe));
  });
  it("carries likes that were taken back", async () => {
    const [a, b] = await pair({ liked: [{ lookId: "l1", at: T(1), outfit: look("l1") }] });
    expect(b.lib.liked).toHaveLength(1);
    a.set({ liked: [] });
    await a.sync(); await b.sync();
    expect(b.lib.liked).toEqual([]);
  });
  it("accepts an edit from a device whose clock is behind", async () => {
    const [a, b] = await pair({ looks: [look("l1", T(50))] });
    b.set({ looks: [look("l1", T(3), { name: "edited" })] });
    await b.sync(); await a.sync();
    expect(a.lib.looks[0].name).toBe("edited");
  });
});

describe("pictures", () => {
  it("uploads once, keeps the local copy, and gives other devices a private path", async () => {
    const a = new Device({ closet: [owned("o1", { image: { kind: "idb", key: "img-1" } })] });
    a.images.set("img-1", await picture());
    await a.sync();
    a.set({ closet: [{ ...a.lib.closet[0], name: "renamed", updatedAt: T(9) }] });
    await a.sync();
    expect(a.uploads).toBe(1);
    expect(a.lib.closet[0].image).toEqual({ kind: "idb", key: "img-1" });
    const b = new Device();
    await b.sync();
    expect(b.lib.closet[0].image).toMatchObject({ kind: "remote", path: expect.stringMatching(new RegExp(`^${user}/closet/`)) });
  });
  it("stores the record first when uploads must wait, and adds the picture later", async () => {
    const a = new Device({ closet: [owned("o1", { image: { kind: "idb", key: "img-1" } })] });
    a.images.set("img-1", await picture());
    a.pauseUploads = true;
    expect((await a.sync()).waiting).toBe(1);
    const b = new Device();
    await b.sync();
    expect(b.lib.closet[0].image).toBeUndefined();
    a.pauseUploads = false;
    expect((await a.sync()).waiting).toBe(0);
    await b.sync();
    expect(b.lib.closet[0].image?.kind).toBe("remote");
    expect(a.lib.closet[0].image).toEqual({ kind: "idb", key: "img-1" });
  });
  it("ignores a path that belongs to somebody else", async () => {
    const other = await newUser(`other${n++}`);
    const theirs = await storeImage(other, await sanitizeImage(new Uint8Array(await (await picture()).arrayBuffer())), { kind: "closet" });
    const a = new Device({ closet: [owned("o1", { image: { kind: "remote", path: theirs.path } })] });
    await a.sync();
    const [row] = await withUser(user, (q) => q<{ image_path: string | null }>("select image_path from closet_items"));
    expect(row.image_path).toBeNull();
  });
});

describe("my wardrobe", () => {
  const layout = (name: string, at: string): WardrobeLayout => ({ finish: "oak", remindAfterDays: 5, updatedAt: at, preferred: { shirt: "u1" },
    units: [{ id: "u1", kind: "drawer", name, order: 1.5, capacity: 24, sort: "color" }, { id: "u2", kind: "basket", name: "Laundry", order: 2, capacity: 12 }] });
  const shirt = (p: Partial<ClosetItem> = {}) => owned("s1", {
    image: { kind: "idb", key: "cut" }, original: { kind: "idb", key: "orig" }, photos: { back: { kind: "idb", key: "back" }, label: { kind: "idb", key: "label" } },
    print: { image: { kind: "idb", key: "print" }, side: "front", x: 0.5, y: 0.3, scale: 0.4, rotate: 0, repeat: false },
    category: "School uniform", place: { unitId: "u2", index: 0 }, home: { unitId: "u1", index: 2.5 }, laundry: "drying", laundryAt: T(4), pattern: "plain", neckline: "crew", sleeve: "short", length: "hip",
    details: ["pocket"], imageHash: "00ff00ff00ff00ff", updatedAt: T(4), ...p,
  });
  const withPhotos = async (d: Device) => { for (const k of ["cut", "orig", "back", "label", "print"]) d.images.set(k, await picture()); return d; };

  it("brings furniture, places, laundry, photographs and print to another device", async () => {
    const a = await withPhotos(new Device({ closet: [shirt()], layout: layout("Everyday Shirts", T(5)) })), before = structuredClone(a.lib);
    await a.sync();
    expect(a.uploads).toBe(5);
    expect(a.lib).toEqual(before);
    const b = new Device();
    await b.sync();
    expect(b.lib.layout).toEqual(before.layout);
    const c = b.lib.closet[0], remote = { kind: "remote", path: expect.stringMatching(new RegExp(`^${user}/closet/`)) };
    expect(c).toEqual({ ...before.closet[0], image: remote, original: remote, photos: { back: remote, label: remote }, print: { ...before.closet[0].print, image: remote } });
    // Taking a photograph away reaches the other device as well.
    b.set({ closet: [{ ...c, photos: { label: c.photos!.label }, laundry: "clean", updatedAt: T(8) }] });
    await b.sync(); await a.sync();
    expect(a.lib.closet[0]).toMatchObject({ laundry: "clean", photos: { label: { kind: "idb", key: "label" } }, print: { image: { kind: "idb", key: "print" } } });
    expect(a.lib.closet[0].photos!.back).toBeUndefined();
  });
  it("keeps photographs that are still waiting when the piece is edited elsewhere", async () => {
    const a = await withPhotos(new Device({ closet: [shirt()] })), b = new Device();
    a.pauseUploads = true;
    await a.sync(); await b.sync();
    expect(b.lib.closet[0].original).toBeUndefined();
    b.set({ closet: [{ ...b.lib.closet[0], name: "renamed", updatedAt: T(9) }] });
    await b.sync(); await a.sync();
    expect(a.lib.closet[0]).toMatchObject({ name: "renamed", original: { key: "orig" }, photos: { back: { key: "back" } }, print: { x: 0.5, image: { key: "print" } } });
    a.pauseUploads = false;
    await a.sync(); await b.sync();
    expect(b.lib.closet[0]).toMatchObject({ name: "renamed", image: { kind: "remote" }, original: { kind: "remote" }, print: { x: 0.5, image: { kind: "remote" } } });
    a.requests = 0; await a.sync();
    expect(a.requests).toBe(1);
  });
  it("never loses the furniture to a device without any, and takes the newest arrangement", async () => {
    const a = new Device({ layout: layout("A", T(5)) }), b = new Device({ preferences: { ...emptyLibrary().preferences, notes: "b" } });
    await a.sync(); await b.sync(); await a.sync();
    for (const d of [a, b]) expect(d.lib.layout?.units[0].name).toBe("A");
    a.set({ layout: layout("older", T(6)) }); b.set({ layout: layout("newer", T(7)) });
    await b.sync(); await a.sync(); await b.sync();
    for (const d of [a, b]) expect(d.lib.layout?.units[0].name).toBe("newer");
  });
  it("does not attach another person's photograph, and shows nobody else the furniture", async () => {
    const other = await newUser(`other${n++}`);
    const theirs = await storeImage(other, await sanitizeImage(new Uint8Array(await (await picture()).arrayBuffer())), { kind: "closet" });
    const a = new Device({ closet: [owned("s1", { original: { kind: "remote", path: theirs.path } })], layout: layout("Mine", T(5)) });
    await a.sync();
    expect(await withUser(user, (q) => q("select * from closet_images"))).toEqual([]);
    for (const t of ["closet_images", "storage_units", "wardrobe_layouts"]) expect(await withUser(other, (q) => q(`select * from ${t}`)), t).toEqual([]);
    await expect(withUser(other, (q) => q("insert into storage_units (user_id, id, position, kind, name, sort_order, capacity) values ($1, 'x', 1, 'drawer', 'x', 1, 1)", [user]))).rejects.toThrow(/row-level security/);
  });
  it("carries the order of layered garments", async () => {
    const l = look("l1"); l.items[0].layer = 2.5;
    const a = new Device({ looks: [l] }), b = new Device();
    await a.sync(); await b.sync();
    expect(b.lib.looks[0].items[0].layer).toBe(2.5);
  });
});
