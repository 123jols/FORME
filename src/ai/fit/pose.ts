/**
 * Where the parts of a top are in a photo, found by laying a simple paper garment (body, collar, two bending sleeves) over its silhouette until both agree.
 * Unlike reading corners off the outline this also works when a sleeve lies against the body, a side is covered, or the picture cuts the garment off:
 * what is outside the picture is unknown and costs nothing. How well the two agree is the confidence. Pure.
 */
import type { Point } from "./template";

export interface Sleeve { /** degrees out from straight down */ angle: number; /** the lower half turns back towards the body, degrees */ bend: number; /** from the middle of the armhole */ length: number; cuff: number }
/** Lengths in mask pixels. Left and right as seen. */
export interface TopPose { cx: number; top: number; tilt: number; neck: number; collar: number; shoulder: number; drop: number; half: number; pit: number; hem: number; length: number; dip: number; L: Sleeve; R: Sleeve }
export interface PosedTop { pose: TopPose; /** 0..1, share of the silhouette both have in common */ agree: number; points: Record<string, Point> }

const SLEEVE = ["angle", "bend", "length", "cuff"] as const, BODY = ["cx", "top", "tilt", "neck", "collar", "shoulder", "drop", "half", "pit", "hem", "length", "dip"] as const;
const KEYS = [...BODY, ...SLEEVE.map((k) => `L.${k}`), ...SLEEVE.map((k) => `R.${k}`)], N = KEYS.length, at = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const ANGLES = new Set(["tilt", "L.angle", "R.angle", "L.bend", "R.bend"].map((k) => at[k])), RAD = Math.PI / 180;
/** What clothes look like, in units of half the chest: usual value and how much it varies. */
const USUAL: [string, number, number][] = [["neck", 0.33, 0.07], ["collar", 0.12, 0.12], ["shoulder", 0.88, 0.07], ["drop", 0.17, 0.05], ["pit", 0.98, 0.13], ["hem", 0.96, 0.1], ["length", 2.45, 0.6], ["dip", 0.05, 0.05], ["L.cuff", 0.42, 0.14], ["R.cuff", 0.42, 0.14]];

