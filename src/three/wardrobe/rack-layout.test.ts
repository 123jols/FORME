import { describe, expect, it } from "vitest";
import { crossfade } from "./hung";
import { solid } from "./picture";
import { aside, centre, gather, halfSeen, inside, LARGE, largeScale, RACK, standIn, yawOf } from "./rack-layout";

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
  it("pushes hooks together at the end without passing the upright or each other", () => {
    const xs = Array.from({ length: 12 }, (_, i) => gather(i * RACK.spacing, 0.8, false).x);
    xs.forEach((x, i) => { expect(x).toBeLessThan(0.8); if (i) expect(x).toBeGreaterThan(xs[i - 1]); });
    expect(gather(-0.3, 0.8, false).x).toBe(-0.3);
    expect(gather(3, 0.8, true).x).toBe(3);
  });
  it("keeps a few pieces around the middle", () => {
    expect(centre(3, 1)).toBe(0); expect(centre(3, 0)).toBeLessThan(0); expect(Math.abs(centre(9, 0))).toBe(0);
  });
  it("turns the front piece to the camera", () => { expect(yawOf(2, 1, 0)).toBeCloseTo(0.12); expect(yawOf(2, 0, 0)).toBeGreaterThan(0.5); });
  it("shows the front piece larger than life and always inside the room", () => {
    const desk = { x: -1.5, y: 0.75, width: 2.08, height: 1.54 }, shirt = { x: 0.7, y: 0.72 };
    expect(largeScale(desk, shirt)).toBe(LARGE.size);
    for (const size of [shirt, { x: 0.5, y: 1.08 }, { x: 0.95, y: 0.6 }]) for (const free of [false, true]) for (const room of [desk, { x: 0, y: -0.9, width: 1.86, height: 1.1 }, { x: 0, y: -2, width: 4.1, height: 4.1 }]) {
      const k = largeScale(room, size, free);
      expect(k * size.y).toBeLessThanOrEqual(room.height * 0.9 + 1e-9); expect(k * size.x).toBeLessThanOrEqual(room.width * 0.56 + 1e-9);
    }
    // The opened rack of a phone: the mannequin is tiny there, the piece must not be.
    expect(largeScale({ x: 0, y: -2, width: 4.1, height: 4.1 }, shirt, true)).toBeGreaterThan(2.5);
  });
  it("never lets a piece reach through the upright", () => {
    const s = standIn({ x: -1.5, y: 0.75, width: 2.08, height: 1.54 }, false);
    for (const yaw of [0.1, 0.6, 1.1, 1.38]) for (const size of [{ x: 0.7, z: 0.2 }, { x: 0.9, z: 0.35 }]) { const seen = halfSeen(size, yaw), at = inside(s.half, seen, false); if (at > 0.1) expect(at + seen).toBeLessThan(s.length / 2); }
    expect(inside(1.2, 0.4, true)).toBe(1.2);
  });
  it("moves neighbours away from the large piece, to both sides alike, and not while it is on the rail", () => {
    expect(aside(0, 0.5, 1)).toBe(0); expect(aside(1, 0.5, 0)).toBe(0);
    expect(aside(1, 0.5, 1)).toBeGreaterThan(0); expect(aside(-1, 0.5, 1)).toBe(-aside(1, 0.5, 1));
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
