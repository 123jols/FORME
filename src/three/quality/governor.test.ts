import { describe, expect, it } from "vitest";
import { createGovernor, type Governor, type Why } from "./governor";
import { firstLevel, LEVELS, LOWEST, modeFrom } from "./levels";

function bench(o: Parameters<typeof createGovernor>[0] = {}) {
  const steps: [number, Why][] = [], g = createGovernor({ ...o, onChange: (l, w) => steps.push([l, w]) });
  let now = 0;
  /** Moves for so many ms; each frame lasts what `cost` says for the present level. */
  const move = (ms: number, cost: number | ((level: number, i: number) => number)) => {
    for (let t = 0, i = 0; t < ms; i++) { const dt = typeof cost === "number" ? cost : cost(g.level, i); t += dt; now += dt; g.frame(dt, true, now); }
  };
  const rest = (ms: number) => { now += ms; g.frame(ms, false, now); };
  return { g, steps, move, rest };
}
const SMOOTH = 16.7;
/** A device that keeps 60 from this level on. */
const device = (from: number) => (level: number, i: number) => (level >= from ? SMOOTH : i % 3 ? 33.3 : 26);

describe("governor", () => {
  it("steps down after about a second of trouble, and stops where frames are on time", () => {
    const { g, move } = bench({ start: 0 });
    move(900, device(3)); expect(g.level).toBe(0);
    move(300, device(3)); expect(g.level).toBe(1);
    move(20_000, device(3)); expect(g.level).toBe(3);
  });
  it("forgives a single long frame and known work", () => {
    const { g, move } = bench({ start: 1 });
    for (let i = 0; i < 20; i++) { move(900, SMOOTH); move(200, 200); }
    expect(g.level).toBe(1);
    for (let i = 0; i < 20; i++) { move(800, 40); g.excuse(); }
    expect(g.level).toBe(1);
  });
  it("goes up only after ten calm seconds, and not twice in thirty", () => {
    const { g, move } = bench({ start: 4 });
    move(9000, SMOOTH); expect(g.level).toBe(4);
    move(3000, SMOOTH); expect(g.level).toBe(3);
    move(25_000, SMOOTH); expect(g.level).toBe(3);
    move(12_000, SMOOTH); expect(g.level).toBe(2);
  });
  it("tries a step up once and remembers that it failed", () => {
    const { g, move, steps } = bench({ start: 3 });
    move(200_000, device(3));
    expect(g.level).toBe(3);
    expect(steps).toEqual([[2, "calm"], [3, "failed"]]);
  });
  it("does not swing between levels on a device at its limit", () => {
    const { move, steps } = bench({ start: 0 });
    move(600_000, device(2));
    expect(steps.length).toBeLessThanOrEqual(4);
  });
  it("steps down when a phone gets warm, however calm it was before", () => {
    const { g, move } = bench({ start: 2 });
    move(8000, SMOOTH); move(4000, (l) => (l >= 4 ? SMOOTH : 25));
    expect(g.level).toBe(4);
  });
  it("does not make the picture worse when the system holds the screen at 30", () => {
    const { g, move, steps } = bench({ start: 2 });
    move(60_000, 33.3);
    expect(steps.at(-1)?.[1]).not.toBe("slow");
    expect(g.level).toBeLessThanOrEqual(2);
    expect(g.target).toBeCloseTo(33.3);
    move(1500, SMOOTH); expect(g.target).toBeCloseTo(1000 / 60);
  });
  it("accepts 30 frames a second with Battery Saver, and still notices worse", () => {
    const { g, move } = bench({ start: 2, batterySaver: true });
    move(8000, 33.3); expect(g.level).toBe(2);
    move(2200, (_, i) => (i % 2 ? 70 : 48)); expect(g.level).toBe(3);
  });
  it("is content with fast screens", () => { const { g, move } = bench({ start: 0 }); move(20_000, 8.3); expect(g.level).toBe(0); });
  it("ignores standing still and coming back from another tab", () => {
    const { g, move, rest } = bench({ start: 1 });
    for (let i = 0; i < 50; i++) { rest(5000); move(300, 40); }
    expect(g.level).toBe(1);
  });
  it("gives up two steps for good when the graphics context is lost", () => {
    const { g, move } = bench({ start: 1 });
    g.lost(); expect(g.level).toBe(3);
    move(200_000, SMOOTH); expect(g.level).toBe(3);
  });
  it("keeps every mode within its limits", () => {
    const at = (g: Governor) => g.level, up = bench({ mode: "balanced" }), low = bench({ mode: "performance" }), ultra = bench({ mode: "ultra" });
    up.move(100_000, SMOOTH); low.move(100_000, SMOOTH); expect([at(up.g), at(low.g)]).toEqual([2, 5]);
    ultra.move(3500, 45); expect(at(ultra.g)).toBeGreaterThan(0);
    low.move(100_000, (_, i) => 40 + (i % 5) * 9); expect(at(low.g)).toBe(LOWEST);
    low.g.setMode("ultra"); expect(at(low.g)).toBe(0);
  });
});

describe("levels", () => {
  it("never costs more one step down", () => {
    const keys = ["samples", "shadow", "movingPixels", "garments", "texture", "memoryMB"] as const;
    LEVELS.slice(1).forEach((l, i) => { for (const k of keys) expect(l[k], `${k} at ${i + 1}`).toBeLessThanOrEqual(LEVELS[i][k]); });
  });
  it("chooses the first level from one measured exposure", () => {
    expect([firstLevel(1, 1e6, 1.3e6), firstLevel(6, 1e6, 1.3e6), firstLevel(9, 1e6, 3e6), firstLevel(80, 1e6, 3e6), firstLevel(0, 0, 1)]).toEqual([0, 2, 6, LOWEST, 2]);
  });
  it("reads the old setting", () => { expect(["high", "low", "balanced", "auto", "x", undefined, "toString"].map(modeFrom)).toEqual(["ultra", "performance", "balanced", "auto", "auto", "auto", "auto"]); });
});
