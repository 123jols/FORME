import { describe, expect, it } from "vitest";
import { revealLength, revealPiece, revealPose } from "./fit-reveal";
import { walk, walkPose } from "./walk";
import { createLookLine, lookPose } from "./wardrobe";

describe("walk", () => {
  const steps = Array.from({ length: 400 }, (_, i) => (i / 400) * walk.cycleSeconds * 2);
  it("keeps the ball of a planted foot still on the ground", () => {
    for (const side of ["left", "right"] as const) for (let i = 1; i < steps.length; i++) {
      const a = walkPose(steps[i - 1]), b = walkPose(steps[i]);
      if (!a[side].planted || !b[side].planted || b[side].z > a[side].z + 0.1) continue;
      const ball = (p: typeof a) => p.distance + p[side].z - 0.16 * (1 - Math.cos(Math.max(0, p[side].pitch)));
      expect(Math.abs(ball(b) - ball(a))).toBeLessThan(1e-9);
    }
  });
  it("always has a foot down, and both legs can reach", () => {
    for (const t of steps) {
      const p = walkPose(t);
      expect(p.left.planted || p.right.planted).toBe(true);
      for (const f of [p.left, p.right]) expect(Math.hypot(f.z, 1 + p.pelvis.y - f.y)).toBeLessThan(1);
    }
  });
  it("is continuous and starts from standing", () => {
    for (let i = 1; i < steps.length; i++) for (const side of ["left", "right"] as const) for (const k of ["z", "y", "pitch"] as const)
      expect(Math.abs(walkPose(steps[i])[side][k] - walkPose(steps[i - 1])[side][k])).toBeLessThan(0.04);
    expect(walkPose(0.3, 0).pelvis.y).toBeCloseTo(0); expect(walkPose(0.3, 0).left.z).toBeCloseTo(0);
  });
});

describe("look line", () => {
  it("recedes, softens and fades with distance, the same on both sides", () => {
    for (let d = 0.1; d < 4; d += 0.1) {
      const a = lookPose(d - 0.1), b = lookPose(d), m = lookPose(-d);
      expect(b.x).toBeGreaterThan(a.x); expect(b.z).toBeLessThan(a.z); expect(b.fade).toBeGreaterThanOrEqual(a.fade); expect(b.blur).toBeGreaterThanOrEqual(a.blur);
      expect(m.x).toBeCloseTo(-b.x); expect(m.z).toBeCloseTo(b.z);
    }
    expect(lookPose(0)).toMatchObject({ fade: 0, blur: 0, visible: true }); expect(lookPose(4).visible).toBe(false);
  });
  it("swaps the information only while it cannot be read, then rests", () => {
    const l = createLookLine({ count: 5 }); let last = l.info.index;
    l.rail.nudge(1);
    for (let i = 0; i < 300; i++) { l.step(1 / 120); if (l.info.index !== last) { expect(l.info.opacity).toBeLessThan(0.05); last = l.info.index; } }
    expect(l.info).toEqual({ index: 1, opacity: 1 }); expect(l.progress).toBe(0.25); expect(l.settled).toBe(true); expect(l.camera).toMatchObject({ x: 0, z: 0 });
  });
});

it("fit reveal: everything is on before the turn, which ends facing front", () => {
  const n = 6; let t = 0;
  while (revealPose(t, n).yaw === 0) t += 5;
  for (let i = 0; i < n; i++) expect(revealPiece(t, i).on).toBe(1);
  const end = revealPose(revealLength(n), n); expect(Math.cos(end.yaw)).toBeCloseTo(1); expect(end.done).toBe(true);
});
