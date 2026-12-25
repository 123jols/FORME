/** Background removal for a garment photographed on a plain surface. No model, no download. */
import { backgroundMask, type Pixels } from "./measure";

/** Alpha per pixel, or null when the background is not even enough to separate. */
export function cutoutAlpha(px: Pixels): Uint8ClampedArray | null {
  const bg = backgroundMask(px, 6, 22), { width: w, height: h } = px, n = w * h;
  let share = 0;
  for (let i = 0; i < n; i++) share += bg[i];
  share /= n;
  let border = 0;
  for (let x = 0; x < w; x++) border += bg[(h - 1) * w + x] + bg[x + w * Math.min(h - 1, 2)];
  if (share < 0.12 || share > 0.97 || border / (2 * w) < 0.4) return null;
  // One pixel of softness, so edges are not jagged.
  const alpha = new Uint8ClampedArray(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0, count = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) { sum += 1 - bg[Y * w + X]; count++; }
    }
    alpha[y * w + x] = Math.round((sum / count) * 255);
  }
  return alpha;
}
