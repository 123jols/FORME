import { describe, expect, it } from "vitest";
import { teeTemplate } from "../../../tests/fixtures/tee-template";
import { frameOf, liftArtwork, tiltOf } from "./artwork";
import { paintAtlas, raster } from "./atlas";
import { fill } from "./fill";
import { findTopMarks } from "./marks";
import { clothOnly } from "./source";
import { spline } from "./spline";
import type { Marks, Point } from "./template";
import { inverse, mapTop } from "./warp";

/** A flat tee drawn as a polygon, 300 by 300. Known corners, so the answers can be checked. */
const S = 300, truth: Marks = { neckL: [120, 30], neckR: [180, 30], cuffTopL: [30, 70], cuffUnderL: [50, 125], armpitL: [90, 105], hemL: [92, 270], hemR: [208, 270], armpitR: [210, 105], cuffUnderR: [250, 125], cuffTopR: [270, 70] };
const shape: Point[] = [truth.neckL, [135, 38], [150, 41], [165, 38], truth.neckR, truth.cuffTopR, truth.cuffUnderR, truth.armpitR, truth.hemR, truth.hemL, truth.armpitL, truth.cuffUnderL, truth.cuffTopL];
const paint = (line: Point[], color: (x: number, y: number) => number[]) => {
  const r = raster(line.map(([x, y]): Point => [x / S, y / S]), S, 0), px = { data: new Uint8ClampedArray(S * S * 4).fill(255), width: S, height: S }, alpha = new Uint8ClampedArray(S * S);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.on[y * r.w + x]) { const X = x + r.x0, Y = y + r.y0; alpha[Y * S + X] = 255; px.data.set([...color(X, Y), 255], (Y * S + X) * 4); }
  return { px, alpha };
};
const T = teeTemplate, front = T.islands.front, black = () => [0, 0, 0];

describe("landmarks", () => {
  it("finds every corner of a flat tee", () => {
    const found = findTopMarks(paint(shape, black).alpha, S, S, front);
    if (!found) throw new Error("nothing found");
    for (const [name, [x, y]] of Object.entries(truth)) { const [u, v] = found.marks[name]; expect(Math.hypot(u * S - x, v * S - y), name).toBeLessThan(7); }
    expect(found.doubt).toEqual([]);
  });
  it("mirrors the clear side when the other is hidden, and says so", () => {
    const hidden = shape.map((p): Point => (p === truth.armpitR ? [210, 175] : p === truth.cuffUnderR ? [290, 190] : p)), found = findTopMarks(paint(hidden, black).alpha, S, S, front);
    expect(found?.doubt).toEqual(["hiddenR"]); expect(Math.abs((found?.marks.armpitR[1] ?? 0) * S - 105)).toBeLessThan(9);
  });
  it("gives up on an empty picture", () => { expect(findTopMarks(new Uint8ClampedArray(S * S), S, S, front)).toBeNull(); });
});

describe("warp", () => {
  it("passes through every point", () => { const a: Point[] = [[0, 0], [1, 0], [0, 1], [1, 1], [0.4, 0.6]], b: Point[] = [[0, 0], [2, 0.1], [0, 1], [2, 1], [1, 0.5]], f = spline(a, b, 0); a.forEach((p, i) => { const q = f(...p); expect(q[0]).toBeCloseTo(b[i][0], 6); expect(q[1]).toBeCloseTo(b[i][1], 6); }); });
  it("puts each mark of the pattern on its place in the photo, and back", () => {
    const { alpha } = paint(shape, black), found = findTopMarks(alpha, S, S, front), maps = found && mapTop(T, "front", found.marks, found.outline, 1);
    if (!found || !maps) throw new Error("no map");
    for (const m of ["armpitL", "hemR", "shoulderL"]) { const [u, v] = maps[0].map(...front.marks[m]); expect(Math.hypot(u - found.marks[m][0], v - found.marks[m][1]), m).toBeLessThan(0.02); }
    const middle: Point = [(front.box[0] + front.box[2]) / 2, (front.box[1] + front.box[3]) / 2], [u, v] = inverse(maps[0].map, front.box)(...maps[0].map(...middle));
    expect(u).toBeCloseTo(middle[0], 2); expect(v).toBeCloseTo(middle[1], 2);
  });
  it("turns the sleeves round when the photo shows the back", () => { const f = findTopMarks(paint(shape, black).alpha, S, S, front); expect(f && mapTop(T, "back", f.marks, f.outline, 1)?.map((p) => p.island)).toEqual(["back", "sleeveR", "sleeveL"]); });
});

describe("the flat texture", () => {
  const print = (x: number, y: number) => x > 125 && x < 175 && y > 110 && y < 150, { px, alpha } = paint(shape, (x, y) => (print(x, y) ? [20, 30, 160] : [200, 60, 50])), size = 256;
  const ink = Float32Array.from({ length: S * S }, (_, i) => (print(i % S, Math.floor(i / S)) ? 80 : 0)), inked = { box: [0.3, 0.3, 0.4, 0.3] as [number, number, number, number], ink, width: S, height: S };
  it("holds the cloth's colour on every side, without background and without the print", () => {
    const found = findTopMarks(alpha, S, S, front), panels = found && mapTop(T, "front", found.marks, found.outline, 1);
    if (!panels) throw new Error("no map");
    const a = paintAtlas(T, { front: { ...clothOnly(px, alpha, inked), panels } }, size, "plain");
    let worst = 0;
    for (const { outline } of Object.values(T.islands)) { const r = raster(outline, size, 0); r.on.forEach((on, i) => { if (on === 2) { const o = ((Math.floor(i / r.w) + r.y0) * size + (i % r.w) + r.x0) * 4; worst = Math.max(worst, Math.abs(a.data[o] - 200), Math.abs(a.data[o + 1] - 60), Math.abs(a.data[o + 2] - 50)); } }); }
    expect(worst).toBeLessThan(14); expect(a.seen).toEqual({ front: true, back: false, sleeves: true });
  });
  it("lifts the print with its true proportions", () => {
    const f = frameOf([115 / S, 100 / S, 70 / S, 60 / S], 0, S, S), art = liftArtwork(f, S, S, 140, px, [0, 0, 1, 1], clothOnly(px, alpha, inked).px);
    let l = 140, r = 0, t = 140, b = 0;
    for (let i = 0; i < art.width * art.height; i++) if (art.data[i * 4 + 3] > 200) { const x = i % 140, y = Math.floor(i / 140); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    expect((r - l) / (b - t)).toBeCloseTo(49 / 39, 1); expect([...art.data.slice((60 * 140 + 70) * 4, (60 * 140 + 70) * 4 + 4)]).toEqual([20, 30, 160, 255]);
  });
  it("reads how the garment lies turned", () => { expect(tiltOf({ neckL: [0.5, 0.1], neckR: [0.7, 0.1], hemL: [0.3, 0.9], hemR: [0.5, 0.9] }, 100, 100)).toBeCloseTo(14, 0); });
  it("fills holes from around them", () => { const p = { data: new Uint8ClampedArray(16 * 16 * 4).fill(90), width: 16, height: 16 }, w = new Uint8Array(256).fill(255); for (let y = 5; y < 10; y++) for (let x = 5; x < 10; x++) { w[y * 16 + x] = 0; p.data.fill(255, (y * 16 + x) * 4, (y * 16 + x) * 4 + 3); } fill(p, w); expect(Math.abs(p.data[(7 * 16 + 7) * 4] - 90)).toBeLessThan(2); });
});
