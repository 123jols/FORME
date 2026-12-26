/** Which spot of the photo belongs to which spot of the flat pattern. Pure. */
import { between, distance, nearest, spread } from "./outline";
import { spline } from "./spline";
import type { Island, Marks, PhotoTemplate, Point } from "./template";

export type Side = "front" | "back";
type Pair = { from: Point[]; to: Point[] };
export interface PanelMap { island: string; /** atlas to photo, both 0..1 */ map: (u: number, v: number) => Point; /** how much of this spot the photo really shows, 0..1 */ shows: (u: number, v: number) => number; /** the same spot on the other half of a sleeve */ across?: (u: number, v: number) => Point }

/** Points between two marks on the pattern's edge, matched by length with the same stretch of the photo's outline. */
function edge(island: Island, a: string, b: string, outline: Point[], pa: Point, pb: Point, n: number): Pair {
  const A = island.marks[a], B = island.marks[b];
  // A mark that was dragged away from the outline is meant to be inside the garment: then nothing between is assumed.
  const far = (p: Point) => distance(outline[nearest(outline, p)], p) > 0.035;
  if (far(pa) || far(pb)) return { from: [], to: [] };
  return { from: spread(between(island.outline, A, B), n + 2).slice(1, -1), to: spread(between(outline, pa, pb), n + 2).slice(1, -1).map((p) => tame(p, pa, pb)) };
}
/** A cutout can take a bit of the floor along. Real edges of a flat garment are nearly straight, so a point may leave the straight line only a little. */
function tame(p: Point, a: Point, b: Point): Point {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, off = ((p[0] - a[0]) * -dy + (p[1] - a[1]) * dx) / l, cut = off - Math.max(-0.03 * l, Math.min(0.03 * l, off));
  return [p[0] + (dy / l) * cut, p[1] - (dx / l) * cut];
}
/** Slightly inwards, away from the soft edge of the cutout. */
const inset = (p: Point, c: Point): Point => [c[0] + (p[0] - c[0]) * 0.988, c[1] + (p[1] - c[1]) * 0.988];
const BODY = ["neckL", "neckC", "neckR", "shoulderL", "shoulderR", "armpitL", "armpitR", "hemL", "hemC", "hemR"];

