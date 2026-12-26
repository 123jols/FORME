/** Paints the garment's flat texture from its photos. What no photo shows is filled with the photo's own cloth, never with a copied print. Pure. */
import type { Pixels } from "../vision/measure";
import { fill } from "./fill";
import { acrossLeg } from "./legs";
import type { Island, PhotoTemplate, Point } from "./template";
import type { PanelMap } from "./warp";

type Rgba = Pixels & { data: Uint8ClampedArray };
/** `px` has no holes: background and print are already filled with cloth. `keep` is 255 where the photo shows clean cloth. */
export interface Source { px: Rgba; keep: Uint8Array; panels: PanelMap[] }
const BLEED = 18, STEP = 8;
const LUM = [0.299, 0.587, 0.114];

/** Pixels inside a polygon, and up to `grow` pixels outside: 2 inside, 1 in the border, 0 elsewhere. */
export function raster(line: Point[], size: number, grow: number): { x0: number; y0: number; w: number; h: number; on: Uint8Array } {
  const P = line.map(([x, y]): Point => [x * size, y * size]), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - grow), y0 = Math.max(0, Math.floor(Math.min(...ys)) - grow), x1 = Math.min(size, Math.ceil(Math.max(...xs)) + grow), y1 = Math.min(size, Math.ceil(Math.max(...ys)) + grow), w = x1 - x0, h = y1 - y0, on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const cy = y + y0 + 0.5, cuts: number[] = [];
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (a[1] > cy !== b[1] > cy) cuts.push(a[0] + ((cy - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); });
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) for (let x = Math.max(0, Math.ceil(cuts[c] - x0 - 0.5)); x < Math.min(w, cuts[c + 1] - x0 - 0.5); x++) on[y * w + x] = 2;
  }
  let edge: number[] = [];
  for (let i = 0; i < on.length; i++) if (on[i] === 2) edge.push(i);
  for (let r = 0; r < grow; r++) {
    const next: number[] = [];
    for (const i of edge) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < on.length && !on[j]) { on[j] = 1; next.push(j); } }
    edge = next;
  }
  return { x0, y0, w, h, on };
}
function bilinear({ data, width: w, height: h }: Pixels, x: number, y: number, out: number[]): void {
  const u = Math.min(w - 1.001, Math.max(0, x * w - 0.5)), v = Math.min(h - 1.001, Math.max(0, y * h - 0.5)), u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0, i = (v0 * w + u0) * 4, j = i + (w > 1 ? 4 : 0), d = h > 1 ? w * 4 : 0;
  for (let c = 0; c < 4; c++) out[c] = (data[i + c] * (1 - fu) + data[j + c] * fu) * (1 - fv) + (data[i + d + c] * (1 - fu) + data[j + d + c] * fu) * fv;
}
/** A map read at every eighth pixel and interpolated between: the spline is smooth, and this is sixty times faster. */
export function gridded(map: PanelMap["map"], x0: number, y0: number, w: number, h: number, size: number): (x: number, y: number) => Point {
  const W = Math.ceil(w / STEP) + 2, H = Math.ceil(h / STEP) + 2, g = new Float32Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g.set(map((x0 + i * STEP) / size, (y0 + j * STEP) / size), (j * W + i) * 2);
  return (x, y) => {
    const u = x / STEP, v = y / STEP, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, o = (j * W + i) * 2, at = (c: number) => (g[o + c] * (1 - fu) + g[o + 2 + c] * fu) * (1 - fv) + (g[o + W * 2 + c] * (1 - fu) + g[o + W * 2 + 2 + c] * fu) * fv;
    return [at(0), at(1)];
  };
}

