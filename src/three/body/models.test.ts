import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { BodyKey, BodyModel, BodyProfile, BodyShape, ExtraMeasure } from "@/contracts";
import { DEFAULT_MEASUREMENTS, DEFAULT_PROFILE, MODELS, SHAPES } from "@/data/body";
import { bodyValue, estimate, withMeasurement, withModel, withShape } from "@/lib/body";
import { parseBody, withModels, type FineTapeId } from "./data";
import { hull } from "./hull";
import { applyMorphs, morphJoints } from "./shape";
import { createSolver } from "./solver";

const dir = "public/assets/body", json = (n: string) => JSON.parse(readFileSync(`${dir}/${n}.json`, "utf8")), bytes = (n: string) => new Uint8Array(gunzipSync(readFileSync(`${dir}/${n}.bin.gz`)));
const alone = parseBody(json("body"), bytes("body").buffer), data = withModels(alone, json("models"), bytes("models")), IDS: BodyModel[] = ["female", "male", "neutral"];
const of = (model: BodyModel): BodyProfile => withModel({ ...DEFAULT_PROFILE, model: undefined }, model);

/** The skin itself, as it is drawn. */
function skin(m: BodyShape, model?: BodyModel) {
  const w = createSolver(data).solve(m, model), d = new Float32Array(data.vertexCount * 3); applyMorphs(data, w, d);
  return { w, p: data.position.map((v, i) => v + d[i]) };
}
/** A tape laid on that skin, not on the solver's own numbers. */
function tape(p: Float32Array, id: FineTapeId | "waist" | "hip" | "chest" | "thigh" | "calf" | "neck", female = false): number {
  const key = id === "chest" && female ? "bust" : id, points = key in data.tapes ? data.tapes[key as "waist"] : data.fine!.tapes[key as FineTapeId], dirs = data.fine!.planes[key as FineTapeId] ?? [[1, 0, 0], [0, 0, 1]];
  const flat = new Float64Array(points.flatMap(([a, b, t]) => dirs.map((u) => [0, 1, 2].reduce((s, c) => s + u[c] * (p[a * 3 + c] * (1 - t) + p[b * 3 + c] * t), 0)))), ring = hull(flat, points.map((_, i) => i));
  return ring.reduce((s, i, n) => { const j = ring[(n + 1) % ring.length]; return s + Math.hypot(flat[i * 2] - flat[j * 2], flat[i * 2 + 1] - flat[j * 2 + 1]); }, 0) * 100;
}
function flipped(p: Float32Array): number {
  const { index: t, position: q } = data; let bad = 0, all = 0;
  const n = (r: Float32Array, i: number) => { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], u = [0, 1, 2].map((k) => r[b + k] - r[a + k]), v = [0, 1, 2].map((k) => r[c + k] - r[a + k]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
  for (let i = 0; i < t.length; i += 3) { const a = n(q, i), b = n(p, i), s = Math.hypot(...a); all += s; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) bad += s; }
  return bad / all;
}

