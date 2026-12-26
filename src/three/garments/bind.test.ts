import { describe, expect, it } from "vitest";
import { buildCloth, clearOfBody, evenly, clothDisplacement, coveredAbove, deform, joinNormals, push, seamsOf, unpackBits, visibleIndex, weldedNormals, type GarmentShape } from "./bind";

/** Two triangles forming a unit square, split into six vertices along the diagonal. */
const square = (): GarmentShape => ({
  base: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]),
  morphs: { fit_extra: new Float32Array(18).fill(0.5) },
  bindIdx: [0, 1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0],
  bindWt: [0.5, 0.5, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  weld: [0, 1, 2, 0, 2, 3], anchor: [0, 1, 2, 0, 2, 3], index: [0, 1, 2, 3, 4, 5],
});

/** Displacement of the four cloth vertices when they lie on (or hang `gap` in front of) the skin. */
function displaced(delta: Float32Array, gap = 0): Float32Array {
  const s = square(), rest = new Float32Array([0, 0, gap, 1, 0, gap, 1, 1, gap, 0, 1, gap]);
  s.bindIdx = [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0]; s.bindWt = s.bindWt.length ? Array.from({ length: 24 }, (_, i) => (i % 4 ? 0 : 1)) : [];
  const cloth = buildCloth([{ shape: s }], rest), out = new Float32Array(12);
  clothDisplacement(cloth, delta, out, new Float32Array(12));
  return out;
}
describe("clothDisplacement", () => {
  const delta = new Float32Array(12);
  delta[0] = 2;
  it("copies the skin where the cloth touches it", () => expect([...displaced(delta)]).toEqual([...delta]));
  it("evens out where the cloth hangs free", () => {
    const d = displaced(delta, 0.1);
    expect(d[0]).toBeLessThan(1.5);
    expect(d[3]).toBeGreaterThan(0.1);
  });
  it("moves loose cloth fully when the whole body moves", () => {
    for (const x of displaced(new Float32Array(12).fill(0.3), 0.1)) expect(x).toBeCloseTo(0.3);
  });
});
describe("deform", () => {
  it("adds the displacement of the anchor to every vertex split from it", () => {
    const s = square(), out = new Float32Array(18), d = new Float32Array(12);
    d[0] = 3;
    deform(s, {}, d, out);
    expect([out[0], out[9], out[3]]).toEqual([3, 3, 1]);
  });
  it("adds morphs by weight and never changes the base", () => {
    const s = square(), out = new Float32Array(18), before = s.base.slice();
    deform(s, { fit_extra: 0.5, unknown: 1 }, new Float32Array(12), out);
    expect(out[3]).toBeCloseTo(1.25);
    expect(s.base).toEqual(before);
  });
});

it("gives split vertices the same normal", () => {
  const s = square(), out = new Float32Array(18);
  s.base[17] = 1; // fold the second triangle
  weldedNormals(s.base, s.index, s.weld, new Float32Array(18), out);
  expect([...out.slice(0, 3)]).toEqual([...out.slice(9, 12)]);
  expect(Math.hypot(out[0], out[1], out[2])).toBeCloseTo(1);
});

describe("occlusion", () => {
  it("reads the bitset low bit first", () => {
    expect([...unpackBits(new Uint8Array([0b101, 0b1]), 9)]).toEqual([1, 0, 1, 0, 0, 0, 0, 0, 1]);
  });
  it("uses only garments above the asking layer", () => {
    const covers = [{ layer: 2, hides: new Uint8Array([1, 1, 0]) }, { layer: 5, hides: new Uint8Array([0, 1, 1]) }, { layer: 9, hides: null }];
    expect([...coveredAbove(covers, -1, 3)]).toEqual([1, 1, 1]);
    expect([...coveredAbove(covers, 2, 3)]).toEqual([0, 1, 1]);
    expect([...coveredAbove(covers, 5, 3)]).toEqual([0, 0, 0]);
  });
  it("drops a face only when all of its body vertices are covered", () => {
    const s = square();
    expect([...visibleIndex(s, new Uint8Array([1, 1, 1, 0]))]).toEqual([3, 4, 5]);
    expect(visibleIndex(s, new Uint8Array([1, 1, 0, 0])).length).toBe(6);
    expect(visibleIndex(s, new Uint8Array(4).fill(1)).length).toBe(0);
  });
});

