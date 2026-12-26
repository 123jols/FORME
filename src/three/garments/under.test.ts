import { expect, it } from "vitest";
import { fromEdge, sleeveCovers, wellInside, withoutMarked } from "./under";

/** A flat square of cloth, `n` steps of 1 cm along each side. */
function sheet(n: number) {
  const at: number[] = [], index: number[] = [], sets: Set<number>[] = [], id = (i: number, j: number) => i * (n + 1) + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { at.push(i / 100, j / 100, 0); sets.push(new Set()); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) index.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
  for (let t = 0; t < index.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) sets[index[t + a]].add(index[t + b]);
  const start = [0], ring: number[] = [];
  for (const s of sets) { ring.push(...s); start.push(ring.length); }
  const same = sets.map((_, i) => i);
  return { at: Float32Array.from(at), faces: [{ index, anchor: same, weld: same }], graph: { start, ring }, id };
}

it("measures cloth from its edge and knows what lies well inside", () => {
  const s = sheet(20), far = fromEdge(s.at, s.faces, s.graph);
  expect(far[s.id(0, 7)]).toBe(0);
  expect(far[s.id(3, 10)]).toBeCloseTo(0.03, 5);
  expect(wellInside(far, s.id(4, 10))).toBe(false);
  expect(wellInside(far, s.id(10, 10))).toBe(true);
});
it("leaves out only faces that are marked at every corner", () => {
  expect([...withoutMarked([0, 1, 2, 1, 2, 3], [0, 1, 2, 3], Uint8Array.from([1, 1, 1, 0]))]).toEqual([1, 2, 3]);
});
it("knows whether a cuff reaches past a watch", () => {
  const elbow = [0, 1, 0], wrist = [0, 0.75, 0], watch = Float32Array.from([0.03, 0.79, 0, -0.03, 0.77, 0]), sleeve = (y: number) => Float32Array.from([0.04, 0.95, 0, 0.04, y, 0, 0.5, 0, 0]);
  expect(sleeveCovers(watch, sleeve(0.75), [1, 1, 1], elbow, wrist)).toBe(true);
  expect(sleeveCovers(watch, sleeve(0.85), [1, 1, 1], elbow, wrist)).toBe(false);
  expect(sleeveCovers(watch, sleeve(0.75), [1, 0, 0], elbow, wrist)).toBe(false); // the hem of a body, not a sleeve
});
