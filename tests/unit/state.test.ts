import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { createStore, get, set as put } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_LOOKS } from "@/data/looks";
import { mergeLibrary } from "@/lib/merge";
import { byId } from "./fixtures";

let page: typeof import("@/state") | undefined;
/** A fresh page: new modules, same browser storage. */
async function open(o: { closeLast?: boolean } = {}) {
  if (o.closeLast !== false) await page?.flushAll();
  vi.resetModules();
  const s = await import("@/state");
  page = s;
  const { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  return s;
}
/** Every test gets its own storage, so a tab left over from the last one cannot write into this one. */
const wipe = () => { page = undefined; globalThis.indexedDB = new IDBFactory(); };
const names = (s: Awaited<ReturnType<typeof open>>) => s.useStudio.getState().outfit.items.map((i) => i.garmentId);

describe("studio", () => {
  beforeEach(wipe);
  it("opens on Brown Study, clean", async () => {
    const s = (await open()).useStudio.getState();
    expect(s.outfit.name).toBe("Brown Study");
    expect(s).toMatchObject({ dirty: false, past: [] });
  });
  it("makes one undo step out of a drag, and none out of a drag that ends where it began", async () => {
    const { useStudio } = await open(), s = useStudio.getState();
    s.begin(); for (let v = 173; v <= 190; v++) s.setMeasure("height", v); s.commit();
    expect(useStudio.getState().past).toHaveLength(1);
    s.undo(); expect(useStudio.getState().body.measurements.height).toBe(172);
    s.redo(); expect(useStudio.getState().body.measurements.height).toBe(190);
    const n = useStudio.getState().past.length;
    s.begin(); s.commit(); expect(useStudio.getState().past).toHaveLength(n);
    s.begin(); s.setPose("walk"); s.cancel(); expect(useStudio.getState().outfit.pose).toBe("pocket");
  });
  it("joins quick keyboard steps on one control but not on two", async () => {
    const { useStudio } = await open(), s = useStudio.getState();
    s.setMeasure("waist", 75); s.setMeasure("waist", 76); s.setMeasure("hip", 99);
    expect(useStudio.getState().past).toHaveLength(2);
  });
  it("saves, survives a reload and reopens", async () => {
    let s = await open();
    s.useStudio.getState().wear(byId.trousers); s.useStudio.getState().patchItem("trousers", { colorId: "black", fit: "oversized" });
    expect(s.useStudio.getState().dirty).toBe(true);
    const look = s.useStudio.getState().save({ name: "Mine" });
    expect(look).toMatchObject({ number: 9, source: { kind: "remix", id: "starter-001" } });
    expect(s.useStudio.getState().dirty).toBe(false);
    s.useStudio.getState().load(STARTER_LOOKS[2]);
    await s.flushAll();
    s = await open();
    expect(s.useStudio.getState().outfit.name).toBe("Midnight Archive");
    s.useStudio.getState().load(s.useLibrary.getState().looks[0]);
    expect(names(s)).toContain("trousers");
    expect(s.useStudio.getState().outfit.items.find((i) => i.garmentId === "trousers")).toMatchObject({ colorId: "black", fit: "oversized" });
    s.useStudio.getState().setPose("walk"); s.useStudio.getState().save();
    expect(s.useLibrary.getState().looks).toHaveLength(1);
    s.useStudio.getState().save({ asNew: true, name: "Second" });
    expect(s.useLibrary.getState().looks.map((l) => l.number)).toEqual([10, 9]);
  });
  it("keeps the body in the library, and undo crosses a profile switch", async () => {
    const { useStudio, useLibrary } = await open();
    useStudio.getState().setMeasure("height", 180);
    expect(useLibrary.getState().profiles[0].measurements.height).toBe(180);
    const p = useLibrary.getState().addProfile("Tall", useStudio.getState().body);
    expect(useStudio.getState().body.id).toBe(p.id);
    useStudio.getState().setMeasure("height", 195);
    expect(useLibrary.getState().profiles.map((x) => x.measurements.height)).toEqual([180, 195]);
    useLibrary.getState().setActiveProfile("body-default");
    expect(useStudio.getState().body.measurements.height).toBe(180);
    useStudio.getState().undo();
    expect(useStudio.getState().body.id).toBe(p.id);
    expect(useLibrary.getState().activeProfileId).toBe(p.id);
  });
  it("restores a named version", async () => {
    const { useStudio } = await open(), s = useStudio.getState();
    const v = s.saveVersion("Before"); s.setPose("walk"); s.restoreVersion(v.id);
    expect(useStudio.getState().outfit.pose).toBe("pocket");
  });
});

describe("wardrobe", () => {
  beforeEach(wipe);
  /** Dressed in tee, jeans, jacket and watch, with the rail open on tops. */
  async function browse() {
    const s = await open(), w = await import("@/state/wardrobe"), { stageItems } = await import("@/lib/wardrobe"), { makeItem } = await import("@/lib/outfit");
    s.useStudio.getState().applyItems(["tee", "jeans", "jacket", "watch"].map((id) => makeItem(byId[id])), { ignoreLocks: true });
    w.useWardrobe.getState().openAt("top");
    const shown = () => stageItems(s.useStudio.getState().outfit.items, w.useWardrobe.getState(), byId);
    return { ...s, W: w.useWardrobe, w: w.useWardrobe.getState(), shown, ids: () => shown().map((i) => i.garmentId), steps: () => s.useStudio.getState().past.length };
  }
  it("opens on what is worn, and remembers the display per category", async () => {
    const { w, W } = await browse();
    expect(W.getState()).toMatchObject({ open: true, focusId: "tee", index: 0, display: "rack", preview: null });
    w.setDisplay("compact"); w.openAt("bottom"); expect(W.getState()).toMatchObject({ display: "float", focusId: "jeans" });
    w.openAt("top", "linen"); expect(W.getState()).toMatchObject({ display: "compact", focusId: "linen", index: 2 });
  });
  it("never writes a preview to the outfit", async () => {
    const { w, W, useStudio, ids, steps } = await browse(), before = useStudio.getState(), n = steps();
    w.focus("sweat"); w.tryOn("sweat", { colorId: "black" }); w.focus("linen"); w.setCompare(true); w.setCompare(false); w.setPeek("hide");
    expect(ids()).toEqual(["linen", "jeans", "watch"]);
    w.setPeek(null); w.startDrag("sweat", 1, 1); w.moveDrag(2, 2, "bottom"); expect(w.drop()).toBe(false);
    expect(useStudio.getState().outfit).toBe(before.outfit);
    expect(steps()).toBe(n);
    w.close(); expect(W.getState()).toMatchObject({ preview: null, focusId: null, open: false });
    expect(ids()).toEqual(["tee", "jeans", "jacket", "watch"]);
  });
  it("shows the original while compare is held, then the same preview", async () => {
    const { w, ids } = await browse();
    w.focus("linen"); w.setCompare(true); expect(ids()).toContain("tee");
    w.setCompare(false); expect(ids()).toContain("linen"); expect(ids()).toContain("jacket");
  });
  it("peeks at the shirt and restores the jacket as it was", async () => {
    const { w, shown, useStudio } = await browse(), jacket = () => shown().find((i) => i.garmentId === "jacket");
    const before = jacket();
    w.setPeek("open"); expect(jacket()?.controls.open).toBe(1);
    w.setPeek("hide"); expect(jacket()).toBeUndefined();
    w.openAt("bottom"); expect(jacket()).toBe(before);
    expect(useStudio.getState().outfit.items).toContain(before);
  });
  it("wears in one undo step, keeps every other piece, and undo clears a new preview", async () => {
    const { w, W, ids, steps, useStudio } = await browse(), n = steps();
    w.focus("linen"); w.tryOn("linen", { colorId: "black" }); w.tryOn("linen", { fit: "oversized" });
    expect(w.wear()).toBe(true);
    expect(steps()).toBe(n + 1); expect(W.getState().preview).toBeNull();
    expect(useStudio.getState().outfit.items.find((i) => i.garmentId === "linen")).toMatchObject({ colorId: "black", fit: "oversized" });
    w.focus("sweat"); useStudio.getState().undo();
    expect(ids()).toEqual(["tee", "jeans", "jacket", "watch"]);
    useStudio.getState().redo(); expect(ids()).toContain("linen");
  });
  it("does not spend an undo step on what is already worn", async () => {
    const { w, steps } = await browse(), n = steps();
    expect(w.wear()).toBe(false); w.wear("tee"); expect(steps()).toBe(n);
  });
  it("wears a garment dropped on its own region", async () => {
    const { w, W, ids, steps } = await browse(), n = steps();
    w.startDrag("sweat", 0, 0); w.moveDrag(5, 5, "top"); expect(w.drop()).toBe(true);
    expect(ids()).toContain("sweat"); expect(steps()).toBe(n + 1); expect(W.getState().drag).toBeNull();
  });
  it("remembers favourites, fits and earlier combinations after a reload, but not the preview", async () => {
    const { w, flushAll } = await browse();
    w.toggleFavorite("linen"); w.tryOn("linen", { fit: "relaxed" }); w.wear(); w.focus("sweat"); await flushAll();
    const s = await open(), now = s.useWardrobe.getState();
    expect(now).toMatchObject({ favorites: ["linen"], preview: null, open: false, memory: { linen: { fit: "relaxed" } } });
    now.rewear(now.recent[0]); expect(names(s)).toEqual(["tee", "jeans", "jacket", "watch"]);
  });
});

describe("layers, studios and racks", () => {
  beforeEach(wipe);
  it("sets a studio in one undo step", async () => {
    const { useStudio } = await open(), s = useStudio.getState();
    s.setStudio("graphite"); expect(useStudio.getState()).toMatchObject({ scene: "graphite", outfit: { appearance: "carbon" } });
    s.setStudio("graphite"); expect(useStudio.getState().past).toHaveLength(1);
    s.undo(); expect(useStudio.getState()).toMatchObject({ scene: null, outfit: { appearance: "porcelain" } });
  });
  it("previews and wears a layered top without taking the first off", async () => {
    const s = await open(), W = s.useWardrobe, { makeItem } = await import("@/lib/outfit"), { stageItems } = await import("@/lib/wardrobe");
    s.useStudio.getState().applyItems([makeItem(byId.tee), makeItem(byId.jeans)], { ignoreLocks: true });
    W.getState().openAt("top"); W.getState().setLayering(true); W.getState().focus("linen");
    expect(stageItems(s.useStudio.getState().outfit.items, W.getState(), byId).map((i) => i.garmentId)).toEqual(expect.arrayContaining(["tee", "linen"]));
    expect(names(s)).not.toContain("linen");
    W.getState().wear(); expect(names(s).filter((n) => n !== "jeans")).toEqual(["tee", "linen"]);
    s.useStudio.getState().moveLayer("linen", -1); expect(names(s).filter((n) => n !== "jeans")).toEqual(["linen", "tee"]);
    s.useStudio.getState().undo(); s.useStudio.getState().undo(); expect(names(s)).not.toContain("linen");
  });
  it("hangs favourites from every category on one rack, and only owned clothes on the owned one", async () => {
    const s = await open(), W = s.useWardrobe, rack = () => s.currentRack().map((g) => g.id);
    ["sneakers", "tee", "jacket"].forEach(W.getState().toggleFavorite);
    W.getState().openAt("top"); W.getState().setRack("favorites");
    expect(rack()).toEqual(["jacket", "tee", "sneakers"]); expect(W.getState().focusId).toBe("jacket");
    W.getState().openAt("bottom"); expect(W.getState().rack).toBe("all");
    s.useLibrary.getState().addClosetItem({ name: "Mine", slot: "bottom", type: "x", colors: [], season: [], occasions: [], garmentId: "trousers" });
    W.getState().setRack("owned"); expect(rack()).toEqual(["trousers"]);
  });
});

describe("look rotation", () => {
  beforeEach(wipe);
  it("lines up looks by number, steps without wrapping and reports progress", async () => {
    const s = await open(), R = s.useRotation;
    R.getState().openAt(); expect(R.getState()).toMatchObject({ index: 0, open: true }); expect(R.getState().ids).toHaveLength(8);
    R.getState().previous(); expect(R.getState().index).toBe(0);
    R.getState().setIndex(1.4); R.getState().next(); expect(R.getState().index).toBe(2);
    expect(s.rotationProgress(s.rotationLooks(), 2)).toEqual({ position: 3, total: 8, label: "003", fraction: 2 / 7 });
    R.getState().setIndex(99); R.getState().next(); expect(R.getState().index).toBe(7);
    expect(s.rotationProgress([], 0)).toEqual({ position: 0, total: 0, label: "", fraction: 0 });
  });
  it("browses without touching the studio, then edits the front look", async () => {
    const s = await open(), R = s.useRotation, before = s.useStudio.getState().outfit;
    R.getState().openAt({ source: { kind: "collection", id: "forme-cebu" } }); R.getState().goTo("starter-005");
    expect(s.useStudio.getState().outfit).toBe(before);
    expect(R.getState().edit()).toBe(true); expect(s.useStudio.getState().outfit.name).toBe("Quiet Sunday");
    s.useStudio.getState().undo(); expect(s.useStudio.getState().outfit).toBe(before);
  });
  it("shows unsaved changes and does not lose them on edit", async () => {
    const s = await open(); s.useStudio.getState().wear(byId.trousers);
    s.useRotation.getState().openAt();
    expect(s.rotationLooks()[0].items.map((i) => i.garmentId)).toContain("trousers");
    s.useRotation.getState().edit(); expect(names(s)).toContain("trousers"); expect(s.useStudio.getState().dirty).toBe(true);
  });
  it("drops a look that is deleted while open", async () => {
    const s = await open(), look = s.useStudio.getState().save({ asNew: true }); s.useStudio.getState().load(STARTER_LOOKS[1]);
    s.useRotation.getState().openAt({ lookId: look.id }); expect(s.useRotation.getState().index).toBe(8);
    s.useLibrary.getState().removeLook(look.id); expect(s.useRotation.getState()).toMatchObject({ index: 7 }); expect(s.useRotation.getState().ids).toHaveLength(8);
  });
});

describe("lens", () => {
  it("never reaches the outfit or its undo history", async () => {
    const s = await open(), before = s.useStudio.getState();
    s.useLens.getState().setSilhouette(true); s.useLens.getState().setHour(30);
    expect(s.useLens.getState()).toMatchObject({ hour: 24, silhouette: true });
    expect(s.useStudio.getState()).toBe(before);
    s.useLens.getState().reset(); expect(s.useLens.getState()).toMatchObject({ hour: null, silhouette: false });
  });
});

describe("library", () => {
  beforeEach(wipe);
  it("logs wear once per item and takes it back", async () => {
    const { useLibrary } = await open(), l = useLibrary.getState();
    const c = l.addClosetItem({ name: "Tee", slot: "top", type: "T-shirt", colors: [], season: [], occasions: [] });
    const e = l.logWear({ closetItemIds: [c.id, c.id], date: "2026-05-01" });
    expect(useLibrary.getState().closet[0]).toMatchObject({ worn: ["2026-05-01"], laundry: "clean" });
    l.removeWear(e.id); expect(useLibrary.getState().closet[0].worn).toEqual([]);
  });
  it("marks what was worn today, and leaves the basket alone", async () => {
    const { useLibrary } = await open(), l = useLibrary.getState(), tee = { name: "Tee", slot: "top" as const, type: "T-shirt", colors: [], season: [], occasions: [] };
    const a = l.addClosetItem(tee), b = l.addClosetItem({ ...tee, laundry: "washing" });
    l.logWear({ closetItemIds: [a.id, b.id] });
    const state = (id: string) => useLibrary.getState().closet.find((c) => c.id === id);
    expect(state(a.id)).toMatchObject({ laundry: "worn", worn: [expect.any(String)] }); expect(state(a.id)?.laundryAt).toBeTruthy();
    expect(state(b.id)).toMatchObject({ laundry: "washing", worn: [expect.any(String)] });
  });
  it("undoes a removal", async () => {
    const { useLibrary } = await open(), l = useLibrary.getState();
    const c = l.addCollection("Travel", ["starter-001", "starter-002"]);
    l.moveInCollection(c.id, 0, 1); expect(useLibrary.getState().collections[0].lookIds).toEqual(["starter-002", "starter-001"]);
    const undo = l.removeCollection(c.id);
    expect(useLibrary.getState().deleted[c.id]).toBeTruthy();
    undo(); expect(useLibrary.getState()).toMatchObject({ deleted: {}, collections: [{ id: c.id }] });
  });
  it("merges two copies: newest edit wins, deletions stay deleted", async () => {
    const { useLibrary, pickLibrary } = await open(), base = pickLibrary(useLibrary.getState());
    const c = (name: string, at: string) => ({ id: "c", name, lookIds: [], createdAt: "2026-01-01", updatedAt: at });
    const a = { ...base, collections: [c("old", "2026-01-02")] }, b = { ...base, collections: [c("new", "2026-01-03")] };
    expect(mergeLibrary(a, b).collections[0].name).toBe("new");
    expect(mergeLibrary(b, a).collections[0].name).toBe("new");
    expect(mergeLibrary({ ...a, collections: [], deleted: { c: "2026-01-04" } }, b).collections).toEqual([]);
  });
});

describe("persistence", () => {
  beforeEach(wipe);
  const db = () => createStore("forme", "state");
  it("drops one damaged record, keeps the rest and keeps a backup", async () => {
    let s = await open();
    s.useLibrary.getState().addCollection("Good"); await s.flushAll();
    const env = await get<{ data: { collections: unknown[] } }>("library", db());
    env!.data.collections.push({ id: 5 }); await put("library", env, db());
    s = await open();
    expect(s.useLibrary.getState().collections.map((c) => c.name)).toEqual(["Good"]);
    expect(s.usePersistStatus.getState().recovered).toBe(1);
  });
  it("saves what was still unsaved when the page closed", async () => {
    const box = new Map<string, string>(), pagehide: (() => void)[] = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
    vi.stubGlobal("window", { addEventListener: (t: string, f: () => void) => { if (t === "pagehide") pagehide.push(f); } });
    try {
      const s = await open();
      s.useLibrary.getState().addCollection("Early"); await s.flushAll();
      const stale = await get("library", db());
      s.useLibrary.getState().addCollection("Late");
      pagehide.forEach((f) => f());
      expect([...box.keys()]).toContain("forme:pending:library");
      const text = box.get("forme:pending:library")!;
      await s.flushAll(); expect(box.size).toBe(0);
      // The browser killed the write: storage has the old copy, the pending one is still there.
      await put("library", stale, db()); box.set("forme:pending:library", text);
      const names = (await open()).useLibrary.getState().collections.map((c) => c.name).sort();
      expect(names).toEqual(["Early", "Late"]);
      await page!.flushAll(); expect(box.size).toBe(0);
      expect(JSON.stringify(await get("library", db()))).toContain("Late");
    } finally { vi.unstubAllGlobals(); }
  });
  it("stops saving when another tab moves to a newer version", async () => {
    const s = await open(), future = { v: 99, savedAt: "", data: {} };
    await put("library", future, db());
    s.useLibrary.getState().addCollection("X"); await s.flushAll();
    expect(await get("library", db())).toEqual(future);
    expect(s.usePersistStatus.getState().stores.library).toBe("newer-version");
  });
  it("keeps changes made in two tabs at the same moment", async () => {
    const a = await open(), b = await open({ closeLast: false });
    b.useLibrary.getState().addCollection("From B");
    a.useLibrary.getState().addCollection("From A"); await a.flushAll();
    const both = ["From A", "From B"], names = (s: typeof a) => s.useLibrary.getState().collections.map((c) => c.name).sort();
    await vi.waitFor(() => { expect(names(a)).toEqual(both); expect(names(b)).toEqual(both); }, 3000);
    await b.flushAll();
    expect(names(await open())).toEqual(both);
  });
  it("never overwrites data from a newer version", async () => {
    const future = { v: 99, savedAt: "", data: { hello: 1 } };
    await put("library", future, db());
    const s = await open();
    s.useLibrary.getState().addCollection("X"); await s.flushAll();
    expect(await get("library", db())).toEqual(future);
    expect(s.usePersistStatus.getState().stores.library).toBe("newer-version");
  });
});

describe("settings", () => {
  beforeEach(wipe);
  const save = (data: object) => put("prefs", { v: 1, savedAt: "2026-12-25T10:00:00.000Z", data }, createStore("forme", "state"));
  const old = { units: "imperial", currency: "PHP", motion: "reduced", weather: false, city: null, budget: 3000, introSeen: true, photoConsentAt: null };
  it.each([["high", "ultra"], ["low", "performance"], ["balanced", "balanced"], ["auto", "auto"], ["odd", "auto"], [undefined, "auto"]])("reads the old quality %s as %s and keeps the rest", async (was, now) => {
    await save({ ...old, quality: was });
    expect((await open()).usePrefs.getState()).toMatchObject({ units: "imperial", motion: "reduced", budget: 3000, quality: now, textures: "auto", batterySaver: false, dataSaver: false });
  });
  it("keeps the graphics settings after a reload", async () => {
    const mine = { quality: "ultra", textures: "high", batterySaver: true, dataSaver: true, motion: "minimal" } as const;
    (await open()).usePrefs.getState().setPrefs(mine);
    expect((await open()).usePrefs.getState()).toMatchObject(mine);
  });
});