export interface Cloth { /** mean colour */ mean: [number, number, number]; /** square of clean cloth */ tile: Float32Array; side: number }
/** A clean square of a panel as differences from the mean colour. Plain cloth: the square with the least drawing in it, so no seam, button or fold is repeated. `whole` keeps the full drawing, for cloth patterned all over. */
export function sampleCloth(atlas: Uint8ClampedArray, clean: Uint8Array, size: number, [l, t, r, b]: Island["box"], whole: boolean): Cloth {
  const x0 = Math.round(l * size), y0 = Math.round(t * size), w = Math.round((r - l) * size), h = Math.round((b - t) * size), side = Math.max(8, Math.round(Math.min(w, h) * (whole ? 0.42 : 0.1))), sum = [0, 0, 0], L = (i: number) => LUM[0] * atlas[i * 4] + LUM[1] * atlas[i * 4 + 1] + LUM[2] * atlas[i * 4 + 2];
  let n = 0, best = { score: Infinity, x: x0 + ((w - side) >> 1), y: y0 + ((h - side) >> 1) };
  for (let y = y0; y < y0 + h; y += 3) for (let x = x0; x < x0 + w; x += 3) { const i = y * size + x; if (clean[i]) { for (let c = 0; c < 3; c++) sum[c] += atlas[i * 4 + c]; n++; } }
  const mean = sum.map((s) => s / (n || 1)) as [number, number, number], hop = Math.max(4, side >> 1), cell = Math.max(2, side >> 3);
  for (let y = y0; y + side <= y0 + h; y += hop) for (let x = x0; x + side <= x0 + w; x += hop) {
    let k = 0, all = 0, off = 0, low = 255, high = 0;
    // Means of small cells: threads vanish in them, seams and buttons do not.
    for (let v = 0; v + cell <= side; v += cell) for (let u = 0; u + cell <= side; u += cell) {
      let s = 0, m = 0;
      for (let q = 0; q < cell; q += 2) for (let p = 0; p < cell; p += 2) { const i = (y + v + q) * size + x + u + p; all++; if (clean[i]) { k++; m++; s += L(i); for (let c = 0; c < 3; c++) off += Math.abs(atlas[i * 4 + c] - mean[c]); } }
      if (m) { low = Math.min(low, s / m); high = Math.max(high, s / m); }
    }
    // Buttons sit in the middle of a front, and a pattern goes on without them.
    if (whole && x < x0 + w * 0.56 && x + side > x0 + w * 0.44) off += k * 200;
    const score = k < all * 0.97 ? 1e6 * (2 - k / all) : whole ? off / k : high - low + off / k / 2;
    if (score < best.score) best = { score, x, y };
  }
  const tile = new Float32Array(side * side * 3), r2 = Math.max(2, Math.round(side / (whole ? 1 : 16)));
  if (best.score >= 1e6) return { mean, tile, side };
  for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) for (let c = 0; c < 3; c++) tile[(v * side + u) * 3 + c] = clean[(best.y + v) * size + best.x + u] ? atlas[((best.y + v) * size + best.x + u) * 4 + c] - mean[c] : 0;
  // Folds and shadows are larger than threads: taking the local mean away leaves only the threads.
  const soft = blur(tile, side, r2);
  const threads = tile.map((v, i) => v - soft[i]);
  // Neither may a crease that runs right across the square: it would come back as lines over the whole back.
  if (!whole) for (const step of [1, side]) for (let a = 0; a < side; a++) for (let c = 0; c < 3; c++) { const at = (b: number) => (a * (step === 1 ? side : 1) + b * step) * 3 + c; let m = 0; for (let b = 0; b < side; b++) m += threads[at(b)] / side; for (let b = 0; b < side; b++) threads[at(b)] -= m; }
  // One speck or stitch would come back in every tile as a grid of dots, so plain threads are kept within their usual strength.
  if (!whole) { const most = 1.6 * Math.sqrt(threads.reduce((s, v) => s + v * v, 0) / threads.length); threads.forEach((v, i) => { threads[i] = Math.min(most, Math.max(-most, v)); }); }
  return { mean, tile: threads, side };
}
function blur(a: Float32Array, n: number, r: number): Float32Array {
  const pass = (src: Float32Array, step: number, line: number) => { const out = new Float32Array(src.length); for (let j = 0; j < n; j++) for (let c = 0; c < 3; c++) { let s = 0, k = 0; const at = (i: number) => (j * line + i * step) * 3 + c; for (let i = -r; i < n; i++) { if (i + r < n) { s += src[at(i + r)]; k++; } if (i - r - 1 >= 0) { s -= src[at(i - r - 1)]; k--; } if (i >= 0) out[at(i)] = s / k; } } return out; };
  return pass(pass(a, 1, n), n, 1);
}
/** Cloth at any place: mirrored at the tile's edges, so no seam shows. */
const clothAt = ({ mean, tile, side }: Cloth, x: number, y: number, c: number) => { const m = (v: number) => { const k = v % (2 * side); return k < side ? k : 2 * side - 1 - k; }; return mean[c] + tile[(m(y) * side + m(x)) * 3 + c]; };

