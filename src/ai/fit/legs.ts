/** Trousers and shorts: finds waist, crotch, knees and hems in a cutout, and says which spot of the photo belongs to which spot of the leg panels. Pure. */
import { components } from "../vision/saliency";
import { findOutline } from "./marks";
import { between, distance, spread } from "./outline";
import type { FoundPoints } from "./points";
import { cleanMask } from "./shape";
import type { Island, Marks, PhotoTemplate, Point } from "./template";
import type { PanelMap, Side } from "./warp";

export const LEG_POINTS = ["waistL", "waistR", "crotch", "hemOutL", "hemInL", "hemOutR", "hemInR"];
/** Below this the outline is no pair of trousers laid out: crumpled, folded, or cut off. */
export const LEGS_SURE = 0.8;
export interface FoundLegs extends FoundPoints { /** The legs lie against each other, so the crotch is worked out, not seen. */ closed: boolean }
type Px = { w: number; h: number };
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const long = (l: Point[]) => l.reduce((s, p, i) => (i ? s + distance(p, l[i - 1]) : 0), 0);

export function findLegs(alpha: Uint8ClampedArray, w: number, h: number, given: Marks | null): FoundLegs | null {
  const mask = cleanMask(alpha, w, h), { width: W, height: H } = mask, o = findOutline((i) => mask.data[i] === 1, W, H);
  if (!o) return null;
  const outline = spread([...o.loop, o.loop[0]], 601).slice(0, -1).map(([x, y]): Point => [(x + 0.5) / W, (y + 0.5) / H]), base = { outline, collar: 0, aspect: w / h };
  if (given) return { ...base, marks: given, agree: 1, closed: false };
  const { loop, box, solid } = o, bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  if (bh < bw * 0.45) return null;
  const { crotch, closed, split } = fork(solid, box, W, H);
  const best = (points: Point[], score: (p: Point) => number) => points.reduce((b, p) => (score(p) > score(b) ? p : b));
  const upper = loop.filter((p) => p[1] < box.y0 + (crotch[1] - box.y0) * 0.6), waistL = best(upper, (p) => -p[0] - p[1] * 1.3), waistR = best(upper, (p) => p[0] - p[1] * 1.3);
  const px: Marks = { waistL, waistR, crotch };
  for (const s of ["L", "R"] as const) {
    const left = s === "L", out = left ? -1 : 1;
    // Everything on this side of the gap. Legs may cross the middle of the picture, so the side follows the gap down.
    const low = loop.filter((p) => p[1] > crotch[1] + (box.y1 - crotch[1]) * 0.5 && p[0] < split(p[1]) === left);
    if (low.length < 8) return null;
    const m = low.reduce<Point>((a, p) => [a[0] + p[0] / low.length, a[1] + p[1] / low.length], [0, 0]), hip = mid(crotch, [left ? waistL[0] : waistR[0], crotch[1]]), l = distance(m, hip) || 1, dx = (m[0] - hip[0]) / l, dy = (m[1] - hip[1]) / l;
    // Corners of the hem, along the leg's own direction, so that spread legs work too.
    const corner = (k: number) => best(low, (p) => p[0] * dx + p[1] * dy + k * (p[0] * dy - p[1] * dx) * 0.9);
    px[`hemOut${s}`] = corner(out); px[`hemIn${s}`] = corner(-out);
  }
  const agree = likeTrousers(px, mask.data, { w: W, h: H }, closed), unit = ([x, y]: Point): Point => [(x + 0.5) / W, (y + 0.5) / H];
  return { ...base, marks: Object.fromEntries(Object.entries(px).map(([n, p]) => [n, unit(p)])), agree, closed };
}
type Solid = (x: number, y: number) => boolean;
type Box = { x0: number; y0: number; x1: number; y1: number };
/** The crotch is the top of the gap between the legs: background with cloth on both sides, in the lower part. */
function fork(solid: Solid, b: Box, W: number, H: number): { crotch: Point; closed: boolean; /** x between the legs at a height */ split(y: number): number } {
  const gap = new Uint8Array(W * H), bh = b.y1 - b.y0, bw = b.x1 - b.x0;
  for (let y = b.y0; y <= b.y1; y++) { let l = -1, r = -1; for (let x = b.x0; x <= b.x1; x++) if (solid(x, y)) { if (l < 0) l = x; r = x; } for (let x = l + 1; x < r; x++) if (!solid(x, y)) gap[y * W + x] = 1; }
  const found = components((i) => gap[i] === 1, W, H), part = found.parts.find((p) => p.y1 - p.y0 > bh * 0.1 && (p.y0 + p.y1) / 2 > b.y0 + bh * 0.42 && p.y0 > b.y0 + bh * 0.12 && (p.x0 + p.x1) / 2 > b.x0 + bw * 0.25 && (p.x0 + p.x1) / 2 < b.x1 - bw * 0.25);
  // Usual proportions: the rise is about 0.62 of the hip's width.
  const wide = widest(solid, b), usual = b.y0 + Math.min(bh * 0.72, Math.max(bh * (bh > wide.width * 1.7 ? 0.28 : 0.24), wide.width * 0.62));
  if (!part) return { crotch: [wide.at, usual], closed: true, split: () => wide.at };
  const middle: number[] = [];
  for (let y = part.y0; y <= part.y1; y++) { let sum = 0, n = 0; for (let x = part.x0; x <= part.x1; x++) if (found.label[y * W + x] === part.id) { sum += x; n++; } middle.push(n ? sum / n : middle[middle.length - 1]); }
  // Near its end the gap bends round a hem, so further down its line from before goes on.
  const n = Math.max(1, Math.floor(middle.length * 0.93)), a = middle[Math.floor(n / 2)], slope = (middle[n - 1] - a) / Math.max(1, n - 1 - Math.floor(n / 2)), split = (y: number) => { const k = Math.round(y - part.y0); return k < n ? middle[Math.max(0, k)] : middle[n - 1] + slope * (k - n + 1); };
  // Legs that touch above the knee hide the crotch: a gap that begins far down is not its place.
  if (bh > wide.width * 1.7 && part.y0 > b.y0 + bh * 0.43) return { crotch: [(wide.at + middle[0]) / 2, usual], closed: true, split };
  return { crotch: [middle[0], part.y0], closed: false, split };
}
function widest(solid: Solid, b: Box): { at: number; width: number } {
  let width = 0, at = (b.x0 + b.x1) / 2;
  for (let y = b.y0; y < b.y0 + (b.y1 - b.y0) * 0.4; y++) { let l = -1, r = -1; for (let x = b.x0; x <= b.x1; x++) if (solid(x, y)) { if (l < 0) l = x; r = x; } if (r - l > width) { width = r - l; at = (l + r) / 2; } }
  return { at, width };
}
/** 0..1: how much this looks like trousers laid out or worn. Straight lines between the points must hold nearly all of the cloth and little else, and both legs must be alike. */
function likeTrousers(m: Marks, on: Uint8Array, { w, h }: Px, closed: boolean): number {
  const hip = (s: "L" | "R"): Point => { const y = m.waistL[1] + (m.crotch[1] - m.waistL[1]) * 0.75, p = Math.round(y) * w; let x = Math.round(m.crotch[0]); const d = s === "L" ? -1 : 1; while (x > 0 && x < w - 1 && on[p + x + d]) x += d; return [x, y]; }, L = hip("L"), R = hip("R");
  const line = [m.waistL, m.waistR, R, m.hemOutR, m.hemInR, m.crotch, m.hemInL, m.hemOutL, L];
  let both = 0, either = 0;
  for (let y = 0; y < h; y++) {
    const cuts: [number, number][] = [];
    line.forEach((a, i) => { const b = line[(i + 1) % line.length]; if (a[1] > y !== b[1] > y) cuts.push([a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), a[1] < b[1] ? 1 : -1]); });
    cuts.sort((a, b) => a[0] - b[0]);
    let k = 0, wind = 0;
    for (let x = 0; x < w; x++) { while (k < cuts.length && cuts[k][0] <= x) wind += cuts[k++][1]; const p = wind !== 0, q = on[y * w + x] === 1; if (p && q) both++; if (p || q) either++; }
  }
  const alike = (a: number, b: number) => Math.min(a, b) / (Math.max(a, b) || 1), len = (s: "L" | "R") => distance(m.crotch, m[`hemIn${s}`]), hem = (s: "L" | "R") => distance(m[`hemIn${s}`], m[`hemOut${s}`]), waist = distance(m.waistL, m.waistR), across = distance(L, R);
  const soft = (x: number, enough: number) => Math.min(1, x / enough), ends = [m.hemOutL, m.hemInL, m.hemOutR, m.hemInR].filter(([x, y]) => x < 2.5 || x > w - 3.5 || y > h - 3.5).length;
  // Cut off by the picture: where the legs end is not known. A cutout that touches all four sides was only cropped close.
  const side = (f: (k: number) => number, n: number) => Array.from({ length: n }, (_, k) => on[f(k)]).some(Boolean), close = side((k) => k, w) && side((k) => (h - 1) * w + k, w) && side((k) => k * w, h) && side((k) => k * w + w - 1, h), cut = close ? 0 : ends;
  return (both / either) * soft(alike(len("L"), len("R")), 0.85) * soft(alike(hem("L"), hem("R")), 0.65) * soft(alike(Math.abs(L[0] - m.crotch[0]), Math.abs(R[0] - m.crotch[0])), 0.7) * soft(waist / across, 0.55) * (1 - 0.08 * cut) * (closed ? 0.95 : 1);
}

