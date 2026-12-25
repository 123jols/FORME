/** Whether a photo is good enough to work with. Says what to do, and never blocks. Pure. */
import type { Pixels } from "./measure";
import { resample } from "./saliency";

export type Problem = "small" | "blurred" | "dark" | "bright" | "cut-off";
export const ADVICE: Record<Problem, string> = {
  small: "The picture is small, so the garment will look soft. A larger one works better.",
  blurred: "The picture looks blurred. Hold still, or tap the garment to focus.",
  dark: "The picture is dark, so colours may be off. Try daylight or a lamp.",
  bright: "Part of the picture is burnt out, so light colours lose detail. Try softer light.",
  "cut-off": "The garment runs out of the picture. Step back until all of it shows.",
};
/** width and height are those of the original file; px may be a smaller copy. */
export function checkPhoto(px: Pixels, width = px.width, height = px.height): Problem[] {
  const out: Problem[] = [], k = 256 / Math.max(px.width, px.height), W = Math.max(8, Math.round(px.width * k)), H = Math.max(8, Math.round(px.height * k)), s = resample(px, W, H).data;
  if (Math.min(width, height) < 400) out.push("small");
  const light = Float32Array.from({ length: W * H }, (_, i) => s[i * 4] * 0.3 + s[i * 4 + 1] * 0.59 + s[i * 4 + 2] * 0.11);
  const sorted = Float32Array.from(light).sort(), at = (q: number) => sorted[Math.floor(q * (sorted.length - 1))];
  if (at(0.9) < 70) out.push("dark");
  if (at(0.4) >= 254.5 && at(0.02) > 190) out.push("bright");
  if (sharpness(px) < 6) out.push("blurred");
  return out;
}
/** The strongest edges, as a step between neighbouring pixels at a working size of 640. Folds and seams give every sharp garment photo some. */
export function sharpness(px: Pixels): number {
  const k = Math.min(1, 640 / Math.max(px.width, px.height)), W = Math.round(px.width * k), H = Math.round(px.height * k), s = resample(px, W, H).data, steps: number[] = [];
  const at = (x: number, y: number) => { const i = (y * W + x) * 4; return s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11; };
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) steps.push(Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)));
  steps.sort((a, b) => a - b);
  return steps[Math.floor(steps.length * 0.99)] ?? 0;
}
/** Share of the garment's outline that lies on the picture's border. */
export function touchesEdge(alpha: Uint8ClampedArray, w: number, h: number): boolean {
  let n = 0;
  for (let x = 0; x < w; x++) n += (alpha[x] > 128 ? 1 : 0) + (alpha[(h - 1) * w + x] > 128 ? 1 : 0);
  for (let y = 0; y < h; y++) n += (alpha[y * w] > 128 ? 1 : 0) + (alpha[y * w + w - 1] > 128 ? 1 : 0);
  return n > 0.12 * Math.max(w, h);
}
