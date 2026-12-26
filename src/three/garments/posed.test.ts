import { Matrix4 } from "three";
import { expect, it } from "vitest";
import type { Cloth } from "./bind";
import { clearOfPose, poseSkin } from "./posed";

/** Three skin points in the plane z = 0 on bone 1, and cloth 1 cm in front of them on bone 0. */
const rest = new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0]), normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), tri = [0, 1, 2];
const all = (b: number) => ({ index: Array.from({ length: 12 }, (_, i) => (i % 4 ? 0 : b)), weight: Array.from({ length: 12 }, (_, i) => (i % 4 ? 0 : 1)) });
const cloth: Cloth = { bindIdx: Uint16Array.from([0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0]), bindWt: Float32Array.from(all(0).weight), loose: new Float32Array(3).fill(1), start: Uint32Array.from([0, 2, 4, 6]), ring: Uint32Array.from([1, 2, 0, 2, 0, 1]), free: Uint32Array.from([0, 1, 2]) };
const places = rest.map((x, i) => (i % 3 === 2 ? 0.01 : x));
const bones = (skin: Matrix4, over = new Matrix4()) => [...over.elements, ...skin.elements];
const run = (b: number[], hidden = [0, 0, 0]) => clearOfPose(cloth, places, all(0), b, { rest, normals, hidden: Uint8Array.from(hidden) }, poseSkin(rest, tri, all(1), b));

it("moves cloth out of skin that the pose brings through it", () => {
  const out = run(bones(new Matrix4().makeTranslation(0, 0, 0.015)))!;
  for (const v of [0, 1, 2]) expect(places[v * 3 + 2] + out[v * 3 + 2]).toBeCloseTo(0.019, 4);
});
it("gives the way in rest space when the bones turn", () => {
  const turn = new Matrix4().makeRotationY(Math.PI / 2), b = bones(turn.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.015)), turn), out = run(b)!;
  expect(out[2]).toBeGreaterThan(0.007); expect(Math.abs(out[0])).toBeLessThan(1e-6);
});
it("leaves cloth alone that is clear, or whose skin is not drawn", () => {
  expect(run(bones(new Matrix4()))).toBeNull();
  expect(run(bones(new Matrix4().makeTranslation(0, 0, 0.015)), [1, 1, 1])).toBeNull();
});