/** Lines all over the cloth, up or across: at many heights the same light and dark come back at the same places. Folds are too soft and too few for that. */
export function striped(atlas: Uint8ClampedArray, clean: Uint8Array, size: number, [l, t, r, b]: Island["box"]): "up" | "across" | "both" | null {
  const x0 = Math.round((l + (r - l) * 0.08) * size), y0 = Math.round((t + (b - t) * 0.4) * size), w = Math.round((r - l) * 0.34 * size), h = Math.round((b - t) * 0.42 * size), BANDS = 8;
  const lines = (up: boolean) => {
    const long = up ? w : h, deep = Math.floor((up ? h : w) / BANDS), rows: Float64Array[] = [];
    for (let k = 0; k < BANDS; k++) {
      const row = new Float64Array(long);
      for (let p = 0; p < long; p++) { let s = 0, n = 0; for (let q = 0; q < deep; q += 2) { const i = up ? (y0 + k * deep + q) * size + x0 + p : (y0 + p) * size + x0 + k * deep + q; if (clean[i]) { s += LUM[0] * atlas[i * 4] + LUM[1] * atlas[i * 4 + 1] + LUM[2] * atlas[i * 4 + 2]; n++; } } row[p] = n ? s / n : p ? row[p - 1] : 0; }
      const R = Math.max(4, Math.round(long * 0.07)), soft = row.map((_, p) => { let s = 0, n = 0; for (let q = Math.max(0, p - R); q <= Math.min(long - 1, p + R); q++) { s += row[q]; n++; } return s / n; });
      rows.push(row.map((v, p) => v - soft[p]));
    }
    let alike = 0, strong = 0;
    const size2 = (a: Float64Array) => a.reduce((s, v) => s + v * v, 0);
    for (let k = 1; k < BANDS; k++) { let best = 0; const a = rows[k - 1], c = rows[k]; for (let d = -4; d <= 4; d++) { let s = 0; for (let p = 4; p < long - 4; p++) s += a[p] * c[p + d]; best = Math.max(best, s / (Math.sqrt(size2(a) * size2(c)) || 1)); } if (best > 0.55) alike++; }
    for (const a of rows) strong += Math.sqrt(size2(a) / long) / BANDS;
    // One edge across the panel, such as the ribbing, comes back in every band as well. Stripes are many.
    const middle = rows[0].map((_, p) => rows.reduce((s, r) => s + r[p], 0) / BANDS), least = Math.sqrt(size2(middle) / long) * 0.5;
    let turns = 0, last = 0;
    for (const v of middle) if (Math.abs(v) > least) { const s = Math.sign(v); if (last && s !== last) turns++; last = s; }
    return strong > 4 && alike >= BANDS - 3 && turns >= 5;
  };
  const up = lines(true), across = lines(false);
  return up && across ? "both" : up ? "up" : across ? "across" : null;
}
/** Stripes that run up and down, as one clean row that can go on for ever: the middle colour of a low band at every place across the front, cut to a whole number of repeats. A square of the photo would bring its folds along and bend the lines at every seam. */
export function stripeRow(atlas: Uint8ClampedArray, clean: Uint8Array, size: number, [l, t, r, b]: Island["box"]): Float32Array | null {
  const deep = Math.max(6, Math.round((b - t) * size * 0.035)), w = Math.round((r - l) * 0.33 * size), LOW = 0.045, R = Math.max(4, Math.round((r - l) * size * LOW));
  let best: { like: number; shift: number; row: Float32Array } | null = null, all = 0;
  const steps: number[] = [];
  for (const at of [0.09, 0.58]) for (let f = 0.34; f < 0.86; f += 0.04) {
    const x0 = Math.round((l + (r - l) * at) * size), y0 = Math.round((t + (b - t) * f) * size), row = new Float32Array(w * 3), v: number[] = [];
    let holes = 0;
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { v.length = 0; for (let y = 0; y < deep; y++) { const i = (y0 + y) * size + x0 + x; if (clean[i]) v.push(atlas[i * 4 + c]); } if (!v.length) holes++; v.sort((a, z) => a - z); row[x * 3 + c] = v.length ? v[v.length >> 1] : x ? row[x * 3 + c - 3] : 0; }
    if (holes > w * 0.1) continue;
    all++;
    // Folds are broader than stripes: without them, only the lines are left.
    const flat = row.map((q, i) => { const x = Math.floor(i / 3), c = i % 3; let s = 0, n = 0; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) { s += row[k * 3 + c]; n++; } return q - s / n; }), light = Float32Array.from({ length: w }, (_, x) => LUM[0] * flat[x * 3] + LUM[1] * flat[x * 3 + 1] + LUM[2] * flat[x * 3 + 2]);
    // Repeats: after the first stripe has passed, the shift at which the row looks most like itself, rather a longer one.
    const same = (d: number) => { let s = 0, a = 0, z = 0; for (let x = 0; x + d < w; x++) { s += light[x] * light[x + d]; a += light[x] ** 2; z += light[x + d] ** 2; } return s / (Math.sqrt(a * z) || 1); };
    let shift = 0, like = 0, top = 0, d = 3;
    while (d < w * 0.3 && same(d) > 0) d++;
    for (; d < w * 0.6; d++) { const k = same(d); if (k + (d / w) * 0.15 > top) { top = k + (d / w) * 0.15; like = k; shift = d; } }
    if (!shift || like < 0.6 || light.reduce((s, q) => s + q * q, 0) / w < 6) continue;
    steps.push(shift);
    // Letters among the stripes do not come back, so the most even row is one without them.
    if (!best || like > best.like) best = { like, shift, row: flat.slice(0, shift * 3) };
  }
  // Flowers and letters look like themselves here and there, but at another distance each time.
  return best && steps.filter((d) => Math.abs(d - best.shift) <= 1 + best.shift * 0.06).length >= Math.max(3, all * 0.35) ? best.row : null;
}