/** What the outline says about the cut, in widths of the hip: outer length, how much of it is above the crotch, and width of the leg high on the thigh, at the knee and below it. */
export interface LegSizes { length: number; rise: number; thigh: number; knee: number; hem: number; /** width of the waistband */ waist: number; /** how far the legs lean outwards on their way down: across for each part down */ spread: number }
/** One leg each, and both together. */
export function legSizes(m: Marks, outline: Point[], aspect: number): (LegSizes & { L: LegSizes; R: LegSizes }) | null {
  if (LEG_POINTS.some((n) => !m[n])) return null;
  const P = ([x, y]: Point): Point => [x * aspect, y], loop = outline.map(P), e = { L: edges(m, loop, "L", P), R: edges(m, loop, "R", P) }, hip = distance(e.L.hip, e.R.hip) || 1;
  const waist = distance(P(m.waistL), P(m.waistR)) / hip, one = ({ above, below, inner }: ReturnType<typeof edges>, side: number): LegSizes => { const wide = (...ts: number[]) => ts.reduce((s, t) => s + distance(at(inner, t), at(below, t)), 0) / ts.length / hip; return { length: (long(above) + long(below)) / hip, rise: long(above) / hip, thigh: wide(0.08, 0.14), knee: wide(0.34, 0.4), hem: wide(0.65, 0.75, 0.85), waist, spread: (side * (mid(at(inner, 0.9), at(below, 0.9))[0] - mid(at(inner, 0.15), at(below, 0.15))[0])) / (mid(at(inner, 0.9), at(below, 0.9))[1] - mid(at(inner, 0.15), at(below, 0.15))[1] || 1) }; };
  const L = one(e.L, -1), R = one(e.R, 1), mean = (k: keyof LegSizes) => (L[k] + R[k]) / 2;
  return { length: mean("length"), rise: mean("rise"), thigh: mean("thigh"), knee: mean("knee"), hem: mean("hem"), waist, spread: mean("spread"), L, R };
}
const N = 65;
const at = (l: Point[], t: number): Point => { const f = Math.min(l.length - 1.0001, Math.max(0, t * (l.length - 1))), i = Math.floor(f); return mix(l[i], l[i + 1], f - i); };
/** Evens out the wobble of a cutout's edge. Both ends stay. */
function even(l: Point[], times: number): Point[] {
  let a = l;
  for (let k = 0; k < times; k++) a = a.map((p, i) => (i && i < a.length - 1 ? [(a[i - 1][0] + 2 * p[0] + a[i + 1][0]) / 4, (a[i - 1][1] + 2 * p[1] + a[i + 1][1]) / 4] : p));
  return a;
}
/** Outer edge of one leg, parted at the height of the crotch, and its inner edge below that. In heights of the picture. */
function edges(m: Marks, loop: Point[], s: "L" | "R", P: (p: Point) => Point) {
  const W = P(m[`waist${s}`]), C = P(m.crotch), I = P(m[`hemIn${s}`]), O = P(m[`hemOut${s}`]), straight = (a: Point, b: Point) => spread([a, b], N);
  // The outline between two points, unless it runs a strange way: past a hand, or round the other leg.
  const seen = (a: Point, b: Point) => { const l = between(loop, a, b); return Math.min(...loop.map((p) => distance(p, a))) < 0.03 && Math.min(...loop.map((p) => distance(p, b))) < 0.03 && long(l) < distance(a, b) * 1.22 ? l : null; };
  const outer = even(spread(seen(W, O) ?? straight(W, O), 2 * N), 5), dx = I[0] - C[0], dy = I[1] - C[1];
  // The hip lies level with the crotch, square to the body: a little of the leg's slant is taken along.
  const tilt = Math.max(-0.3, Math.min(0.3, dx / (dy || 1))) * 0.5, hipY = (p: Point) => C[1] - (p[0] - C[0]) * tilt;
  let k = outer.findIndex((p) => p[1] >= hipY(p));
  if (k < 4 || k > outer.length - 5) k = Math.round(outer.length * 0.3);
  return { above: spread(outer.slice(0, k + 1), N), below: spread(outer.slice(k), N), inner: even(spread(seen(C, I) ?? straight(C, I), N), 4), hip: outer[k] };
}