/** Splines are worked out in coordinates of about one, and scaled by the photo's shape, so that round things stay round. */
function plane(p: Pair, aspect: number): PanelMap["map"] {
  const f = spline(p.from, p.to.map(([x, y]) => [x * aspect, y] as Point));
  return (u, v) => { const [x, y] = f(u, v); return [x / aspect, y]; };
}
/** The 3D shirt has a collar of its own over the front, never cut exactly like the one in the photo. Cloth under the photo's collar is read from just below it instead, so no second collar is printed on the chest. It is deepest at its points and runs up to the shoulder from there. Little of it is read twice, or a print close to the collar would show up a second time. Lengths in widths of the neck. */
const LEAF = { deep: 0.58, in: 0.1, full: 0.2, out: 0.36, edge: 0.68, squeeze: 0.1 };
function underCollar(map: PanelMap["map"], m: Marks, aspect: number): PanelMap["map"] {
  const cx = (m.neckL[0] + m.neckR[0]) / 2, top = (m.neckL[1] + m.neckR[1]) / 2, wide = Math.hypot((m.neckR[0] - m.neckL[0]) * aspect, m.neckR[1] - m.neckL[1]);
  return (u, v) => {
    const [x, y] = map(u, v), d = (Math.abs(x - cx) * aspect) / wide, share = d < LEAF.full ? (d - LEAF.in) / (LEAF.full - LEAF.in) : (LEAF.edge - d) / (LEAF.edge - LEAF.out), low = top + LEAF.deep * wide * Math.min(1, Math.max(0, share));
    return [x, y < low ? low + (low - y) * LEAF.squeeze : y];
  };
}
/** The leaves of the collar beside the throat. Its island runs from the point on the left round the back to the one on the right, so only both ends are seen from the front. */
function collarMap(box: Island["box"], m: Marks, aspect: number): PanelMap {
  const [l, t, r, b] = box, cx = (m.neckL[0] + m.neckR[0]) / 2, top = (m.neckL[1] + m.neckR[1]) / 2, wide = Math.hypot((m.neckR[0] - m.neckL[0]) * aspect, m.neckR[1] - m.neckL[1]), SEEN = 0.27;
  // fold and edge of the leaf at its point, then at the side of the neck
  const at: [Point, Point, Point, Point] = [[-0.235, 0.33], [-0.43, 0.48], [-0.335, -0.13], [-0.47, 0.03]];
  const place = (u: number) => { const x = (u - l) / (r - l); return { left: x < 0.5, k: Math.min(x, 1 - x) / SEEN }; };
  return { island: "collar", shows: (u) => Math.min(1, Math.max(0, (1 - place(u).k) / 0.2)), map: (u, v) => { const { left, k } = place(u), q = Math.min(0.94, Math.max(0.06, (v - t) / (b - t))), mix = (i: 0 | 1) => { const a = at[0][i] + (at[1][i] - at[0][i]) * q, z = at[2][i] + (at[3][i] - at[2][i]) * q; return a + (z - a) * Math.min(1, k); }; return [cx + ((left ? 1 : -1) * mix(0) * wide) / aspect, top + mix(1) * wide]; } };
}
/** y of a line at x. The line runs from left to right. */
function yAt(line: Point[], x: number): number {
  if (x <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) if (x <= line[i][0]) { const [a, b] = [line[i - 1], line[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); }
  return line[line.length - 1][1];
}
/** Highest or lowest edge of a closed line in even steps from left to right. */
function rim(loop: Point[], x0: number, x1: number, top: boolean, n = 48): Point[] {
  return Array.from({ length: n + 1 }, (_, k): Point => {
    const x = x0 + ((x1 - x0) * k) / n, ys: number[] = [];
    loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]; if (a[0] > x !== b[0] > x) ys.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])); });
    return [x, ys.length ? (top ? Math.min(...ys) : Math.max(...ys)) : NaN];
  }).filter((p) => !Number.isNaN(p[1]));
}
/** The body of a top. Straight lines stay straight: across, the four corners of the trunk decide, and along it the shoulder line and the hem. So stripes keep their direction and letters their shape. */
function trunk(body: Island, m: Marks, outline: Point[], aspect: number): PanelMap["map"] {
  // In a frame turned with the garment, in heights of the picture.
  const tilt = Math.atan2(m.neckR[1] - m.neckL[1] + m.hemR[1] - m.hemL[1], (m.neckR[0] - m.neckL[0] + m.hemR[0] - m.hemL[0]) * aspect), c = Math.cos(tilt), s = Math.sin(tilt), turn = ([x, y]: Point): Point => [x * aspect * c + y * s, y * c - x * aspect * s], back = (x: number, y: number): Point => [(x * c - y * s) / aspect, x * s + y * c];
  const q = Object.fromEntries(Object.entries(m).map(([n, p]) => [n, turn(p)])), b = body.marks, loop = outline.map(turn), mid = (b.hemL[0] + b.hemR[0]) / 2, low = (b.hemL[1] + b.hemR[1]) / 2, pit = (b.armpitL[1] + b.armpitR[1]) / 2;
  const IN = 0.985, span = (y: "armpit" | "hem") => { const L = q[`${y}L`], R = q[`${y}R`], w = (b[`${y}R`][0] - b[`${y}L`][0]) / 2; return { at: (L[0] + R[0]) / 2, k: ((R[0] - L[0]) / 2 / w) * IN }; }, high = span("armpit"), down = span("hem");
  // Up from the armpit the trunk goes on as it was, but no wider than it is there.
  const place = (u: number, v: number) => { const f = Math.min(1.1, Math.max(-0.25, (v - pit) / (low - pit))); return high.at + (down.at - high.at) * f + (u - mid) * (high.k + (down.k - high.k) * f); };
  // A worn or filled garment shows less than its flat width, and a print would come out too wide. The middle keeps the photo's proportions as far as the plain cloth beside it can give way.
  const flat = (b.armpitR[0] - b.armpitL[0]) / 2, even = (q.hemC[1] - (q.neckL[1] + q.neckR[1]) / 2) / (low - (b.neckL[1] + b.neckR[1]) / 2) / ((high.k + down.k) / 2), r = Math.min(1.16, Math.max(0.88, even));
  const across = (u: number, v: number) => { const e = Math.min(1, Math.abs(u - mid) / flat); return place(mid + (u - mid) * (r + (1 - r) * e * e), v); };
  const topOf: Point[] = [b.shoulderL, b.neckL, b.neckR, b.shoulderR], photoTop: Point[] = [q.shoulderL, q.neckL, q.neckR, q.shoulderR], hem = rim(body.outline, b.hemL[0] + 1e-4, b.hemR[0] - 1e-4, false);
  // The hem as it is seen between its corners. Where the outline is torn or covered, the straight line through the three points holds.
  const x0 = q.hemL[0], x1 = q.hemR[0], line: Point[] = [q.hemL, q.hemC, q.hemR], seen = rim(loop, x0, x1, false).map(([x, y]): Point => { const e = (2 * (x - x0)) / (x1 - x0) - 1, y0 = q.hemC[1] + (e < 0 ? q.hemL[1] - q.hemC[1] : q.hemR[1] - q.hemC[1]) * e * e, room = (x1 - x0) * 0.07; return [x, Math.abs(y - y0) < room ? y : y0]; }), bottom = seen.length > 8 ? seen.map((p, i): Point => { const n = seen.slice(Math.max(0, i - 2), i + 3); return [p[0], n.reduce((a, z) => a + z[1], 0) / n.length]; }) : line;
  const size = Math.abs(q.hemC[1] - q.neckL[1]);
  // An armpit that can be seen comes to its place, by letting the cloth above it be a little longer or shorter than on the pattern. Only beside the seams: the chest keeps its lengths, or deep armholes would carry its print up to the shoulder.
  const seenPits = (["armpitL", "armpitR"] as const).filter((n) => distance(loop[nearest(loop, q[n])], q[n]) < 0.02), share = (y: number, a: number, z: number) => (y - a) / (z - a), wants = seenPits.map((n) => Math.log(Math.max(0.05, share(q[n][1], yAt(photoTop, q[n][0]), yAt(bottom, q[n][0])))) / Math.log(share(b[n][1], yAt(topOf, b[n][0]), yAt(hem, b[n][0])))), bend = wants.length ? Math.min(1.7, Math.max(0.6, wants.reduce((x, y) => x + y, 0) / wants.length)) : 1;
  const half = (b.armpitR[0] - b.armpitL[0]) / 2, beside = (u: number) => { const w = Math.min(1, Math.max(0, (Math.abs(u - mid) / half - 0.72) / 0.26)); return 1 + (bend - 1) * w * w * (3 - 2 * w); };
  return (u, v) => {
    const t0 = yAt(topOf, u), t1 = yAt(hem, u), yTop = yAt(photoTop, across(u, t0)), yLow = yAt(bottom, across(u, t1)) - size * 0.004, f = (v - t0) / (t1 - t0), y = yTop + size * 0.006 + (f > 0 && f < 1 ? f ** beside(u) : f) * (yLow - yTop - size * 0.006);
    return back(across(u, v), y);
  };
}
/** The half of a sleeve that the photo shows, unrolled from its outer edge: every place keeps its distance from that edge, so stripes run along the arm also where it bends. What the body covers is mirrored cloth of the sleeve. */
function arm(sleeve: Island, half: "Front" | "Back", s: "L" | "R", m: Marks, outline: Point[], aspect: number): PanelMap["map"] {
  const P = (p: Point): Point => [p[0] * aspect, p[1]], i = sleeve.marks, loop = outline.map(P), a = P(m[`shoulder${s}`]), e = m[`elbowOut${s}`] && P(m[`elbowOut${s}`]), z = P(m[`cuffTop${s}`]), under = P(m[`cuffUnder${s}`]), near = (p: Point) => distance(loop[nearest(loop, p)], p) < 0.03, sum = (l: Point[]) => l.reduce((d, p, k) => (k ? d + distance(p, l[k - 1]) : 0), 0);
  // The outer edge as seen, unless it runs a strange way.
  const plain = e ? [a, e, z] : [a, z], seen = near(a) && near(z) ? between(loop, a, z) : plain;
  let edge = spread(sum(seen) < sum(plain) * 1.12 ? seen : plain, 33);
  for (let k = 0; k < 6; k++) edge = edge.map((p, n) => (n && n < 32 ? [(edge[n - 1][0] + 2 * p[0] + edge[n + 1][0]) / 4, (edge[n - 1][1] + 2 * p[1] + edge[n + 1][1]) / 4] : p));
  const side = s === "L" ? -1 : 1, tangent = (n: number): Point => { const q = edge[Math.max(0, n - 3)], w = edge[Math.min(32, n + 3)], d = distance(q, w) || 1; return [(w[0] - q[0]) / d, (w[1] - q[1]) / d]; }, normals = edge.map((_, n): Point => { const [x, y] = tangent(n); return [-side * y, side * x]; });
  const crown = i.crown, end = i.cuffTop, cuff = Math.abs(i[`cuff${half}`][0] - end[0]), pit = i[`armpit${half}`], last = normals[32], along = tangent(32), wide = Math.max(0.02, (under[0] - z[0]) * last[0] + (under[1] - z[1]) * last[1]), slant = (under[0] - z[0]) * along[0] + (under[1] - z[1]) * along[1], long = sum(edge);
  const A = P(m[`armpit${s}`]), H = P(m[`hem${s}`]), line = (a: Point, b: Point, y: number) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1), begin = Math.min(28, Math.max(2, Math.round((32 * (pit[1] - crown[1])) / (end[1] - crown[1])))), k = wide / cuff, LOW = 0.84;
  // The curve of the shoulder is no turn of the arm.
  const normal = (n: number) => normals[Math.max(n, begin)];
  /** How far in from its edge the sleeve can be seen, until the trunk begins. */
  const room = edge.map((p, n) => { const [nx, ny] = normal(n); let d = 0; for (; d < wide * 2.2; d += wide / 24) { const x = p[0] + nx * d, y = p[1] + ny * d, x0 = y > A[1] ? line(A, H, y) : line(a, A, y) - side * 0.12 * Math.abs(A[1] - a[1]) * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - a[1]) / (A[1] - a[1] || 1)))); if (y < H[1] && (x - x0) * side < 0) break; } return d * 0.97; });
  const broad = Math.max(...room.slice(0, Math.round(32 * LOW)));
  /** The highest place on the arm where the sleeve is seen that far in. */
  const from = (d: number) => { for (let n = 0; n <= 32; n++) if (room[n] >= d) return n ? (n - 1 + (d - room[n - 1]) / (room[n] - room[n - 1])) / 32 : 0; return LOW; };
  const steps = Array.from({ length: 65 }, (_, n) => from((n / 64) * broad));
  for (let n = 1; n < 65; n++) steps[n] = Math.max(steps[n], steps[n - 1]);
  return (u, v) => {
    let inX = Math.abs(u - crown[0]) * k + wide * 0.02;
    if (inX > broad * 0.98) inX = Math.max(0, 2 * broad * 0.98 - inX);
    let t = Math.min(1.03, Math.max(-0.03, (v - crown[1]) / (end[1] - crown[1])));
    // Where the trunk lies over it, the cloth is taken from further down the arm, mirrored: lines along the arm go on.
    const h = (inX / broad) * 64, h0 = Math.min(63, Math.floor(h)), T = Math.min(LOW, steps[h0] + (steps[h0 + 1] - steps[h0]) * Math.min(1, h - h0));
    if (t < T) t = T + (T - t) * Math.min(1, (LOW - T) / T);
    const f = Math.min(31.999, Math.max(0, t * 32)), n = Math.floor(f), g = f - n, mix = (l: Point[], c: 0 | 1) => l[n][c] + (l[n + 1][c] - l[n][c]) * g, off = t * 32 - f, [tx, ty] = tangent(n), N0 = normal(n), N1 = normal(n + 1), low = (Math.min(1, inX / wide) * slant - long * 0.006) * Math.max(0, t) ** 4 + (off * long) / 32;
    return [(mix(edge, 0) + (N0[0] + (N1[0] - N0[0]) * g) * inX + tx * low) / aspect, mix(edge, 1) + (N0[1] + (N1[1] - N0[1]) * g) * inX + ty * low];
  };
}
/** Maps for the body panel and the half of each sleeve that this photo shows. null when a mark is missing. */
export function mapTop(t: PhotoTemplate, side: Side, marks: Marks, outline: Point[], aspect: number): PanelMap[] | null {
  const body = t.islands[side];
  if (!body || BODY.some((m) => !marks[m] || !body.marks[m])) return null;
  const map = trunk(body, marks, outline, aspect), collar = side === "front" && t.islands.collar, out: PanelMap[] = [{ island: side, map: collar ? underCollar(map, marks, aspect) : map, shows: () => 1 }];
  if (collar) out.push(collarMap(collar.box, marks, aspect));
  for (const s of ["L", "R"] as const) {
    // Seen from behind, the sleeve on the left is the one on the right in front.
    const name = `sleeve${side === "front" ? s : s === "L" ? "R" : "L"}`, sleeve = t.islands[name], half = side === "front" ? "Front" : "Back";
    if (!sleeve || ["crown", "cuffTop", `armpit${half}`, `cuff${half}`].some((n) => !sleeve.marks[n]) || !marks[`cuffTop${s}`] || !marks[`cuffUnder${s}`]) continue;
    const { crown, cuffTop } = sleeve.marks, armpit = sleeve.marks[`armpit${half}`], l = distance(crown, cuffTop), beside = (u: number, v: number) => ((cuffTop[0] - crown[0]) * (v - crown[1]) - (cuffTop[1] - crown[1]) * (u - crown[0])) / l, sign = Math.sign(beside(...armpit)), nx = -(cuffTop[1] - crown[1]) / l, ny = (cuffTop[0] - crown[0]) / l;
    out.push({ island: name, map: arm(sleeve, half, s, marks, outline, aspect), shows: (u, v) => Math.min(1, Math.max(0, 0.5 + (beside(u, v) * sign) / 0.02)), across: (u, v) => { const d = 2 * beside(u, v); return [u - nx * d, v - ny * d]; } });
  }
  return out;
}
/** The way back, from the photo to the pattern, by turning round what the map does at points spread over the panel. */
export function inverse(map: PanelMap["map"], [l, t, r, b]: Island["box"], n = 7): PanelMap["map"] {
  const from: Point[] = [], to: Point[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p: Point = [l + ((r - l) * i) / (n - 1), t + ((b - t) * j) / (n - 1)]; to.push(p); from.push(map(...p)); }
  return spline(from, to, 1e-7);
}
