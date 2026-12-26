/** Puts the network's cutout right where the photo itself says better: backdrop that it took along, and people or things that carry the garment. Pure. */
import { rgbToLab } from "../color/lab";
import type { Pixels } from "./measure";
import { components, resample } from "./saliency";

const SIDE = 320;
type Lab = [number, number, number];
const apart = (a: ArrayLike<number>, i: number, b: Lab) => Math.hypot(a[i] - b[0], a[i + 1] - b[1], a[i + 2] - b[2]);

export function tidyMask(alpha: Uint8ClampedArray, px: Pixels): Uint8ClampedArray {
  const { width: w, height: h } = px, k = Math.min(1, SIDE / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), n = W * H, small = resample(px, W, H).data, on = new Uint8Array(n), lab = new Float32Array(n * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; on[i] = alpha[Math.min(h - 1, Math.floor((y + 0.5) / k)) * w + Math.min(w - 1, Math.floor((x + 0.5) / k))] > 128 ? 1 : 0; lab.set(rgbToLab(small[i * 4], small[i * 4 + 1], small[i * 4 + 2]), i * 3); }
  // Sleeves in another colour are easily left behind.
  const more = lost(lab, on, W, H), added = more.some(Boolean);
  if (added) for (let i = 0; i < n; i++) if (more[i]) on[i] = 1;
  const off = new Uint8Array(n), take = (cut: Uint8Array) => { for (let i = 0; i < n; i++) if (cut[i]) off[i] = 1; };
  take(backdrop(lab, on, W, H)); take(carrier(lab, on, W, H));
  if (!added && !off.some(Boolean)) return alpha;
  // A step outwards takes the soft edge along, but only where the colour changes with it.
  const cut = near(off, W, H, 1), whole = near(more, W, H, 1), out = alpha.slice();
  if (added) {
    // At full size, so that the new edge is as clean as the others.
    const mean = plain(lab, on, W, H)?.mean;
    if (mean) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (out[i] < 255 && whole[Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))]) { const c = rgbToLab(px.data[i * 4], px.data[i * 4 + 1], px.data[i * 4 + 2]); out[i] = Math.max(out[i], Math.min(255, Math.max(0, (Math.hypot(c[0] - mean[0], c[1] - mean[1], c[2] - mean[2]) - 9) * 28))); } }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cut[Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))]) out[y * w + x] = 0;
  return out;
}
/** Every pixel within r steps of a marked one. */
function near(a: Uint8Array, W: number, H: number, r: number): Uint8Array {
  const out = new Uint8Array(a.length);
  a.forEach((v, i) => { if (!v) return; const x = i % W, y = (i - x) / W; for (let q = Math.max(0, y - r); q <= Math.min(H - 1, y + r); q++) for (let p = Math.max(0, x - r); p <= Math.min(W - 1, x + r); p++) out[q * W + p] = 1; });
  return out;
}
/** Colour of the backdrop along the picture's edge, and how far most of it strays from that. */
function plain(lab: Float32Array, on: Uint8Array, W: number, H: number): { mean: Lab; even: number } | null {
  const rim: number[] = [];
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i - x) / W; if (!on[i] && (x < 4 || y < 4 || x >= W - 4 || y >= H - 4)) rim.push(i); }
  if (rim.length < (W + H) * 2) return null;
  const mean = middle(lab, rim), spread = rim.map((i) => apart(lab, i * 3, mean)).sort((a, b) => a - b);
  return { mean, even: spread[Math.floor(rim.length * 0.8)] };
}
/** Cloth beside the cutout that the network missed: on a fairly even backdrop, clearly another colour (a shadow is only darker), and joined along a good length. */
function lost(lab: Float32Array, on: Uint8Array, W: number, H: number): Uint8Array {
  const n = W * H, out = new Uint8Array(n), behind = plain(lab, on, W, H);
  if (!behind || behind.even > 12) return out;
  const { mean, even } = behind, far = new Uint8Array(n), side = near(on, W, H, 2);
  let cloth = 0;
  for (let i = 0; i < n; i++) { if (on[i]) cloth++; else if (Math.hypot(lab[i * 3 + 1] - mean[1], lab[i * 3 + 2] - mean[2]) > Math.max(14, even * 1.5)) far[i] = 1; }
  const { parts, label } = components((i) => far[i] === 1, W, H), touch = new Map<number, number>();
  for (let i = 0; i < n; i++) if (label[i] && side[i]) touch.set(label[i], (touch.get(label[i]) ?? 0) + 1);
  const add = new Set(parts.filter((p) => p.size > cloth * 0.03 && p.size < cloth * 0.6 && (touch.get(p.id) ?? 0) > Math.sqrt(p.size) * 1.2 && p.x0 > 1 && p.x1 < W - 2).map((p) => p.id));
  for (let i = 0; i < n; i++) if (add.has(label[i])) out[i] = 1;
  return out;
}
/** Backdrop inside the cutout, such as between two legs. Only on an even backdrop that is unlike the garment, and only patches that lie open to what was already cut away: a white print on a blue chest stays. */
function backdrop(lab: Float32Array, on: Uint8Array, W: number, H: number): Uint8Array {
  const n = W * H, out = new Uint8Array(n), behind = plain(lab, on, W, H);
  if (!behind || behind.even > 5) return out;
  const { mean, even } = behind;
  const like = new Uint8Array(n), limit = even + 2.5;
  let cloth = 0, same = 0;
  for (let i = 0; i < n; i++) if (on[i]) { cloth++; if (apart(lab, i * 3, mean) < limit) { like[i] = 1; same++; } }
  if (same > cloth * 0.3) return out;
  const outside = near(on.map((v) => (v ? 0 : 1)), W, H, 2), { parts, label } = components((i) => like[i] === 1, W, H), touch = new Map<number, number>();
  for (let i = 0; i < n; i++) if (label[i] && outside[i]) touch.set(label[i], (touch.get(label[i]) ?? 0) + 1);
  // Its contour is about four times the root of its size; a fair part of that must be open.
  const gone = new Set(parts.filter((p) => p.size > n * 0.0006 && (touch.get(p.id) ?? 0) > Math.sqrt(p.size) * 0.8).map((p) => p.id));
  for (let i = 0; i < n; i++) if (gone.has(label[i])) out[i] = 1;
  return out;
}
/** A neck and jeans of the person who wears it, or the foot of a dress form: comes in from the upper or lower edge of the picture and has none of the garment's colours. */
function carrier(lab: Float32Array, on: Uint8Array, W: number, H: number): Uint8Array {
  const n = W * H, out = new Uint8Array(n);
  let cloth = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let i = 0; i < n; i++) if (on[i]) { const x = i % W, y = (i - x) / W; cloth++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (!cloth || (y0 > 2 && y1 < H - 3)) return out;
  // Colours of the garment: those of its middle, a few groups found one after the other.
  const core: number[] = [], own: Lab[] = [];
  for (let i = 0; i < n; i++) if (on[i]) { const x = i % W, y = (i - x) / W; if (x > x0 + (x1 - x0) * 0.15 && x < x1 - (x1 - x0) * 0.15 && y > y0 + (y1 - y0) * 0.25 && y < y0 + (y1 - y0) * 0.75) core.push(i); }
  let left = core;
  while (left.length > core.length * 0.08 && own.length < 5) { let m = middle(lab, left); for (let r = 0; r < 4; r++) { const g = left.filter((i) => apart(lab, i * 3, m) < 22); if (!g.length) break; m = middle(lab, g); } const rest = left.filter((i) => apart(lab, i * 3, m) >= 22); if (rest.length === left.length) break; if (left.length - rest.length > core.length * 0.08) own.push(m); left = rest; }
  if (!own.length) return out;
  const other = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (on[i] && own.every((m) => apart(lab, i * 3, m) > 20)) other[i] = 1;
  // Coming in from the edge, and no more than a fifth of everything: a half of the garment in another colour stays.
  const from = (solid: (i: number) => boolean, least: number, comes: (p: { y0: number; y1: number }) => boolean) => { const { parts, label } = components(solid, W, H), gone = new Set(parts.filter((p) => p.size > least && p.size < cloth * 0.2 && comes(p)).map((p) => p.id)); return Uint8Array.from(label, (v) => (gone.has(v) ? 1 : 0)); };
  const top = from((i) => other[i] === 1, n * 0.0008, (p) => p.y0 <= 2 && p.y1 < y0 + (y1 - y0) * 0.35);
  // The dark line of a fold or a pocket must not tie the jeans to the chest: there a part is what holds together without its outermost pixels.
  const thin = near(other.map((v) => (v ? 0 : 1)), W, H, 1), low = near(from((i) => !thin[i], n * 0.0005, (p) => p.y1 >= H - 4 && p.y0 > y0 + (y1 - y0) * 0.65), W, H, 2);
  for (let i = 0; i < n; i++) if (top[i] || (low[i] && other[i])) out[i] = 1;
  return out;
}
/** Middle value of each part of the colour, which single odd pixels do not move. */
function middle(lab: Float32Array, at: number[]): Lab { return [0, 1, 2].map((c) => { const v = at.map((i) => lab[i * 3 + c]).sort((a, b) => a - b); return v[v.length >> 1]; }) as Lab; }
/** The garment alone, on clear ground. A small margin says that it ends there; where the photo itself cuts it off there is none, and that is how later steps know. */
export function cropOut({ data, width: w, height: h }: Pixels, alpha: Uint8ClampedArray): Pixels & { data: Uint8ClampedArray } {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > 8) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0 || y1 < y0) return { data: new Uint8ClampedArray(4), width: 1, height: 1 };
  const air = Math.ceil(Math.max(x1 - x0, y1 - y0) * 0.02) + 2, l = x0 > 1 ? air : 0, t = y0 > 1 ? air : 0, W = x1 - x0 + 1 + l + (x1 < w - 2 ? air : 0), H = y1 - y0 + 1 + t + (y1 < h - 2 ? air : 0), out = new Uint8ClampedArray(W * H * 4);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x, o = ((y - y0 + t) * W + x - x0 + l) * 4; for (let c = 0; c < 3; c++) out[o + c] = data[i * 4 + c]; out[o + 3] = alpha[i]; }
  return { data: out, width: W, height: H };
}