/** First and last edge of a leg panel at a height. */
function row(line: Point[], v: number): [number, number] {
  let a = Infinity, b = -Infinity;
  line.forEach((p, i) => { const q = line[(i + 1) % line.length]; if (p[1] > v !== q[1] > v) { const x = p[0] + ((v - p[1]) * (q[0] - p[0])) / (q[1] - p[1]); a = Math.min(a, x); b = Math.max(b, x); } });
  return [a, b];
}
/** Share of the way from the outer edge to the inner one, and from the waist over the crotch (1) to the hem (2). */
export function placeOnLeg(i: Island): (u: number, v: number) => Point {
  const { waistOut, waistIn, crotch, hemIn, hemOut } = i.marks, left = waistOut[0] < waistIn[0], top = (waistOut[1] + waistIn[1]) / 2, low = (hemIn[1] + hemOut[1]) / 2, R = 160, t0 = Math.min(waistOut[1], waistIn[1]) + 1e-3, t1 = low - 1e-3, rows = Array.from({ length: R + 1 }, (_, k) => row(i.outline, t0 + ((t1 - t0) * k) / R));
  return (u, v) => {
    const f = Math.min(R - 0.001, Math.max(0, ((v - t0) / (t1 - t0)) * R)), k = Math.floor(f), g = f - k, a = rows[k][0] + (rows[k + 1][0] - rows[k][0]) * g, b = rows[k][1] + (rows[k + 1][1] - rows[k][1]) * g, x = (u - a) / (b - a || 1);
    return [left ? x : 1 - x, v < crotch[1] ? (v - top) / (crotch[1] - top) : 1 + (v - crotch[1]) / (low - crotch[1])];
  };
}
/** Where a share of the panel, from the outer edge, comes to lie across the leg when the leg is filled and seen from the front: a half pipe below the crotch, a quarter of the hips above it. Measured on base-trousers. */
const seenAt = (x: number, y: number): number => { const pipe = (1 + Math.sin(Math.PI * (x - 0.5))) / 2, hips = 0.7 * (1 - Math.cos((Math.PI * x) / 2)) + 0.3 * x, k = Math.min(1, Math.max(0, (y - 0.85) / 0.25)); return hips + (pipe - hips) * k; };
/** Maps for both legs of one side. null when a mark is missing. `round`: 0 for trousers laid flat, whose picture shows the whole panel, to 1 for a pair filled by a body, whose picture shows its sides at a slant: a pocket near the edge is then wider on the cloth than in the photo. */
export function mapLegs(t: PhotoTemplate, side: Side, m: Marks, outline: Point[], aspect: number, round = 0): PanelMap[] | null {
  if (LEG_POINTS.some((n) => !m[n])) return null;
  const P = ([x, y]: Point): Point => [x * aspect, y], loop = outline.map(P), W = mid(P(m.waistL), P(m.waistR)), C = P(m.crotch), half = distance(P(m.waistL), P(m.waistR)) / 2;
  // The top of the waistband where the middle seam meets it: seen in the outline, near the line between both corners.
  const top = loop.filter((p) => Math.abs(p[0] - W[0]) < half * 0.12 && p[1] < (W[1] + C[1]) / 2).sort((a, b) => a[1] - b[1])[0], waistC: Point = [W[0], top ? Math.min(W[1] + half * 0.3, Math.max(W[1] - half * 0.12, top[1])) : W[1]], out: PanelMap[] = [];
  for (const s of ["L", "R"] as const) {
    const name = `${side}${s}`, island = t.islands[name];
    if (!island || ["waistOut", "waistIn", "crotch", "hemIn", "hemOut"].some((n) => !island.marks[n])) return null;
    const e = edges(m, loop, s, P), centre = spread([waistC, C], N), place = placeOnLeg(island), IN = 0.016;
    out.push({ island: name, shows: () => 1, map: (u, v) => {
      const [x0, y] = place(u, v), x = x0 <= 0 || x0 >= 1 ? x0 : x0 + (seenAt(x0, y) - x0) * round * 0.9, below = y > 1, k = below ? y - 1 : y, o = at(below ? e.below : e.above, k), i = at(below ? e.inner : centre, k);
      // Clear of the soft edge of the cutout. In the middle, where both legs meet, nothing is left out.
      const f = below ? IN + x * (1 - 2 * IN) : IN + x * (1 - IN), q = mix(o, i, f), over = y < 0 ? y : y > 2 ? y - 2 : 0, down = Math.min(0.008, Math.max(-0.008, over * 0.3));
      return [q[0] / aspect, q[1] + down + (y < 0.04 ? 0.004 * (1 - y / 0.04) : y > 1.98 ? -0.004 * ((y - 1.98) / 0.02) : 0)];
    } });
  }
  return out;
}
/** The front panel that lies on the same leg as a back panel, and the same spot on it: the back of a leg is washed much like its front. */
export function acrossLeg(t: PhotoTemplate, name: string): { from: string; at: (u: number, v: number) => Point } | null {
  const m = /^(front|back)(L|R)$/.exec(name), other = m && `${m[1] === "front" ? "back" : "front"}${m[2] === "L" ? "R" : "L"}`;
  if (!m || !other || !t.islands[other]) return null;
  const a = placeOnLeg(t.islands[name]), island = t.islands[other], { waistOut, waistIn, crotch, hemOut } = island.marks, top = (waistOut[1] + waistIn[1]) / 2, left = waistOut[0] < waistIn[0];
  return { from: other, at: (u, v) => { const [x, y] = a(u, v), k = Math.min(1.995, Math.max(0.01, y)), V = k < 1 ? top + k * (crotch[1] - top) : crotch[1] + (k - 1) * (hemOut[1] - crotch[1]), [l, r] = row(island.outline, V), X = Math.min(0.97, Math.max(0.03, x)); return [left ? l + X * (r - l) : r - X * (r - l), V]; } };
}
