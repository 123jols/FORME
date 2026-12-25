import { BufferAttribute, BufferGeometry } from "three";
import { expect, it } from "vitest";
import { standPose, turnOf } from "./layout";
import { strike } from "./stance";

it("moves a vertex with its bones, by weight", () => {
  const g = new BufferGeometry(), up = (y: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, y, 0, 1];
  g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array([0, 1, 0, 0]), 4)); g.setAttribute("skinWeight", new BufferAttribute(new Float32Array([0.5, 0.5, 0, 0]), 4));
  const p = new Float32Array([1, 2, 3]);
  strike(p, g, new Float32Array([...up(0), ...up(1)]));
  expect([...p]).toEqual([1, 2.5, 3]);
});
it("stands the chosen pair in front and hides the third neighbour", () => {
  expect(standPose(0).z).toBeCloseTo(0); expect(standPose(1).z).toBeLessThan(-0.5); expect(standPose(-1).x).toBeCloseTo(-standPose(1).x); expect(standPose(2).fade).toBe(0);
});
it("turns every piece on the rail differently, within the resting turn", () => {
  const all = Array.from({ length: 12 }, (_, i) => turnOf(i));
  expect(new Set(all.map((x) => x.toFixed(3))).size).toBe(12); expect(Math.min(...all)).toBeGreaterThan(0.4); expect(Math.max(...all)).toBeLessThan(1.05);
});
