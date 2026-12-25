import type { BodyMeasurements } from "@/contracts";
import type { BodyData, TapeId } from "./data";
import { hull } from "./hull";

/**
 * Finds morph weights that give the mannequin the requested centimetres.
 *
 * Tape points move linearly with the weights, so lengths and girths, and their exact derivatives, cost a few hundred
 * multiplications. A damped Gauss-Newton search then trades three things: hit the measurements, keep the volume near
 * the requested weight, and stay close to an ordinary body. The last term settles whatever was not asked for.
 */
type Target = Exclude<keyof BodyMeasurements, "proportion">;
const TAPES: TapeId[] = ["chest", "waist", "hip", "thigh", "calf", "neck"];
const TARGETS: Target[] = ["height", "shoulder", ...TAPES, "arm", "leg", "inseam", "torso", "shoe", "weight"];
/** Tolerated error: centimetres, and kilograms for weight, which only guides. */
const SIGMA: Record<Target, number> = {
  height: 0.12, shoulder: 0.25, chest: 0.2, waist: 0.2, hip: 0.2, thigh: 0.2, calf: 0.2, neck: 0.2,
  arm: 0.2, leg: 0.2, inseam: 0.2, torso: 0.25, shoe: 0.2, weight: 6,
};
const DENSITY = 1.03;
const FOOT = { size: 41 };

/** One knob. Two morph names: positive uses the first, negative the second. One name: linear both ways. */
interface Knob { up: number; down: number; sign: number; spread: number; min: number; max: number }
const PAIRS: [string, string | null, spread: number, min: number, max: number][] = [
  ["volume", null, 4, -2.2, 9], ["muscle", "soft", 0.35, -1, 1], ["tall", "short", 1.2, -1.3, 0.9],
  ["shoulder-dist-incr", "shoulder-dist-decr", 0.9, -4, 5], ["bust-circ-incr", "bust-circ-decr", 0.5, -2.5, 3],
  ["underbust-circ-incr", "underbust-circ-decr", 0.4, -2, 2], ["waist-circ-incr", "waist-circ-decr", 0.8, -3, 4],
  ["hips-circ-incr", "hips-circ-decr", 0.8, -3, 4], ["thigh-circ-incr", "thigh-circ-decr", 0.9, -4, 5],
  ["calf-circ-incr", "calf-circ-decr", 0.9, -3, 4], ["neck-circ-incr", "neck-circ-decr", 0.9, -4, 5],
  ["upperarm-circ-incr", "upperarm-circ-decr", 0.3, -1.5, 2], ["upperarm-length-incr", "upperarm-length-decr", 0.6, -2, 2],
  ["lowerarm-length-incr", "lowerarm-length-decr", 0.6, -2, 2], ["upperleg-height-incr", "upperleg-height-decr", 0.6, -2, 2],
  ["lowerleg-height-incr", "lowerleg-height-decr", 0.6, -2, 2], ["napetowaist-dist-incr", "napetowaist-dist-decr", 0.6, -2, 2],
  ["waisttohip-dist-incr", "waisttohip-dist-decr", 0.6, -2, 2], ["foot", null, 1.5, -4, 4], ["rise", null, 2, -9, 5],
];

export type Measured = Record<Target, number>;
export interface BodySolver {
  /** Morph weights, in the order of `data.morphNames`. */
  solve(target: BodyMeasurements): Float64Array;
  measure(weights: ArrayLike<number>): Measured;
}

