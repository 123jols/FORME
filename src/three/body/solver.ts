import type { BodyMeasurements, BodyModel, BodyShape, ExtraMeasure } from "@/contracts";
import type { BodyData, FineTapeId, TapeId } from "./data";
import { EXTRA_FIT } from "@/data/body";
import { hull } from "./hull";

/**
 * Finds morph weights that give the mannequin the requested centimetres.
 *
 * Tape points move linearly with the weights, so lengths and girths, and their exact derivatives, cost a few hundred
 * multiplications. A damped Gauss-Newton search then trades three things: hit the measurements, keep the volume near
 * the requested weight, and stay close to an ordinary body. The last term settles whatever was not asked for.
 */
type Own = Exclude<keyof BodyMeasurements, "proportion">;
/** Finer measures in centimetres that the mesh is moved by. Only the ones a person has set take part, so a body without them is solved as it always was. */
const FINE: Exclude<FineTapeId, "bust">[] = ["underbust", "upperChest", "abdomen", "highHip", "upperArm", "forearm", "wrist", "knee", "ankle"];
type Fine = (typeof FINE)[number] | "waistHeight";
/** Where the knee sits, floor to joint. Nobody sets it; without it the solver would slide the knee along the leg to gain or lose weight. */
type Hidden = "kneeJoint";
type Target = Own | Fine | Hidden;
const TAPES: TapeId[] = ["chest", "waist", "hip", "thigh", "calf", "neck"];
const OWN: Own[] = ["height", "shoulder", ...TAPES, "arm", "leg", "inseam", "torso", "shoe", "weight"];
/** Tolerated error: centimetres, and kilograms for weight, which only guides. */
const SIGMA: Record<Own, number> & Partial<Record<Target, number>> = {
  height: 0.12, shoulder: 0.25, chest: 0.2, waist: 0.2, hip: 0.2, thigh: 0.2, calf: 0.2, neck: 0.2,
  arm: 0.2, leg: 0.2, inseam: 0.2, torso: 0.25, shoe: 0.2, weight: 6,
};
const DENSITY = 1.03;
const PULL = 1.6;
/** Knee height as a share of `leg`: 44.3 cm at 162 and 46.5 cm at 168, women of ANSUR II (kneeheightmidpatella). */
const KNEE = 0.52;
/** Girths nobody has to set, but that people of this height and weight have. Without them upper arm and ribcage would take up the weight that the tapes leave over. */
const EXPECTED: Record<BodyModel, Partial<Record<Fine, { tolerance: number; share: number }>>> = {
  // Held loosely, or the ribcage gets a waist of its own under the bust. The survey measured the upper arm flexed; relaxed it is a little thinner.
  female: { upperArm: { tolerance: 0.8, share: 0.96 }, underbust: { tolerance: 3, share: 1 } }, neutral: { upperArm: { tolerance: 0.8, share: 0.96 } }, male: {},
};
const expected = (k: "upperArm" | "underbust", m: BodyShape, share: number) => {
  const by = (sex: "female" | "male") => { const [at, h, w] = EXTRA_FIT[k]![sex]; return at * (m.height / 170) ** h * (m.weight / 65) ** w; }, f = Math.min(1, Math.max(0, m.proportion));
  return share * (by("female") * f + by("male") * (1 - f));
};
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

/** Instead of the volume and muscle of the male body: how women gain, lose and train, from MakeHuman's female targets, and the bust apart from the ribcage. */
const FEMALE: typeof PAIRS = [["heavy-f", "light-f", 0.7, -1.4, 2.6], ["muscle-f", "soft-f", 0.35, -1, 1], ["cup-incr", "cup-decr", 0.9, -1.6, 4], ["volume", null, 1.2, -1.5, 8]];
/** The same lengths, spread from joint to joint. The older morphs stretch one short band, and clothes on the skin show it as a crease. */
const EVEN: Record<string, string> = { "upperleg-height-incr": "thigh-length", "lowerleg-height-incr": "shin-length", "waisttohip-dist-incr": "lower-trunk" };
const REGION: Record<Exclude<Fine, "waistHeight">, string> = { underbust: "underbust", upperChest: "upper-chest", abdomen: "abdomen", highHip: "high-hip", upperArm: "upper-arm", forearm: "forearm", wrist: "wrist", knee: "knee", ankle: "ankle" };
/** What the solver reads apart from tapes and lengths, 0..1. */
const LOOSE: ExtraMeasure[] = ["muscularity", "shoulderSlope", "footLength"];