it("keeps hard goods out of the smoothing", () => {
  expect(buildCloth([{ shape: square() }], new Float32Array(12).fill(1), true).free.length).toBe(0);
});

it("does not tear a seam between two materials open when the cloth is pushed outwards", () => {
  // two squares at a right angle that share the edge of cloth vertices 1 and 2
  const flat = { base: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), weld: [0, 1, 2, 3], anchor: [0, 1, 2, 3], index: [0, 1, 2, 0, 2, 3] };
  const wall = { base: new Float32Array([1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, 0]), weld: [1, 4, 5, 2], anchor: [1, 4, 5, 2], index: [0, 1, 2, 0, 2, 3] };
  const both = [flat, wall], sums = both.map(() => new Float32Array(18)), normals = both.map(() => new Float32Array(12)), seams = seamsOf(both);
  expect([...seams.id].sort()).toEqual([1, 2]);
  both.forEach((s, i) => weldedNormals(s.base, s.index, s.weld, sums[i], normals[i]));
  joinNormals(seams, sums, normals);
  both.forEach((s, i) => push(s.base, normals[i], 0.1));
  expect([...flat.base.slice(3, 9)]).toEqual([...wall.base.slice(0, 3), ...wall.base.slice(9, 12)]);
  expect(flat.base[0]).toBe(0); // away from the seam nothing changes
  expect(flat.base[2]).toBeCloseTo(0.1);
});

describe("clearOfBody", () => {
  /** A square of cloth hanging 2 cm in front of a skin whose first corner has grown by `grow`. */
  const worn = (grow: number) => {
    const s = square(), base = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), was = base.map((x, i) => (i % 3 === 2 ? 0.02 : x));
    s.base = s.base.map((x, i) => (i % 3 === 2 ? 0.02 : x)); s.bindIdx = [0, 1, 2, 0, 2, 3].flatMap((i) => [i, 0, 0, 0]); s.bindWt = Array.from({ length: 24 }, (_, i) => (i % 4 ? 0 : 1));
    const delta = new Float32Array(12); delta[2] = grow;
    const rest = base.map((x, i) => x + delta[i]), normals = base.map((_, i) => (i % 3 === 2 ? 1 : 0)), at = was.slice(), moved = new Float32Array(12);
    return { hit: clearOfBody(buildCloth([{ shape: s }], base), was, at, moved, { rest, delta, normals }), at, moved };
  };
  it("lifts cloth that the skin has grown through, and its neighbours with it", () => {
    const { hit, at, moved } = worn(0.05);
    expect(hit).toBe(true);
    expect(at[2]).toBeCloseTo(0.054, 5);
    expect(moved[5]).toBeGreaterThan(0);
    expect(at[2]).toBeCloseTo(0.02 + moved[2], 5);
  });
  it("leaves cloth alone that still hangs clear", () => {
    const { hit, moved } = worn(0.01);
    expect(hit).toBe(false);
    expect([...moved].every((x) => x === 0)).toBe(true);
  });
});

describe("evenly", () => {
  const n = 60, places = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? (i / 3) * 0.004 : 0));
  it("takes out dents of single vertices and keeps a movement they share", () => {
    const moved = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 0.02 + (i % 2 ? 0.006 : -0.006) : 0));
    evenly(places, moved);
    for (let v = 0; v < n; v++) expect(Math.abs(moved[v * 3 + 1] - 0.02)).toBeLessThan(0.001);
  });
  it("lets the two ends of a long thing move differently", () => {
    const moved = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? places[i - 2] * 0.1 : 0));
    evenly(places, moved);
    expect(moved[(n - 1) * 3 + 2] - moved[2]).toBeGreaterThan(0.018);
  });
  it("leaves cloth that is not there alone", () => {
    const away = new Float32Array(6).fill(9), moved = new Float32Array(6).fill(1);
    evenly(away, moved);
    expect([...moved]).toEqual([1, 1, 1, 1, 1, 1]);
  });
});
