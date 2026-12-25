/** x, y, width, height in 0..1 of the picture, like DetectedGarment.box. */
export type CropRect = readonly [number, number, number, number];
export type Grip = "nw" | "ne" | "sw" | "se";
export const WHOLE: CropRect = [0, 0, 1, 1];
const SMALLEST = 0.04;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const moveCrop = ([x, y, w, h]: CropRect, dx: number, dy: number): CropRect => [clamp(x + dx, 0, 1 - w), clamp(y + dy, 0, 1 - h), w, h];
/** The opposite corner stays where it is. */
export function resizeCrop([x, y, w, h]: CropRect, grip: Grip, dx: number, dy: number): CropRect {
  const left = grip.endsWith("w") ? clamp(x + dx, 0, x + w - SMALLEST) : x, right = grip.endsWith("e") ? clamp(x + w + dx, x + SMALLEST, 1) : x + w;
  const top = grip.startsWith("n") ? clamp(y + dy, 0, y + h - SMALLEST) : y, bottom = grip.startsWith("s") ? clamp(y + h + dy, y + SMALLEST, 1) : y + h;
  return [left, top, right - left, bottom - top];
}
export const sameCrop = (a: CropRect, b: CropRect) => a.every((v, i) => Math.abs(v - b[i]) < 0.004);
