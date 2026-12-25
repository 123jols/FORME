import { describe, expect, it } from "vitest";
import { settle } from "./settle";

/** A flat sheet of cloth at height z, 9 mm grid, facing +z. */
function sheet(z: number, half = 10) {
  const p: number[] = [];
  for (let x = -half; x <= half; x++) for (let y = -half; y <= half; y++) p.push(x * 0.009, y * 0.009, z);
  return Float32Array.from(p);
}
const up = (p: Float32Array) => p.map((_, i) => (i % 3 === 2 ? 1 : 0));

describe("settle", () => {
  it("brings cloth that pokes through back under the outer layer", () => {
    const inner = Float32Array.from([0.002, 0, 0.018, 0, 0.004, 0.001]), outer = sheet(0);
    expect(settle(inner, outer, up(outer), new Float32Array(6))).toBe(true);
    expect(inner[2]).toBeLessThan(0); expect(inner[5]).toBeLessThan(0);
    expect(inner[0]).toBeCloseTo(0.002, 5);
  });
  it("leaves cloth that is already inside alone", () => {
    const inner = Float32Array.from([0, 0, -0.01]), outer = sheet(0);
    expect(settle(inner, outer, up(outer), new Float32Array(3))).toBe(false);
    expect(inner[2]).toBeCloseTo(-0.01, 6);
  });
  it("lets the correction run out over the cloth around it", () => {
    const outer = sheet(0, 4), inner = Float32Array.from([0, 0, 0.01, 0.06, 0, 0.01, 0.09, 0, 0.01]); // only the first lies under the outer sheet
    settle(inner, outer, up(outer), new Float32Array(9), { start: [0, 1, 3, 4], ring: [1, 0, 2, 1] });
    expect(inner[2]).toBeLessThan(-0.002);
    expect(inner[5]).toBeLessThan(0.009); expect(inner[5]).toBeGreaterThan(inner[2]);
    expect(inner[8]).toBeGreaterThan(inner[5]);
  });
  it("lets the inner layer show beyond the edge of the outer one", () => {
    const outer = sheet(0), inner = Float32Array.from([0.11, 0, 0.005]);
    settle(inner, outer, up(outer), new Float32Array(3));
    expect(inner[2]).toBeCloseTo(0.005, 6);
  });
});