const turn = ([x, y]: Point, c: number, s: number, ox: number, oy: number): Point => [ox + x * c - y * s, oy + x * s + y * c];
/** Corners of the paper garment. */
function corners(v: Float64Array): { body: Point[]; sleeves: [Point[], Point[]]; points: Record<string, Point> } {
  const g = (k: string) => v[at[k]], c = Math.cos(g("tilt") * RAD), s = Math.sin(g("tilt") * RAD), put = (p: Point) => turn(p, c, s, g("cx"), g("top")), points: Record<string, Point> = {};
  const n = g("neck"), sh = g("shoulder"), h = g("half"), low = g("length");
  const body = ([[-n * 0.86, -g("collar")], [n * 0.86, -g("collar")], [n, 0], [sh, g("drop")], [h, g("pit")], [g("hem"), low], [0, low + g("dip")], [-g("hem"), low], [-h, g("pit")], [-sh, g("drop")], [-n, 0]] as Point[]).map(put);
  Object.assign(points, { neckL: body[10], neckR: body[2], shoulderL: body[9], shoulderR: body[3], armpitL: body[8], armpitR: body[4], hemL: body[7], hemR: body[5], hemC: body[6] });
  const sleeve = (side: "L" | "R"): Point[] => {
    const m = side === "L" ? -1 : 1, S: Point = [m * sh, g("drop")], A: Point = [m * h, g("pit")], a1 = g(`${side}.angle`) * RAD, a2 = (g(`${side}.angle`) - g(`${side}.bend`)) * RAD, l = g(`${side}.length`), cw = g(`${side}.cuff`) / 2, root = Math.hypot(S[0] - A[0], S[1] - A[1]);
    const d1: Point = [m * Math.sin(a1), Math.cos(a1)], d2: Point = [m * Math.sin(a2), Math.cos(a2)], am = (a1 + a2) / 2, M: Point = [(S[0] + A[0]) / 2, (S[1] + A[1]) / 2], E: Point = [M[0] + (d1[0] * l) / 2, M[1] + (d1[1] * l) / 2], C: Point = [E[0] + (d2[0] * l) / 2, E[1] + (d2[1] * l) / 2];
    // Outwards across the sleeve: up and away from the body.
    const ne: Point = [m * Math.cos(am), -Math.sin(am)], nc: Point = [m * Math.cos(a2), -Math.sin(a2)], we = (Math.min(root, h * 0.95) * 0.42 + cw * 1.1) / 2, off = (p: Point, q: Point, k: number): Point => [p[0] + q[0] * k, p[1] + q[1] * k];
    const line = [S, off(E, ne, we), off(C, nc, cw), off(C, nc, -cw), off(E, ne, -we), A].map(put);
    Object.assign(points, { [`elbowOut${side}`]: line[1], [`cuffTop${side}`]: line[2], [`cuffUnder${side}`]: line[3], [`elbowIn${side}`]: line[4] });
    return line;
  };
  return { body, sleeves: [sleeve("L"), sleeve("R")], points };
}
/** Marks the pixels of a polygon, nonzero winding, so that a folded sleeve stays solid. */
function paint(line: Point[], w: number, h: number, out: Uint8Array): void {
  let lo = h, hi = 0;
  for (const p of line) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  const cuts: [number, number][] = [];
  for (let y = Math.max(0, Math.ceil(lo - 0.5)); y < Math.min(h, hi - 0.5); y++) {
    cuts.length = 0;
    for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length]; if (a[1] > y + 0.5 !== b[1] > y + 0.5) cuts.push([a[0] + ((y + 0.5 - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), a[1] < b[1] ? 1 : -1]); }
    cuts.sort((a, b) => a[0] - b[0]);
    for (let i = 0, wind = 0; i + 1 < cuts.length; i++) { wind += cuts[i][1]; if (wind) for (let x = Math.max(0, Math.ceil(cuts[i][0] - 0.5)); x < Math.min(w, cuts[i + 1][0] - 0.5); x++) out[y * w + x] = 1; }
  }
}
/** Distance of every pixel to the nearest edge of the silhouette, in pixels (two passes, close enough). */
function toEdge(on: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h).fill(99);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, v = on[i]; if ((x && on[i - 1] !== v) || (y && on[i - w] !== v) || (x < w - 1 && on[i + 1] !== v) || (y < h - 1 && on[i + w] !== v)) d[i] = 0.5; }
  const relax = (x: number, y: number, dx: number, dy: number, k: number) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) d[y * w + x] = Math.min(d[y * w + x], d[Y * w + X] + k); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { relax(x, y, -1, 0, 1); relax(x, y, 0, -1, 1); relax(x, y, -1, -1, 1.41); relax(x, y, 1, -1, 1.41); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { relax(x, y, 1, 0, 1); relax(x, y, 0, 1, 1); relax(x, y, 1, 1, 1.41); relax(x, y, -1, 1, 1.41); }
  return d;
}
/** What is known about the sleeves already. any: short or long, whichever fits; a garment without sleeves has to be named as one, because a sleeve against the body looks the same. */
export type SleeveHint = "none" | "short" | "long" | "any";
/** Usual lengths, in halves of the chest. */
const REACH = { none: 0, short: 0.8, long: 1.9 };

