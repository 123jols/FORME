import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { createStore, del, get, set as put } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newShadow } from "@/lib/sync/diff";
import { byId } from "./fixtures";

/** Two windows of one browser, used by one person after another. Storage is shared, memory is not. */
let box: Map<string, string>;
const db = () => createStore("forme", "state");
/** The note of the sync code: whose data this browser holds. */
const belongsTo = (user: string) => put("sync", newShadow(user), db());
async function open() {
  vi.resetModules();
  const hide: (() => void)[] = [], reload = vi.fn(), window = { addEventListener: (t: string, f: () => void) => { if (t === "pagehide") hide.push(f); }, location: { reload } };
  // Without messages between windows: a sleeping one gets them late.
  for (const [k, v] of Object.entries({
    BroadcastChannel: undefined, window,
    localStorage: new Proxy({ getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }, {
      ownKeys: () => [...box.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    }),
  })) vi.stubGlobal(k, v);
  const s = await import("@/state"), { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  return {
    ...s, reload, /** The one global window is this one again. */ front: () => vi.stubGlobal("window", window), close: () => hide.forEach((f) => f()), add: (name: string) => s.useLibrary.getState().addCollection(name),
    names: () => s.useLibrary.getState().collections.map((c) => c.name).sort(),
  };
}
const stored = async () => JSON.stringify([await Promise.all(["library", "studio", "rack", "wardrobe", "prefs", "shop"].map((k) => get(k, db()))), [...box]]);
const fresh = () => { box = new Map(); globalThis.indexedDB = new IDBFactory(); };

describe("one browser, two people", () => {
  beforeEach(fresh);
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([["signed in", "ana"], ["a guest", null]])("a window left open by Ana, %s, writes nothing into Ben's storage and loads again", async (_, ana) => {
    if (ana) await belongsTo(ana);
    const old = await open(); old.add("Ana 1"); await old.flushAll();
    await (await open()).eraseLocalData();
    await belongsTo("ben");
    const ben = await open(); ben.add("Ben 1"); await ben.flushAll();
    old.front(); old.add("Ana 2"); old.useStudio.getState().setOutfit({ name: "Ana 3" }); await old.flushAll();
    expect(await stored()).not.toContain("Ana"); expect(old.reload).toHaveBeenCalledTimes(1);
    old.add("Ana 4"); old.close(); await old.flushAll();
    expect(await stored()).not.toContain("Ana");
    ben.front(); ben.add("Ben 2"); await ben.flushAll(); expect(ben.reload).not.toHaveBeenCalled();
    expect((await open()).names()).toEqual(["Ben 1", "Ben 2"]);
  });
  it("nor into an erased browser that nobody signed in to", async () => {
    const old = await open(); old.add("Ana 1"); await old.flushAll();
    await (await open()).eraseLocalData();
    old.add("Ana 2"); await old.flushAll();
    expect(await stored()).not.toContain("Ana"); expect((await open()).names()).toEqual([]);
  });
  it("nor by closing with an unsaved change", async () => {
    await belongsTo("ana");
    const old = await open(); old.add("Ana 1"); await old.flushAll();
    await (await open()).eraseLocalData(); await belongsTo("ben");
    old.add("Ana 2"); old.close();
    // The browser ended the page before its write: only the note for the next page is left.
    const left = new Map(box); expect([...left.keys()]).toContain("forme:pending:library"); await old.flushAll(); box = left;
    const next = await open(); expect(next.names()).toEqual([]); await next.flushAll(); expect(await stored()).not.toContain("Ana");
  });
  it("keeps no picture from it either", async () => {
    const old = await open(); await old.putBlob(new Blob(["x"]), "img-1");
    await (await open()).eraseLocalData();
    await expect(old.putBlob(new Blob(["x"]), "img-2")).rejects.toThrow(); expect(await old.readBlob("img-2")).toBeUndefined();
  });
});

describe("one browser, one person", () => {
  beforeEach(fresh);
  afterEach(() => { vi.unstubAllGlobals(); });

  it("keeps an edit in a second window when a guest signs in, or deletes the account and stays a guest", async () => {
    const a = await open(), b = await open();
    a.add("One"); await a.flushAll(); await belongsTo("ana");
    b.add("Two"); await b.flushAll(); expect(b.reload).not.toHaveBeenCalled();
    await del("sync", db()); a.add("Three"); await a.flushAll(); expect(a.reload).not.toHaveBeenCalled();
    expect((await open()).names()).toEqual(["One", "Three", "Two"]);
  });
  it("still takes over what the version before left unsaved", async () => {
    const a = await open(); a.add("Early"); await a.flushAll();
    const early = (await get<{ data: { collections: { id: string; name: string }[] } }>("library", db()))!;
    const late = { ...early, savedAt: "2099-01-01T00:00:00.000Z", data: { ...early.data, collections: [...early.data.collections, { ...early.data.collections[0], id: "late", name: "Late" }] } };
    box.set("forme:pending:library", JSON.stringify(late));
    expect((await open()).names()).toEqual(["Early", "Late"]);
  });
});
