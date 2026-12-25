import { BufferGeometry, Skeleton, type Material, type Mesh } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GarmentDef, OutfitItem, Slot } from "@/contracts";
import type { FigureBody } from "../types";
import type { GarmentAsset } from "./load";

const files = new Map<string, { give: (a: GarmentAsset) => void; fail: (e: Error) => void }>(), released: string[] = [];
const state = vi.hoisted(() => ({ byId: {} as Record<string, unknown> }));
vi.mock("@/state/garments", () => ({ getGarments: () => Promise.resolve(state) }));
vi.mock("./load", () => ({
  acquireGarment: (url: string) => new Promise((give, fail) => { files.set(url, { give, fail }); }),
  releaseGarment: (url: string) => { released.push(url); },
}));
vi.mock("../photo", () => ({ clothOf: () => undefined, dressMade: () => undefined, PhotoWear: class { set = () => Promise.resolve(false); dispose = () => undefined; } }));
vi.mock(import("./materials"), async (real) => ({ ...(await real()), dressMaterial: () => Promise.resolve() }));
const { createWardrobe } = await import("./index");

/** One triangle that covers the only three points of the body. */
const asset = (): GarmentAsset => {
  const shape = {
    base: new Float32Array([0, 0, 0.1, 1, 0, 0.1, 0, 1, 0.1]), morphs: {}, bindIdx: [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], bindWt: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    weld: [0, 1, 2], anchor: [0, 1, 2], index: [0, 1, 2],
  };
  return { parts: [{ slot: "main", shape, source: new BufferGeometry(), low: null }], hides: new Uint8Array([1, 1, 1]), covers: null, vertexCount: 3, rigid: false };
};
const def = (id: string, slot: Slot, layer: number): GarmentDef => ({
  id, name: id, label: id, slot, type: id, glb: `${id}.glb`, thumb: null, fabric: "cotton-jersey" as GarmentDef["fabric"], fabrics: [], colors: [{ id: "a", name: "a", hex: "#808080" }], defaultColor: "a",
  defaultFit: "regular", fits: ["regular"], controls: [], layer, tags: [], warmth: 1, breathable: true, formality: 1, estimatePHP: [1, 2],
});
const item = (garmentId: string): OutfitItem => ({ garmentId, colorId: "a", fabric: "cotton-jersey" as OutfitItem["fabric"], fit: "regular", controls: {} });
const body = (): FigureBody => ({ skeleton: new Skeleton([], []), rest: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), delta: new Float32Array(9), joints: new Float32Array(), triangles: new Uint16Array([0, 1, 2]) });

const make = () => createWardrobe(body(), { invalidate: () => undefined, onHidden: () => undefined, anisotropy: 1, reducedMotion: false });
const seen = (w: ReturnType<typeof make>) => Object.fromEntries(w.group.children.map((g) => [g.userData.garmentId as string, ((g.children[0] as Mesh).material as Material).opacity]));
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16));
  vi.stubGlobal("cancelAnimationFrame", (n: number) => clearTimeout(n));
  files.clear(); released.length = 0;
  state.byId = Object.fromEntries([def("tee", "top", 1), def("shirt", "top", 1), def("jeans", "bottom", 3), def("jacket", "outerwear", 5)].map((g) => [g.id, g]));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
/** Wears these and lets everything finish. */
async function wearing(w: ReturnType<typeof make>, ...ids: string[]) {
  const done = w.update(ids.map(item));
  await wait(1);
  for (const id of ids) files.get(`${id}.glb`)?.give(asset());
  await wait(1000); await done;
}