/** `on`: 1 inside the garment. About 100 pixels a side is enough. */
export function poseTop(on: Uint8Array, w: number, h: number, sleeves: SleeveHint = "any"): PosedTop | null {
  let area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % w, y = (i - x) / w; area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  if (area < w * h * 0.03) return null;
  const weight = toEdge(on, w, h).map((d) => 0.35 + Math.min(d, 10) * 0.3), mine = new Uint8Array(w * h), bw = x1 - x0, bh = y1 - y0;
  const lay = (v: Float64Array) => { const c = corners(v); mine.fill(0); paint(c.body, w, h, mine); paint(c.sleeves[0], w, h, mine); paint(c.sleeves[1], w, h, mine); return c; };
  let reach = 0; // the length that the present try is about
  const cost = (v: Float64Array): number => {
    const k = v[at.half];
    if (k < 3) return 1e9;
    lay(v);
    let miss = 0;
    for (let i = 0; i < on.length; i++) if (mine[i] !== on[i]) miss += weight[i];
    let odd = 0;
    for (const [name, usual, spread] of USUAL) odd += ((v[at[name]] / k - usual) / spread) ** 2;
    odd += (v[at.tilt] / 6) ** 2;
    for (const s of ["L", "R"]) { const a = v[at[`${s}.angle`]], b = v[at[`${s}.bend`]], l = v[at[`${s}.length`]] / k; odd += (Math.max(0, 4 - a) / 3) ** 2 + (Math.max(0, a - 100) / 8) ** 2 + (b / 30) ** 2 + (Math.max(0, l - 2.5) / 0.15) ** 2 + (Math.max(0, -l) / 0.02) ** 2 + (Math.max(0, 0.15 - v[at[`${s}.cuff`]] / k) / 0.05) ** 2; odd += ((l - reach) / (reach ? 0.32 : 0.05)) ** 2; }
    odd += ((v[at["L.length"]] - v[at["R.length"]]) / k / 0.14) ** 2 + ((v[at["L.cuff"]] - v[at["R.cuff"]]) / k / 0.08) ** 2 + ((v[at["L.angle"]] - v[at["R.angle"]]) / 45) ** 2;
    return miss / area + odd * 0.0022;
  };
  const start = (half: number, angle: number, l: number): Float64Array => {
    const v = new Float64Array(N), set = (k: string, x: number) => { v[at[k]] = x; };
    for (const [k, u] of USUAL) set(k, u * half);
    set("cx", (x0 + x1) / 2); set("top", y0 + half * 0.12); set("half", half); set("length", Math.max(half * 1.3, bh - half * 0.17));
    for (const s of ["L", "R"]) { set(`${s}.angle`, angle); set(`${s}.length`, l * half); }
    return v;
  };
  const improve = (v: Float64Array, rounds: number, first: number): number => {
    let best = cost(v);
    const step = Float64Array.from({ length: N }, (_, i) => (ANGLES.has(i) ? (i === at.tilt ? 3 : 12) * first : v[at.half] * 0.16 * first));
    for (let r = 0; r < rounds; r++) for (let i = 0; i < N; i++) {
      const old = v[i];
      let won = false;
      for (const s of [step[i], -step[i]]) { v[i] = old + s; const c = cost(v); if (c < best - 1e-7) { best = c; won = true; break; } v[i] = old; }
      step[i] = won ? step[i] * 1.5 : step[i] * -0.55;
    }
    return best;
  };
  // Sleeves spread, hanging or against the body; the chest is read from the width that this leaves for it.
  const tries: { v: Float64Array; c: number; reach: number }[] = [], lengths = sleeves === "any" ? [REACH.short, REACH.long] : [REACH[sleeves]];
  for (const angle of [10, 30, 60, 88]) for (const l of lengths) {
    if (l < 0.1 && angle !== 30) continue;
    reach = l;
    const wide = l < 0.1 ? 1 : 0.95 + l * Math.sin(angle * RAD) + 0.21 * Math.cos(angle * RAD), v = start(Math.min(bw / 2 / wide, bh / 1.7), angle, l);
    tries.push({ v, c: improve(v, 9, 1), reach });
  }
  tries.sort((a, b) => a.c - b.c);
  for (const t of tries.slice(0, 3)) { reach = t.reach; t.c = improve(t.v, 34, 0.5); }
  tries.sort((a, b) => a.c - b.c);
  const v = tries[0].v;
  reach = tries[0].reach;
  improve(v, 24, 0.2);
  const { points } = lay(v), get = (k: string) => v[at[k]], sleeve = (s: string): Sleeve => ({ angle: get(`${s}.angle`), bend: get(`${s}.bend`), length: get(`${s}.length`), cuff: get(`${s}.cuff`) });
  let both = 0, either = 0;
  for (let i = 0; i < on.length; i++) { if (on[i] && mine[i]) both++; if (on[i] || mine[i]) either++; }
  return { pose: { ...Object.fromEntries(BODY.map((k) => [k, get(k)])), L: sleeve("L"), R: sleeve("R") } as unknown as TopPose, agree: both / either, points };
}
