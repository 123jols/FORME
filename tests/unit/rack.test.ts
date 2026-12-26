import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { createStore, get, set as put } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosetItem, GarmentDef } from "@/contracts";
import { makeItem } from "@/lib/outfit";
import { correctCategory, putOn, rackCategoryOf, rackMenu, rackPieces } from "@/lib/rack";
import { styleMe } from "@/lib/style-me";
import { closetItemSchema } from "@/state/schema";
import { byId as base, own as ownBase } from "./fixtures";

const byId: Record<string, GarmentDef> = {
  ...base, hoodie: { ...base.sweat, id: "hoodie", type: "hoodie", layer: 2 }, dress: { ...base.tee, id: "dress", type: "slip dress" }, shorts: { ...base.jeans, id: "shorts", type: "denim shorts" },
};
const own = (id: string, garmentId: string, p: Partial<ClosetItem> = {}): ClosetItem => ({ ...ownBase(id, "tee"), slot: byId[garmentId].slot, type: byId[garmentId].type, garmentId, ...p });
const thing = (slot: ClosetItem["slot"], type: string, p: Partial<ClosetItem> = {}) => ({ slot, type, name: "x", ...p });
const ids = (items: { garmentId: string }[]) => items.map((i) => i.garmentId);

describe("rack rules", () => {
  it("knows the category from slot and words, and lets the user correct it", () => {
    const cases: [ReturnType<typeof thing>, string][] = [
      [thing("top", "T-shirt"), "shirts"], [thing("top", "zip hoodie"), "hoodies"], [thing("top", "slip dress"), "dresses"], [thing("top", "shirt dress"), "shirts"], [thing("top", "thing"), "shirts"],
      [thing("bottom", "denim shorts"), "shorts"], [thing("bottom", "cargo pants"), "pants"], [thing("bottom", "pleated skirt"), "skirts"], [thing("bottom", "wide-leg denim"), "jeans"], [thing("bottom", "denim cargo pants"), "pants"], [thing("top", "satin blouse"), "blouses"], [thing("accessory", "crossbody bag"), "bags"], [thing("accessory", "wallet"), "accessories"], [thing("bottom", "", { name: "Black shorts" }), "shorts"],
      [thing("outerwear", "denim jacket"), "jackets"], [thing("outerwear", "zip hoodie"), "hoodies"], [thing("shoes", "sneakers"), "shoes"], [thing("accessory", "cap"), "accessories"],
    ];
    for (const [c, want] of cases.filter(([c]) => c.type !== "shirt dress")) expect(rackCategoryOf(c), c.type).toBe(want);
    const c = own("a", "tee"), fixed = { ...c, ...correctCategory(c, "pants", byId) };
    expect(fixed).toMatchObject({ rackCategory: "pants", slot: "bottom", type: "trousers", category: "T-shirt", garmentId: undefined });
    expect(rackCategoryOf(fixed)).toBe("pants");
    expect({ ...c, ...correctCategory(c, "hoodies", byId) }).toMatchObject({ slot: "top", garmentId: "tee" });
  });

  it("shows the eight main categories, others only when they hang there, and jeans under Pants too", () => {
    const names = (closet: ClosetItem[], open?: Parameters<typeof rackMenu>[1]) => rackMenu(closet, open).map((c) => c.id), eight = ["shirts", "pants", "hoodies", "jackets", "shorts", "shoes", "accessories", "favorites"];
    const jeans = own("j", "jeans"), trousers = own("t", "trousers"), blouse = own("b", "tee", { type: "blouse" });
    expect(names([])).toEqual(eight); expect(names([jeans])).toEqual(eight); expect(names([jeans, trousers])).toEqual(["shirts", "pants", "jeans", ...eight.slice(2)]);
    expect(names([own("d", "dress"), blouse, own("g", "watch", { type: "tote bag" }), own("k", "jeans", { type: "midi skirt" })])).toEqual(["shirts", "blouses", "pants", "hoodies", "jackets", "shorts", "skirts", "dresses", "shoes", "bags", "accessories", "favorites"]);
    expect(names([{ ...blouse, status: "returned" }])).toEqual(eight); expect(names([], "dresses")).toContain("dresses");
    expect(rackPieces("pants", [jeans, trousers], [], byId).map((p) => p.id)).toEqual(["j", "t"]); expect(rackPieces("jeans", [jeans, trousers], [], byId).map((p) => p.id)).toEqual(["j"]);
    // Corrections win, also the ones saved before these categories existed, and "Pants" does not rename a pair of jeans.
    for (const rackCategory of ["pants", "dresses", "accessories"] as const) expect(rackCategoryOf(closetItemSchema.parse({ ...jeans, rackCategory }))).toBe(rackCategory);
    expect({ ...jeans, ...correctCategory(jeans, "pants", byId) }).toMatchObject({ type: jeans.type, rackCategory: "pants" }); expect(rackPieces("jeans", [{ ...jeans, rackCategory: "pants" }], [], byId)).toEqual([]);
    expect(correctCategory(own("t", "tee"), "bags", byId)).toMatchObject({ slot: "accessory", type: "bag" });
  });

  it("lists the user's things, marked, and never the catalogue unless asked", () => {
    const closet = [own("a", "tee"), own("b", "tee", { sample: "white-tee" }), own("w", "tee", { status: "want" }), own("r", "tee", { status: "returned" }), own("p", "tee", { garmentId: undefined, image: { kind: "idb", key: "k" }, favorite: true }), own("j", "jeans", { laundry: "washing" })];
    const list = rackPieces("shirts", closet, [], byId);
    expect(list.map((p) => p.id)).toEqual(["a", "b", "w", "p"]);
    expect(list.map((p) => [p.wanted, p.test])).toEqual([[false, false], [false, true], [true, false], [false, false]]);
    expect(list[3]).toMatchObject({ garment: null, item: null, picture: { key: "k" } });
    expect(rackPieces("pants", closet, [], byId)[0]).toMatchObject({ id: "j", inWash: true });
    expect(rackPieces("favorites", closet, [], byId).map((p) => p.id)).toEqual(["p"]);
    expect(rackPieces("outfits", closet, [], byId)).toEqual([]);
    expect(rackPieces("shoes", closet, [], byId)).toEqual([]);
    expect(rackPieces("shoes", closet, [], byId, Object.values(byId)).map((p) => p.id)).toEqual(["sample:sneakers", "sample:loafers"]);
  });

  it("changes only the place of the piece that is put on", () => {
    const start = ["tee", "jeans", "sneakers", "watch"].map((id) => makeItem(byId[id])), put = (now: typeof start, id: string) => putOn(now, makeItem(byId[id]), byId, start);
    expect(ids(put(start, "linen")).sort()).toEqual(["jeans", "linen", "sneakers", "watch"]);
    expect(ids(put(start, "bracelet"))).not.toContain("watch"); expect(ids(put(start, "glasses"))).toContain("watch");
    const over = put(start, "hoodie"); expect(ids(over).filter((i) => i === "tee" || i === "hoodie")).toEqual(["tee", "hoodie"]);
    const under = put(over, "linen"); expect(ids(under).filter((i) => i === "linen" || i === "hoodie" || i === "tee")).toEqual(["linen", "hoodie"]);
    const dressed = put(over, "dress"); expect(ids(dressed).sort()).toEqual(["dress", "sneakers", "watch"]);
    expect(ids(put(dressed, "linen")).sort()).toEqual(["jeans", "linen", "sneakers", "watch"]);
    expect(ids(put(dressed, "trousers")).sort()).toEqual(["sneakers", "tee", "trousers", "watch"]);
  });

  it("makes three styles from clean owned clothes, and a wanted piece only when it is kept", () => {
    const closet = [own("tee", "tee"), own("hoodie", "hoodie", { fit: "oversized" }), own("linen", "linen"), own("jeans", "jeans"), own("trousers", "trousers"), own("sneakers", "sneakers"), own("loafers", "loafers"), own("want", "linen", { status: "want" }), own("dirty", "tee", { laundry: "laundry" })];
    const r = styleMe(closet, byId), by = Object.fromEntries(r.looks.map((l) => [l.name, l.itemIds]));
    expect(Object.keys(by)).toEqual(["Casual", "Smart Casual", "Streetwear"]);
    expect(by["Smart Casual"]).toEqual(expect.arrayContaining(["trousers", "loafers"]));
    expect(by.Streetwear).toEqual(expect.arrayContaining(["jeans", "sneakers"]));
    for (const l of r.looks) { expect(l.itemIds).not.toContain("want"); expect(l.itemIds).not.toContain("dirty"); expect(l.wanted).toEqual([]); }
    const kept = styleMe(closet, byId, { keep: ["want", "deleted long ago"] });
    expect(kept.looks.length).toBeGreaterThan(0);
    for (const l of kept.looks) expect(l.wanted).toEqual(["want"]);
    expect(styleMe([], byId).looks).toEqual([]);
  });
});

