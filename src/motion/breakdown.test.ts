import { expect, it } from "vitest";
import { breakdownLength, breakdownPose, piecePose, shaped } from "./breakdown";

it("starts on the mannequin and ends exactly on the layout, for 1 to 12 pieces", () => {
  for (const n of [1, 5, 12]) for (let i = 0; i < n; i++) {
    expect(piecePose(0, i, n)).toEqual({ travel: 0, opacity: 0, line: 0, label: 0, lift: 0, swing: 0 });
    expect(piecePose(breakdownLength(n), i, n)).toEqual({ travel: 1, opacity: 1, line: 1, label: 1, lift: 0, swing: 0 });
  }
  expect(breakdownPose(breakdownLength(1))).toEqual({ backdrop: 1, ground: 1, figure: 1 });
  expect(breakdownLength(6)).toBeLessThan(3000);
});
it("covers the live studio before the picture of it moves", () => {
  for (let t = 0; t < 3000; t += 5) { const p = breakdownPose(t); if (p.figure > 0) expect(p.backdrop).toBe(1); }
});
it("draws a line only once its piece has landed, then its label", () => {
  for (let t = 0; t < 3000; t += 5) for (let i = 0; i < 6; i++) {
    const p = piecePose(t, i, 6);
    if (p.line > 0) expect(p.travel).toBeGreaterThan(0.95);
    if (p.label > 0) expect(p.line).toBeGreaterThan(0.5);
  }
});
it("is off the surface and trailing only while it travels", () => {
  let swing = 0;
  for (let t = 0; t < 3000; t += 5) {
    const p = piecePose(t, 2, 6); swing = Math.max(swing, p.swing);
    if (p.travel === 0 || p.travel === 1) expect(p.swing).toBe(0);
    expect(p.lift).toBeGreaterThanOrEqual(0); expect(p.swing).toBeLessThanOrEqual(1);
  }
  expect(swing).toBeCloseTo(1, 1);
});
it("keeps a picture's proportions where it is worn", () => {
  const b = shaped({ x: 10, y: 20, width: 100, height: 50 }, 1);
  expect(b.width).toBeCloseTo(b.height); expect(b.x + b.width / 2).toBeCloseTo(60); expect(b.y + b.height / 2).toBeCloseTo(45);
});
