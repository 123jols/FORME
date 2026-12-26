import { describe, expect, it } from "vitest";
import { crossfade } from "./hung";
import { solid } from "./picture";
import { hangOut, RACK, sizeOn, standIn, windowAt, yawOf, type Wide } from "./rack-layout";

describe("the rack", () => {
  it("stands on the floor, life size, beside the mannequin", () => {
    const s = standIn({ x: -1.5, y: 0.9, width: 2, height: 2 }, false);
    expect(s).toMatchObject({ x: -1.5, y: RACK.height, scale: 1, free: false });
    expect(s.length).toBeLessThanOrEqual(2);
  });
  it("becomes a rail from edge to edge in a low room, with everything inside it", () => {
    for (const long of [false, true]) {
      const s = standIn({ x: 0, y: -0.9, width: 1.86, height: 1.2 }, long);
      expect(s.free).toBe(true); expect(s.length * s.scale).toBeGreaterThan(1.86);
      expect(s.y).toBeLessThan(-0.3); expect(s.y - (long ? 1.14 : 0.9) * s.scale).toBeGreaterThan(-1.5);
    }
  });
  const row = (n: number, front: number, near = 2): Wide[] => { const mid = windowAt(front, n, near); return Array.from({ length: n }, (_, i) => ({ rest: 0.24, edge: 0.11, front: 0.4, big: i === front ? 1 : 0, share: Math.abs(i - mid) <= near ? 1 : 0 })); };
  it("keeps every piece on the rail and none over another, with 1, 3 and 10", () => {
    for (const n of [1, 3, 10]) for (let f = 0; f < n; f++) {
      const w = row(n, f), { x, tight } = hangOut(w, 1.85), half = (p: Wide) => (p.big ? p.front : p.rest + (p.edge - p.rest) * tight);
      const on = w.map((p, i) => ({ l: x[i] - half(p), r: x[i] + half(p), share: p.share })).filter((p) => p.share);
      expect(on).toHaveLength(Math.min(n, 5));
      expect(on[0].l).toBeGreaterThan(-0.925); expect(on.at(-1)!.r).toBeLessThan(0.925);
      on.forEach((p, i) => { if (i) expect(p.l).toBeGreaterThan(on[i - 1].r); });
    }
    expect(hangOut(row(1, 0), 1.85).x).toEqual([0]);
  });
  it("lets the others overlap on a short rail, but keeps them inside", () => {
    const { x, tight } = hangOut(row(5, 2), 1.2);
    expect(tight).toBe(1); expect(x[2]).toBeCloseTo(0); expect(x[0]).toBeGreaterThan(-0.6);
    x.forEach((v, i) => { if (i) expect(v).toBeGreaterThan(x[i - 1]); });
  });
  it("moves without a jump while the choice goes along the rail", () => {
    const at = (f: number) => hangOut(Array.from({ length: 10 }, (_, i) => ({ rest: 0.24, edge: 0.13, front: 0.4, big: Math.max(0, 1 - Math.abs(i - f)), share: Math.max(0, Math.min(1, 2.9 - Math.abs(i - windowAt(f, 10, 2)))) })), 1.85).x;
    for (let f = 0; f < 9; f += 0.02) { const a = at(f), b = at(f + 0.02); a.forEach((v, i) => expect(Math.abs(b[i] - v)).toBeLessThan(0.03)); }
  });
  it("turns the front piece to the camera", () => { expect(yawOf(2, 1, 0)).toBeCloseTo(0.12); expect(yawOf(2, 0, 0)).toBeGreaterThan(0.5); });
  it("hangs clothes between the rail and the lower bar, the front one larger where there is room", () => {
    const desk = standIn({ x: -1.5, y: 0.75, width: 2.08, height: 1.54 }, false), phone = standIn({ x: 0, y: -0.9, width: 1.86, height: 1.1 }, true);
    for (const s of [desk, phone]) for (const drop of [0.6, 0.85, 1.2, 1.5]) for (const front of [true, false]) expect(s.y - drop * sizeOn(s, drop, 0.6, front) * s.scale).toBeGreaterThanOrEqual(s.floor - 1e-9);
    expect(desk.floor).toBeGreaterThan(RACK.bar * desk.scale);
    expect(sizeOn(desk, 0.85, 0.6, true)).toBeGreaterThan(sizeOn(desk, 0.85, 0.6, false));
  });
  it("changes from photo to shape without a gap: one of the two is always whole", () => {
    expect(crossfade(0)).toEqual({ body: 0, cover: 1 }); expect(crossfade(1)).toEqual({ body: 1, cover: 0 });
    for (let t = 0; t <= 1; t += 0.05) { const c = crossfade(t); expect(Math.max(c.body, c.cover)).toBe(1); }
  });
  it("measures a cut-out by what is not see-through", () => {
    const px = new Uint8Array(6 * 5 * 4);
    for (const [x, y] of [[2, 1], [4, 3]]) px[(y * 6 + x) * 4 + 3] = 255;
    px[3] = 100;
    expect(solid(px, 6, 5)).toEqual({ x: 2, y: 1, width: 3, height: 3 });
    expect(solid(new Uint8Array(16), 2, 2)).toBeNull();
  });
});
