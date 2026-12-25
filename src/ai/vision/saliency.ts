/** Garment against background, from the small U2-Net's soft mask. Pure: the network itself runs in the worker. */
import type { Pixels } from "./measure";

export const MASK_SIDE = 320;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

/** Area average when shrinking, bilinear when growing. RGBA in, RGBA out. */
export function resample({ data, width: w, height: h }: Pixels, W: number, H: number): Pixels & { data: Uint8ClampedArray } {
  const out = new Uint8ClampedArray(W * H * 4), sx = w / W, sy = h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, sx > 1 ? x * sx : (x + 0.5) * sx - 0.5), y0 = Math.max(0, sy > 1 ? y * sy : (y + 0.5) * sy - 0.5);
    const x1 = Math.min(w, x0 + Math.max(1, sx)), y1 = Math.min(h, y0 + Math.max(1, sy)), sum = [0, 0, 0, 0];
    let total = 0;
    for (let v = Math.floor(y0); v < y1; v++) for (let u = Math.floor(x0); u < x1; u++) {
      const k = (Math.min(u + 1, x1) - Math.max(u, x0)) * (Math.min(v + 1, y1) - Math.max(v, y0)), i = (v * w + u) * 4;
      total += k;
      for (let c = 0; c < 4; c++) sum[c] += data[i + c] * k;
    }
    for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = sum[c] / total;
  }
  return { data: out, width: W, height: H };
}

const inner = (w: number, h: number) => { const k = MASK_SIDE / Math.max(w, h); return { iw: Math.max(1, Math.round(w * k)), ih: Math.max(1, Math.round(h * k)) }; };
/** The picture in the top left of a square, as the network expects it. */
export function maskInput(px: Pixels): Float32Array<ArrayBuffer> {
  const { iw, ih } = inner(px.width, px.height), small = resample(px, iw, ih).data, n = MASK_SIDE ** 2, out = new Float32Array(3 * n);
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) for (let c = 0; c < 3; c++) out[c * n + y * MASK_SIDE + x] = (small[(y * iw + x) * 4 + c] / 255 - MEAN[c]) / STD[c];
  return out;
}

/** Running sums make the cost independent of the radius. */
function boxMean(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0;
    for (let x = 0; x < Math.min(r, w); x++) { s += a[y * w + x]; n++; }
    for (let x = 0; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } tmp[y * w + x] = s / n; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = 0; y < Math.min(r, h); y++) { s += tmp[y * w + x]; n++; }
    for (let y = 0; y < h; y++) { if (y + r < h) { s += tmp[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= tmp[(y - r - 1) * w + x]; n--; } out[y * w + x] = s / n; }
  }
  return out;
}
const light = (d: ArrayLike<number>, i: number) => (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
/** Pulls a coarse mask to the edges of the picture (guided filter, He et al. 2010): the mask becomes a * brightness + b. */
export function guide(mask: Float32Array, px: Pixels, radius: number, eps = 1e-3): { a: Float32Array; b: Float32Array } {
  const { width: w, height: h, data } = px, n = w * h, I = Float32Array.from({ length: n }, (_, i) => light(data, i)), mul = (p: Float32Array, q: Float32Array) => p.map((v, i) => v * q[i]);
  const mI = boxMean(I, w, h, radius), mP = boxMean(mask, w, h, radius), mIP = boxMean(mul(I, mask), w, h, radius), mII = boxMean(mul(I, I), w, h, radius);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (mIP[i] - mI[i] * mP[i]) / (mII[i] - mI[i] ** 2 + eps); b[i] = mP[i] - a[i] * mI[i]; }
  return { a: boxMean(a, w, h, radius), b: boxMean(b, w, h, radius) };
}

