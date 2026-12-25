import { expect, it } from "vitest";
import { createFitCheck, fitCheckLength, fitCheckMs, fitCheckPose, turnShare } from "./fit-check";

const run = (step: (dt: number) => void, seconds: number, hz = 60) => { for (let i = 0; i < Math.round(seconds * hz); i++) step(1 / hz); };

it("makes one full turn in about six seconds, soft at both ends and even between", () => {
  expect(fitCheckPose(0).yaw).toBe(0); expect(fitCheckPose(fitCheckLength()).yaw).toBeCloseTo(2 * Math.PI, 9);
  const speed = (u: number) => (turnShare(u + 1e-4) - turnShare(u - 1e-4)) / 2e-4;
  expect(speed(0.001)).toBeLessThan(0.01); expect(speed(0.999)).toBeLessThan(0.01); expect(speed(0.3)).toBeCloseTo(speed(0.7), 6);
  for (let u = 0.01, was = speed(0.005); u < 1; u += 0.01) { const v = speed(u); expect(v).toBeGreaterThan(0); expect(Math.abs(v - was)).toBeLessThan(0.11); was = v; }
});
it("steps the interface back first and brings the summary as it settles", () => {
  for (let t = 0; t <= fitCheckLength(); t += 10) { const p = fitCheckPose(t); if (p.yaw > 0.05) expect(p.controls).toBe(0); if (p.summary > 0) expect(p.yaw).toBeGreaterThan(6); }
  expect(fitCheckPose(fitCheckLength()).summary).toBe(1);
});
it("gives the mannequin to the hand at once, with its speed", () => {
  const f = createFitCheck(); f.start(); run(f.step, 3); const { yaw } = f.pose, speed = f.velocity;
  expect(speed).toBeGreaterThan(1); expect(speed).toBeLessThan(1.6);
  f.takeOver(); run(f.step, 1); expect(f.pose.yaw).toBe(yaw); expect(f.state).toBe("taken"); expect(f.pose.summary).toBe(1); expect(f.pose.controls).toBe(0);
  f.close(); run(f.step, 1); expect(f.pose).toMatchObject({ controls: 1, summary: 0 });
});
it("ends at the same time and place at any frame rate", () => {
  for (const hz of [24, 60, 120]) { const f = createFitCheck(); f.start(); run(f.step, fitCheckLength() / 1000 + 0.1, hz); expect(f.state).toBe("done"); expect(f.pose.yaw).toBeCloseTo(2 * Math.PI, 9); }
});
it("shows front, side and back without turning under reduced motion", () => {
  const seen: string[] = [];
  for (let t = 0; t <= fitCheckLength(true); t += 20) { const p = fitCheckPose(t, true); expect(p.yaw).toBe(0); if (p.view && seen.at(-1) !== p.view) { expect(p.veil).toBeLessThan(0.2 + 1e-9 + (t === 0 ? 1 : 0)); seen.push(p.view); } }
  expect(seen).toEqual(["front", "side", "back", "front"]); expect(fitCheckPose(fitCheckMs.view / 2, true).veil).toBe(1);
});
