import { describe, expect, it } from "vitest";
import { chooserLayout, pixelsPerPlace, placeAt, runwayLayout, type RunwayLayout } from "./place";
import { createRunway, type RunwayFrame, type RunwayOptions } from "./runway";
import { applyTint, parseTint, tintInto, type Rgb } from "./tint";

const wide = runwayLayout({ width: 1440, height: 900, columnRight: 400 }), phone = runwayLayout({ width: 390, height: 844 }), three = chooserLayout({ width: 390, height: 844 });

/** A clock, timers and display under our control. */
function rig(o: Partial<RunwayOptions> = {}, hz = 60) {
  let now = 1000, asked = 0, renders = 0, frames = 0;
  let pending: ((t: number) => void) | null = null;
  const timers = new Map<number, { f: () => void; at: number }>();
  const runway = createRunway({
    layout: wide, ...o,
    clock: { now: () => now, request: (f) => { asked++; pending = f; return asked; }, cancel: () => { pending = null; } },
    timers: { set: (f, ms) => { const id = timers.size + 1 + now; timers.set(id, { f, at: now + ms }); return id; }, clear: (id) => { timers.delete(id); } },
  });
  let frame!: RunwayFrame;
  runway.onFrame((f) => { frame = f; frames++; });
  runway.subscribe(() => { renders++; });
  const run = (ms: number, each?: () => void) => {
    for (const end = now + ms; now < end - 1e-6;) {
      now += 1000 / hz;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.f(); }
      const f = pending; pending = null; f?.(now); each?.();
    }
  };
  /** Drags by `places` in `ms`, then lifts. */
  const flick = (places: number, ms: number, lift = true) => {
    runway.grab(now); const t0 = now;
    while (now < t0 + ms - 1e-6) { const step = Math.min(1000 / hz, t0 + ms - now); run(step); runway.drag((places * Math.min(1, (now - t0) / ms)), now); }
    if (lift) runway.release(now);
  };
  return { runway, run, flick, get frame() { return frame; }, get asked() { return asked; }, get renders() { return renders; }, get frames() { return frames; }, get waiting() { return pending !== null || timers.size > 0; }, get now() { return now; } };
}

describe("letting go", () => {
  it.each([9, 3])("always lands exactly on a place within 700 ms, without passing it (%i places)", (count) => {
    const layout: RunwayLayout = { ...wide, count };
    for (const hz of [30, 60, 120]) for (let start = 0; start < count; start += 2) for (let places = -2.3; places <= 2.3; places += 0.37) for (const ms of [40, 90, 200, 600]) {
      const r = rig({ layout, start }, hz);
      r.flick(places, ms);
      const from = r.now, path: number[] = [];
      let landed = 0;
      r.run(900, () => { if (r.runway.state().resting && !landed) landed = r.now - from; if (!landed) path.push(r.frame.turn); });
      expect(Number.isInteger(r.frame.turn)).toBe(true);
      expect(r.frame.places[r.runway.state().front].x).toBeCloseTo(0, 12);
      expect(landed).toBeLessThanOrEqual(700 + 1000 / hz + 1);
      // At most one turning point (a throw against the way back); never one at the landing.
      const turns = path.slice(2).filter((_, i) => (path[i + 2] - path[i + 1]) * (path[i + 1] - path[i]) < -1e-12).length;
      expect(turns).toBeLessThanOrEqual(1);
    }
  });
  it("keeps the speed of the finger", () => {
    const r = rig(); r.flick(0.6, 150);
    const a = r.frame.turn; r.run(1000 / 60);
    expect((r.frame.turn - a) * 60).toBeGreaterThan(3); // The finger did 4 places per second.
  });
  it("a hard flick passes several looks and no more than three", () => {
    for (const speed of [3, 8, 20, 200]) {
      const r = rig(); r.flick(speed * 0.05, 50, false);
      const held = speed * 0.05; r.runway.release(r.now); // The last move is drawn with the next frame.
      let passed = 0, last = held; r.run(900, () => { let d = r.frame.turn - last; d -= Math.round(d / 9) * 9; passed += d; last = r.frame.turn; });
      expect(passed).toBeLessThanOrEqual(3.5);
      if (speed >= 8) expect(passed).toBeGreaterThan(1);
    }
  });
});

describe("choosing", () => {
  it("takes the shortest way round", () => {
    for (let from = 0; from < 9; from++) for (let to = 0; to < 9; to++) {
      const r = rig({ start: from }); let far = 0; r.runway.go(to); r.run(900, () => { if (!r.runway.state().resting) far = Math.max(far, Math.abs(r.frame.turn - from)); });
      expect(r.runway.state()).toMatchObject({ front: to, chosen: to, resting: true });
      expect(far).toBeLessThanOrEqual(4 + 1e-9);
    }
  });
  it("goes round without end both ways", () => {
    const r = rig({ start: 8 });
    r.runway.next(); r.run(800); expect(r.runway.state().front).toBe(0);
    r.runway.previous(); r.run(800); expect(r.runway.state().front).toBe(8);
    for (let i = 0; i < 20; i++) { r.runway.next(); r.run(800); }
    expect(r.runway.state().front).toBe((8 + 20) % 9);
  });
  it("a held arrow key does not wind up a spin", () => {
    const r = rig(); let behind = 0;
    for (let i = 0; i < 40; i++) { r.runway.next(); r.run(33, () => { const s = r.runway.state(); behind = Math.max(behind, (s.chosen - s.front + 9) % 9); }); }
    expect(behind).toBeLessThanOrEqual(4);
  });
});

