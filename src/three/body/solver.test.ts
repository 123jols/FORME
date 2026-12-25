import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { BodyMeasurements, MeasurementKey } from "@/contracts";
import { DEFAULT_PROFILE, RANGES, SILHOUETTES } from "@/data/body";
import { estimate, withMeasurement } from "@/lib/body";
import { parseBody } from "./data";
import { createSolver } from "./solver";
import { applyMorphs } from "./shape";

const dir = join(process.cwd(), "public/assets/body");
const raw = new Uint8Array(gunzipSync(readFileSync(join(dir, "body.bin.gz"))));
const data = parseBody(JSON.parse(readFileSync(join(dir, "body.json"), "utf8")), raw.buffer);
const KEYS: MeasurementKey[] = ["height", "shoulder", "chest", "waist", "hip", "thigh", "calf", "neck", "arm", "leg", "inseam", "torso"];

function check(m: BodyMeasurements, label: string, bad: string[], limit = 1.5, keys = KEYS) {
  const solver = createSolver(data);
  const w = solver.solve(m), got = solver.measure(w);
  for (const k of keys) {
    const e = got[k as "height"] - m[k];
    if (Math.abs(e) > limit) bad.push(`${label} ${k}: want ${m[k]}, got ${got[k as "height"].toFixed(1)}`);
  }
  // Inverted anatomy shows as skin that has turned inside out.
  const delta = new Float32Array(data.vertexCount * 3);
  applyMorphs(data, w, delta);
  const p = data.position, tri = data.index;
  let flipped = 0, area = 0;
  const n = (q: (i: number) => number, t: number) => {
    const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3];
    const u = [0, 1, 2].map((i) => q(b + i) - q(a + i)), v = [0, 1, 2].map((i) => q(c + i) - q(a + i));
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  };
  for (let t = 0; t < tri.length; t += 3) {
    const a = n((i) => p[i], t), b = n((i) => p[i] + delta[i], t), s = Math.hypot(...a);
    area += s;
    if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) flipped += s;
  }
  if (flipped / area > 0.004) bad.push(`${label} flipped ${((flipped / area) * 100).toFixed(2)}% of the skin`);
}

describe("measurement solver", () => {
  it("gives the requested centimetres for heights, weights and proportions", () => {
    const bad: string[] = [];
    for (const h of [145, 158, 172, 188, 205]) for (const bmi of [17.5, 21.3, 28, 36]) for (const f of [0, 0.5, 1]) {
      const kg = Math.min(RANGES.weight.max, Math.max(RANGES.weight.min, bmi * (h / 100) ** 2));
      check(estimate(h, kg, f, "regular"), `${h}cm ${kg.toFixed(0)}kg ${f}`, bad);
    }
    for (const s of SILHOUETTES) if (s.bmi) check(estimate(175, s.bmi * 3.06, 0.2, s.id), s.id, bad);
    expect(bad).toEqual([]);
  });

  it("follows one measurement set by hand while the others stay", () => {
    const bad: string[] = [];
    const swing: Partial<Record<MeasurementKey, number>> = {
      shoulder: 6, chest: 16, waist: 18, hip: 16, thigh: 10, calf: 7, neck: 6, arm: 7, leg: 7, inseam: 4, torso: 6,
    };
    for (const [k, d] of Object.entries(swing) as [MeasurementKey, number][]) for (const s of [-1, 1])
      check(withMeasurement(DEFAULT_PROFILE, k, DEFAULT_PROFILE.measurements[k] + s * d).measurements, `${k}${s * d}`, bad);
    expect(bad).toEqual([]);
  });

  it("is fast enough for a drag", () => {
    const solver = createSolver(data);
    solver.solve(DEFAULT_PROFILE.measurements);
    const t = performance.now();
    for (let i = 0; i < 40; i++) solver.solve({ ...DEFAULT_PROFILE.measurements, waist: 74 + i * 0.5 });
    expect((performance.now() - t) / 40).toBeLessThan(8);
  });
});
