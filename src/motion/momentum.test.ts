import { describe, expect, it } from "vitest";
import { createMomentum } from "./momentum";

const run = (m: ReturnType<typeof createMomentum>, dt: number, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) m.step(dt);
  return m.value;
};
const TAU = Math.PI * 2;

describe("momentum", () => {
  it("follows the same path at any frame rate, coasting and snapping", () => {
    for (const opts of [{}, { snaps: [0, 5, 10] }]) {
      const at = [30, 60, 144].map((hz) => {
        const m = createMomentum(opts);
        m.fling(20);
        return run(m, 1 / hz, 0.5);
      });
      expect(at[1]).toBeCloseTo(at[0], 6);
      expect(at[2]).toBeCloseTo(at[0], 6);
    }
  });

  it("throws at the finger's speed and predicts where it lands", () => {
    const m = createMomentum({ friction: 4 });
    m.grab(0);
    for (let t = 16; t <= 96; t += 16) m.drag(t / 100, t);
    m.release(96);
    expect(m.velocity).toBeCloseTo(10, 5);
    const target = m.target;
    expect(run(m, 1 / 60, 4)).toBeCloseTo(target, 1);
    expect(m.settled).toBe(true);
  });

  it("does not throw when the finger paused before lifting", () => {
    const m = createMomentum();
    m.grab(0); m.drag(5, 16); m.release(400);
    expect(m.settled).toBe(true);
    expect(m.value).toBe(5);
  });

  it("snaps to the nearest turn, not back through whole revolutions", () => {
    const m = createMomentum({ value: TAU * 3 + 0.2, snaps: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2], period: TAU });
    m.fling(0);
    expect(m.target).toBeCloseTo(TAU * 3, 9);
    expect(run(m, 1 / 60, 3)).toBeCloseTo(TAU * 3, 6);
  });

  it("leaves a rest outside the snap radius alone", () => {
    const m = createMomentum({ value: 0.7, snaps: [0, Math.PI / 2], snapRadius: 0.2 });
    m.fling(0);
    expect(m.settled).toBe(true);
    expect(m.value).toBe(0.7);
  });

  it("coasts all the way to a detent instead of being pulled there early", () => {
    const free = createMomentum(), snapped = createMomentum({ snaps: Math.round });
    free.fling(200); snapped.fling(201);
    free.step(0.3); snapped.step(0.3);
    expect(Math.abs(free.value - snapped.value)).toBeLessThan(1);
    expect(Number.isInteger(run(snapped, 1 / 60, 5))).toBe(true);
  });

  it("settles on a snap without passing it when released at rest", () => {
    const m = createMomentum({ value: 0.4, snaps: Math.round });
    m.fling(0);
    for (let i = 0; i < 200; i++) expect(m.step(1 / 60)).toBeGreaterThanOrEqual(0);
    expect(m.value).toBe(0);
  });

  it("stays inside its limits at rest and can be caught mid-flight", () => {
    const m = createMomentum({ min: 0, max: 10, snaps: Math.round });
    m.fling(500);
    expect(m.target).toBe(10);
    for (let i = 0; i < 60; i++) expect(m.step(1 / 60)).toBeLessThanOrEqual(10);
    expect(m.settled).toBe(true);
    m.fling(-20);
    m.step(0.02);
    const caught = m.value;
    m.grab(20);
    expect(m.step(1)).toBe(caught);
  });
});
