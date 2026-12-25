/** Reads a garment's shape from its cutout alone, for wearing the thing itself: a clean outline and the points that belong to the body's joints. Pure. */
import { components, resample } from "../vision/saliency";
import { findOutline, topPoints, type Doubt, type Half, type Outline } from "./marks";
import { between, distance, spread } from "./outline";
import type { Marks, Point } from "./template";

export type WearKind = "top" | "bottom" | "dress" | "skirt";
export interface Shape { mask: { width: number; height: number; data: Uint8Array }; /** 0..1 of the picture, left and right as seen */ points: Marks; outline: Point[]; /** what the person should look at, in plain sentences. Empty: sure. */ unsure: string[]; /** worked out rather than seen, usually right: said quietly, not asked */ estimated: string[] }
const SIDE = 512;

/** Garment only: thin things such as a hanger's hook or a tag's string go, holes are filled. */
export function cleanMask(alpha: Uint8ClampedArray, w: number, h: number): Shape["mask"] {
  const k = SIDE / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), rgba = new Uint8ClampedArray(alpha.length * 4);
  alpha.forEach((a, i) => { rgba[i * 4] = a; });
  const small = resample({ data: rgba, width: w, height: h }, W, H).data, on = Uint8Array.from({ length: W * H }, (_, i) => (small[i * 4] > 128 ? 1 : 0)), r = 7;
  // Opening by a square of 15 pixels, then growing back only where the garment really was.
  const core = spanned(spanned(on, W, H, r, true), W, H, r + 2, false).map((v, i) => v & on[i]), { parts, label } = components((i) => core[i] === 1, W, H), main = parts[0]?.id;
  const solid = Uint8Array.from(core, (v, i) => (v && label[i] === main ? 1 : 0)), holes = components((i) => !solid[i], W, H), open = new Set(holes.parts.filter((p) => p.x0 === 0 || p.y0 === 0 || p.x1 === W - 1 || p.y1 === H - 1).map((p) => p.id));
  // A real gap, such as between a sleeve and the body, is no hole in the cloth.
  for (const p of holes.parts) if (p.size > (parts[0]?.size ?? 0) * 0.012) open.add(p.id);
  return { width: W, height: H, data: Uint8Array.from(solid, (v, i) => (v || !open.has(holes.label[i]) ? 1 : 0)) };
}
/** Smallest (all) or largest value in a square of side 2r + 1. Outside the picture counts as empty for `all`. */
function spanned(a: Uint8Array, w: number, h: number, r: number, all: boolean): Uint8Array {
  const pass = (src: Uint8Array, n: number, m: number, step: number, line: number) => { const out = new Uint8Array(src.length); for (let j = 0; j < m; j++) { let s = 0; for (let i = -r; i < n; i++) { if (i + r < n) s += src[j * line + (i + r) * step]; if (i - r - 1 >= 0) s -= src[j * line + (i - r - 1) * step]; if (i >= 0) out[j * line + i * step] = all ? (s === 2 * r + 1 ? 1 : 0) : s ? 1 : 0; } } return out; };
  return pass(pass(a, w, h, 1, w), h, w, w, 1);
}

export function readShape(alpha: Uint8ClampedArray, w: number, h: number, kind: WearKind, given: Marks | null, sleeveless = false): Shape | null {
  const mask = cleanMask(alpha, w, h), o = findOutline((i) => mask.data[i] === 1, mask.width, mask.height);
  if (!o) return null;
  const unit = ([x, y]: Point): Point => [(x + 0.5) / mask.width, (y + 0.5) / mask.height], outline = spread([...o.loop, o.loop[0]], 401).slice(0, -1).map(unit), read = kind === "top" || kind === "dress" ? topShape(o, mask, sleeveless) : legShape(o, kind === "skirt");
  if (given) return { mask, points: given, outline, unsure: [], estimated: [] };
  return read && { mask, outline, points: Object.fromEntries(Object.entries(read.points).map(([n, p]) => [n, unit(p)])), unsure: read.unsure, estimated: read.estimated ?? [] };
}

