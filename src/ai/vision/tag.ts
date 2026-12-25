/** Reads the photo tagger's answer: which words lie closest to the picture. Pure. */
import raw from "./labels.json";
import type { Pixels } from "./measure";
import { resample } from "./saliency";
import { KINDS, MATERIALS, NECKLINES, PATTERNS, SLEEVES } from "./traits";

export const TAG_SIDE = 224;
export type Group = "KINDS" | "SLEEVES" | "NECKLINES" | "PATTERNS" | "MATERIALS";
const ROWS: Record<Group, { id: string }[]> = { KINDS, SLEEVES, NECKLINES, PATTERNS, MATERIALS };
const table = raw as Record<Group, Record<string, string[]>>;
type Row = { id: string; vectors: Float32Array[] };
const cache = new Map<Group, Row[]>();
function unpack(text: string): Float32Array {
  const v = Float32Array.from(atob(text), (c) => { const n = c.charCodeAt(0); return n > 127 ? n - 256 : n; }), n = Math.hypot(...v);
  return v.map((x) => x / n);
}
function vectors(group: Group): Row[] {
  const hit = cache.get(group) ?? ROWS[group].map(({ id }) => ({ id, vectors: table[group][id].map(unpack) }));
  cache.set(group, hit);
  return hit;
}

/** The cutout on white in the middle of a square: this is how the model's training pictures looked. */
export function tagInput(px: Pixels, alpha: Uint8ClampedArray | null): Float32Array<ArrayBuffer> {
  const { width: w, height: h, data } = px;
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  if (alpha) {
    x0 = w; y0 = h; x1 = 0; y1 = 0;
    for (let i = 0; i < alpha.length; i++) if (alpha[i] > 128) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 <= x0 || y1 <= y0) return tagInput(px, null);
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, side = Math.round(Math.max(cw, ch) * 1.08), dx = Math.floor((side - cw) / 2), dy = Math.floor((side - ch) / 2);
  const square = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y + y0) * w + x + x0, o = ((y + dy) * side + x + dx) * 4, a = alpha ? alpha[i] / 255 : 1;
    for (let c = 0; c < 3; c++) square[o + c] = data[i * 4 + c] * a + 255 * (1 - a);
  }
  const small = resample({ data: square, width: side, height: side }, TAG_SIDE, TAG_SIDE).data, n = TAG_SIDE ** 2, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = small[i * 4 + c] / 127.5 - 1;
  return out;
}

export interface Guess { id: string; /** 0..1 within the group */ score: number }
/** All answers of one group, best first. */
export function rank(embedding: ArrayLike<number>, group: Group, among?: (id: string) => boolean): Guess[] {
  const e = Float32Array.from(embedding), n = Math.hypot(...e);
  const rows = vectors(group).filter((r) => !among || among(r.id)).map((r) => ({ id: r.id, sim: Math.max(...r.vectors.map((v) => v.reduce((s, x, i) => s + x * e[i], 0) / n)) }));
  const top = Math.max(...rows.map((r) => r.sim)), weights = rows.map((r) => Math.exp((r.sim - top) * 100)), sum = weights.reduce((a, b) => a + b, 0);
  return rows.map((r, i) => ({ id: r.id, score: weights[i] / sum })).sort((a, b) => b.score - a.score);
}
