/** Cuts a front and a back panel out of a photo's outline and sews them together, still flat. Pure. */
import { area, between, distance, spread, trace } from "@/ai/fit/outline";
import { inside, toSegment, triangulate, type P2 } from "./triangulate";

export type Point = [number, number];
/** 0..1 of the picture. Left and right as the viewer sees them. */
export type Points = Record<string, Point>;
/** Above 0 where the garment is. */
export interface Mask { width: number; height: number; data: Uint8Array }

/** Two layers of cloth as they lie on a table: metres, x to the viewer's right, y up from the lower shoulder point. */
export interface Flat {
  /** n * 2 */ at: Float32Array;
  index: Uint32Array;
  /** 0 front, 1 back, 2 on a seam and in both. n */ side: Uint8Array;
  /** Place in the picture, 0..1, n * 2 */ photo: Float32Array;
  /** Metres to the nearest seam: how far the two layers may part here. n */ seam: Float32Array;
  /** Free edges: hem, cuffs, neck. Each is a line of vertices on one layer, ending on seams. */ edges: { name: string; line: number[] }[];
  /** The named points, in metres. */ marks: Points;
}
interface Chain { name: string; open: boolean; line: Point[] }

function outlineOf(m: Mask): Point[] {
  const i = m.data.findIndex((v) => v > 0);
  if (i < 0) throw new Error("There is no garment in this picture.");
  let loop = trace((x, y) => m.data[y * m.width + x] > 0, m.width, m.height, [i % m.width, Math.floor(i / m.width)]).map(([x, y]): Point => [x + 0.5, y + 0.5]);
  if (area(loop) < 0) loop = loop.reverse();
  // Pixel steps go, corners stay.
  for (let s = 0; s < 3; s++) loop = loop.map(([x, y], k) => { const a = loop[(k + loop.length - 1) % loop.length], b = loop[(k + 1) % loop.length]; return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4]; });
  return loop;
}
const divide = (line: Point[], h: number) => spread(line, Math.max(2, Math.round(line.reduce((s, p, i) => (i ? s + distance(p, line[i - 1]) : 0), 0) / h) + 1));

/** scale: metres per mask pixel. step: length of a triangle's side in metres. cut: the front neckline is lower than the back one. */
export function cutTop(mask: Mask, points: Points, scale: number, step: number, cut: boolean): Flat {
  const { width: W, height: H } = mask, loop = outlineOf(mask), P = Object.fromEntries(Object.entries(points).map(([k, p]): [string, Point] => [k, [p[0] * W, p[1] * H]]));
  const y0 = Math.max(P.shoulderL[1], P.shoulderR[1]), x0 = (P.neckL[0] + P.neckR[0]) / 2;
  const metre = ([x, y]: Point): Point => [(x - x0) * scale, (y0 - y) * scale], way = (name: string, open: boolean, a: string, b: string): Chain => ({ name, open, line: divide(between(loop, P[a], P[b]), step / scale) });
  // Clockwise as seen, starting at the collar.
  const chains = [
    way("neck", true, "neckL", "neckR"), way("top", false, "neckR", "cuffROuter"), way("cuffR", true, "cuffROuter", "cuffRInner"), way("under", false, "cuffRInner", "armpitR"), way("side", false, "armpitR", "hemR"),
    way("hem", true, "hemR", "hemL"), way("side", false, "hemL", "armpitL"), way("under", false, "armpitL", "cuffLInner"), way("cuffL", true, "cuffLInner", "cuffLOuter"), way("top", false, "cuffLOuter", "neckL"),
  ];
  const front = chains.slice();
  if (cut && P.neckFront) {
    // A round neckline through its lowest point.
    const [l, r] = [P.neckL, P.neckR], deep = P.neckFront[1] - (l[1] + r[1]) / 2;
    front[0] = { ...chains[0], line: divide(Array.from({ length: 25 }, (_, i): Point => { const t = i / 24; return [l[0] + (r[0] - l[0]) * t, l[1] + (r[1] - l[1]) * t + deep * Math.pow(1 - Math.abs(2 * t - 1) ** 2.4, 0.8)]; }), step / scale) };
  }
  const at: Point[] = [], side: number[] = [], index: number[] = [], edges: Flat["edges"] = [], n = chains.length;
  const seams: number[][] = chains.map(() => []), corner = new Map<number, number>();
  const add = (p: Point, s: number) => { at.push(p); side.push(s); return at.length - 1; };
  const cornerAt = (k: number, p: Point) => { let i = corner.get(k); if (i === undefined) corner.set(k, i = add(p, 2)); return i; };
  // Seam points are made once and shared. Every line ends on a seam.
  chains.forEach((c, k) => { if (!c.open) seams[k] = c.line.map((p, i) => (i === 0 ? cornerAt(k, p) : i === c.line.length - 1 ? cornerAt((k + 1) % n, p) : add(p, 2))); });
  const lines = [front, chains].map((layer, s) => layer.flatMap((c, k) => {
    let ids = seams[k];
    if (c.open) { ids = [cornerAt(k, c.line[0]), ...c.line.slice(1, -1).map((p) => add(p, s)), cornerAt((k + 1) % n, c.line[c.line.length - 1])]; edges.push({ name: c.name, line: ids }); }
    return ids.slice(0, -1);
  }));
  const h = step / scale;
  lines.forEach((ids, s) => {
    const poly = ids.map((i) => at[i]), local = ids.slice(), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), top = Math.min(...ys), left = Math.min(...xs), right = Math.max(...xs), low = Math.max(...ys);
    for (let r = 0, y = top + h * 0.5; y < low; r++, y += h * 0.866) for (let x = left + (r % 2 ? h * 0.5 : 0); x < right; x += h) if (inside(poly, x, y) && near(poly, x, y) > h * 0.6) local.push(add([x, y], s));
    const pts = local.map((i): P2 => [at[i][0], -at[i][1]]), t = triangulate(pts), flat = poly.map((p): P2 => [p[0], -p[1]]);
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
      if (!inside(flat, (pts[a][0] + pts[b][0] + pts[c][0]) / 3, (pts[a][1] + pts[b][1] + pts[c][1]) / 3)) continue;
      // Both layers show their right side outwards.
      if (s === 0) index.push(local[a], local[b], local[c]); else index.push(local[a], local[c], local[b]);
    }
  });
  const sewn = chains.filter((c) => !c.open), seam = at.map(([x, y], i) => {
    if (side[i] === 2) return 0;
    let d = Infinity;
    for (const c of sewn) for (let k = 1; k < c.line.length; k++) d = Math.min(d, toSegment(x, y, c.line[k - 1], c.line[k]));
    return d * scale;
  });
  return {
    at: Float32Array.from(at.flatMap(metre)), index: Uint32Array.from(index), side: Uint8Array.from(side), photo: Float32Array.from(at.flatMap(([x, y]) => [x / W, y / H])),
    seam: Float32Array.from(seam), edges, marks: Object.fromEntries(Object.entries(P).map(([k, p]) => [k, metre(p)])),
  };
}
function near(poly: readonly Point[], x: number, y: number): number {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, toSegment(x, y, poly[j], poly[i]));
  return d;
}
