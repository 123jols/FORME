import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { createStore, get, set as put } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryData } from "@/contracts";
import { mergeLibrary } from "@/lib/merge";
import { byId, own } from "./fixtures";

let page: typeof import("@/state") | undefined;
async function open() {
  await page?.flushAll();
  vi.resetModules();
  const s = await import("@/state");
  page = s;
  const { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  return s;
}
type S = Awaited<ReturnType<typeof open>>;
const state = () => createStore("forme", "state");
const item = (s: S, id: string) => s.useLibrary.getState().closet.find((c) => c.id === id);
const unit = (s: S, id: string) => s.currentArrangement().in[id].map((c) => c.id);
const NEW = { slot: "top", type: "T-shirt", colors: ["#3a3a3c"], season: [], occasions: [], garmentId: "tee" } satisfies Partial<import("@/state").NewClosetItem>;

describe("my wardrobe", () => {
  beforeEach(() => { page = undefined; globalThis.indexedDB = new IDBFactory(); });

  it("opens data saved by the previous version without losing or rewriting anything", async () => {
    const closet = [own("t", "tee", { worn: ["2026-05-01"], laundry: "worn", image: { kind: "idb", key: "img-1" } }), own("j", "jeans", { laundry: "washing" }), own("s", "sneakers", { favorite: true })];
    const old = { looks: [], collections: [], closet, wishlist: [], calendar: [], wears: [], profiles: [], deleted: {}, liked: [], dismissed: [], activeProfileId: "x" };
    await put("library", { v: 1, savedAt: "2026-12-25T10:00:00.000Z", data: old }, state());
    const s = await open();
    expect(s.useLibrary.getState().closet).toEqual(closet);
    expect(s.currentArrangement().unitOf).toEqual({ t: "drawer-1", j: "basket-1", s: "cabinet-1" });
    expect(s.usePersistStatus.getState().recovered).toBe(0);
    s.useClosetSpace.getState().returnHome("j");
    await s.flushAll();
    expect(await get("library", state())).toMatchObject({ v: 3 });
    const again = await open();
    expect(item(again, "j")).toMatchObject({ laundry: "clean" }); expect(again.currentArrangement().unitOf.j).toBe("drawer-4");
  });

  it("walks the acceptance journey", async () => {
    let s = await open();
    let c = s.useClosetSpace.getState();
    const drawer = c.addUnit("drawer", "Everyday Shirts"), print = { image: { kind: "idb" as const, key: "img-p" }, side: "front" as const, x: 0.5, y: 0.3, scale: 0.4, rotate: 0, repeat: false };
    const shirt = c.storeItem({ ...NEW, name: "My shirt", print }, drawer.id), second = c.storeItem({ ...NEW, name: "Other" }, drawer.id);
    await s.flushAll();
    s = await open(); c = s.useClosetSpace.getState();
    expect(s.currentArrangement().units.find((u) => u.id === drawer.id)?.name).toBe("Everyday Shirts");
    expect(unit(s, drawer.id)).toEqual([shirt.id, second.id]); expect(item(s, shirt.id)?.print).toEqual(print);

    c.enter(drawer.id); c.focus(shirt.id);
    const before = s.useStudio.getState().past.length;
    expect(s.useClosetSpace.getState().setView("mannequin")).toBe(true);
    expect(s.useWardrobe.getState().preview?.closetItemId).toBe(shirt.id); expect(s.useStudio.getState().past).toHaveLength(before);
    expect(c.wearItem(shirt.id)).toBe(true);
    expect(s.useStudio.getState().past).toHaveLength(before + 1); expect(s.useWardrobe.getState().preview).toBeNull();
    expect(s.useStudio.getState().outfit.items.find((i) => i.garmentId === "tee")).toMatchObject({ closetItemId: shirt.id, hex: "#3a3a3c" });
    expect(s.useStudio.getState().save({ name: "Today" }).items.some((i) => i.closetItemId === shirt.id)).toBe(true);
    expect(c.undress(shirt.id)).toBe(true); expect(unit(s, drawer.id)).toContain(shirt.id);
    s.useStudio.getState().undo(); expect(s.useStudio.getState().outfit.items.some((i) => i.closetItemId === shirt.id)).toBe(true);

    c.toLaundry(shirt.id);
    expect(unit(s, "basket-1")).toEqual([shirt.id]); expect(item(s, shirt.id)?.laundryAt).toBeTruthy();
    c.setLaundry(shirt.id, "clean"); expect(unit(s, "basket-1")).toEqual([shirt.id]);
    c.returnHome(shirt.id); expect(unit(s, drawer.id)).toEqual([shirt.id, second.id]);
  });

  it("does not pull older things into a new or renamed drawer", async () => {
    const s = await open(), c = s.useClosetSpace.getState();
    s.useLibrary.getState().addClosetItem({ ...NEW, name: "Old" });
    const id = s.useLibrary.getState().closet[0].id;
    expect(s.currentArrangement().unitOf[id]).toBe("drawer-1");
    c.renameUnit("drawer-1", "Socks"); c.renameUnit("drawer-6", "T-shirts"); c.addUnit("drawer", "Tees"); c.reorderUnit("drawer-6", 0);
    expect(s.currentArrangement().unitOf[id]).toBe("drawer-1"); expect(s.currentArrangement().units[0].id).toBe("drawer-6");
  });

  it("removes a drawer without losing its things, and can take it back", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), d = c.addUnit("drawer", "Temp");
    const a = c.storeItem({ ...NEW, name: "A" }, d.id), b = c.storeItem({ ...NEW, name: "B" }, d.id);
    c.toLaundry(b.id);
    const undo = c.removeUnit(d.id);
    expect(s.useLibrary.getState().closet).toHaveLength(2);
    expect(s.currentArrangement().unitOf).toMatchObject({ [a.id]: "drawer-1", [b.id]: "basket-1" });
    undo?.();
    expect(unit(s, d.id)).toEqual([a.id]); c.returnHome(b.id); expect(unit(s, d.id)).toEqual([a.id, b.id]);
    expect(c.removeUnit("basket-1")).toBeNull();
  });

  it("drops onto drawers, basket, favourites and the mannequin", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), a = c.storeItem({ ...NEW, name: "A" }), flat = c.storeItem({ ...NEW, name: "No shape", garmentId: undefined });
    const to = (id: string, over: Parameters<typeof c.moveDrag>[2]) => { c.startDrag(id, 0, 0); c.moveDrag(1, 1, over); return c.drop(); };
    const on = (unitId: string) => ({ kind: "unit" as const, unitId });
    expect(to(a.id, null)).toBeNull(); expect(to(a.id, on("gone"))).toBeNull();
    expect(to(a.id, on("shelf-1"))).toBe("moved"); expect(unit(s, "shelf-1")).toEqual([a.id]);
    expect(to(a.id, on("favorites-1"))).toBe("favorite"); expect(unit(s, "shelf-1")).toEqual([a.id]);
    expect(to(a.id, on("basket-1"))).toBe("laundry"); expect(to(a.id, on("rail-1"))).toBe("moved"); expect(item(s, a.id)?.laundry).toBe("clean");
    expect(to(a.id, { kind: "mannequin" })).toBe("worn"); expect(to(flat.id, { kind: "mannequin" })).toBeNull();
    expect(s.useClosetSpace.getState().drag).toBeNull();
  });

  it("turns a sorted drawer into the user's own order when something is placed by hand", async () => {
    const s = await open(), c = s.useClosetSpace.getState();
    const [w, b, g] = [["W", "#ffffff"], ["B", "#111111"], ["G", "#9a9b9c"]].map(([name, hex]) => c.storeItem({ ...NEW, name, colors: [hex] }, "drawer-2").id);
    c.setSort("drawer-2", "color"); expect(unit(s, "drawer-2")).toEqual([w, g, b]);
    const undo = c.move(b, "drawer-2", 0); expect(unit(s, "drawer-2")).toEqual([b, w, g]);
    undo(); expect(unit(s, "drawer-2")).toEqual([w, g, b]);
  });

  it("undo leaves later edits of other fields alone", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), a = c.storeItem({ ...NEW, name: "A" }), undo = c.move(a.id, "shelf-1");
    s.useLibrary.getState().patchClosetItem(a.id, { name: "Renamed" }); undo();
    expect(item(s, a.id)?.name).toBe("Renamed"); expect(unit(s, "drawer-1")).toEqual([a.id]);
  });

  it("duplicates next to the original, as a new clean thing", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), a = c.storeItem({ ...NEW, name: "A" }), b = c.storeItem({ ...NEW, name: "B" });
    s.useLibrary.getState().logWear({ closetItemIds: [a.id] });
    const copy = c.duplicateItem(a.id);
    expect(copy).toMatchObject({ name: "A copy", worn: [], laundry: "clean" }); expect(unit(s, "drawer-1")).toEqual([a.id, copy?.id, b.id]);
  });

  it("keeps the newest furniture when two copies meet, and every photo in use", async () => {
    const s = await open(), c = s.useClosetSpace.getState();
    c.setFinish("oak");
    const mine = s.pickLibrary(s.useLibrary.getState()), none: LibraryData = { ...mine, layout: undefined }, layout = mine.layout;
    expect(mergeLibrary(none, mine).layout).toEqual(layout); expect(mergeLibrary(mine, none).layout).toEqual(layout);
    if (layout) expect(mergeLibrary(mine, { ...mine, layout: { ...layout, finish: "walnut", updatedAt: "2099-01-01T00:00:00.000Z" } }).layout?.finish).toBe("walnut");
    const { usedBlobKeys } = await import("@/state/library"), ref = (key: string) => ({ kind: "idb" as const, key });
    const x = own("x", "tee", { image: ref("1"), original: ref("2"), photos: { back: ref("3") }, print: { image: ref("4"), side: "back", x: 0.5, y: 0.5, scale: 1, rotate: 0, repeat: true } });
    expect([...usedBlobKeys({ ...mine, closet: [x] })].sort()).toEqual(["1", "2", "3", "4"]);
  });

  it("drops a damaged extra but never the thing", async () => {
    const { parseLibrary } = await import("@/state/schema");
    const r = parseLibrary({ closet: [{ ...own("t", "tee"), print: { side: "up" }, place: 7, imageHash: "zz" }], layout: { finish: "gold" } });
    expect(r?.data.closet).toHaveLength(1); expect(r?.data.closet[0].print).toBeUndefined(); expect(r?.data.layout).toBeUndefined(); expect(r?.dropped).toBe(1);
  });

  it("saves and removes the test closet, one undo each, and leaves the user's things alone", async () => {
    const s = await open(), { useGarmentStore } = await import("@/state/garments"), like = (id: string, from: string) => ({ ...byId[from], id });
    const more = { ...byId, cap: like("cap", "glasses"), "wide-denim": like("wide-denim", "jeans") };
    useGarmentStore.setState({ byId: more, garments: Object.values(more) });
    const c = s.useClosetSpace.getState(), closet = () => s.useLibrary.getState().closet;
    const mine = c.storeItem({ ...NEW, name: "Mine" }), before = closet();
    const first = c.addTestCloset();
    expect(first.items.map((x) => x.sample).sort()).toEqual(["cap-black", "jeans-black", "jeans-light", "loafers-black"]);
    expect(first.missing).toHaveLength(21);
    expect(first.items.every((x) => x.home && x.status === "owned" && s.isSample(x))).toBe(true);
    expect(c.addTestCloset().items).toEqual([]);
    first.undo();
    expect(closet()).toEqual(before);
    c.addTestCloset();
    const again = await open(), d = again.useClosetSpace.getState(), rows = () => again.useLibrary.getState().closet;
    expect(rows().filter(again.isSample)).toHaveLength(4);
    const all = rows().map((x) => x.id), gone = d.removeTestCloset();
    expect(gone.count).toBe(4); expect(rows().map((x) => x.id)).toEqual([mine.id]);
    gone.undo();
    expect(rows().map((x) => x.id)).toEqual(all);
    expect(all.some((id) => again.useLibrary.getState().deleted[id])).toBe(false);
  });

  it("saves a whole fit in one step and takes it back in one", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), closet = () => s.useLibrary.getState().closet;
    const { makeItem } = await import("@/lib/outfit"), units = s.currentArrangement().units.length;
    c.storeItem({ ...NEW, name: "White tee", colors: ["#F4F2EC"] });
    s.useLibrary.getState().addClosetItem({ ...NEW, name: "Test", type: "wide-leg denim", slot: "bottom", garmentId: "jeans", colors: ["#F4F2EC"], sample: "jeans-light" });
    const look = { ...s.findLook([], "green-33")!, items: [makeItem(byId.jeans), makeItem(byId.tee), { ...makeItem(byId.tee), garmentId: "not-there" }, makeItem(byId.jacket)] };
    const before = closet().map((x) => x.id), r = c.saveFit(look, { status: "want", newDrawer: "Green 33", url: "https://example.com/fit" });
    // A test piece is not the real thing, so the jeans are saved although a test pair is there.
    expect(r.items.map((x) => x.garmentId)).toEqual(["jeans", "jacket"]); expect(r.skipped.map((x) => x.name)).toEqual(["White tee"]); expect(r.missing).toEqual(["not-there"]);
    expect(r.items.every((x) => x.status === "want" && x.product?.url === "https://example.com/fit")).toBe(true);
    expect(unit(s, s.currentArrangement().units.find((u) => u.name === "Green 33")!.id)).toHaveLength(2);
    r.undo();
    expect(closet().map((x) => x.id)).toEqual(before); expect(s.currentArrangement().units).toHaveLength(units);
    expect(s.useLibrary.getState().layout?.preferred).toBeUndefined();
  });

  it("opens the green-33 look from behind and without shoes", async () => {
    const s = await open(), look = s.findLook([], "green-33")!;
    s.useStudio.getState().load(look);
    expect(s.useStudio.getState().view).toBe("back"); expect(look.items).toHaveLength(3);
  });

  it("remembers the unit the user chose for a kind of thing", async () => {
    const s = await open(), c = s.useClosetSpace.getState(), old = c.storeItem({ ...NEW, name: "Old" }), was = s.currentArrangement().unitOf[old.id];
    const d = c.addUnit("drawer", "Everyday");
    c.storeItem({ ...NEW, name: "One" }, d.id);
    const two = c.storeItem({ ...NEW, name: "Two" });
    expect(s.currentArrangement().unitOf[two.id]).toBe(d.id); expect(s.currentArrangement().unitOf[old.id]).toBe(was);
  });

  it("gives the stage the photo and print of what is worn, drafts included", async () => {
    const s = await open(), ref = (key: string) => ({ kind: "idb" as const, key });
    const photoCloth = { garmentId: "tee", atlas: ref("a"), base: "#ffffff", seen: { front: true, back: false, sleeves: true }, marks: {} }, print = { image: ref("p"), side: "front" as const, x: 0.5, y: 0.3, scale: 0.4, rotate: 0, repeat: false };
    const closet = [own("mine", "tee", { photoCloth }), own("other", "jeans", { photoCloth })], jobs = [{ id: "job", draft: { item: { print } } }] as unknown as Parameters<typeof s.stageCloth>[2];
    const r = s.stageCloth([{ garmentId: "tee", closetItemId: "mine" }, { garmentId: "jeans", closetItemId: "other" }, { garmentId: "jacket", closetItemId: "job" }, { garmentId: "watch" }], closet, jobs);
    expect(r).toEqual({ tee: { photoCloth }, jacket: { print } }); expect(r.tee.photoCloth).toBe(photoCloth);
  });

  it("loads a picture from this device or from its signed address", async () => {
    const s = await open(), { setRemoteResolver } = await import("@/state/blobs"), far = { kind: "remote", path: "u/x.webp" } as import("@/contracts").BlobRef;
    expect(await (await s.loadBlob(await s.putBlob(new Blob(["here"]))))?.text()).toBe("here");
    expect(await s.loadBlob(far)).toBeUndefined();
    setRemoteResolver(async (p) => `https://files.test/${p}`);
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("far")).mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await (await s.loadBlob(far))?.text()).toBe("far"); expect(fetched.mock.calls[0][0]).toBe("https://files.test/u/x.webp");
    await expect(s.loadBlob(far)).rejects.toThrow();
    fetched.mockRestore();
  });
});