/** The slope of the light across the panel: a smooth surface through log brightness, returned as a factor per place. 1 where nothing is known. */
export function lightSlope(atlas: Uint8ClampedArray, clean: Uint8Array, size: number, [l, t, r, b]: Island["box"], share: number): (u: number, v: number) => number {
  const f = (u: number, v: number) => { const x = ((u - l) / (r - l)) * 2 - 1, y = ((v - t) / (b - t)) * 2 - 1; return [1, x, y, x * y, x * x, y * y]; }, A = Array.from({ length: 6 }, () => new Float64Array(7));
  let n = 0;
  for (let y = Math.round(t * size); y < b * size; y += 7) for (let x = Math.round(l * size); x < r * size; x += 7) {
    const i = y * size + x;
    if (!clean[i]) continue;
    const g = f(x / size, y / size), L = Math.log(8 + LUM[0] * atlas[i * 4] + LUM[1] * atlas[i * 4 + 1] + LUM[2] * atlas[i * 4 + 2]);
    n++;
    for (let p = 0; p < 6; p++) { for (let q = 0; q < 6; q++) A[p][q] += g[p] * g[q]; A[p][6] += g[p] * L; }
  }
  if (n < 200) return () => 1;
  for (let c = 0; c < 6; c++) { A[c][c] += 1e-6 * n; for (let q = 0; q < 6; q++) if (q !== c) { const k = A[q][c] / A[c][c]; for (let j = c; j < 7; j++) A[q][j] -= k * A[c][j]; } }
  const w = A.map((row, i) => row[6] / row[i]), mean = w[0] + w[4] / 3 + w[5] / 3;
  return (u, v) => { const g = f(Math.min(r, Math.max(l, u)), Math.min(b, Math.max(t, v))); return Math.exp(-share * (g.reduce((s, x, i) => s + x * w[i], 0) - mean)); };
}