type Read = { points: Marks; unsure: string[]; estimated?: string[] };
const SAY: Record<Doubt, string> = {
  hiddenL: "The left side is partly hidden, so its points are a guess.", hiddenR: "The right side is partly hidden, so its points are a guess.",
  attached: "A sleeve lies against the body, so the armpit is a guess.", uneven: "The two sides differ. Check that shoulders and sleeve ends are where they should be.",
  bare: "No sleeves were found. If it has sleeves, lay them out beside the body, or show where they end.",
};
function topShape(o: Outline, mask: Shape["mask"], sleeveless: boolean): Read | null {
  const t = topPoints(o, null);
  if (!t) return null;
  const { L, R } = t, body = distance(L.armpit, R.armpit), points: Marks = { neckL: L.neck, neckR: R.neck, neckFront: [(L.neck[0] + R.neck[0]) / 2, (L.neck[1] + R.neck[1]) / 2 + distance(L.neck, R.neck) * 0.45], shoulderL: L.shoulder, shoulderR: R.shoulder, armpitL: L.armpit, armpitR: R.armpit, hemL: L.hem, hemR: R.hem };
  for (const [s, half] of [["L", L], ["R", R]] as [string, Half][]) {
    if (half.bare) continue;
    points[`cuff${s}Outer`] = half.top; points[`cuff${s}Inner`] = half.under;
    if (distance(half.shoulder, half.top) > body * 0.72) points[`elbow${s}`] = mid(spread(between(o.loop, half.shoulder, half.top), 3)[1], half.meets ? mid(half.armpit, half.under) : spread(between(o.loop, half.armpit, half.under), 3)[1]);
    if (half.meets) slit(mask, half.meets, half.armpit);
  }
  return { points, unsure: t.doubt.filter((d) => d !== "attached" && (d !== "bare" || !sleeveless)).map((d) => SAY[d]), estimated: t.doubt.includes("attached") ? [SAY.attached] : [] };
}
/** Parts a sleeve from the body it lies against, so that both can move. Three pixels wide, along the body's side. */
function slit({ width: w, height: h, data }: Shape["mask"], from: Point, to: Point): void {
  const n = Math.ceil(distance(from, to));
  for (let i = -6; i <= n; i++) { const t = i / (n || 1), x = Math.round(from[0] + (to[0] - from[0]) * t), y = Math.round(from[1] + (to[1] - from[1]) * t); for (let u = x - 1; u <= x + 1; u++) if (u >= 0 && u < w && y >= 0 && y < h) data[y * w + u] = 0; }
}
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function legShape(o: Outline, skirt: boolean): Read | null {
  const { loop, box, solid } = o, bh = box.y1 - box.y0, bw = box.x1 - box.x0, unsure: string[] = [], waist = edges(solid, box, box.y0 + bh * 0.03);
  if (!waist || bh < bw * 0.2) return null;
  const points: Marks = { waistL: [waist[0], box.y0 + bh * 0.02], waistR: [waist[1], box.y0 + bh * 0.02] };
  if (skirt) {
    const low = edges(solid, box, box.y1 - bh * 0.04);
    if (!low) return null;
    return { points: { ...points, hemLOuter: corner(loop, low[0], box.y1, -1), hemROuter: corner(loop, low[1], box.y1, 1) }, unsure };
  }
  const cx = (waist[0] + waist[1]) / 2;
  // The crotch is the top of the gap that comes up from below between the legs.
  let crotch: Point | null = null;
  for (let x = Math.round(cx - bw * 0.2); x <= cx + bw * 0.2; x++) {
    let y = Math.round(box.y1);
    while (y > box.y0 && !solid(x, y)) y--;
    const open = box.y1 - y, inside = edges(solid, box, box.y1 - bh * 0.05);
    if (open > bh * 0.12 && inside && x > inside[0] && x < inside[1] && (!crotch || y < crotch[1])) crotch = [x, y];
  }
  if (!crotch) { unsure.push("The legs lie together, so the crotch and the inside of the hems are a guess."); crotch = [cx, box.y0 + bh * (bh > bw * 1.6 ? 0.3 : 0.62)]; }
  const [c, cy] = crotch, side = (left: boolean): [Point, Point] | null => {
    const half = loop.filter(([x, y]) => (left ? x < c : x > c) && y > cy + (box.y1 - cy) * 0.5);
    if (half.length < 8) return null;
    // Down the leg's own direction, so that spread legs work too.
    const m: Point = [half.reduce((s, p) => s + p[0], 0) / half.length, half.reduce((s, p) => s + p[1], 0) / half.length], hip: Point = [(c + waist[left ? 0 : 1]) / 2, cy], l = distance(m, hip) || 1, d: Point = [(m[0] - hip[0]) / l, (m[1] - hip[1]) / l], out = left ? -1 : 1;
    const far = (k: number) => half.reduce((b, p) => (score(p, k) > score(b, k) ? p : b)), score = (p: Point, k: number) => p[0] * d[0] + p[1] * d[1] + k * (p[0] * -d[1] + p[1] * d[0]) * -1;
    return [far(out), far(-out)];
  };
  const L = side(true), R = side(false);
  if (!L || !R) return null;
  Object.assign(points, { crotch, hemLOuter: L[0], hemLInner: L[1], hemROuter: R[0], hemRInner: R[1] });
  if (bh < bw * 0.75) unsure.push("The trousers look folded. Lay them out flat, or move the points.");
  return { points, unsure };
}
/** First and last solid pixel of a row. */
function edges(solid: Outline["solid"], b: Outline["box"], y: number): [number, number] | null { const Y = Math.round(y); let l = -1, r = -1; for (let x = b.x0; x <= b.x1; x++) if (solid(x, Y)) { if (l < 0) l = x; r = x; } return l < 0 ? null : [l, r]; }
const corner = (loop: Point[], x: number, y: number, side: number) => loop.reduce((b, p) => (Math.abs(p[0] - x) + Math.abs(p[1] - y) < Math.abs(b[0] - x) + Math.abs(b[1] - y) + 0 * side ? p : b));
