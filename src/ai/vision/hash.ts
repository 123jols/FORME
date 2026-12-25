/** Finds repeated uploads. A 64 bit fingerprint of the picture's coarse light and dark, and how far two lie apart. Pure, no browser needed. */
import type { Pixels } from "./measure";
import { resample } from "./saliency";

const SIDE = 32, KEEP = 8;
const COS = Array.from({ length: KEEP }, (_, u) => Array.from({ length: SIDE }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * SIDE))));

/** Perceptual hash (DCT) as 16 hex digits. With an alpha, only the garment counts, so another background does not matter. */
export function imageHash(px: Pixels, alpha?: Uint8ClampedArray): string {
  const { width: w, height: h, data } = px;
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  if (alpha) {
    x0 = w; y0 = h; x1 = 0; y1 = 0;
    for (let i = 0; i < alpha.length; i++) if (alpha[i] > 128) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 <= x0 || y1 <= y0) return imageHash(px);
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y + y0) * w + x + x0, o = (y * cw + x) * 4, a = alpha ? alpha[i] / 255 : 1;
    // Mid grey around the garment, so that neither white nor black clothes melt into it.
    for (let c = 0; c < 3; c++) cut[o + c] = data[i * 4 + c] * a + 128 * (1 - a);
    cut[o + 3] = 255;
  }
  const small = resample({ data: cut, width: cw, height: ch }, SIDE, SIDE).data, light = Float32Array.from({ length: SIDE * SIDE }, (_, i) => small[i * 4] * 0.3 + small[i * 4 + 1] * 0.59 + small[i * 4 + 2] * 0.11);
  const waves: number[] = [];
  for (let v = 0; v < KEEP; v++) for (let u = 0; u < KEEP; u++) {
    let s = 0;
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) s += light[y * SIDE + x] * COS[u][x] * COS[v][y];
    waves.push(s);
  }
  const middle = [...waves.slice(1)].sort((a, b) => a - b)[31];
  let hex = "";
  for (let i = 0; i < 64; i += 4) hex += [0, 1, 2, 3].reduce((n, k) => n * 2 + (waves[i + k] > middle ? 1 : 0), 0).toString(16);
  return hex;
}
/** Differing bits, 0 to 64. */
export function hashDistance(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let n = 0;
  for (let i = 0; i < 16; i++) for (let v = parseInt(a[i], 16) ^ parseInt(b[i], 16); v; v &= v - 1) n++;
  return n;
}
/** The same garment photographed again from nearly the same side, or the same file. Ask the person, never decide. */
export const sameLook = (a: string | undefined, b: string | undefined): boolean => !!a && !!b && hashDistance(a, b) <= 8;
