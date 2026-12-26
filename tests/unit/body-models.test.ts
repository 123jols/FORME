import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { IDBFactory } from "fake-indexeddb";
import { createStore, get, set as put } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BodyProfile, SilhouetteId } from "@/contracts";
import { DEFAULT_MEASUREMENTS, DEFAULT_PROFILE, EXTRA_MEASURES, MODELS, REGIONS, SHAPES, SOLVED } from "@/data/body";
import { bodyValue, estimate, isSet, measuresFor, modelOf, resetBody, resolveBody, withMeasurement, withModel, withoutOverride, withShape, withSilhouette } from "@/lib/body";
import { bodyProfileSchema, parseLibrary } from "@/state/schema";
import { parseBody, withModels } from "@/three/body/data";
import { createSolver } from "@/three/body/solver";
import { byId } from "./fixtures";

const dir = join(process.cwd(), "public/assets/body");
const text = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")), bin = (f: string) => new Uint8Array(gunzipSync(readFileSync(join(dir, f))));
// With the models file, as the app loads it. Without it the solver falls back to the male body.
const data = withModels(parseBody(text("body.json"), bin("body.bin.gz").buffer), text("models.json"), bin("models.bin.gz"));
const female = withModel(DEFAULT_PROFILE, "female"), ids = MODELS.map((m) => m.id);

