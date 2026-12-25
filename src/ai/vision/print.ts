/** Lifts a print off the cloth: what differs from the garment's own colour, where it sits, and how large it is. Pure. */
import type { GarmentPrint } from "@/contracts";
import { rgbToLab } from "../color/lab";
import type { Pixels } from "./measure";
import { components } from "./saliency";
import type { Box4 } from "./detect";

export type Placement = Omit<GarmentPrint, "image" | "side">;
/** The garment without its sleeves, in pixels. Widths are read below the armholes, where a flat tee is only as wide as its body. */
export interface Body { left: number; width: number; top: number; height: number }

export function bodyOf(alpha: Uint8ClampedArray, w: number, h: number): Body | null {
  const rows: { y: number; x0: number; x1: number }[] = [];
  for (let y = 0; y < h; y++) {
    // The longest unbroken run: long sleeves lying beside the body do not count.
    let best = 0, b0 = 0, run = 0;
    for (let x = 0; x <= w; x++) { if (x < w && alpha[y * w + x] > 128) run++; else { if (run > best) { best = run; b0 = x - run; } run = 0; } }
    if (best > w * 0.02) rows.push({ y, x0: b0, x1: b0 + best });
  }
  if (rows.length < 8) return null;
  const top = rows[0].y, height = rows[rows.length - 1].y - top + 1, part = rows.filter((r) => r.y > top + height * 0.55 && r.y < top + height * 0.9);
  if (!part.length) return null;
  const mid = (f: (r: (typeof rows)[number]) => number) => part.map(f).sort((a, b) => a - b)[Math.floor(part.length / 2)];
  const left = mid((r) => r.x0);
  return { left, width: Math.max(1, mid((r) => r.x1) - left), top, height };
}
export const placement = (box: Box4, b: Body, w: number, h: number): Placement => ({
  x: clamp(((box[0] + box[2] / 2) * w - b.left) / b.width), y: clamp(((box[1] + box[3] / 2) * h - b.top) / b.height), scale: Math.min(2, Math.max(0.02, (box[2] * w) / b.width)), rotate: 0, repeat: false,
});
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** How much each pixel differs from the cloth around it, 0 to about 100. Folds change light more than hue, so light counts less. */
export function inkMap(px: Pixels, alpha: Uint8ClampedArray): Float32Array {
  const { width: w, height: h, data } = px, n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) if (alpha[i] > 128) { const p = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); L[i] = p[0]; A[i] = p[1]; B[i] = p[2]; }
  let cloth = new Uint8Array(n), d = new Float32Array(n);
  // Start from the colour most of the garment has, then follow its light from place to place.
  const base = mode(L, A, B, alpha);
  for (let i = 0; i < n; i++) if (alpha[i] > 200) cloth[i] = Math.hypot((L[i] - base[0]) * 0.5, A[i] - base[1], B[i] - base[2]) < 16 ? 1 : 0;
  for (let round = 0; round < 2; round++) {
    const r = Math.max(6, Math.round(Math.max(w, h) * 0.08)), local = [L, A, B].map((v) => localMean(v, cloth, w, h, r));
    const next = new Uint8Array(n);
    d = new Float32Array(n);
    for (let i = 0; i < n; i++) if (alpha[i] > 128) { d[i] = Math.hypot((L[i] - (local[0][i] || base[0])) * 0.6, A[i] - (local[1][i] || base[1]), B[i] - (local[2][i] || base[2])); next[i] = d[i] < 11 ? 1 : 0; }
    cloth = next;
  }
  return d;
}
function mode(L: Float32Array, A: Float32Array, B: Float32Array, alpha: Uint8ClampedArray): [number, number, number] {
  const bins = new Map<number, number[]>();
  for (let i = 0; i < L.length; i += 3) if (alpha[i] > 200) {
    const k = Math.round(L[i] / 14) * 10000 + (Math.round(A[i] / 12) + 20) * 100 + Math.round(B[i] / 12) + 20, b = bins.get(k) ?? [0, 0, 0, 0];
    b[0]++; b[1] += L[i]; b[2] += A[i]; b[3] += B[i]; bins.set(k, b);
  }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0] ?? [1, 50, 0, 0];
  return [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
}
/** Mean of v over the marked pixels in a square around each pixel, from summed areas. 0 where nothing is marked. */
function localMean(v: Float32Array, on: Uint8Array, w: number, h: number, r: number): Float32Array {
  const S = new Float64Array((w + 1) * (h + 1)), N = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(v.length);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = 0; x < w; x++) { const i = y * w + x; if (on[i]) { s += v[i]; n++; } S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + s; N[(y + 1) * (w + 1) + x + 1] = N[y * (w + 1) + x + 1] + n; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), at = (T: Float64Array) => T[y1 * (w + 1) + x1] - T[y0 * (w + 1) + x1] - T[y1 * (w + 1) + x0] + T[y0 * (w + 1) + x0], n = at(N);
    out[y * w + x] = n > 8 ? at(S) / n : 0;
  }
  return out;
}