/** The network's square answer as one value 0..1 per pixel of the picture. */
export function maskOutput(raw: ArrayLike<number>, px: Pixels): Float32Array {
  const { width: w, height: h } = px, { iw, ih } = inner(w, h), out = new Float32Array(w * h);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) { const v = raw[y * MASK_SIDE + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const at = (x: number, y: number) => (raw[y * MASK_SIDE + x] - lo) / (hi - lo || 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.min(iw - 1, Math.max(0, ((x + 0.5) * iw) / w - 0.5)), v = Math.min(ih - 1, Math.max(0, ((y + 0.5) * ih) / h - 0.5));
    const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(iw - 1, u0 + 1), v1 = Math.min(ih - 1, v0 + 1), fu = u - u0, fv = v - v0;
    out[y * w + x] = (at(u0, v0) * (1 - fu) + at(u1, v0) * fu) * (1 - fv) + (at(u0, v1) * (1 - fu) + at(u1, v1) * fu) * fv;
  }
  return out;
}

/** Side at which edges are looked for. The found relation is then applied to the full picture, which needs a quarter of the memory. */
const EDGE_SIDE = 800;
/** Soft mask to clean alpha: snapped to edges, tightened, and without loose specks. `raw` is the network's square answer. */
export function maskAlpha(raw: ArrayLike<number>, px: Pixels): Uint8ClampedArray {
  const { width: w, height: h, data } = px, k = Math.min(1, EDGE_SIDE / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), small = k < 1 ? resample(px, W, H) : px;
  const { a, b } = guide(maskOutput(raw, small), small, Math.max(2, Math.round(Math.max(W, H) / 120))), alpha = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const v = Math.min(H - 1, Math.max(0, ((y + 0.5) * H) / h - 0.5)), v0 = Math.floor(v), v1 = Math.min(H - 1, v0 + 1), fv = v - v0;
    for (let x = 0; x < w; x++) {
      const u = Math.min(W - 1, Math.max(0, ((x + 0.5) * W) / w - 0.5)), u0 = Math.floor(u), u1 = Math.min(W - 1, u0 + 1), fu = u - u0;
      const at = (m: Float32Array) => (m[v0 * W + u0] * (1 - fu) + m[v0 * W + u1] * fu) * (1 - fv) + (m[v1 * W + u0] * (1 - fu) + m[v1 * W + u1] * fu) * fv, i = y * w + x;
      const t = Math.min(1, Math.max(0, (at(a) * light(data, i) + at(b) - 0.35) / 0.3));
      alpha[i] = t * t * (3 - 2 * t) * 255;
    }
  }
  return dropSpecks(alpha, w, h);
}

export interface Part { id: number; size: number; x0: number; y0: number; x1: number; y1: number }
/** Connected areas of `solid`, largest first. `label` holds each pixel's part id, 0 for none. */
export function components(solid: (i: number) => boolean, w: number, h: number): { parts: Part[]; label: Int32Array } {
  const label = new Int32Array(w * h), stack: number[] = [], parts: Part[] = [];
  for (let s = 0; s < label.length; s++) {
    if (label[s] || !solid(s)) continue;
    const p: Part = { id: parts.length + 1, size: 0, x0: w, y0: h, x1: 0, y1: 0 };
    label[s] = p.id; stack.push(s);
    while (stack.length) {
      const i = stack.pop() as number, x = i % w, y = (i - x) / w;
      p.size++; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y);
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < label.length && !label[j] && solid(j)) { label[j] = p.id; stack.push(j); }
    }
    parts.push(p);
  }
  return { parts: parts.sort((a, b) => b.size - a.size), label };
}
/** Keeps every part of at least a tenth of the largest, so a pair of shoes stays a pair. Fills pinholes. */
export function dropSpecks(alpha: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const { parts, label } = components((i) => alpha[i] > 20, w, h), keep = new Set(parts.filter((p) => p.size >= parts[0].size * 0.1).map((p) => p.id));
  const out = alpha.map((a, i) => (keep.has(label[i]) ? a : 0));
  const holes = components((i) => out[i] < 128, w, h), limit = w * h * 0.0006;
  const small = new Set(holes.parts.filter((p) => p.size < limit).map((p) => p.id));
  return out.map((a, i) => (small.has(holes.label[i]) ? 255 : a));
}
