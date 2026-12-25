import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosetItem } from "@/contracts";
import { byId, own } from "./fixtures";

let page: typeof import("@/state") | undefined;
async function open(ready = true) {
  await page?.flushAll();
  vi.resetModules();
  (await import("@/lib/photo-garment")).PHOTO_SHAPES.ready = ready;
  const s = page = await import("@/state"), { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  return { ...s, defs: () => useGarmentStore.getState().byId, items: () => s.useStudio.getState().outfit.items, closet: () => s.useLibrary.getState().closet };
}
const ref = (key: string) => ({ kind: "idb" as const, key });
const SHIRT = { name: "Washed black shirt", slot: "top", type: "long sleeve shirt", colors: ["#2b2b2d"], season: [], occasions: [], image: ref("img-1") } satisfies Partial<ClosetItem>;

describe("clothes made from the user's photo", () => {
  beforeEach(() => { page = undefined; globalThis.indexedDB = new IDBFactory(); });

  it("makes a garment of its own for every piece of clothing with a picture", async () => {
    const s = await open(), c = s.useClosetSpace.getState().storeItem(SHIRT), g = s.defs()[`photo-${c.id}`];
    expect(g).toMatchObject({ name: "Washed black shirt", slot: "top", layer: 4, photo: { itemId: c.id, front: ref("img-1") } });
    expect(s.isWearable(c, s.defs())).toBe(true);
    const add = (p: Partial<ClosetItem>) => s.useLibrary.getState().addClosetItem({ ...SHIRT, ...p } as typeof SHIRT);
    for (const p of [{ image: undefined }, { slot: "shoes", type: "sneakers" }, { slot: "accessory", type: "cap" }] as Partial<ClosetItem>[]) expect(s.isWearable(add(p), s.defs())).toBe(false);
    // The catalogue stays the catalogue.
    const { useGarmentStore } = await import("@/state/garments");
    expect(useGarmentStore.getState().garments).toHaveLength(Object.keys(byId).length);
  });

  it("wears, layers, saves, reloads and says when the piece was deleted", async () => {
    let s = await open();
    const c = s.useClosetSpace.getState().storeItem(SHIRT), id = `photo-${c.id}`, jacket = s.useClosetSpace.getState().storeItem({ ...SHIRT, name: "My jacket", slot: "outerwear", type: "denim jacket", image: ref("img-2") });
    s.useStudio.getState().applyItems([]);
    expect(s.useClosetSpace.getState().wearItem(jacket.id)).toBe(true);
    expect(s.useClosetSpace.getState().wearItem(c.id)).toBe(true);
    expect(s.items().map((i) => i.garmentId)).toEqual([id, `photo-${jacket.id}`]);
    expect(s.items()[0]).toMatchObject({ closetItemId: c.id, hex: "#2b2b2d" });
    s = await open();
    expect(s.items()[0].garmentId).toBe(id); expect(s.defs()[id]).toBeDefined();
    const { fitCheck } = await import("@/lib/fit-check"), look = { items: s.items() };
    expect(fitCheck(look, s.defs(), s.closet()).pieces.map((p) => p.state)).toEqual(["owned", "owned"]);
    const undo = s.useLibrary.getState().removeClosetItem(c.id), after = fitCheck(look, s.defs(), s.closet());
    expect(s.defs()[id]).toBeUndefined(); expect(s.items()).toHaveLength(2);
    expect(after.pieces).toHaveLength(1); expect(after.toBuy.count).toBe(0); expect(after.notes).toContain("One piece of this outfit was deleted from your wardrobe.");
    undo();
    expect(s.defs()[id]).toBeDefined();
  });

  it("replaces one own top by another, and puts it over with layering", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), a = c.storeItem(SHIRT), b = c.storeItem({ ...SHIRT, name: "Tee", type: "T-shirt", image: ref("img-3") });
    s.useStudio.getState().applyItems([]);
    c.wearItem(b.id); c.wearItem(a.id);
    expect(s.items().map((i) => i.closetItemId)).toEqual([a.id]);
    c.wearItem(b.id);
    s.useStudio.getState().wearOver(s.defs()[`photo-${a.id}`]);
    expect(s.items().map((i) => i.closetItemId)).toEqual([b.id, a.id]);
  });

  it("changes the shape's key with the pictures and points only", async () => {
    const s = await open(), c = s.useClosetSpace.getState().storeItem(SHIRT), id = `photo-${c.id}`, first = s.defs()[id], all = s.defs();
    s.useClosetSpace.getState().setLaundry(c.id, "washing");
    expect(s.defs()).toBe(all);
    s.useLibrary.getState().patchClosetItem(c.id, { name: "Night shirt" });
    expect(s.defs()[id].name).toBe("Night shirt"); expect(s.defs()[id].glb).toBe(first.glb);
    s.useLibrary.getState().patchClosetItem(c.id, { photoMarks: { front: { collar: [0.5, 0.1] } } });
    expect(s.defs()[id].glb).not.toBe(first.glb);
    await s.flushAll();
    expect((await open()).closet()[0].photoMarks).toEqual({ front: { collar: [0.5, 0.1] } });
  });

  it("keeps a template the user chose, and falls back to the photo when it is unknown", async () => {
    const s = await open();
    expect(s.shapeOf(own("x", "tee"), s.defs())?.id).toBe("tee");
    const c = s.useClosetSpace.getState().storeItem({ ...SHIRT, garmentId: "not-made-yet" });
    expect(s.shapeOf(c, s.defs())?.id).toBe(`photo-${c.id}`);
  });

  it("offers them in owned-only suggestions, never as something to buy", async () => {
    const s = await open(), c = s.useClosetSpace.getState().storeItem(SHIRT), { choices } = await import("@/lib/smart"), { outfitBudget } = await import("@/lib/budget");
    expect(choices(Object.values(byId), s.closet(), { ownedOnly: true }).map((x) => x.item.closetItemId)).toEqual([c.id]);
    expect(choices(Object.values(byId), []).some((x) => x.garment.photo)).toBe(false);
    const { makeItem } = await import("@/lib/outfit"), items = [makeItem(s.defs()[`photo-${c.id}`])];
    expect(items[0].closetItemId).toBe(c.id);
    expect(outfitBudget({ items }, s.defs(), s.closet(), [], null).pieces[0].kind).toBe("owned");
    expect(outfitBudget({ items }, byId, [], [], null).pieces[0]).toMatchObject({ kind: "unknown", name: "Deleted piece" });
  });

  it("stays off until 3D can build them", async () => {
    const s = await open(false), c = s.useClosetSpace.getState().storeItem(SHIRT);
    expect(s.isWearable(c, s.defs())).toBe(false); expect(s.useClosetSpace.getState().wearItem(c.id)).toBe(false);
  });
});
