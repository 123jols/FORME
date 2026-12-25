/** From a cut-out photo to a clean picture of the cloth: no background, no print. Pure. */
import type { Pixels } from "../vision/measure";
import type { Box4 } from "../vision/detect";
import { erode, fill } from "./fill";

type Rgba = Pixels & { data: Uint8ClampedArray };
/** Everything beyond the garment, and inside `print` whatever is inked, is replaced by the cloth around it. ink is the map from inkMap, at its own size. */
export function clothOnly(px: Rgba, alpha: Uint8ClampedArray, print: { box: Box4; ink: Float32Array; width: number; height: number } | null): { px: Rgba; keep: Uint8Array } {
  const { width: w, height: h } = px, keep = erode(alpha, w, h, Math.max(1, Math.round(Math.max(w, h) / 500))), out: Rgba = { data: px.data.slice(), width: w, height: h };
  if (print) {
    const { box, ink, width: W, height: H } = print, r = Math.max(1, Math.round(Math.max(W, H) / 250)), bad = new Uint8Array(W * H);
    const x0 = Math.floor(box[0] * W), y0 = Math.floor(box[1] * H), x1 = Math.min(W, Math.ceil((box[0] + box[2]) * W)), y1 = Math.min(H, Math.ceil((box[1] + box[3]) * H));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ink[y * W + x] > 9) for (let v = Math.max(0, y - r); v <= Math.min(H - 1, y + r); v++) bad.fill(1, v * W + Math.max(0, x - r), v * W + Math.min(W, x + r + 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bad[Math.min(H - 1, Math.floor((y / h) * H)) * W + Math.min(W - 1, Math.floor((x / w) * W))]) keep[y * w + x] = 0;
  }
  fill(out, keep);
  return { px: out, keep };
}
