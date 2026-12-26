import { BufferAttribute, BufferGeometry } from "three";
import { expect, it } from "vitest";
import { armBonesOf, keepSleeves, sleeveShare } from "./sleeves";

const arm = armBonesOf(["spine_03", "upperarm_l", "lowerarm_l"]);
function cloth(...weights: [number, number, number][]): BufferGeometry {
  return new BufferGeometry()
    .setAttribute("skinIndex", new BufferAttribute(Uint8Array.from(weights.flatMap(() => [0, 1, 2, 0])), 4))
    .setAttribute("skinWeight", new BufferAttribute(Float32Array.from(weights.flatMap((w) => [...w, 0])), 4));
}

it("gives a sleeve its place back and leaves the gathered body alone", () => {
  const share = sleeveShare(cloth([1, 0, 0], [0, 0.4, 0.6], [0.8, 0.2, 0]), arm);
  const pos = new Float32Array(9).fill(1);
  keepSleeves(pos, new Float32Array(9), share);
  expect([...pos]).toEqual([1, 1, 1, 0, 0, 0, 1, 1, 1]);
});
it("skips parts without a sleeve", () => {
  expect(sleeveShare(cloth([1, 0, 0]), arm)).toBeNull();
  const pos = new Float32Array(3).fill(1);
  keepSleeves(pos, new Float32Array(3), null);
  expect([...pos]).toEqual([1, 1, 1]);
});
