import { expect, it } from "vitest";
import { openingLength, openingPose } from "./opening";

it("shows ground, then light, then controls, and ends with everything in place", () => {
  expect(openingPose(0)).toEqual({ ground: 0, light: 0, camera: 0, controls: 0 });
  expect(openingPose(openingLength)).toEqual({ ground: 1, light: 1, camera: 1, controls: 1 });
  for (let t = 0; t < openingLength; t += 5) { const p = openingPose(t); if (p.light > 0.05) expect(p.ground).toBeGreaterThan(0.8); if (p.controls > 0) expect(p.light).toBe(1); }
  expect(openingLength).toBeLessThan(1800);
});
it("does not move under reduced motion", () => { for (let t = 0; t < 400; t += 10) expect(openingPose(t, true).camera).toBe(1); });
