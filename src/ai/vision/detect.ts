/** From raw detector output to garments. Pure, so it is tested without a model. */
import type { DetectedGarment, Slot } from "@/contracts";

export type Box4 = [number, number, number, number];
export interface Detection { label: number; score: number; box: Box4 }

/** Fashionpedia classes that are garments; 27 to 45 are parts such as pockets. The type says only what the class says. */
const KINDS: Record<number, { slot: Slot; type: string; layer: number }> = {
  0: { slot: "top", type: "shirt", layer: 1 }, 1: { slot: "top", type: "T-shirt or sweatshirt", layer: 1 }, 2: { slot: "top", type: "sweater", layer: 1 },
  3: { slot: "outerwear", type: "cardigan", layer: 3 }, 4: { slot: "outerwear", type: "jacket", layer: 3 }, 5: { slot: "outerwear", type: "vest", layer: 2 },
  6: { slot: "bottom", type: "trousers or jeans", layer: 1 }, 7: { slot: "bottom", type: "shorts", layer: 1 }, 8: { slot: "bottom", type: "skirt", layer: 1 },
  9: { slot: "outerwear", type: "coat", layer: 4 }, 10: { slot: "top", type: "dress", layer: 1 }, 11: { slot: "top", type: "jumpsuit", layer: 1 },
  13: { slot: "accessory", type: "glasses", layer: 0 }, 14: { slot: "accessory", type: "hat", layer: 0 }, 16: { slot: "accessory", type: "tie", layer: 2 },
  17: { slot: "accessory", type: "gloves", layer: 0 }, 18: { slot: "accessory", type: "watch", layer: 0 }, 19: { slot: "accessory", type: "belt", layer: 2 },
  23: { slot: "shoes", type: "shoes", layer: 1 }, 24: { slot: "accessory", type: "bag", layer: 0 }, 25: { slot: "accessory", type: "scarf", layer: 4 },
};
/** Below this a detection is noise. Between this and SURE the person is asked to check. */
export const FLOOR = 0.35;
export const SURE = 0.7;
/** Belts, watches and glasses are small and often imagined. */
const SMALL_FLOOR = 0.5;

/** YOLOS output: logits [queries x (classes + 1)], the last class meaning "nothing"; boxes as centre x, centre y, w, h. */
export function decode(logits: ArrayLike<number>, boxes: ArrayLike<number>, queries: number, classes: number): Detection[] {
  const out: Detection[] = [];
  for (let q = 0; q < queries; q++) {
    let max = -Infinity;
    for (let c = 0; c < classes; c++) max = Math.max(max, logits[q * classes + c]);
    let sum = 0, best = 0, bestV = -1;
    for (let c = 0; c < classes; c++) {
      const v = Math.exp(logits[q * classes + c] - max);
      sum += v;
      if (c < classes - 1 && v > bestV) { bestV = v; best = c; }
    }
    const score = bestV / sum;
    if (!KINDS[best] || score < (KINDS[best].slot === "accessory" ? SMALL_FLOOR : FLOOR)) continue;
    const [cx, cy, w, h] = [0, 1, 2, 3].map((k) => boxes[q * 4 + k]);
    const x0 = Math.max(0, cx - w / 2), y0 = Math.max(0, cy - h / 2), x1 = Math.min(1, cx + w / 2), y1 = Math.min(1, cy + h / 2);
    if (x1 > x0 && y1 > y0) out.push({ label: best, score, box: [x0, y0, x1 - x0, y1 - y0] });
  }
  return out;
}

const area = (b: Box4) => b[2] * b[3];
function overlap(a: Box4, b: Box4): number {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
}
export const iou = (a: Box4, b: Box4) => { const i = overlap(a, b); return i / (area(a) + area(b) - i); };
const inside = (inner: Box4, outer: Box4) => overlap(inner, outer) / area(inner);
const slot = (d: Detection) => KINDS[d.label].slot;
const upper = (d: Detection) => slot(d) === "top" || slot(d) === "outerwear";
const centre = (b: Box4) => b[0] + b[2] / 2;

