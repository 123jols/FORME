import { Box3, type BufferAttribute, type BufferGeometry, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Joiner } from "./joinery";
import { FOLD, foldGeometry, heapGeometry, type FoldShape } from "./soft";

/** Signed volume: positive when every triangle faces outwards, and exact when there are no holes. */
function volume(g: BufferGeometry): number {
  const p = g.attributes.position as BufferAttribute, ix = g.index!, a = new Vector3(), b = new Vector3(), c = new Vector3();
  let v = 0;
  for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); v += a.dot(b.cross(c)) / 6; }
  return v;
}
describe("boards", () => {
  it("is a closed block with every face outwards", () => {
    for (const at of [[0, 0, 0], [-3, 1, -0.5]] as [number, number, number][]) {
      const g = new Joiner().board({ at, size: [0.8, 0.02, 0.5], round: 0.0015 }).build();
      expect(g.index!.count / 3).toBe(44);
      expect(volume(g)).toBeCloseTo(0.8 * 0.02 * 0.5, 4);
      expect(volume(g)).toBeLessThan(0.8 * 0.02 * 0.5);
    }
  });
});
describe("folded shapes", () => {
  it("keeps real size, faces outwards and stays light", () => {
    for (const shape of Object.keys(FOLD) as FoldShape[]) {
      const g = foldGeometry(shape), box = new Box3().setFromBufferAttribute(g.attributes.position as BufferAttribute), s = box.getSize(new Vector3()), f = FOLD[shape];
      expect(Math.abs(s.x - f.w), shape).toBeLessThan(0.012); expect(Math.abs(s.z - f.d), shape).toBeLessThan(0.02);
      expect(box.min.y, shape).toBeGreaterThan(-0.002); expect(s.y, shape).toBeLessThan(f.t + 0.014);
      expect(volume(g), shape).toBeGreaterThan(f.w * f.d * f.t * 0.5);
      expect(g.index!.count / 3, shape).toBeLessThan(4200);
      expect(Array.from(g.attributes.normal.array).every(Number.isFinite), shape).toBe(true);
    }
    expect(volume(heapGeometry())).toBeGreaterThan(0.001);
  });
});
