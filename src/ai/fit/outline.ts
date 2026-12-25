/** Walks around shapes: the garment's outline in a photo, and parts of any closed line. Pure. */
import type { Point } from "./template";

/** Outline of a solid area, in pixels (Moore tracing). `start` is its leftmost pixel in its topmost row. */
export function trace(solid: (x: number, y: number) => boolean, w: number, h: number, start: Point): Point[] {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && solid(x, y), out: Point[] = [];
  // Clockwise as seen: right, down right, down, down left, left, up left, up, up right.
  const N: Point[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let [x, y] = start, back = 4;
  for (let step = 0; step < w * h * 2; step++) {
    out.push([x, y]);
    let moved = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8, nx = x + N[d][0], ny = y + N[d][1];
      // The next search starts from the empty neighbour just before the one found.
      if (on(nx, ny)) { x = nx; y = ny; back = (d + (d % 2 ? 5 : 6)) % 8; moved = true; break; }
    }
    if (!moved || (x === start[0] && y === start[1])) break;
  }
  return out;
}
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function nearest(line: Point[], p: Point): number { let best = 0; line.forEach((q, i) => { if (distance(q, p) < distance(line[best], p)) best = i; }); return best; }

/** n points at even steps along an open line, both ends included. */
export function spread(line: Point[], n: number): Point[] {
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + distance(line[i], line[i - 1]));
  const all = s[s.length - 1];
  if (!all) return Array.from({ length: n }, () => line[0]);
  let j = 0;
  return Array.from({ length: n }, (_, i) => {
    const t = (all * i) / (n - 1);
    while (j < s.length - 2 && s[j + 1] < t) j++;
    const f = Math.min(1, (t - s[j]) / (s[j + 1] - s[j] || 1));
    return [line[j][0] + (line[j + 1][0] - line[j][0]) * f, line[j][1] + (line[j + 1][1] - line[j][1]) * f];
  });
}
const length = (l: Point[]) => l.reduce((s, p, k) => (k ? s + distance(p, l[k - 1]) : 0), 0);
/** The shorter way along a closed line from a to b, with a and b themselves as its ends. */
export function between(loop: Point[], a: Point, b: Point): Point[] {
  const n = loop.length, i = nearest(loop, a), j = nearest(loop, b), walk = (from: number, to: number) => { const out: Point[] = []; for (let k = from; ; k = (k + 1) % n) { out.push(loop[k]); if (k === to) return out; } };
  const there = walk(i, j), back = walk(j, i).reverse(), way = length(there) <= length(back) ? there : back;
  return [a, ...way.slice(1, -1), b];
}
/** Signed area in the picture (y down): positive means clockwise as seen. */
export const area = (l: Point[]) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
