import { describe, expect, it } from "vitest";
import { difference, smoothness, stretch, verdict } from "./frames";

describe("device check", () => {
  it("counts what was seen", () => {
    const gaps = [...Array<number>(95).fill(16), ...Array<number>(4).fill(30), 80];
    expect(smoothness(gaps)).toEqual({ frames: 100, medianMs: 16, p95Ms: 30, worstMs: 80, over50: 1 });
    expect(smoothness([])).toEqual({ frames: 0, medianMs: 0, p95Ms: 0, worstMs: 0, over50: 0 });
  });
  it("compares the beginning with the end", () => {
    const gaps = [10, 10, 10, 40, 40];
    expect([stretch(gaps, 25, "start"), stretch(gaps, 85, "end")]).toEqual([[10, 10], [40, 40]]);
  });
  it("judges against what the screen can do", () => {
    const s = (p95Ms: number) => ({ frames: 9, medianMs: 1, p95Ms, worstMs: 1, over50: 0 });
    expect([verdict(s(17), 16.7), verdict(s(34), 16.7), verdict(s(34), 33.3), verdict(s(34), 8.3), verdict(s(90), 33.3)]).toEqual(["smooth", "usable", "smooth", "usable", "slow"]);
  });
  it("tells the same picture from an empty one", () => {
    const a = new Uint8ClampedArray([200, 10, 90, 255]);
    expect([difference(a, a), difference(a, new Uint8ClampedArray(4)), difference(a, new Uint8ClampedArray(8))]).toEqual([0, 138.75, 255]);
  });
});
