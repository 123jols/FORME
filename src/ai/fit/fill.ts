/** Fills what is missing in a picture from its surroundings (pull-push, Gortler et al. 1996), so that no background colour gets onto the garment. Pure. */
import type { Pixels } from "../vision/measure";

/** weight 0 = missing, 255 = trusted. Changes px in place. */
export function fill(px: Pixels & { data: Uint8ClampedArray }, weight: Uint8Array): void {
  const { width: w, height: h, data } = px, levels: { w: number; h: number; c: Float32Array }[] = [];
  let W = w, H = h;
  while (W > 1 || H > 1) {
    const pw = W, ph = H, prev = levels.at(-1)?.c;
    W = (W + 1) >> 1; H = (H + 1) >> 1;
    const c = new Float32Array(W * H * 4);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const i = y * pw + x, o = ((y >> 1) * W + (x >> 1)) * 4, k = prev ? prev[i * 4 + 3] : weight[i] / 255;
      if (k) { for (let q = 0; q < 3; q++) c[o + q] += (prev ? prev[i * 4 + q] : data[i * 4 + q]) * k; c[o + 3] += k; }
    }
    for (let o = 0; o < c.length; o += 4) if (c[o + 3]) { for (let q = 0; q < 3; q++) c[o + q] /= c[o + 3]; c[o + 3] = Math.min(1, c[o + 3]); }
    levels.push({ w: W, h: H, c });
  }
  const from = (l: (typeof levels)[number], x: number, y: number, q: number) => {
    const u = Math.min(l.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), v = Math.min(l.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5)), u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(l.w - 1, u0 + 1), v1 = Math.min(l.h - 1, v0 + 1), fu = u - u0, fv = v - v0;
    return (l.c[(v0 * l.w + u0) * 4 + q] * (1 - fu) + l.c[(v0 * l.w + u1) * 4 + q] * fu) * (1 - fv) + (l.c[(v1 * l.w + u0) * 4 + q] * (1 - fu) + l.c[(v1 * l.w + u1) * 4 + q] * fu) * fv;
  };
  for (let n = levels.length - 2; n >= 0; n--) {
    const l = levels[n], up = levels[n + 1];
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { const o = (y * l.w + x) * 4, k = l.c[o + 3]; if (k < 1) { for (let q = 0; q < 3; q++) l.c[o + q] = l.c[o + q] * k + from(up, x, y, q) * (1 - k); l.c[o + 3] = 1; } }
  }
  if (levels.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = weight[i] / 255; if (k < 1) for (let q = 0; q < 3; q++) data[i * 4 + q] = data[i * 4 + q] * k + from(levels[0], x, y, q) * (1 - k); }
}
/** Takes `r` pixels away from the edge of the solid part, where the background shines through. 255 or 0. */
export function erode(alpha: Uint8ClampedArray, w: number, h: number, r: number): Uint8Array {
  const pass = (a: Uint8Array, step: number, n: number, m: number, line: number) => {
    const out = new Uint8Array(a.length);
    for (let j = 0; j < m; j++) { let run = 0; const at = (i: number) => j * line + i * step; for (let i = 0; i < n; i++) { run = a[at(i)] ? run + 1 : 0; if (run >= 2 * r + 1) out[at(i - r)] = 255; } }
    return out;
  };
  return pass(pass(Uint8Array.from(alpha, (a) => (a > 250 ? 255 : 0)), 1, w, h, w), w, h, w, 1);
}
