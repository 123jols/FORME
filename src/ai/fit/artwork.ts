/** The print as its own sharp layer, upright and with the proportions it has in the photo. Pure. */
import { rgbToLab } from "../color/lab";
import type { Box4 } from "../vision/detect";
import type { Pixels } from "../vision/measure";
import type { Marks, PhotoTemplate, Point } from "./template";
import { inverse, type PanelMap, type Side } from "./warp";

type Rgba = Pixels & { data: Uint8ClampedArray };
export type Rect = [left: number, top: number, right: number, bottom: number];
/** A frame on the photo, turned with the garment. Sizes in pixels of a photo that is `w` by `h`. */
export interface Frame { centre: Point; width: number; height: number; /** degrees clockwise */ tilt: number }
/** How far the garment lies turned in the photo, from its collar to its hem, degrees clockwise. */
export const tiltOf = (m: Marks, w: number, h: number) => { const x = ((m.neckL[0] + m.neckR[0]) / 2 - (m.hemL[0] + m.hemR[0]) / 2) * w, y = ((m.neckL[1] + m.neckR[1]) / 2 - (m.hemL[1] + m.hemR[1]) / 2) * h; return (Math.atan2(x, -y) * 180) / Math.PI; };
/** The upright box around a print, as a frame turned with the garment that still holds all of it. */
export function frameOf([x, y, bw, bh]: Box4, tilt: number, w: number, h: number): Frame {
  const a = Math.abs((tilt * Math.PI) / 180), c = Math.cos(a), s = Math.sin(a);
  return { centre: [(x + bw / 2) * w, (y + bh / 2) * h], width: bw * w * c + bh * h * s, height: bw * w * s + bh * h * c, tilt };
}
/** Where a frame lies on the garment, in GarmentPrint's terms: shares of the body panel. */
export function placeOn(t: PhotoTemplate, side: Side, map: PanelMap["map"], marks: Marks, f: Frame, w: number, h: number): { x: number; y: number; scale: number } {
  const box = t.islands[side].box, [l, top, r, b] = t.panels?.[side] ?? box, [u, v] = inverse(map, box)(f.centre[0] / w, f.centre[1] / h), body = Math.hypot((marks.armpitR[0] - marks.armpitL[0]) * w, (marks.armpitR[1] - marks.armpitL[1]) * h);
  return { x: Math.min(1, Math.max(0, (u - l) / (r - l))), y: Math.min(1, Math.max(0, (v - top) / (b - top))), scale: f.width / body };
}
/**
 * `detail` is a sharp part of the photo that lies at `at` (0..1 of the photo); `plain` is the whole photo with the print already filled in with cloth.
 * Whatever differs from the cloth behind it is print.
 */
export function liftArtwork(f: Frame, w: number, h: number, W: number, detail: Rgba, at: Rect, plain: Rgba): Rgba {
  const H = Math.max(1, Math.round((W * f.height) / f.width)), a = (f.tilt * Math.PI) / 180, k = f.width / W, cos = Math.cos(a) * k, sin = Math.sin(a) * k, out = new Uint8ClampedArray(W * H * 4), p = [0, 0, 0], q = [0, 0, 0];
  const spot = (x: number, y: number): Point => { const X = x - W / 2, Y = y - H / 2; return [(f.centre[0] + X * cos - Y * sin) / w, (f.centre[1] + X * sin + Y * cos) / h]; };
  const read = (s: Rgba, x: number, y: number, o: number[]) => { const u = Math.min(s.width - 1.001, Math.max(0, x * s.width - 0.5)), v = Math.min(s.height - 1.001, Math.max(0, y * s.height - 0.5)), u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0, i = (v0 * s.width + u0) * 4, d = s.width * 4; for (let c = 0; c < 3; c++) o[c] = (s.data[i + c] * (1 - fu) + s.data[i + 4 + c] * fu) * (1 - fv) + (s.data[i + d + c] * (1 - fu) + s.data[i + d + 4 + c] * fu) * fv; };
  const far = new Float32Array(W * H), back = new Uint8ClampedArray(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [px, py] = spot(x + 0.5, y + 0.5), i = y * W + x;
    read(plain, px, py, q); back.set(q, i * 3);
    if (px < at[0] || px > at[2] || py < at[1] || py > at[3]) { out.set(q, i * 4); continue; }
    read(detail, (px - at[0]) / (at[2] - at[0]), (py - at[1]) / (at[3] - at[1]), p); out.set(p, i * 4);
    const A = rgbToLab(p[0], p[1], p[2]), B = rgbToLab(q[0], q[1], q[2]);
    far[i] = Math.hypot((A[0] - B[0]) * 0.7, A[1] - B[1], A[2] - B[2]);
  }
  // The soft rim of a letter is ink mixed with cloth. How much ink follows from the full ink beside it, and then the cloth is taken out.
  const r = Math.max(1, Math.round((2.5 * W * w * (at[2] - at[0])) / (f.width * detail.width))), most = extreme(far, W, H, r, Math.max), least = extreme(far, W, H, r, Math.min);
  for (let i = 0; i < far.length; i++) {
    if (far[i] < 4 || most[i] < 12) continue;
    const mixed = Math.min(1, (far[i] - 3) / (most[i] * 0.9 - 3)), rim = Math.min(1, Math.max(0, (0.55 - least[i] / most[i]) / 0.25)), a = 1 - (1 - mixed) * rim, k = Math.max(0.15, a);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = back[i * 3 + c] + (out[i * 4 + c] - back[i * 3 + c]) / k;
    out[i * 4 + 3] = a * 255;
  }
  return { data: out, width: W, height: H };
}
/** The part that is not empty, in pixels, or null. */
export function tight({ data, width: w, height: h }: Pixels): Rect | null {
  let l = w, t = h, r = 0, b = 0;
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 24) { const x = i % w, y = (i - x) / w; l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  return r > l ? [l, t, r, b] : null;
}
/** Largest or smallest value within r, first along rows, then along columns. */
function extreme(v: Float32Array, w: number, h: number, r: number, pick: (...n: number[]) => number): Float32Array {
  const pass = (src: Float32Array, dx: number, dy: number) => { const out = new Float32Array(src.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = src[y * w + x]; for (let k = -r; k <= r; k++) { const u = x + k * dx, q = y + k * dy; if (u >= 0 && q >= 0 && u < w && q < h) m = pick(m, src[q * w + u]); } out[y * w + x] = m; } return out; };
  return pass(pass(v, 1, 0), 0, 1);
}
/** Sharp enough for the print, and not larger than the photo can fill: up to twice its own pixels, at most 1400. */
export const artWidth = (sourcePixels: number) => Math.round(Math.min(1400, Math.max(64, sourcePixels * 2)));