describe("mannequins to start from", () => {
  it("starts male on the mannequin FORME always had", () => {
    const m = withModel(DEFAULT_PROFILE, "male");
    expect(m).toEqual({ ...DEFAULT_PROFILE, model: "male" });
    expect(female.measurements).toMatchObject({ height: 162, weight: 56, proportion: 1 }); expect(modelOf(DEFAULT_PROFILE)).toBe("male");
    expect(female.measurements.hip - female.measurements.waist).toBeGreaterThan(m.measurements.hip - m.measurements.waist);
  });
  it("starts near the women measured at that size, and as heavy as asked", () => {
    const at = (b: BodyProfile, h: number, w: number) => withMeasurement(withMeasurement(b, "height", h), "weight", w), { measurements: m } = at(female, 162, 56);
    for (const [k, cm] of [["chest", 86.7], ["hip", 94.4], ["thigh", 55.6], ["calf", 34.8]] as const) expect(Math.abs(m[k] - cm), k).toBeLessThan(1.5);
    for (const b of [at(female, 162, 56), at(female, 168, 60), at(withModel(DEFAULT_PROFILE, "neutral"), 162, 56)]) { const solver = createSolver(data); expect(Math.abs(solver.measure(solver.solve(b.measurements, b.model), b.model).weight - b.measurements.weight)).toBeLessThan(1); }
  });
  it("keeps what was set when the mannequin or the shape changes", () => {
    let b = withMeasurement(withMeasurement(withMeasurement(female, "height", 158), "weight", 60), "waist", 71);
    b = withShape(b, "pear"); expect(b.measurements).toMatchObject({ height: 158, weight: 60, waist: 71 }); expect(b.silhouette).toBe("pear");
    b = withModel(b, "neutral"); expect(b).toMatchObject({ model: "neutral", silhouette: "relaxed", overrides: ["height", "weight", "waist"] }); expect(b.measurements).toMatchObject({ height: 158, weight: 60, waist: 71, proportion: 0.5 });
    expect(withoutOverride(b, "weight").measurements.weight).toBe(53.5);
  });
  it("draws two people with one height and weight differently", () => {
    const base = withMeasurement(withMeasurement(female, "height", 165), "weight", 62), a = withMeasurement(withMeasurement(base, "waist", 66), "hip", 102), b = withMeasurement(withMeasurement(base, "waist", 78), "hip", 92);
    const solver = createSolver(data), x = solver.measure(solver.solve(a.measurements, "female"), "female"), y = solver.measure(solver.solve(b.measurements, "female"), "female");
    expect(x.height).toBeCloseTo(y.height, 0); expect(y.waist - x.waist).toBeGreaterThan(10); expect(x.hip - y.hip).toBeGreaterThan(8);
  });
  it("offers shapes the solver can really build", () => {
    const bad: string[] = [];
    for (const m of ids) for (const s of SHAPES[m]) for (const h of [150, 165, 182]) {
      const b = withShape(withMeasurement(withModel(DEFAULT_PROFILE, m), "height", h), s.id).measurements, solver = createSolver(data), got = solver.measure(solver.solve(b, m), m);
      for (const k of ["height", "shoulder", "chest", "waist", "hip", "thigh", "calf", "neck", "arm", "leg", "inseam", "torso"] as const) if (Math.abs(got[k] - b[k]) > 1.5) bad.push(`${m} ${s.id} ${h} ${k}: want ${b[k]}, got ${got[k].toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  });
  it("makes every shape of a mannequin a different body", () => {
    for (const m of ids) { const all = SHAPES[m].filter((s) => s.id !== "custom").map((s) => JSON.stringify(withShape(withModel(DEFAULT_PROFILE, m), s.id).measurements)); expect(new Set(all).size, m).toBe(all.length); }
  });
  it("keeps a custom body in proportion when only the height changes, without calling anything set", () => {
    const c = withShape(withMeasurement(female, "waist", 70), "custom"), tall = withMeasurement(c, "height", 172);
    expect(c.measurements).toEqual(withMeasurement(female, "waist", 70).measurements); expect(tall.overrides).toEqual(["waist", "height"]); expect(tall.measurements.waist).toBe(70);
    expect(tall.measurements.leg).toBeGreaterThan(c.measurements.leg + 4);
    const longer = withMeasurement(tall, "leg", tall.measurements.leg + 3); expect(longer.measurements.torso).toBeCloseTo(tall.measurements.torso - 3, 1);
  });
  it("resets to the mannequin that was chosen, and keeps the name", () => {
    expect(resetBody({ ...withMeasurement(female, "waist", 90), name: "Ana" })).toEqual({ ...female, name: "Ana" });
  });
});

describe("more measures", () => {
  it("knows bust as the chest tape and the ratio as leg and torso", () => {
    const b = withMeasurement(female, "bust", 92); expect(b.measurements.chest).toBe(92); expect("bust" in b.measurements).toBe(false); expect(isSet(b, "bust")).toBe(true); expect(bodyValue(b, "bust")).toBe(92);
    const r = withMeasurement(female, "legToTorso", 1.8); expect(bodyValue(r, "legToTorso")).toBeCloseTo(1.8, 1);
    expect(r.measurements.leg + r.measurements.torso).toBeCloseTo(female.measurements.leg + female.measurements.torso, 0); expect(withoutOverride(r, "legToTorso").measurements).toEqual(female.measurements);
  });
  it("stores an extra only when it is set, estimates it otherwise, and forgets it when cleared", () => {
    for (const k of EXTRA_MEASURES) {
      expect(k in female.measurements).toBe(false); const guess = bodyValue(female, k); expect(Number.isFinite(guess), k).toBe(true);
      const b = withMeasurement(female, k, guess); expect(b.measurements[k], k).toBe(guess); expect(bodyProfileSchema.parse(b)).toEqual(b); expect(withoutOverride(b, k).measurements).toEqual(female.measurements);
    }
    expect(bodyValue(female, "wrist")).toBeGreaterThan(13.6); expect(bodyValue(female, "wrist")).toBeLessThan(17.8);
    expect(bodyValue(withMeasurement(female, "bust", 98), "underbust")).toBeGreaterThan(bodyValue(female, "underbust"));
    expect(withMeasurement(female, "footLength", 25.8).measurements.shoe).toBe(41);
  });
  it("offers only what the mannequin follows", () => {
    for (const m of ids) for (const r of REGIONS) for (const k of measuresFor(r.id, m)) expect(SOLVED.has(k)).toBe(true);
    expect(measuresFor("upper", "female", new Set(["bust", "chest"]))).toEqual(["bust"]); expect(measuresFor("upper", "male", new Set(["bust", "chest"]))).toEqual(["chest"]);
  });
});

/** Bodies as version 2 saved them. */
const old = (id: string, height: number, weight: number, proportion: number, silhouette: SilhouetteId, set: [Parameters<typeof withMeasurement>[1], number][] = []): BodyProfile =>
  set.reduce((b, [k, v]) => withMeasurement(b, k, v), resolveBody({ ...DEFAULT_PROFILE, id, name: id, silhouette, measurements: { ...DEFAULT_MEASUREMENTS, height, weight, proportion }, updatedAt: "2026-12-20T10:00:00.000Z" }));
const OLD = [old("a", 172, 63, 0.2, "regular"), old("b", 158, 54, 0.95, "curvy", [["waist", 70], ["leg", 80]]), old("c", 185, 95, 0, "broad"), withSilhouette(old("d", 166, 60, 0.5, "slim"), "custom")];
let page: typeof import("@/state") | undefined;
async function open() {
  await page?.flushAll(); vi.resetModules();
  const s = page = await import("@/state"), { useGarmentStore } = await import("@/state/garments");
  useGarmentStore.setState({ byId, garments: Object.values(byId), status: "ready" });
  await s.hydrateAll();
  return { ...s, studio: s.useStudio.getState, lib: s.useLibrary.getState };
}
const state = () => createStore("forme", "state");

describe("saved bodies", () => {
  beforeEach(() => { page = undefined; globalThis.indexedDB = new IDBFactory(); });
  it("open exactly as they were, and are estimated by the old rules", async () => {
    // Written down from the version before, so that a change of the rules shows.
    expect(estimate(158, 54, 0.95, "curvy")).toMatchObject(FROZEN);
    await put("library", { v: 2, savedAt: "2026-12-25T10:00:00.000Z", data: { looks: [], collections: [], closet: [], wishlist: [], calendar: [], wears: [], profiles: OLD, activeProfileId: "b", deleted: {}, liked: [], dismissed: [] } }, state());
    const s = await open();
    expect(s.lib().profiles).toEqual(OLD); expect(s.studio().body).toEqual(OLD[1]); expect(s.usePersistStatus.getState().recovered).toBe(0);
    s.lib().addCollection("x"); await s.flushAll(); expect(await get("library", state())).toMatchObject({ v: 3, data: { profiles: OLD } });
    for (const b of OLD) expect(resolveBody(b).measurements).toEqual(b.measurements);
  });
  it("change model, shape and profile without touching clothes, one undo step each", async () => {
    let s = await open();
    s.studio().wear(byId.tee); s.studio().save({ name: "Mine" });
    const { outfit } = s.studio(), { closet, looks } = s.lib(), n = s.studio().past.length;
    s.studio().chooseModel("female"); s.studio().startFrom("hourglass"); s.studio().setMeasure("bust", 93); s.studio().chooseModel("female");
    expect(s.studio().past).toHaveLength(n + 3); expect(s.studio().dirty).toBe(false);
    s.studio().markBody(); s.studio().setMeasure("waist", 64); s.studio().compareBody(true); expect(s.studio().comparingBody).toBe(true); expect(s.studio().bodyBefore?.measurements.waist).not.toBe(64); expect(s.studio().body.measurements.waist).toBe(64);
    const mine = s.studio().body, second = s.lib().addProfile("Winter", mine); s.studio().setBodyDetails({ preferredFit: "relaxed", pose: "walk", lookIds: [looks[0].id] }); s.studio().chooseModel("neutral");
    s.lib().setActiveProfile(mine.id); expect(s.studio().body).toMatchObject({ id: mine.id, model: "female", silhouette: "hourglass" }); expect(s.studio().comparingBody).toBe(false);
    expect(s.studio().outfit).toBe(outfit); expect(s.lib().closet).toBe(closet); expect(s.lib().looks).toBe(looks);
    s.studio().undo(); expect(s.studio().body).toMatchObject({ id: second.id, model: "neutral" }); s.studio().undo(); expect(s.studio().body.model).toBe("female"); s.studio().redo();
    s = await open(); expect(s.lib().profiles.map((p) => [p.name, p.model])).toEqual([["Default", "female"], ["Winter", "neutral"]]); expect(s.studio().body).toMatchObject({ preferredFit: "relaxed", pose: "walk" });
  });
  it("keeps a body whose extras are damaged", () => {
    const p = parseLibrary({ profiles: [{ ...OLD[0], measurements: { ...OLD[0].measurements, wrist: 900 }, model: "other" }] });
    expect(p?.data.profiles[0]).toMatchObject({ id: "a" }); expect(p?.data.profiles[0].measurements.wrist).toBeUndefined();
  });
});
const FROZEN: Partial<Record<string, number>> = { height: 158, weight: 54, shoulder: 37.2, chest: 81.9, waist: 60.4, hip: 97.8, arm: 50.9, leg: 83.5, inseam: 75, torso: 52.5, thigh: 54.5, calf: 32.6, neck: 30.1, shoe: 37.5, proportion: 0.95 };