export interface Atlas { data: Uint8ClampedArray; size: number; base: string; /** The ribbed band of a round neck has no place in the picture: its colour, read from the photo where the neck begins. */ neck: string; seen: { front: boolean; back: boolean; sleeves: boolean } }
/** plain: one colour with its threads. repeat: stripes, checks and the like go on over unseen sides. once: tie-dye or a picture over everything, whose colours go on softly, without its drawing. */
export type ClothKind = "plain" | "repeat" | "once";
export function paintAtlas(t: PhotoTemplate, sources: Partial<Record<"front" | "back", Source>>, size: number, kind: ClothKind): Atlas {
  const data = new Uint8ClampedArray(size * size * 4), clean = new Uint8Array(size * size), done = new Uint8Array(size * size), c4 = [0, 0, 0, 0], seen = { front: !!sources.front, back: !!sources.back, sleeves: false };
  for (const s of [sources.front, sources.back]) if (s) for (const p of s.panels) {
    // The leaves of a patterned collar are cut across the cloth, so they are filled with it below.
    if (p.island === "collar" && kind !== "plain") continue;
    const island = t.islands[p.island], { x0, y0, w, h, on } = raster(island.outline, size, BLEED), at = gridded(p.map, x0, y0, w, h, size), body = p.island === "front" || p.island === "back";
    if (p.island.startsWith("sleeve")) seen.sleeves = true;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!on[y * w + x]) continue;
      const share = Math.round(p.shows((x + x0 + 0.5) / size, (y + y0 + 0.5) / size) * 255), i = (y + y0) * size + x + x0;
      if (!share || done[i] === 255) continue;
      const [u, v] = at(x + 0.5, y + 0.5), k = share / (share + done[i]);
      bilinear(s.px, u, v, c4);
      for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * (1 - k) + c4[c] * k;
      done[i] = Math.min(255, done[i] + share);
      if (done[i] === 255) data[i * 4 + 3] = 255;
      const X = Math.floor(u * s.px.width), Y = Math.floor(v * s.px.height);
      if (on[y * w + x] === 2 && share === 255 && X >= 0 && Y >= 0 && X < s.px.width && Y < s.px.height && s.keep[Y * s.px.width + X]) clean[i] = 1;
    }
    if (body && kind === "plain") { const f = lightSlope(data, clean, size, island.box, 0.6); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) { const i = (y + y0) * size + x + x0, k = f((x + x0) / size, (y + y0) / size); for (let c = 0; c < 3; c++) data[i * 4 + c] *= k; } }
  }
  if (kind === "plain") { if (t.islands.collar) cleanPatches(data, done, size, t.islands.collar, 0.11, []); const own = t.islands.front && seen.front ? palette(data, done, size, t.islands.front.box) : []; if (own.length) for (const n of ["sleeveL", "sleeveR"]) if (t.islands[n]) cleanPatches(data, done, size, t.islands[n], 0.025, own); }
  const side = seen.front ? "front" : "back", from = t.islands[side] ? side : `${side}L`;
  if (kind === "plain" && striped(data, clean, size, t.islands[from].box)) return paintAtlas(t, sources, size, "repeat");
  const lines = kind === "repeat" && t.islands[side] ? striped(data, clean, size, t.islands[from].box) : "both", row = lines === "up" || lines === null ? stripeRow(data, clean, size, t.islands[from].box) : null;
  if (row) straightSleeves(t, data, done, size);
  const cloth = sampleCloth(data, clean, size, t.islands[from].box, kind === "repeat"), soft = kind === "once" && t.islands[side] ? softPanel(data, size, t.islands[from].box) : null;
  const across = new Map([...(sources.front?.panels ?? []), ...(sources.back?.panels ?? [])].flatMap((p) => (p.across ? [[p.island, p.across] as const] : [])));
  const striping = (x: number, c: number) => cloth.mean[c] + (row ? row[((Math.round(x) % (row.length / 3)) + row.length / 3) % (row.length / 3) * 3 + c] : 0);
  for (const [name, island] of Object.entries(t.islands)) {
    const { x0, y0, w, h, on } = raster(island.outline, size, BLEED), other = across.get(name), [l, top, r, b] = island.box, softSleeve = soft && other ? softPanel(data, size, island.box) : null;
    // The leg on the other side keeps the wash and the shades of this one, without its seams and pockets.
    const leg = seen.front && seen.back ? null : acrossLeg(t, name), legAt = leg && gridded(leg.at, x0, y0, w, h, size), wash = leg && kind !== "repeat" ? softPanel(data, size, t.islands[leg.from].box) : null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y + y0) * size + x + x0;
      if (!on[y * w + x] || done[i] === 255) continue;
      const k = done[i] / 255, u = (x + x0 + 0.5) / size, v = (y + y0 + 0.5) / size;
      // The back continues round the sides, so it is the front seen in a mirror.
      if (legAt && leg) {
        const [mu, mv] = legAt(x + 0.5, y + 0.5);
        if (wash) { const c3 = wash(...inBox([mu, mv], t.islands[leg.from].box)); for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * k + (c3[c] + (kind === "plain" ? clothAt(cloth, x, y, c) - cloth.mean[c] : 0)) * (1 - k); }
        else { const m = (Math.min(size - 1, Math.floor(mv * size)) * size + Math.min(size - 1, Math.floor(mu * size))) * 4; for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * k + data[m + c] * (1 - k); }
        done[i] = 255; continue;
      }
      if (row) { for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * k + striping(name === "collar" ? y : x, c) * (1 - k); done[i] = 255; continue; }
      const q = softSleeve && other ? softSleeve(...inBox(other(u, v), island.box)) : soft ? soft((r - u) / (r - l), (v - top) / (b - top)) : null;
      if (other && kind === "repeat") { const [mu, mv] = other(u, v), m = (Math.min(size - 1, Math.max(0, Math.floor(mv * size))) * size + Math.min(size - 1, Math.max(0, Math.floor(mu * size)))) * 4; if (data[m + 3] === 255) { for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * k + data[m + c] * (1 - k); done[i] = 255; continue; } }
      for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * k + (q ? q[c] : name === "collar" ? clothAt(cloth, y, x, c) : clothAt(cloth, x, y, c)) * (1 - k);
      done[i] = 255;
    }
  }
  for (let i = 0; i < done.length; i++) { if (!done[i]) for (let c = 0; c < 3; c++) data[i * 4 + c] = cloth.mean[c]; data[i * 4 + 3] = 255; }
  const hex = (m: number[]) => `#${m.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return { data, size, base: hex(cloth.mean), neck: hex(neckBand(data, t.islands.front, size) ?? cloth.mean), seen };
}
function neckBand(data: Uint8ClampedArray, front: Island | undefined, size: number): number[] | null {
  const c = front?.marks.neckC, l = front?.marks.neckL, r = front?.marks.neckR;
  if (!c || !l || !r) return null;
  const half = (r[0] - l[0]) / 2, got: number[][] = [[], [], []];
  for (let y = 0.003; y < 0.011; y += 1 / size) for (let x = -0.45; x <= 0.45; x += 0.02) { const i = (Math.round((c[1] + y - x * x * (c[1] - (l[1] + r[1]) / 2)) * size) * size + Math.round((c[0] + x * half) * size)) * 4; for (let q = 0; q < 3; q++) got[q].push(data[i + q]); }
  return got.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
}
/** Sleeves of striped cloth: a photographed sleeve bends and folds, and its lines with it. They are taken out, but for the cuffs, to be filled with straight ones. A sleeve in quite another colour stays as it is. */
function straightSleeves(t: PhotoTemplate, data: Uint8ClampedArray, done: Uint8Array, size: number): void {
  const mean = ([l, a, r, b]: Island["box"]) => { const m = [0, 0, 0]; let n = 0; for (let y = Math.round(a * size); y < b * size; y += 3) for (let x = Math.round(l * size); x < r * size; x += 3) { const i = y * size + x; if (done[i] === 255) { n++; for (let c = 0; c < 3; c++) m[c] += data[i * 4 + c]; } } return m.map((v) => v / (n || 1)); }, front = mean((t.islands.front ?? t.islands.back).box), light = (m: number[]) => m[0] + m[1] + m[2] + 1;
  for (const name of ["sleeveL", "sleeveR"]) {
    const s = t.islands[name];
    if (!s) continue;
    const m = mean(s.box), k = light(front) / light(m);
    if (k > 1.9 || k < 0.6 || Math.hypot(...m.map((v, c) => v * k - front[c])) > 40) continue;
    const { x0, y0, w, h, on } = raster(s.outline, size, BLEED), cuff = t.islands.collar ? s.marks.crown[1] + (s.marks.cuffTop[1] - s.marks.crown[1]) * 0.9 : 2;
    for (let y = 0; y < h; y++) if ((y + y0) / size < cuff) for (let x = 0; x < w; x++) if (on[y * w + x]) done[(y + y0) * size + x + x0] = 0;
  }
}
/** What shows in or beside the neck opening, such as the backdrop, a label or the lining, comes along with the leaves of the collar. Patches that are clearly unlike the rest of the collar and broad are taken out, to be filled with cloth. Stripes and piping are narrow, and a collar of two halves in other colours has no odd patch. The same for backdrop between arm and body on the sleeves, where colours of the front may stay. */
function cleanPatches(data: Uint8ClampedArray, done: Uint8Array, size: number, { outline, box }: Island, /** half of the least width, in heights of the part */ broad: number, /** colours that belong to the garment */ own: number[][]): void {
  const { x0, y0, w, h, on } = raster(outline, size, BLEED), at = (i: number) => ((Math.floor(i / w) + y0) * size + (i % w) + x0) * 4, seen: number[] = [];
  for (let i = 0; i < on.length; i++) if (on[i] && done[at(i) / 4] === 255) seen.push(i);
  if (seen.length < 200) return;
  const mid = [0, 1, 2].map((c) => { const v = seen.map((i) => data[at(i) + c]).sort((a, b) => a - b); return v[v.length >> 1]; }), odd = new Uint8Array(w * h), r = Math.max(2, Math.round((box[3] - box[1]) * size * broad));
  let n = 0;
  for (const i of seen) { const o = at(i); if (Math.hypot(data[o] - mid[0], data[o + 1] - mid[1], data[o + 2] - mid[2]) > 75 && own.every((m) => Math.hypot(data[o] - m[0], data[o + 1] - m[1], data[o + 2] - m[2]) > 42)) { odd[i] = 1; n++; } }
  if (!n || n > seen.length * 0.4) return;
  // Only where a square of that size fits in, then a little beyond, for the soft edge.
  const spread = (src: Uint8Array, keep: 0 | 1, k: number) => { const out = src.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (src[y * w + x] !== keep) continue; for (let q = Math.max(0, y - k); q <= Math.min(h - 1, y + k); q++) for (let p = Math.max(0, x - k); p <= Math.min(w - 1, x + k); p++) out[q * w + p] = keep; } return out; };
  const gone = spread(spread(odd, 0, r), 1, r + Math.max(3, r >> 1));
  for (const i of seen) if (gone[i]) done[at(i) / 4] = 0;
}
/** Colours that make up at least a hundredth of a panel. */
function palette(data: Uint8ClampedArray, done: Uint8Array, size: number, [l, t, r, b]: Island["box"]): number[][] {
  const bins = new Map<number, number[]>(); let n = 0;
  for (let y = Math.round(t * size); y < b * size; y += 3) for (let x = Math.round(l * size); x < r * size; x += 3) { const i = y * size + x; if (done[i] !== 255) continue; const k = (data[i * 4] >> 5) * 64 + (data[i * 4 + 1] >> 5) * 8 + (data[i * 4 + 2] >> 5), v = bins.get(k) ?? [0, 0, 0, 0]; for (let c = 0; c < 3; c++) v[c] += data[i * 4 + c]; v[3]++; n++; bins.set(k, v); }
  return [...bins.values()].filter((v) => v[3] > n * 0.01).map((v) => [v[0] / v[3], v[1] / v[3], v[2] / v[3]]);
}
const inBox = ([u, v]: Point, [l, t, r, b]: Island["box"]): Point => [(u - l) / (r - l), (v - t) / (b - t)];
/** A panel's colours at about 26 by 26 spots: shades and blocks stay, letters and drawings do not. */
function softPanel(data: Uint8ClampedArray, size: number, [l, t, r, b]: Island["box"]): (u: number, v: number) => number[] {
  const n = 26, g = new Float32Array(n * n * 4);
  for (let y = Math.round(t * size); y < b * size - 1; y += 2) for (let x = Math.round(l * size); x < r * size - 1; x += 2) { const i = (y * size + x) * 4, o = (Math.min(n - 1, Math.floor(((y / size - t) / (b - t)) * n)) * n + Math.min(n - 1, Math.floor(((x / size - l) / (r - l)) * n))) * 4; if (data[i] + data[i + 1] + data[i + 2] > 0) { for (let c = 0; c < 3; c++) g[o + c] += data[i + c]; g[o + 3]++; } }
  const small = { data: new Uint8ClampedArray(n * n * 4), width: n, height: n }, weight = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) if (g[i * 4 + 3]) { for (let c = 0; c < 3; c++) small.data[i * 4 + c] = g[i * 4 + c] / g[i * 4 + 3]; weight[i] = 255; }
  fill(small, weight);
  const sharp = small.data.slice();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) { let sum = 0, k = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (x + u >= 0 && x + u < n && y + v >= 0 && y + v < n) { const g2 = Math.exp(-(u * u + v * v) / 2); sum += sharp[((y + v) * n + x + u) * 4 + c] * g2; k += g2; } small.data[(y * n + x) * 4 + c] = sum / k; }
  const out = [0, 0, 0, 0];
  return (u, v) => { bilinear(small, u, v, out); return out; };
}