describe("catching it on the way", () => {
  it("under the finger: stays exactly where it was", () => {
    const r = rig(); r.runway.go(3); r.run(200);
    const at = r.frame.turn; r.runway.grab(r.now); r.run(300);
    expect(r.frame.turn).toBe(at);
    r.runway.drag(0.2, r.now); r.run(20); expect(r.frame.turn).toBeCloseTo(at + 0.2, 12);
  });
  it("by another choice: keeps place and speed", () => {
    for (const to of [4, 1, 8]) {
      const r = rig({}, 1000); r.runway.go(3); r.run(200);
      const a = r.frame.turn; r.run(1); const b = r.frame.turn; r.runway.go(to); r.run(1);
      expect(Math.abs(r.frame.turn - b - (b - a))).toBeLessThan(5e-4);
      r.run(900); expect(r.runway.state()).toMatchObject({ front: to, resting: true });
    }
  });
});

describe("placement", () => {
  it("is one closed curve: nothing jumps at the back or at the seam", () => {
    for (const layout of [wide, phone, three]) for (const stage of [{ leave: 0, near: 1, far: 1 }, { leave: 0.5, near: 0.8, far: 0.4 }]) {
      const r = rig({ layout }); r.runway.setStage(stage); r.runway.grab(r.now);
      let before: number[][] | null = null;
      for (let t = 0; t <= layout.count * 2; t += 0.01) {
        r.runway.drag(t, r.now); r.run(17);
        const now = r.frame.places.map((p) => [p.x, p.z, p.yaw, p.softness / 10, p.wall, p.visibility]);
        before?.forEach((row, i) => row.forEach((v, k) => { expect(Math.abs(v - now[i][k])).toBeLessThan(0.17); }));
        before = now;
      }
    }
  });
  it("puts the chosen look in front, sharp, solid and facing the camera", () => {
    const r = rig({ start: 4 }), p = r.frame.places;
    expect(p[4]).toMatchObject({ x: 0, angle: 0, size: 1, side: 0, softness: 0, wall: 0, shadow: 0.22, visibility: 1 }); expect(p[4].z).toBeCloseTo(0); expect(p[4].yaw).toBeCloseTo(0);
    expect(p[5].x).toBeGreaterThan(0); expect(p[3].x).toBeLessThan(0); expect(p[5].yaw).toBeCloseTo((-12 * Math.PI) / 180);
    // Five at rest on a desktop; the second on the left gives way to the text.
    expect(p[6].visibility).toBe(1); expect(p[2].visibility).toBe(0); expect(p[8].visibility).toBe(0);
  });
  it("matches the design's table", () => {
    const table: [number, number, number, number, number][] = [[390, 844, 262, 183, 522], [360, 800, 238, 169, 481], [390, 664, 198, 156, 413], [834, 1194, 438, 334, 857], [1440, 900, 362, 401, 713]];
    for (const [width, height, ppm, neighbour, feet] of table) {
      const layout = runwayLayout({ width, height }), r = rig({ layout });
      expect(Math.abs(layout.view.ppm - ppm)).toBeLessThan(1); expect(Math.abs(pixelsPerPlace(layout) - neighbour)).toBeLessThan(1.5); expect(Math.abs(r.frame.places[1].screenFeet - feet)).toBeLessThan(1.5);
    }
    expect(three.view.ppm).toBeCloseTo(244.4, 1); expect(Math.abs(pixelsPerPlace(three) - 140)).toBeLessThan(1.5); expect(rig({ layout: three }).frame.places.map((p) => p.visibility)).toEqual([1, 1, 1]);
  });
  it("finds the pressed look", () => {
    const { places } = rig().frame, at = (x: number, y: number) => placeAt(places, wide, x, y);
    expect(at(893, 400)).toBe(0); expect(at(893 + 401, 400)).toBe(1); expect(at(893 - 401, 400)).toBe(8); expect(at(893, 20)).toBe(null); expect(at(200, 400)).toBe(null);
  });
  it("mixes the tint by the angle", () => {
    const tints = Array.from({ length: 9 }, (_, i) => parseTint(i === 0 ? "#ffffff" : i === 8 ? "#808080" : "#f0f0f0")), out: Rgb = [0, 0, 0], css: Record<string, string> = {};
    const el = { style: { setProperty: (k: string, v: string) => { css[k] = v; } } } as unknown as HTMLElement;
    const r = rig(); expect(tintInto(out, tints, r.frame.mix)).toEqual([1, 1, 1]); applyTint(el, r.frame.mix); expect(css["--runway-wall"]).toBe("var(--look-1-wall)");
    r.runway.grab(r.now); r.runway.drag(-0.5, r.now); r.run(20); expect(tintInto(out, tints, r.frame.mix)[0]).toBeCloseTo((1 + 128 / 255) / 2, 6);
    applyTint(el, r.frame.mix); expect(css["--runway-floor"]).toBe("color-mix(in oklab, var(--look-9-floor), var(--look-1-floor) 50.00%)");
  });
});