export interface PrintFind { /** the likely print, 0..1 of the picture */ box: Box4 | null; /** part of the garment covered by other colours */ share: number }
const INK = 17;
/** Suggests where a print is. Collars, hems and seams touch the outline or are thin, so they are left out. */
export function findPrint(ink: Float32Array, alpha: Uint8ClampedArray, w: number, h: number): PrintFind {
  const body = bodyOf(alpha, w, h);
  let area = 0, inked = 0;
  for (let i = 0; i < ink.length; i++) if (alpha[i] > 128) { area++; if (ink[i] > INK) inked++; }
  const share = area ? inked / area : 0;
  if (!body || !area) return { box: null, share };
  // Letters become one shape: anything within a small distance joins.
  const reach = Math.max(2, Math.round(body.width * 0.035)), on = Uint8Array.from(ink, (v, i) => (v > INK && alpha[i] > 200 ? 1 : 0)), near = localMean(Float32Array.from(on), new Uint8Array(on.length).fill(1), w, h, reach);
  const { parts, label } = components((i) => near[i] > 0.1, w, h), counts = new Map<number, { n: number; x0: number; y0: number; x1: number; y1: number }>();
  for (let i = 0; i < on.length; i++) if (on[i] && label[i]) {
    const x = i % w, y = (i - x) / w, c = counts.get(label[i]) ?? { n: 0, x0: w, y0: h, x1: 0, y1: 0 };
    c.n++; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); counts.set(label[i], c);
  }
  const middle = parts.flatMap((p) => { const c = counts.get(p.id); return c ? [c] : []; }).filter((c) => {
    const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    return cx > body.left + body.width * 0.08 && cx < body.left + body.width * 0.92 && cy > body.top + body.height * 0.14 && cy < body.top + body.height * 0.88
      && c.y0 > body.top + body.height * 0.06 && cw > body.width * 0.05 && ch > body.height * 0.012 && c.n > area * 0.0012 && c.n > cw * ch * 0.08 && cw < body.width * 1.02;
  }).sort((a, b) => b.n - a.n);
  if (!middle.length) return { box: null, share };
  const box = { ...middle[0] };
  // Neighbours that line up with the main part belong to it: a picture and the words below.
  for (const c of middle.slice(1)) if (c.n > middle[0].n * 0.04 && c.y0 < box.y1 + body.height * 0.12 && c.y1 > box.y0 - body.height * 0.12 && c.x0 < box.x1 + body.width * 0.2 && c.x1 > box.x0 - body.width * 0.2) { box.x0 = Math.min(box.x0, c.x0); box.y0 = Math.min(box.y0, c.y0); box.x1 = Math.max(box.x1, c.x1); box.y1 = Math.max(box.y1, c.y1); }
  const pad = Math.round(body.width * 0.012), x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad), x1 = Math.min(w, box.x1 + 1 + pad), y1 = Math.min(h, box.y1 + 1 + pad);
  return { box: [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h], share };
}

/** One seamless tile from the middle of a patterned garment: mirrored both ways, so its edges always meet. */
export function patternTile(px: Pixels, body: Body, max = 384): { tile: Pixels & { data: Uint8ClampedArray }; scale: number } {
  const w = Math.round(body.width * 0.7), h = Math.round(Math.min(body.height * 0.5, w)), x0 = Math.round(body.left + body.width * 0.15), y0 = Math.round(body.top + body.height * 0.35);
  const step = Math.max(1, w / (max / 2)), W = Math.floor(w / step), H = Math.floor(h / step), out = new Uint8ClampedArray(W * H * 16);
  for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) {
    const u = x < W ? x : 2 * W - 1 - x, v = y < H ? y : 2 * H - 1 - y, i = (Math.min(px.height - 1, y0 + Math.floor(v * step)) * px.width + Math.min(px.width - 1, x0 + Math.floor(u * step))) * 4, o = (y * W * 2 + x) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = px.data[i + c];
    out[o + 3] = 255;
  }
  return { tile: { data: out, width: W * 2, height: H * 2 }, scale: (w * 2) / body.width };
}
