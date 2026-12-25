/** Stand-in for tee-heavyweight.photo.json with the numbers of the regular tee pattern in pipeline/src/garments_tops.py, for tests only. */
import type { Island, PhotoTemplate, Point } from "@/ai/fit/template";

const K = 1800, SIZE = 2048, bez = (a: Point, b: Point, c: Point, d: Point, n = 10): Point[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [0, 1].map((k) => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k]) as Point; });
const flip = (l: Point[]): Point[] => l.map(([x, y]): Point => [-x, y]).reverse();
function island(cx: number, top: number, line: Point[], marks: Record<string, Point>): Island {
  const to = ([x, y]: Point): Point => [(cx + x * K) / SIZE, (top + y * K) / SIZE], out = line.map(to), xs = out.map((p) => p[0]), ys = out.map((p) => p[1]);
  return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], outline: out, marks: Object.fromEntries(Object.entries(marks).map(([k, p]) => [k, to(p)])) };
}
/** Metres, y down from the shoulder top, x to the viewer's right. */
function body(drop: number, dip: number): [Point[], Record<string, Point>] {
  const hw = 0.268, hem = 0.655, tip: Point = [-0.243, 0.046], arm: Point = [-hw, 0.278], neck = bez([-0.09, 0], [-0.083, drop * 0.72], [-0.05, drop], [0, drop]);
  const hemline = Array.from({ length: 13 }, (_, i): Point => { const x = 0.252 - (0.504 * i) / 12; return [x, hem + dip * Math.cos((x / 0.252) * (Math.PI / 2)) ** 1.5]; }), armhole = bez(tip, [-0.231, 0.208], [-0.238, 0.266], arm);
  return [[...neck, ...flip(neck).slice(1), ...armhole.map(([x, y]): Point => [-x, y]), ...hemline, ...armhole.slice().reverse()],
    { neckL: [-0.09, 0], neckC: [0, drop], neckR: [0.09, 0], shoulderL: tip, shoulderR: [0.243, 0.046], armpitL: arm, armpitR: [hw, 0.278], hemL: [-0.252, hem], hemC: [0, hem + dip], hemR: [0.252, hem] }];
}
function sleeve(frontIsRight: boolean): [Point[], Record<string, Point>] {
  const hwid = 0.225, cap = 0.112, op = 0.1675, len = 0.24, L = bez([hwid, cap], [hwid * 0.62, cap - 0.004], [hwid * 0.42, 0], [0, 0]).reverse(), s = frontIsRight ? 1 : -1;
  return [[...L, [op, len], [-op, len], ...flip(L).slice(0, -1)], { crown: [0, 0], cuffTop: [0, len], armpitFront: [hwid * s, cap], armpitBack: [-hwid * s, cap], cuffFront: [op * s, len], cuffBack: [-op * s, len] }];
}
export const teeTemplate: PhotoTemplate = {
  size: SIZE, pxPerMetre: K,
  islands: { front: island(520, 24, ...body(0.088, 0.022)), back: island(1528, 24, ...body(0.02, 0.008)), sleeveL: island(520, 1330, ...sleeve(true)), sleeveR: island(1528, 1330, ...sleeve(false)) },
};
const f = teeTemplate.islands.front.box, b = teeTemplate.islands.back.box;
teeTemplate.panels = { front: f, back: b };