describe("rest", () => {
  it("asks for no frames, and React hears only of real changes", () => {
    const r = rig(); expect(r.asked).toBe(0);
    r.runway.go(2); r.run(900);
    const { asked, frames } = r; expect(frames).toBeGreaterThan(25); expect(r.renders).toBeLessThanOrEqual(5);
    r.run(5000); expect(r.asked).toBe(asked); expect(r.frames).toBe(frames); expect(r.waiting).toBe(false);
  });
  it("a finger that rests on it asks for none either, and does not count as movement", () => {
    const r = rig(); r.runway.grab(r.now); r.run(50); const { asked } = r; r.run(1000);
    expect(r.asked).toBe(asked); expect(r.renders).toBe(0);
  });
  it("lets a scene own the frames", () => {
    const r = rig(); let asks = 0; const off = r.runway.drive(() => { asks++; });
    r.runway.tick(r.now); expect(r.frames).toBe(1);
    r.runway.next(); expect(asks).toBe(1); expect(r.asked).toBe(0);
    for (let i = 1; i < 60; i++) r.runway.tick(r.now + i * 16);
    expect(r.runway.state()).toMatchObject({ front: 1, resting: true });
    const n = asks; r.runway.tick(r.now + 2000); expect(asks).toBe(n);
    r.runway.next(); off(); r.run(900); expect(r.runway.state().front).toBe(2);
  });
});

describe("idle turning", () => {
  it("waits, turns slowly, can be paused and resumed, and ends for good at the first touch", () => {
    const r = rig(); r.runway.startIdle(); r.run(2400); expect(r.asked).toBe(0);
    r.run(9200); expect(r.runway.state()).toMatchObject({ front: 1, resting: false, idle: "running" }); expect(r.frame.turn).toBeLessThan(1);
    r.runway.pauseIdle(); r.run(700); expect(r.runway.state()).toMatchObject({ front: 1, resting: true, idle: "paused" });
    const { asked } = r; r.run(20000); expect(r.asked).toBe(asked);
    r.runway.resumeIdle(); r.run(5000); expect(r.runway.state().resting).toBe(false);
    const at = r.frame.turn; r.runway.grab(r.now); expect(r.runway.state().idle).toBe("off"); r.run(50); expect(r.frame.turn).toBe(at); r.runway.release(r.now);
    r.run(700); r.runway.startIdle(); r.runway.resumeIdle(); r.run(20000); expect(r.runway.state()).toMatchObject({ front: 1, resting: true, idle: "off" }); expect(r.waiting).toBe(false);
  });
  it("stops in a hidden tab, on a look, and goes on afterwards", () => {
    const r = rig(); r.runway.startIdle(); r.run(10500); r.runway.setVisible(false);
    expect(r.runway.state()).toMatchObject({ front: 1, resting: true });
    const { asked } = r; r.run(20000); expect(r.asked).toBe(asked); expect(r.waiting).toBe(false);
    r.runway.setVisible(true); r.run(12000); expect(r.runway.state().front).toBe(2);
  });
});

describe("reduced motion", () => {
  it("changes looks by a short fade, with no travel and no idle turning", () => {
    const r = rig({ reduced: () => true }); const seen = new Set<number>(), fades: number[] = [];
    r.runway.startIdle(); r.run(10000); expect(r.asked).toBe(0); expect(r.runway.state().idle).toBe("off");
    r.runway.go(4); r.run(250, () => { seen.add(r.frame.turn); fades.push(r.frame.fade); });
    expect([...seen]).toEqual([0, 4]); expect(Math.min(...fades)).toBeLessThan(0.1);
    expect(r.frame.fade).toBe(1); expect(r.runway.state()).toMatchObject({ front: 4, resting: true }); expect(r.waiting).toBe(false);
  });
  it("still follows the finger, then fades to a place", () => {
    const r = rig({ reduced: () => true }); r.flick(0.7, 300, false); r.run(17); expect(r.frame.turn).toBeCloseTo(0.7, 6);
    r.runway.release(r.now);
    r.run(300); expect(r.runway.state()).toMatchObject({ front: 1, resting: true }); expect(r.frame.turn).toBe(1);
  });
  it("does not blink when interrupted", () => {
    const r = rig({ reduced: () => true }, 250); let last = 1, jump = 0;
    const watch = () => { jump = Math.max(jump, Math.abs(r.frame.fade - last)); last = r.frame.fade; };
    r.runway.go(4); r.run(60, watch); r.runway.next(); r.run(90, watch); r.runway.next(); r.run(40, watch); r.runway.grab(r.now); r.run(300, watch);
    expect(jump).toBeLessThan(0.1); expect(last).toBe(1);
  });
});