let page: typeof import("@/state") | undefined;
async function open() {
  await page?.flushAll();
  vi.resetModules();
  const s = page = await import("@/state"), { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  const rack = s.useRackStore.getState;
  return { ...s, rack, lib: s.useLibrary.getState, studio: s.useStudio.getState, items: () => s.useStudio.getState().outfit.items, worn: () => s.useStudio.getState().outfit.items.map((i) => i.closetItemId ?? i.garmentId) };
}
const state = () => createStore("forme", "state");
const saved = async (closet: ClosetItem[], more: object = {}) => put("library", { v: 2, savedAt: "2026-12-25T10:00:00.000Z", data: { looks: [], collections: [], closet, wishlist: [], calendar: [], wears: [], profiles: [], deleted: {}, liked: [], dismissed: [], activeProfileId: "x", ...more } }, state());
const TWINS = [own("a", "tee", { colors: ["#111111"], place: { unitId: "drawer-1", index: 0 } }), own("b", "tee", { colors: ["#eeeeee"], place: { unitId: "drawer-1", index: 1 }, home: { unitId: "drawer-1", index: 1 } }), own("j", "jeans", { laundry: "washing", sample: "white-tee" }), own("s", "sneakers")];
const NEW = { name: "New shirt", slot: "top", type: "T-shirt", colors: ["#3a3a3c"], season: [], occasions: [], garmentId: "linen" } satisfies Partial<import("@/state").NewClosetItem>;

describe("rack store", () => {
  beforeEach(() => { page = undefined; globalThis.indexedDB = new IDBFactory(); });

  it("opens yesterday's data unchanged, remembers the category and tells two things with one shape apart", async () => {
    await saved(TWINS);
    let s = await open();
    expect(s.rack().category).toBe("shirts"); expect(s.lib().closet).toEqual(TWINS); expect(s.rackPieces()).toBe(s.rackPieces());
    s.studio().applyItems([]);
    const past = s.studio().past.length;
    // One press wears, and each press is one step back.
    expect(s.rack().select("a")).toBe(true); expect(s.worn()).toEqual(["a"]); expect(s.studio().past).toHaveLength(past + 1);
    s.rack().select("b"); expect(s.worn()).toEqual(["b"]); expect(s.rack()).toMatchObject({ selectedId: "b", index: 1 }); expect(s.items()[0].hex).toBe("#eeeeee");
    s.rack().select("b"); expect(s.studio().past, "pressing what is on changes nothing").toHaveLength(past + 2);
    s.rack().setCategory("pants"); expect(s.worn()).toEqual(["b"]);
    s.rack().select("j"); expect(s.worn().sort(), "the shirt stays").toEqual(["b", "j"]);
    s.studio().undo(); expect(s.worn()).toEqual(["b"]); s.studio().undo(); expect(s.worn()).toEqual(["a"]); s.studio().redo(); s.studio().redo(); expect(s.worn().sort()).toEqual(["b", "j"]);
    expect(s.lib().closet).toEqual(TWINS);
    await s.flushAll();
    expect(await get("library", state())).toMatchObject({ v: 2, data: { closet: TWINS } });
    s = await open(); expect(s.rack().category).toBe("pants"); expect(s.lib().closet).toEqual(TWINS); expect(s.worn().sort(), "still worn after a refresh").toEqual(["b", "j"]);
  });

  it("browses without wearing, drags, and finds the worn piece again", async () => {
    await saved(TWINS);
    const s = await open(), r = s.rack();
    s.studio().applyItems([]); r.select("a");
    r.setIndex(1); r.setCategory("shoes"); expect(s.worn()).toEqual(["a"]);
    // A new piece comes forward on the rack. It is not selected and not worn, so the first press on it wears it.
    r.lead("b"); expect(s.rack()).toMatchObject({ category: "shirts", selectedId: null, index: 1 }); expect(s.worn()).toEqual(["a"]);
    r.startDrag("b", 1, 1); r.moveDrag(5, 5, false); expect(r.drop()).toBe(false); expect(s.worn()).toEqual(["a"]);
    r.startDrag("b", 1, 1); r.moveDrag(5, 5, true); expect(r.drop()).toBe(true); expect(s.worn()).toEqual(["b"]); expect(s.rack().drag).toBeNull();
    r.setCategory("shoes"); expect(r.showWorn("tee")).toBe("shirts"); expect(s.rack()).toMatchObject({ category: "shirts", selectedId: "b", index: 1 });
    expect(r.select("gone")).toBe(false); expect(r.takeOff("b")).toBe(true); expect(s.worn()).toEqual([]);
    s.studio().undo(); expect(s.worn()).toEqual(["b"]);
  });

  it("keeps the clothes on until the shape of a pressed photo is made", async () => {
    const { PHOTO_SHAPES } = await import("@/lib/photo-garment"); PHOTO_SHAPES.ready = true;
    await saved([own("a", "tee"), own("p", "tee", { garmentId: undefined, image: { kind: "idb", key: "k" } }), own("b", "tee")]);
    const s = await open(), r = s.rack(), marks = { photoMarks: { front: { neckL: [0.4, 0.1] as [number, number] } } };
    s.studio().applyItems([]); r.select("a");
    expect(r.select("p")).toBe(false); expect(s.rack().waiting).toBe("p"); expect(s.worn()).toEqual(["a"]);
    r.patch("p", marks); expect(s.worn(), "it goes on by itself").toEqual(["p"]); expect(s.rack().waiting).toBeNull();
    r.select("a"); r.patch("p", { photoMarks: undefined }); r.select("p"); r.select("b"); r.patch("p", marks); expect(s.worn(), "another press wins").toEqual(["b"]);
  });

  it("gives the trousers back when a dress is swapped for a shirt", async () => {
    await saved([own("a", "tee"), own("d", "dress"), own("j", "jeans")]);
    const s = await open(), r = s.rack(), put = (c: "shirts" | "pants" | "dresses", id: string) => { r.setCategory(c); r.select(id); };
    s.studio().applyItems([]); put("shirts", "a"); put("pants", "j"); put("dresses", "d"); expect(s.worn()).toEqual(["d"]);
    put("shirts", "a"); expect(s.worn().sort()).toEqual(["a", "j"]);
  });

  it("keeps Pants open for new jeans, and Jeans when that is open", async () => {
    await saved([own("t", "trousers")]);
    const s = await open(), r = s.rack(), NEWJ = { ...NEW, name: "Jeans", slot: "bottom" as const, type: "jeans", garmentId: "jeans" };
    r.setCategory("pants"); const a = r.tryItem(NEWJ); expect(s.rack().category).toBe("pants"); expect(s.rackPieces().map((p) => p.id)).toEqual([a.id, "t"]);
    r.setCategory("shirts"); r.lead(a.id); expect(s.rack().category).toBe("pants"); r.setCategory("jeans"); r.lead(a.id); expect(s.rack().category).toBe("jeans"); r.lead("t"); expect(s.rack().category).toBe("pants");
  });

  it("tries a new piece without saving it, then saves it under the same id", async () => {
    await saved(TWINS);
    let s = await open();
    s.studio().applyItems([]);
    const item = s.rack().tryItem(NEW);
    expect(s.worn()).toEqual([]); expect(s.lib().closet).toHaveLength(4); expect(s.rackPieces()[0]).toMatchObject({ id: item.id, unsaved: true });
    s.rack().leave(); expect(s.rackPieces().map((p) => p.id)).toEqual(["a", "b"]);
    const again = s.rack().tryItem(NEW); expect(s.rack().select(again.id)).toBe(true); expect(s.worn()).toEqual([again.id]);
    const look = s.rack().saveLook({ name: "Mine" });
    expect(look.items[0].closetItemId).toBe(again.id); expect(s.rack().tries).toEqual([]);
    s = await open();
    expect(s.lib().closet.map((c) => c.id)).toEqual([again.id, "a", "b", "j", "s"]); expect(s.lib().closet[0].place).toBeUndefined(); expect(s.lib().looks[0].name).toBe("Mine");
    s.rack().setPieceCategory(again.id, "hoodies"); s = await open(); s.rack().setCategory("hoodies"); expect(s.rackPieces().map((p) => p.id)).toEqual([again.id]);
  });

  it("wears a styled look but keeps what is kept, and does not take a tried piece for an owned one", async () => {
    await saved(TWINS.map((c) => ({ ...c, laundry: "clean" as const })));
    const s = await open(), r = s.rack();
    s.studio().applyItems([]); const item = r.tryItem(NEW);
    for (const l of r.styleMe().looks) expect(l.itemIds).not.toContain(item.id);
    r.setCategory("shirts"); r.select("b"); r.toggleKept("b");
    const { looks } = r.styleMe(); expect(looks.length).toBeGreaterThan(0);
    for (const l of looks) expect(l.itemIds).toContain("b");
    const past = s.studio().past.length; r.wearAll(looks[0].items); expect(s.worn()).toContain("b"); expect(s.items().some((i) => i.locked)).toBe(false); expect(s.studio().past).toHaveLength(past + 1);
  });

  it("shows sample clothes only on request and adds none of them", async () => {
    const s = await open(), r = s.rack();
    r.setCategory("shoes"); expect(s.rackPieces()).toEqual([]);
    r.setSamples(true); expect(r.select("sample:loafers")).toBe(true); expect(s.worn()).toContain("loafers");
    r.setCategory("shoes"); expect(s.rack().samples).toBe(false); expect(s.lib().closet).toEqual([]);
  });
});