/** One detection per garment. */
export function dedupe(found: Detection[]): Detection[] {
  const sorted = found.filter((d) => KINDS[d.label] && d.score >= (slot(d) === "accessory" ? SMALL_FLOOR : FLOOR)).sort((a, b) => b.score - a.score);
  // One box around two people: it holds two separate boxes of the same kind.
  const single = sorted.filter((d) => {
    const parts = sorted.filter((p) => p !== d && slot(p) === slot(d) && slot(d) !== "shoes" && p.score >= 0.5 && area(p.box) < area(d.box) * 0.7 && inside(p.box, d.box) > 0.7);
    return !parts.some((p, i) => parts.slice(i + 1).some((q) => iou(p.box, q.box) < 0.05));
  });
  const kept: Detection[] = [];
  for (const d of single) {
    const same = kept.some((k) => {
      const v = iou(d.box, k.box);
      if (d.label === k.label || (slot(d) === slot(k) && slot(d) !== "accessory")) return v > 0.4 || inside(d.box, k.box) > 0.8 || inside(k.box, d.box) > 0.8;
      // The same cloth named twice: a shirt and a jacket with nearly one outline.
      return upper(d) && upper(k) && v > 0.65;
    });
    if (!same) kept.push(d);
  }
  return kept;
}

/** Person index per detection, left to right. Clothes on one body share a column. */
export function people(ds: Detection[]): number[] {
  const columns: { x0: number; x1: number }[] = [];
  const body = ds.filter((d) => slot(d) !== "accessory" && slot(d) !== "shoes").sort((a, b) => area(b.box) - area(a.box));
  for (const { box: [x, , w] } of body) {
    const c = columns.find((k) => (Math.min(k.x1, x + w) - Math.max(k.x0, x)) / Math.min(k.x1 - k.x0, w) > 0.5);
    if (c) { c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x + w); } else columns.push({ x0: x, x1: x + w });
  }
  columns.sort((a, b) => a.x0 - b.x0);
  return ds.map((d) => {
    const x = centre(d.box);
    let best = 0, bd = Infinity;
    columns.forEach((c, i) => { const v = x < c.x0 ? c.x0 - x : x > c.x1 ? x - c.x1 : Math.abs(x - (c.x0 + c.x1) / 2) * 0.01; if (v < bd) { bd = v; best = i; } });
    return best;
  });
}

export interface Region extends Detection { id: string; person: number; slot: Slot; type: string; layer: number; /** both shoes of a pair */ boxes: Box4[] }

/** One region per garment and person. A pair of shoes becomes one entry. */
export function regions(found: Detection[]): Region[] {
  const ds = dedupe(found), who = people(ds), out: Region[] = [];
  ds.forEach((d, i) => {
    const k = KINDS[d.label], had = out.find((r) => r.person === who[i] && r.label === d.label);
    if (had && (k.slot === "shoes" || k.slot === "accessory")) {
      had.boxes.push(d.box);
      const [x0, y0] = [Math.min(had.box[0], d.box[0]), Math.min(had.box[1], d.box[1])];
      had.box = [x0, y0, Math.max(had.box[0] + had.box[2], d.box[0] + d.box[2]) - x0, Math.max(had.box[1] + had.box[3], d.box[1] + d.box[3]) - y0];
      return;
    }
    out.push({ ...d, ...k, person: who[i], id: `g${out.length + 1}`, boxes: [d.box] });
  });
  // One upper garment that the model only guesses to be a jacket: "top" is all that can honestly be said.
  for (const r of out) if (r.slot === "outerwear" && r.score < 0.6 && !out.some((o) => o.person === r.person && o.slot === "top")) Object.assign(r, { slot: "top", type: "top", layer: 1 });
  const order: Slot[] = ["outerwear", "top", "bottom", "shoes", "accessory"];
  return out.sort((a, b) => a.person - b.person || order.indexOf(a.slot) - order.indexOf(b.slot));
}

export const personCount = (gs: Pick<DetectedGarment, "person">[]) => new Set(gs.map((g) => g.person ?? 0)).size;