describe("three mannequins on one mesh", () => {
  it("leaves every body from before the choice as it was, to the last digit", () => {
    for (const m of [DEFAULT_MEASUREMENTS, estimate(185, 90, 0.2, "broad"), estimate(158, 52, 1, "regular"), estimate(170, 70, 0.5, "plus")]) {
      const was = createSolver(alone).solve(m), now = createSolver(data).solve(m), male = createSolver(data).solve(m, "male");
      expect([...now].slice(0, was.length)).toEqual([...was]); expect([...now].slice(was.length).every((v) => v === 0)).toBe(true); expect([...male]).toEqual([...now]);
    }
  });
  it("hits the centimetres of every model, shape and height, with the soles on the floor", () => {
    const bad: string[] = [];
    for (const id of IDS) for (const s of SHAPES[id]) for (const h of [145, 162, 178, 200]) {
      const b = withShape(withMeasurement(of(id), "height", h), s.id), m = b.measurements, { w, p } = skin(m, id), got = createSolver(data).measure(w, id), at = `${id} ${s.id} ${h}`;
      for (const k of ["height", "shoulder", "chest", "waist", "hip", "thigh", "calf", "neck", "arm", "leg", "inseam", "torso"] as const) if (Math.abs(got[k] - m[k]) > 1.5) bad.push(`${at} ${k}: want ${m[k]}, got ${got[k].toFixed(1)}`);
      let low = Infinity; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]);
      if (Math.abs(low) > 0.002) bad.push(`${at} floor ${low}`);
      if (flipped(p) > 0.004) bad.push(`${at} turned inside out: ${(flipped(p) * 100).toFixed(2)}%`);
    }
    expect(bad).toEqual([]);
  });
  it("is a different body, not a scaled one: same height and tapes, another shape", () => {
    const m = estimate(170, 64, 0.2, "regular"), a = skin(m, "male").p, b = skin({ ...m, proportion: MODELS[0].proportion }, "female").p;
    let far = 0; for (let i = 0; i < a.length; i++) far = Math.max(far, Math.abs(a[i] - b[i]));
    expect(far).toBeGreaterThan(0.02);
  });
  it("shares skin out evenly from ankle to neck, because clothes crease where it bunches", () => {
    const bad: string[] = [], P = data.position, hs = Array.from({ length: 25 }, (_, i) => 0.12 + i * 0.05);
    const rings = [1, -1].flatMap((front) => hs.map((h) => { const r: number[] = []; for (let v = 0; v < data.vertexCount; v++) if (Math.abs(P[v * 3 + 1] - h) < 0.015 && P[v * 3 + 2] * front > 0 && Math.abs(P[v * 3]) < (h < 0.8 ? 0.2 : 0.1)) r.push(v); return r; }));
    for (const id of ["female", "neutral"] as const) for (const s of SHAPES[id]) for (const h of [150, 162, 180]) {
      const { p } = skin(withShape(withMeasurement(of(id), "height", h), s.id).measurements, id), up = rings.map((r) => r.reduce((n, v) => n + p[v * 3 + 1], 0) / r.length), rest = rings.map((r) => r.reduce((n, v) => n + P[v * 3 + 1], 0) / r.length);
      const whole = (up[hs.length - 1] - up[0]) / (rest[hs.length - 1] - rest[0]);
      for (let i = 0; i < up.length - 1; i++) { if (i === hs.length - 1) continue; const k = (up[i + 1] - up[i]) / (rest[i + 1] - rest[i]) / whole; if (k < 0.72 || k > 1.3) bad.push(`${id} ${s.id} ${h} at ${hs[i % hs.length].toFixed(2)} ${i < hs.length ? "front" : "back"}: ${k.toFixed(2)}`); }
    }
    expect(bad).toEqual([]);
  });
  it("is the same body after a reload as after dragging the sliders, and as tall as asked", () => {
    for (const id of IDS) {
      const used = createSolver(data), steps: [BodyKey, number][] = [["hip", 80], ["height", 200], ["waist", 100], ["height", 168], ["waist", 62], ["hip", 130]]; let b = of(id);
      for (const [k, v] of steps) { b = withMeasurement(b, k, v); used.solve(b.measurements, id); }
      const live = used.solve(b.measurements, id), { w, p } = skin(b.measurements, id); expect([...live]).toEqual([...w]);
      let tall = 0; for (let i = 1; i < p.length; i += 3) tall = Math.max(tall, p[i]);
      expect(Math.abs(tall * 100 - 168), id).toBeLessThan(0.3);
    }
  });
  it("moves each finer measure on the skin, up and down", () => {
    const bad: string[] = [], by: Partial<Record<ExtraMeasure, number>> = { underbust: 5, upperChest: 5, abdomen: 6, highHip: 5, upperArm: 4, forearm: 3, wrist: 1.5, knee: 3, ankle: 2 };
    for (const id of IDS) for (const [k, d] of Object.entries(by) as [FineTapeId, number][]) for (const s of [-1, 1]) {
      const own = tape(skin(of(id).measurements, id).p, k), want = own + s * d, { p } = skin({ ...of(id).measurements, [k]: want }, id), got = tape(p, k);
      if (Math.abs(got - want) > 0.7) bad.push(`${id} ${k} from ${own.toFixed(1)}: want ${want.toFixed(1)}, got ${got.toFixed(1)}`);
      if (flipped(p) > 0.004) bad.push(`${id} ${k} turned inside out`);
    }
    for (const id of IDS) for (const d of [-3, 3]) { const s = createSolver(data), m = of(id).measurements, own = s.measure(s.solve(m, id), id).waistHeight!, got = s.measure(s.solve({ ...m, waistHeight: own + d }, id), id).waistHeight!; if (Math.abs(got - own - d) > 0.7) bad.push(`${id} waistHeight ${d}: ${(got - own).toFixed(1)}`); }
    for (const id of IDS) for (const foot of [22, 27]) { const { w } = skin({ ...of(id).measurements, footLength: foot }, id), base = createSolver(data), one = base.measure(new Float64Array(w.length), id).shoe; if (!(one > 0)) bad.push("foot"); if (Math.abs(base.measure(w, id).shoe - (41 * foot) / 24.3) > 1.2) bad.push(`${id} foot ${foot}: size ${base.measure(w, id).shoe.toFixed(1)}`); }
    expect(bad).toEqual([]);
  });
  it("changes waist, bust or hip alone and leaves the others within a centimetre", () => {
    const bad: string[] = [], keys = ["chest", "waist", "hip", "thigh", "calf", "neck", "underbust"] as const;
    for (const id of IDS) { const was = skin(of(id).measurements, id).p; for (const k of ["waist", "chest", "hip"] as const) for (const d of [-6, 6]) {
      const b = withMeasurement(of(id), k as BodyKey, of(id).measurements[k] + d), now = skin(b.measurements, id).p;
      for (const o of keys) { const move = tape(now, o, id === "female") - tape(was, o, id === "female"), want = o === k ? d : 0; if (o === "underbust" && k !== "hip") continue; if (Math.abs(move - want) > 1) bad.push(`${id} ${k} ${d}: ${o} moved ${move.toFixed(1)}`); }
    } }
    expect(bad).toEqual([]);
  });
  it("keeps the tapes while muscle and shoulder slope change the shape", () => {
    for (const id of IDS) for (const k of ["muscularity", "shoulderSlope"] as const) {
      const m = of(id).measurements, a = skin({ ...m, [k]: 0 }, id).p, b = skin({ ...m, [k]: 1 }, id).p; let far = 0;
      for (let i = 0; i < a.length; i++) far = Math.max(far, Math.abs(a[i] - b[i]));
      expect(far, `${id} ${k}`).toBeGreaterThan(0.008);
      for (const t of ["chest", "waist", "hip"] as const) expect(Math.abs(tape(a, t, id === "female") - tape(b, t, id === "female")), `${id} ${k} ${t}`).toBeLessThan(1);
    }
  });
  it("shows an estimate close to what the mesh has, so setting a measure does not jump far", () => {
    const far: string[] = [];
    for (const id of IDS) { const { p } = skin(of(id).measurements, id); for (const k of ["underbust", "upperChest", "abdomen", "highHip", "upperArm", "forearm", "wrist", "knee", "ankle"] as const) { const e = bodyValue(of(id), k), g = tape(p, k); if (Math.abs(e - g) > 7.5) far.push(`${id} ${k}: estimate ${e}, mesh ${g.toFixed(1)}`); } }
    expect(far).toEqual([]);
  });
  it("is fast enough for a drag", () => {
    const s = createSolver(data), m = of("female").measurements; s.solve({ ...m, underbust: 74 }, "female");
    const t = performance.now(); for (let i = 0; i < 40; i++) s.solve({ ...m, waist: m.waist + i * 0.3, underbust: 74 }, "female");
    expect((performance.now() - t) / 40).toBeLessThan(12);
  });
  it("keeps knee and upper arm where people have them, whatever the weight asks for", () => {
    // ANSUR II women: knee at 44.3 cm for 162 cm, 46.5 cm for 168 cm; the upper arm of 56 kg measures 27.3 cm flexed.
    for (const id of ["female", "neutral"] as const) for (const [h, kg] of [[152, 60], [162, 56], [168, 60], [168, 87]]) {
      const m = withMeasurement(withMeasurement(of(id), "height", h), "weight", kg).measurements, w = createSolver(data).solve(m, id), j = new Float32Array(data.joints.length * 3);
      morphJoints(data, w, applyMorphs(data, w, new Float32Array(data.vertexCount * 3)), j);
      expect(Math.abs(j[data.jointNames.indexOf("calf_l") * 3 + 1] * 100 - 0.52 * m.leg), `${id} ${h} ${kg}`).toBeLessThan(1);
    }
    expect(Math.abs(tape(skin(withMeasurement(of("female"), "weight", 56).measurements, "female").p, "upperArm") - 26.5)).toBeLessThan(1);
  });
});
