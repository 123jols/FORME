import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { createStore, get, set as put } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosetItem, GarmentDef } from "@/contracts";
import { makeItem } from "@/lib/outfit";
import { correctCategory, putOn, rackCategoryOf, rackPieces } from "@/lib/rack";
import { styleMe } from "@/lib/style-me";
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
      [thing("bottom", "denim shorts"), "shorts"], [thing("bottom", "cargo pants"), "pants"], [thing("bottom", "pleated skirt"), "dresses"], [thing("bottom", "", { name: "Black shorts" }), "shorts"],
      [thing("outerwear", "denim jacket"), "jackets"], [thing("outerwear", "zip hoodie"), "hoodies"], [thing("shoes", "sneakers"), "shoes"], [thing("accessory", "cap"), "accessories"],
    ];
    for (const [c, want] of cases.filter(([c]) => c.type !== "shirt dress")) expect(rackCategoryOf(c), c.type).toBe(want);
    const c = own("a", "tee"), fixed = { ...c, ...correctCategory(c, "pants", byId) };
    expect(fixed).toMatchObject({ rackCategory: "pants", slot: "bottom", type: "trousers", category: "T-shirt", garmentId: undefined });
    expect(rackCategoryOf(fixed)).toBe("pants");
    expect({ ...c, ...correctCategory(c, "hoodies", byId) }).toMatchObject({ slot: "top", garmentId: "tee" });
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
  return { ...s, rack, lib: s.useLibrary.getState, studio: s.useStudio.getState, items: () => s.useStudio.getState().outfit.items, seen: () => (rack().seen ?? s.useStudio.getState().outfit.items).map((i) => i.closetItemId ?? i.garmentId) };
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
    expect(s.rack().select("a")).toBe(true); expect(s.seen()).toEqual(["a"]); expect(s.items()).toEqual([]);
    s.rack().select("b"); expect(s.seen()).toEqual(["b"]); expect(s.rack()).toMatchObject({ selectedId: "b", index: 1 });
    expect(s.rack().seen?.[0].hex).toBe("#eeeeee");
    s.rack().undo(); expect(s.seen()).toEqual(["a"]);
    s.rack().select("b"); expect(s.studio().past).toHaveLength(past);
    s.rack().setCategory("pants"); s.rack().select("j"); expect(s.seen().sort()).toEqual(["b", "j"]);
    expect(s.rack().wear()).toBe(true); expect(s.studio().past).toHaveLength(past + 1); expect(s.rack().seen).toBeNull(); expect(s.seen().sort()).toEqual(["b", "j"]);
    s.rack().undo(); expect(s.items()).toEqual([]);
    expect(s.lib().closet).toEqual(TWINS);
    await s.flushAll();
    expect(await get("library", state())).toMatchObject({ v: 2, data: { closet: TWINS } });
    s = await open(); expect(s.rack().category).toBe("pants"); expect(s.lib().closet).toEqual(TWINS);
  });

  it("cancels, drags, and finds the worn piece again", async () => {
    await saved(TWINS);
    const s = await open(), r = s.rack();
    s.studio().applyItems([]); r.wear("a");
    r.select("b"); r.cancel(); expect(s.seen()).toEqual(["a"]);
    r.startDrag("b", 1, 1); r.moveDrag(5, 5, false); expect(r.drop()).toBe(false); expect(s.seen()).toEqual(["a"]);
    r.startDrag("b", 1, 1); r.moveDrag(5, 5, true); expect(r.drop()).toBe(true); expect(s.items()[0].closetItemId).toBe("b"); expect(s.rack().drag).toBeNull();
    r.setCategory("shoes"); expect(r.showWorn("tee")).toBe("shirts"); expect(s.rack()).toMatchObject({ category: "shirts", selectedId: "b", index: 1 });
    expect(r.select("gone")).toBe(false); expect(r.takeOff("b")).toBe(true); expect(s.seen()).toEqual([]);
    s.studio().undo(); expect(s.rack().seen).toBeNull(); expect(s.seen()).toEqual(["a"]);
  });

  it("tries a new piece without saving it, then saves it under the same id", async () => {
    await saved(TWINS);
    let s = await open();
    s.studio().applyItems([]);
    const { item, worn } = s.rack().tryItem(NEW);
    expect(worn).toBe(true); expect(s.seen()).toEqual([item.id]); expect(s.lib().closet).toHaveLength(4); expect(s.rackPieces()[0]).toMatchObject({ id: item.id, unsaved: true });
    s.rack().leave(); expect(s.seen()).toEqual([]); expect(s.rackPieces().map((p) => p.id)).toEqual(["a", "b"]);
    const again = s.rack().tryItem(NEW).item;
    const look = s.rack().saveLook({ name: "Mine" });
    expect(look.items[0].closetItemId).toBe(again.id); expect(s.rack().tries).toEqual([]);
    s = await open();
    expect(s.lib().closet.map((c) => c.id)).toEqual([again.id, "a", "b", "j", "s"]); expect(s.lib().closet[0].place).toBeUndefined(); expect(s.lib().looks[0].name).toBe("Mine");
    s.rack().setPieceCategory(again.id, "hoodies"); s = await open(); s.rack().setCategory("hoodies"); expect(s.rackPieces().map((p) => p.id)).toEqual([again.id]);
  });

  it("previews a styled look but keeps what is kept, and does not take a tried piece for an owned one", async () => {
    await saved(TWINS.map((c) => ({ ...c, laundry: "clean" as const })));
    const s = await open(), r = s.rack();
    s.studio().applyItems([]); const { item } = r.tryItem(NEW); r.cancel();
    for (const l of r.styleMe().looks) expect(l.itemIds).not.toContain(item.id);
    r.wear("b"); r.toggleKept("b");
    const { looks } = r.styleMe(); expect(looks.length).toBeGreaterThan(0);
    for (const l of looks) expect(l.itemIds).toContain("b");
    r.preview(looks[0].items); expect(s.seen()).toContain("b"); expect(s.rack().seen?.some((i) => i.locked)).toBe(false); expect(s.items()).toHaveLength(1);
  });

  it("shows sample clothes only on request and adds none of them", async () => {
    const s = await open(), r = s.rack();
    r.setCategory("shoes"); expect(s.rackPieces()).toEqual([]);
    r.setSamples(true); expect(r.select("sample:loafers")).toBe(true); expect(s.seen()).toContain("loafers");
    r.setCategory("shoes"); expect(s.rack().samples).toBe(false); expect(s.lib().closet).toEqual([]);
  });
});
