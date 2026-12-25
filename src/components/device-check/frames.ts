/** Frame times as they were seen on this device. Pure, so the arithmetic can be tested. */
export interface Smoothness { frames: number; medianMs: number; p95Ms: number; worstMs: number; /** Frames that took longer than 50 ms. */ over50: number }
export const at = (sorted: readonly number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
const round = (n: number) => Math.round(n * 10) / 10;
export function smoothness(gaps: readonly number[]): Smoothness {
  const s = [...gaps].sort((a, b) => a - b);
  return { frames: s.length, medianMs: round(at(s, 0.5)), p95Ms: round(at(s, 0.95)), worstMs: round(s.at(-1) ?? 0), over50: s.filter((g) => g > 50).length };
}
/** The frames of the first or last `ms`. */
export function stretch(gaps: readonly number[], ms: number, from: "start" | "end"): number[] {
  const out: number[] = []; let sum = 0;
  for (const g of from === "start" ? gaps : [...gaps].reverse()) { if (sum + g > ms) break; sum += g; out.push(g); }
  return out;
}
/** screenMs: how often this screen shows a picture when nothing is asked of it. A phone that saves battery only does 30. */
export function verdict(s: Smoothness, screenMs: number): "smooth" | "usable" | "slow" {
  if (s.p95Ms <= Math.max(1000 / 60, screenMs) * 1.25) return "smooth";
  return s.p95Ms <= 42 ? "usable" : "slow";
}
/** Mean difference of two pictures of the same size, 0..255. */
export function difference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length || !a.length) return 255;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}