describe("changing clothes", () => {
  it("shows each garment as soon as it is ready", async () => {
    const w = make(), done = w.update(["tee", "jeans"].map(item)), end = vi.fn();
    void done.then(end);
    await wait(1); files.get("jeans.glb")?.give(asset()); await wait(400);
    expect(seen(w)).toEqual({ jeans: 1 });
    expect(end).not.toHaveBeenCalled();
    files.get("tee.glb")?.give(asset()); await wait(400);
    expect(seen(w)).toEqual({ jeans: 1, tee: 1 });
    expect(end).toHaveBeenCalled();
  });
  it("keeps the old garment, and the skin under it out of sight, until its replacement is ready", async () => {
    const w = make();
    await wearing(w, "tee");
    const done = w.update([item("shirt")]);
    await wait(3000);
    expect(seen(w)).toEqual({ tee: 1 });
    expect([...w.hidden]).toEqual([1, 1, 1]);
    files.get("shirt.glb")?.give(asset()); await wait(400); await done;
    expect(seen(w)).toEqual({ shirt: 1 });
    expect(released).toEqual(["tee.glb"]);
  });
  it("takes a garment off at once, also while another one loads", async () => {
    const w = make();
    await wearing(w, "tee", "jacket");
    const done = w.update(["tee", "jeans"].map(item));
    await wait(60);
    expect(seen(w).jacket).toBeLessThan(1);
    await wait(300);
    expect(seen(w)).toEqual({ tee: 1 });
    files.get("jeans.glb")?.give(asset()); await wait(400); await done;
    expect(seen(w)).toEqual({ tee: 1, jeans: 1 });
  });
  it("hides skin only under clothes that are solid", async () => {
    const w = make();
    await wearing(w, "jeans");
    void w.update([]); await wait(1);
    expect([...w.hidden]).toEqual([0, 0, 0]);
    await wait(400);
    void w.update([item("jeans")]); await wait(1);
    expect([...w.hidden]).toEqual([0, 0, 0]);
  });
  it("changes to a new shape of the same garment without a gap", async () => {
    const w = make();
    await wearing(w, "shirt");
    state.byId = { shirt: { ...def("shirt", "top", 1), glb: "shirt-2.glb" } };
    const done = w.update([item("shirt")]);
    await wait(500); expect(seen(w)).toEqual({ shirt: 1 });
    files.get("shirt-2.glb")?.give(asset()); await wait(400); await done;
    expect(seen(w)).toEqual({ shirt: 1 }); expect(released).toEqual(["shirt.glb"]);
  });
  it("still shows the others when one cannot be loaded, and says so", async () => {
    const w = make(), log = vi.spyOn(console, "error").mockImplementation(() => undefined), done = w.update(["tee", "jeans"].map(item)), bad = vi.fn();
    done.catch(bad);
    await wait(1); files.get("tee.glb")?.fail(new Error("gone")); files.get("jeans.glb")?.give(asset()); await wait(400);
    expect(seen(w)).toEqual({ jeans: 1 }); expect(bad).toHaveBeenCalled();
    log.mockRestore();
  });
  it("gives everything back that a newer change made useless", async () => {
    const w = make();
    void w.update([item("shirt")]); await wait(1);
    void w.update([item("tee")]); await wait(1);
    files.get("shirt.glb")?.give(asset()); files.get("tee.glb")?.give(asset()); await wait(400);
    expect(seen(w)).toEqual({ tee: 1 }); expect(released).toEqual(["shirt.glb"]);
    w.dispose(); expect(released).toEqual(["shirt.glb", "tee.glb"]);
  });
  it("finishes the fade when frames are stamped before the work of the last one ended", async () => {
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now() - 20), 16));
    const w = make(), done = w.update(["tee", "jeans"].map(item)), end = vi.fn();
    void done.then(end);
    await wait(1); files.get("jeans.glb")?.give(asset()); await wait(10);
    files.get("tee.glb")?.give(asset()); await wait(20);
    expect(seen(w).tee).toBeGreaterThanOrEqual(0);
    await wait(600);
    expect(seen(w)).toEqual({ jeans: 1, tee: 1 });
    expect(end).toHaveBeenCalled();
  });
});