export type Measured = Record<Own, number> & Partial<Record<Fine, number>>;
export interface BodySolver {
  /** Morph weights, in the order of `data.morphNames`. */
  solve(target: BodyShape, model?: BodyModel): Float64Array;
  /** Read from the mesh, in centimetres. The female chest is taped at the fullest point of the bust. */
  measure(weights: ArrayLike<number>, model?: BodyModel): Measured;
}

/** One solver per set of measures in use. A body with neither a model nor finer measures goes through exactly the search it always had. */
export function createSolver(data: BodyData): BodySolver {
  const made = new Map<string, ReturnType<typeof createCore>>();
  const core = (model: BodyModel, fine: Fine[], loose: boolean) => {
    const key = [model, loose, ...fine].join(); let c = made.get(key);
    if (!c) made.set(key, c = createCore(data, model, fine, model !== "male" || fine.length > 0 || loose));
    return c;
  };
  const all: Fine[] = data.fine ? [...FINE, "waistHeight"] : [];
  return {
    solve(m, model = "male") {
      const as = data.fine ? model : "male";
      return core(as, all.filter((k) => m[k] !== undefined || k in EXPECTED[as]), data.fine !== null && LOOSE.some((k) => m[k] !== undefined)).solve(m);
    },
    measure: (w, model = "male") => core(data.fine ? model : "male", all, all.length > 0).measure(w),
  };
}

