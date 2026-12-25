import { expect, it } from "vitest";
import { drapeOverPocket, exposedByPocket, swellOverHand, type PocketArm } from "./drape";

const arm: PocketArm = { side: "r", wrist: [-0.24, 0.93, 0.13], elbow: [-0.42, 1.12, -0.05] };
/** A straight tube of cloth from 0.76 to 1.4 m. */
const tube = () => {
  const p: number[] = [];
  for (let y = 0.76; y < 1.4; y += 0.02) for (let i = 0; i < 48; i++) p.push(Math.cos((i / 48) * Math.PI * 2) * 0.28, y, Math.sin((i / 48) * Math.PI * 2) * 0.19);
  return new Float32Array(p);
};
it("lifts the hem above the wrist on that side only", () => {
  const p = tube(), was = tube();
  expect(drapeOverPocket([p], [arm], 1)).toBe(true);
  let hem = Infinity;
  for (let i = 0; i < p.length; i += 3) {
    if (was[i] > 0) expect(p[i + 1]).toBe(was[i + 1]);
    if (Math.hypot(p[i] - arm.wrist[0], p[i + 2] - arm.wrist[2]) < 0.035) hem = Math.min(hem, p[i + 1]);
  }
  expect(hem).toBeGreaterThan(arm.wrist[1] - 0.02);
});
it("moves neighbouring rows in order, so the cloth does not fold through itself", () => {
  const p = tube(); drapeOverPocket([p], [arm], 1);
  for (let i = 0; i + 48 * 3 < p.length; i += 3) expect(p[i + 48 * 3 + 1]).toBeGreaterThan(p[i + 1]);
});
it("leaves cropped pieces and arms that hang alone", () => {
  const p = tube().map((v, i) => (i % 3 === 1 ? v + 0.3 : v)), was = p.slice();
  expect(drapeOverPocket([p], [arm], 1)).toBe(false); expect(drapeOverPocket([p], [arm], 0)).toBe(false); expect(p).toEqual(was);
});
it("lays the trousers over the hand below the opening, and only there", () => {
  const p = tube(), was = tube(), hand = { leg: [-0.1, 0.92, 0] as [number, number, number], knuckle: [-0.21, 0.85, 0.15] as [number, number, number], tip: [-0.19, 0.78, 0.16] as [number, number, number] };
  expect(swellOverHand([p], [{ ...arm, hand }], 1)).toBe(true);
  let moved = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (was[i] > 0 || was[i + 1] > arm.wrist[1] + 0.02) expect([p[i], p[i + 2]]).toEqual([was[i], was[i + 2]]);
    moved = Math.max(moved, Math.hypot(p[i] - was[i], p[i + 2] - was[i + 2]));
  }
  expect(moved).toBeGreaterThan(0.005); expect(moved).toBeLessThan(0.09);
});
it("shows the trousers under the lifted hem", () => {
  const out = new Uint8Array(3);
  exposedByPocket(new Float32Array([-0.2, 0.85, 0.12, 0.2, 0.85, 0.12, -0.2, 1.2, 0.12]), [arm], out);
  expect([...out]).toEqual([1, 0, 0]);
});