export function createSolver(data: BodyData): BodySolver {
  const nv = data.vertexCount, nm = data.morphNames.length, step = data.morphStep;
  const id = (name: string) => data.morphNames.indexOf(name);
  const joint = (name: string) => data.jointNames.indexOf(name);
  const knobs: Knob[] = PAIRS.map(([a, b, spread, min, max]) =>
    ({ up: id(a), down: id(b ?? a), sign: b ? -1 : 1, spread, min, max }));
  const feminine = id("feminine");
  const nk = knobs.length;

  // Every point the tapes touch, as base + one row per morph. Units: centimetres.
  const base: number[] = [], rows: number[][] = Array.from({ length: nm }, () => []);
  const addPoint = (b: (c: number) => number, m: (k: number, c: number) => number): number => {
    for (let c = 0; c < 3; c++) { base.push(b(c) * 100); for (let k = 0; k < nm; k++) rows[k].push(m(k, c) * 100); }
    return base.length / 3 - 1;
  };
  const morph = (k: number, v: number, c: number) => data.morphs[(k * 3 + c) * nv + v] * step;
  const vert = (v: number) => addPoint((c) => data.position[v * 3 + c], (k, c) => morph(k, v, c));
  const bone = (name: string) => { const j = joint(name); return addPoint((c) => data.joints[j][c], (k, c) => data.jointMorphs[k][j][c]); };

  const tapes = TAPES.map((t) => data.tapes[t].map(([a, b, s]) => addPoint(
    (c) => data.position[a * 3 + c] * (1 - s) + data.position[b * 3 + c] * s,
    (k, c) => morph(k, a, c) * (1 - s) + morph(k, b, c) * s)));
  const shoulder = data.points.shoulder.map(vert), acromion = vert(data.points.acromion), crotch = vert(data.points.crotch);
  const elbow = bone("lowerarm_l"), wrist = bone("hand_l"), hip = bone("thigh_l"), nape = bone("neck_01");
  const highest = data.points.crown.reduce((a, b) => (data.position[a * 3 + 1] > data.position[b * 3 + 1] ? a : b));
  const crown = vert(highest);
  let heelV = 0, toeV = 0, soleV = 0;
  for (let v = 0; v < nv; v++) {
    const x = data.position[v * 3], y = data.position[v * 3 + 1], z = data.position[v * 3 + 2];
    if (y > 0.05 || x < 0) continue;
    if (!heelV || z < data.position[heelV * 3 + 2]) heelV = v;
    if (!toeV || z > data.position[toeV * 3 + 2]) toeV = v;
    if (!soleV || y < data.position[soleV * 3 + 1]) soleV = v;
  }
  const heel = vert(heelV), toe = vert(toeV), sole = vert(soleV);

  const np = base.length / 3;
  const B = Float64Array.from(base), M = rows.map((r) => Float64Array.from(r));
  const P = new Float64Array(np * 3);
  const flat = new Float64Array(Math.max(...tapes.map((t) => t.length)) * 2);
  const place = (w: ArrayLike<number>) => {
    P.set(B);
    for (let k = 0; k < nm; k++) { const s = w[k]; if (s) { const m = M[k]; for (let i = 0; i < P.length; i++) P[i] += s * m[i]; } }
  };

  const T = TARGETS.length;
  const value = new Float64Array(T), G = new Float64Array(T * nm);
  /** Adds the distance between two points, along the chosen axes, to target t, with its derivative. */
  const span = (t: number, a: number, b: number, axes: number[]) => {
    let len = 0;
    for (const c of axes) len += (P[b * 3 + c] - P[a * 3 + c]) ** 2;
    len = Math.sqrt(len);
    value[t] += len;
    if (len < 1e-9) return;
    for (const c of axes) {
      const u = (P[b * 3 + c] - P[a * 3 + c]) / len;
      for (let k = 0; k < nm; k++) G[t * nm + k] += u * (M[k][b * 3 + c] - M[k][a * 3 + c]);
    }
  };
  const XZ = [0, 2], Y = [1], XYZ = [0, 1, 2];
  const evaluate = (w: ArrayLike<number>) => {
    place(w); value.fill(0); G.fill(0);
    const at = (t: Target) => TARGETS.indexOf(t);
    span(at("height"), sole, crown, Y);
    span(at("shoulder"), shoulder[1], shoulder[0], [0]);
    tapes.forEach((tape, i) => {
      tape.forEach((p, j) => { flat[j * 2] = P[p * 3]; flat[j * 2 + 1] = P[p * 3 + 2]; });
      const ring = hull(flat, tape.map((_, j) => j));
      ring.forEach((j, n) => span(at(TAPES[i]), tape[j], tape[ring[(n + 1) % ring.length]], XZ));
    });
    span(at("arm"), acromion, elbow, XYZ); span(at("arm"), elbow, wrist, XYZ);
    span(at("leg"), sole, hip, Y); span(at("inseam"), sole, crotch, Y);
    span(at("torso"), hip, nape, Y); span(at("shoe"), heel, toe, [2]);
    const { v0, g, h } = data.volume, kg = 1000 * DENSITY;
    let vol = v0;
    for (let a = 0; a < nm; a++) {
      let d = g[a];
      for (let b = 0; b < nm; b++) d += h[a][b] * w[b];
      vol += w[a] * (g[a] + d) / 2;
      G[at("weight") * nm + a] = d * kg;
    }
    value[at("weight")] = vol * kg;
  };

  const spread = (x: Float64Array, proportion: number) => {
    const w = new Float64Array(nm);
    w[feminine] = proportion - 0.2; // the base mesh is one fifth feminine
    knobs.forEach((k, i) => { if (x[i] >= 0) w[k.up] += x[i]; else w[k.down] += k.sign * x[i]; });
    return w;
  };
  evaluate(new Float64Array(nm));
  const footCm = value[TARGETS.indexOf("shoe")];
  let last = new Float64Array(nk);

  function solve(m: BodyMeasurements): Float64Array {
    const want = TARGETS.map((t) => (t === "shoe" ? (footCm * m.shoe) / FOOT.size : m[t]));
    const cost = (x: Float64Array) => {
      let c = 0;
      for (let t = 0; t < T; t++) c += ((value[t] - want[t]) / SIGMA[TARGETS[t]]) ** 2;
      for (let i = 0; i < nk; i++) c += (x[i] / knobs[i].spread) ** 2;
      return c;
    };
    let x = last.slice(), w = spread(x, m.proportion), damp = 1e-3;
    evaluate(w);
    let best = cost(x);
    for (let it = 0; it < 24; it++) {
      const A = new Float64Array(nk * nk), r = new Float64Array(nk);
      const J = new Float64Array(T * nk);
      for (let t = 0; t < T; t++) for (let i = 0; i < nk; i++) {
        const k = knobs[i];
        J[t * nk + i] = (x[i] >= 0 ? G[t * nm + k.up] : k.sign * G[t * nm + k.down]) / SIGMA[TARGETS[t]];
      }
      for (let i = 0; i < nk; i++) {
        for (let t = 0; t < T; t++) r[i] -= J[t * nk + i] * ((value[t] - want[t]) / SIGMA[TARGETS[t]]);
        for (let j = 0; j < nk; j++) for (let t = 0; t < T; t++) A[i * nk + j] += J[t * nk + i] * J[t * nk + j];
        const p = 1 / knobs[i].spread ** 2;
        A[i * nk + i] += p; r[i] -= p * x[i];
      }
      for (let i = 0; i < nk; i++) A[i * nk + i] *= 1 + damp;
      const d = cholesky(A, r, nk);
      const next = x.map((v, i) => Math.min(knobs[i].max, Math.max(knobs[i].min, v + d[i])));
      const nw = spread(next, m.proportion);
      evaluate(nw);
      const c = cost(next);
      if (c < best) {
        const done = best - c < 1e-3 * (1 + c);
        x = next; w = nw; best = c; damp = Math.max(1e-6, damp / 8);
        if (done) break;
      } else {
        damp = damp * 10 + 1e-3;
        evaluate(w);
        if (damp > 1e4) break;
      }
    }
    last = x;
    return w;
  }
  return {
    solve,
    measure(w) {
      evaluate(w);
      const out = Object.fromEntries(TARGETS.map((t, i) => [t, value[i]])) as Measured;
      out.shoe = (out.shoe / footCm) * FOOT.size;
      return out;
    },
  };
}

/** Solves A d = r for a symmetric positive definite A. A is overwritten. */
function cholesky(A: Float64Array, r: Float64Array, n: number): Float64Array {
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * n + j];
    for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k];
    A[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * n + j];
  }
  const d = r.slice();
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) d[i] -= A[i * n + k] * d[k]; d[i] /= A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) d[i] -= A[k * n + i] * d[k]; d[i] /= A[i * n + i]; }
  return d;
}