function createCore(data: BodyData, model: BodyModel, fine: Fine[], wide: boolean) {
  const nv = data.vertexCount, nm = wide ? data.morphNames.length : data.own, step = data.morphStep, TARGETS: Target[] = [...OWN, ...fine, ...(model !== "male" ? ["kneeJoint" as const] : [])], female = model === "female";
  // The older body keeps its loose weight, because it must not change. The others were made with their girths and weight in agreement, so they are held to it.
  let kilos = 0.4, asked: BodyShape | null = null;
  /** This girth was not asked for, only expected. */ const hint = (t: Target) => (asked && asked[t as Fine] === undefined ? EXPECTED[model][t as Fine] : undefined);
  const tolerance = (t: Target) => (t === "weight" && model !== "male" ? kilos : hint(t)?.tolerance ?? SIGMA[t] ?? 0.2);
  const id = (name: string) => data.morphNames.indexOf(name);
  const joint = (name: string) => data.jointNames.indexOf(name);
  const evened = (from: typeof PAIRS): typeof PAIRS => (model === "male" ? from : from.map(([a, b, ...r]) => (EVEN[a] ? [EVEN[a], null, ...r] : [a, b, ...r])));
  const pairs = [...evened(female ? [...FEMALE, ...PAIRS.filter(([a]) => a !== "volume" && a !== "muscle" && a !== "bust-circ-incr")] : PAIRS), ...fine.flatMap((k): typeof PAIRS => (k === "waistHeight" ? [] : [[REGION[k], null, 2, -7, 12]]))];
  const knobs: Knob[] = pairs.map(([a, b, spread, min, max]) =>
    ({ up: id(a), down: id(b ?? a), sign: b ? -1 : 1, spread, min, max }));
  const feminine = id("feminine"), womanly = id("female"), slope = id("slope"), muscle = pairs.findIndex(([a]) => a === "muscle" || a === "muscle-f");
  /** Where each knob rests when nothing asks for more. */ const rest = new Float64Array(knobs.length);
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

  const lay = (t: TapeId | FineTapeId) => (t in data.tapes && !(t === "chest" && female) ? data.tapes[t as TapeId] : data.fine!.tapes[t === "chest" ? "bust" : (t as FineTapeId)]).map(([a, b, s]) => addPoint(
    (c) => data.position[a * 3 + c] * (1 - s) + data.position[b * 3 + c] * s,
    (k, c) => morph(k, a, c) * (1 - s) + morph(k, b, c) * s));
  const tapes = TAPES.map(lay), finer = fine.filter((k): k is Exclude<Fine, "waistHeight"> => k !== "waistHeight").map((k) => ({ k, points: lay(k), plane: data.fine?.planes[k] }));
  const shoulder = data.points.shoulder.map(vert), acromion = vert(data.points.acromion), crotch = vert(data.points.crotch);
  const elbow = bone("lowerarm_l"), wrist = bone("hand_l"), hip = bone("thigh_l"), kneeAt = bone("calf_l"), nape = bone("neck_01");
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
  const flat = new Float64Array(Math.max(...[...tapes, ...finer.map((f) => f.points)].map((t) => t.length)) * 2);
  /** Points of each tape from side to side, as last sorted: the next body needs hardly any sorting. */ const orders = [...tapes, ...finer.map((f) => f.points)].map((t) => t.map((_, j) => j));
  const place = (w: ArrayLike<number>) => {
    P.set(B);
    for (let k = 0; k < nm; k++) { const s = w[k]; if (s) { const m = M[k]; for (let i = 0; i < P.length; i++) P[i] += s * m[i]; } }
  };

  const T = TARGETS.length;
  const value = new Float64Array(T), G = new Float64Array(T * nm);
  // What each target owes to each point, as target, point and three directions. Values come first; the derivatives only for a step that is kept, and only for the morphs in use.
  const owe: { t: number[]; p: number[]; u: number[] } = { t: [], p: [], u: [] }; let owed = 0;
  const pull = (t: number, p: number, x: number, y: number, z: number) => {
    const o = owed - 1, c = o * 3;
    if (o >= 0 && owe.t[o] === t && owe.p[o] === p) { owe.u[c] += x; owe.u[c + 1] += y; owe.u[c + 2] += z; return; }
    owe.t[owed] = t; owe.p[owed] = p; owe.u[c + 3] = x; owe.u[c + 4] = y; owe.u[c + 5] = z; owed++;
  };
  /** Adds the distance between two points, along the chosen axes, to target t. */
  const span = (t: number, a: number, b: number, axes: number[]) => {
    const d = [0, 0, 0]; for (const c of axes) d[c] = P[b * 3 + c] - P[a * 3 + c];
    const len = Math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
    value[t] += len;
    if (len < 1e-9) return;
    pull(t, a, -d[0] / len, -d[1] / len, -d[2] / len); pull(t, b, d[0] / len, d[1] / len, d[2] / len);
  };
  /** The same along two free directions. */
  const across = (t: number, a: number, b: number, dirs: readonly (readonly number[])[]) => {
    const d = [0, 1, 2].map((c) => P[b * 3 + c] - P[a * 3 + c]), s = dirs.map((u) => u[0] * d[0] + u[1] * d[1] + u[2] * d[2]), len = Math.hypot(...s);
    value[t] += len;
    if (len < 1e-9) return;
    const [x, y, z] = [0, 1, 2].map((c) => dirs.reduce((n, u, i) => n + (s[i] / len) * u[c], 0));
    pull(t, a, -x, -y, -z); pull(t, b, x, y, z);
  };
  const LEVEL = [[1, 0, 0], [0, 0, 1]];
  const XZ = [0, 2], Y = [1], XYZ = [0, 1, 2];
  const KG = 1000 * DENSITY;
  /** How fast the volume grows with a morph on this body. */
  const swell = (w: ArrayLike<number>, a: number) => { const row = data.volume.h[a]; let d = data.volume.g[a]; for (let b = 0; b < nm; b++) if (w[b]) d += row[b] * w[b]; return d; };
  const evaluate = (w: ArrayLike<number>) => {
    place(w); value.fill(0); owed = 0;
    const at = (t: Target) => TARGETS.indexOf(t);
    span(at("height"), sole, crown, Y);
    span(at("shoulder"), shoulder[1], shoulder[0], [0]);
    tapes.forEach((tape, i) => {
      tape.forEach((p, j) => { flat[j * 2] = P[p * 3]; flat[j * 2 + 1] = P[p * 3 + 2]; });
      const ring = hull(flat, orders[i]);
      ring.forEach((j, n) => span(at(TAPES[i]), tape[j], tape[ring[(n + 1) % ring.length]], XZ));
    });
    span(at("arm"), acromion, elbow, XYZ); span(at("arm"), elbow, wrist, XYZ);
    span(at("leg"), sole, hip, Y); span(at("inseam"), sole, crotch, Y);
    span(at("torso"), hip, nape, Y); span(at("shoe"), heel, toe, [2]);
    for (const [n, { k, points, plane }] of finer.entries()) {
      const dirs = plane ?? LEVEL;
      points.forEach((p, j) => dirs.forEach((u, i) => { flat[j * 2 + i] = u[0] * P[p * 3] + u[1] * P[p * 3 + 1] + u[2] * P[p * 3 + 2]; }));
      const ring = hull(flat, orders[TAPES.length + n]);
      ring.forEach((j, i) => across(at(k), points[j], points[ring[(i + 1) % ring.length]], dirs));
    }
    if (model !== "male") span(at("kneeJoint"), sole, kneeAt, Y);
    if (fine.includes("waistHeight")) {
      const t = at("waistHeight"), ring = tapes[TAPES.indexOf("waist")], n = ring.length;
      for (const p of ring) { value[t] += (P[p * 3 + 1] - P[sole * 3 + 1]) / n; pull(t, p, 0, 1 / n, 0); }
      pull(t, sole, 0, -1, 0);
    }
    const { v0, g } = data.volume;
    let vol = v0;
    for (let a = 0; a < nm; a++) if (w[a]) vol += (w[a] * (g[a] + swell(w, a))) / 2;
    value[at("weight")] = vol * KG;
  };
  /** Derivatives of the last evaluated body by one morph. */
  const slopes = (w: ArrayLike<number>, k: number) => {
    const m = M[k], { t, p, u } = owe;
    for (let i = 0; i < T; i++) G[i * nm + k] = 0;
    for (let i = 0; i < owed; i++) { const q = p[i] * 3, c = i * 3; G[t[i] * nm + k] += u[c] * m[q] + u[c + 1] * m[q + 1] + u[c + 2] * m[q + 2]; }
    G[TARGETS.indexOf("weight") * nm + k] = swell(w, k) * KG;
  };

  let sloped = 0;
  const spread = (x: Float64Array, proportion: number) => {
    const w = new Float64Array(nm);
    w[feminine] = proportion - 0.2; // the base mesh is one fifth feminine
    if (model !== "male" && womanly >= 0) w[womanly] = Math.min(1, Math.max(0, (proportion - 0.2) / 0.8));
    if (sloped) w[slope] = sloped;
    knobs.forEach((k, i) => { if (x[i] >= 0) w[k.up] += x[i]; else w[k.down] += k.sign * x[i]; });
    return w;
  };
  evaluate(new Float64Array(nm));
  const footCm = value[TARGETS.indexOf("shoe")];

  let reached = new Float64Array(nk);
  /** Always from the same start, so that a body is the same one after a reload as while it was dragged. */
  function solve(m: BodyShape): Float64Array {
    const w = search(m);
    // A weight that the tapes do not allow can trap the search. Then the tapes go first, from a fresh start.
    const off = () => TAPES.some((t) => Math.abs(value[TARGETS.indexOf(t)] - m[t]) > 0.5);
    if (model === "male" || !off()) return w;
    kilos = 6; search(m);
    kilos = 2; const again = search(m, reached); kilos = 0.4;
    return again;
  }
  function search(m: BodyShape, from = new Float64Array(nk)): Float64Array {
    if (wide) { sloped = ((m.shoulderSlope ?? 0.5) - 0.5) * 2.4; rest[muscle] = ((m.muscularity ?? 0.5) - 0.5) * 1.8; }
    // Muscle that was asked for is kept, muscle that was not follows the tapes.
    const reach = (i: number) => (i === muscle && m.muscularity !== undefined ? 0.06 : knobs[i].spread);
    asked = m;
    const want = TARGETS.map((t) => { const e = hint(t); return e ? expected(t as "upperArm", m, e.share) : (t === "shoe" ? (wide && m.footLength !== undefined ? m.footLength : (footCm * m.shoe) / FOOT.size) : t === "kneeJoint" ? KNEE * m.leg : m[t]!); });
    // Past PULL kilograms the weight pulls no harder: tapes that do not allow it must not cost height.
    const heavy = TARGETS.indexOf("weight"), ease = () => (model === "male" ? 1 : Math.min(1, PULL / Math.max(1e-9, Math.abs(value[heavy] - want[heavy]))));
    const cost = (x: Float64Array) => {
      let c = 0;
      for (let t = 0; t < T; t++) { const e = ((value[t] - want[t]) / tolerance(TARGETS[t])) ** 2, s = t === heavy ? ease() : 1; c += s < 1 ? e * s * (2 - s) : e; }
      for (let i = 0; i < nk; i++) c += ((x[i] - rest[i]) / reach(i)) ** 2;
      return c;
    };
    let x = from.slice(), w = spread(x, m.proportion), damp = 1e-3;
    const active = (i: number) => (x[i] >= 0 ? knobs[i].up : knobs[i].down), learn = () => { for (let i = 0; i < nk; i++) slopes(w, active(i)); };
    evaluate(w); learn();
    let best = cost(x);
    const kept = value.slice();
    for (let it = 0; it < 24; it++) {
      const A = new Float64Array(nk * nk), r = new Float64Array(nk);
      const J = new Float64Array(T * nk), soft = Math.sqrt(ease()), tol = (t: number) => tolerance(TARGETS[t]) / (t === heavy ? soft : 1);
      for (let t = 0; t < T; t++) for (let i = 0; i < nk; i++) {
        const k = knobs[i];
        J[t * nk + i] = (x[i] >= 0 ? G[t * nm + k.up] : k.sign * G[t * nm + k.down]) / tol(t);
      }
      for (let i = 0; i < nk; i++) {
        for (let t = 0; t < T; t++) r[i] -= J[t * nk + i] * ((value[t] - want[t]) / tol(t));
        for (let j = 0; j < nk; j++) for (let t = 0; t < T; t++) A[i * nk + j] += J[t * nk + i] * J[t * nk + j];
        const p = 1 / reach(i) ** 2;
        A[i * nk + i] += p; r[i] -= p * (x[i] - rest[i]);
      }
      for (let i = 0; i < nk; i++) A[i * nk + i] *= 1 + damp;
      const d = cholesky(A, r, nk);
      const next = x.map((v, i) => Math.min(knobs[i].max, Math.max(knobs[i].min, v + d[i])));
      const nw = spread(next, m.proportion);
      evaluate(nw);
      const c = cost(next);
      if (c < best) {
        const done = best - c < 1e-3 * (1 + c);
        x = next; w = nw; best = c; damp = Math.max(1e-6, damp / 8); kept.set(value);
        if (done) break;
        learn();
      } else {
        damp = damp * 10 + 1e-3;
        value.set(kept);
        if (damp > 1e4) break;
      }
    }
    reached = x;
    if (nm === data.morphNames.length) return w;
    const all = new Float64Array(data.morphNames.length); all.set(w);
    return all;
  }
  return {
    solve,
    measure(w: ArrayLike<number>): Measured {
      evaluate(w);
      const out = Object.fromEntries(TARGETS.flatMap((t, i) => (t === "kneeJoint" ? [] : [[t, value[i]]]))) as Measured;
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
