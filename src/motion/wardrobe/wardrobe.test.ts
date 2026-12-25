import { describe, expect, it } from "vitest";
import { createCarry, createGlide, createHanger, createRack, createRail, createWear, fabricSway, floatPose, swayFor, unwearPose, wardrobeMs, wearPose, type Rack } from ".";

const run = (step: (dt: number) => void, seconds: number, hz: number) => { for (let i = 0; i < Math.round(seconds * hz); i++) step(1 / hz); };
const timeUntil = (done: () => boolean, step: (dt: number) => void) => { let t = 0; while (!done() && t < 6) { step(1 / 240); t += 1 / 240; } return t; };
const items = (n: number) => Array.from({ length: n }, () => ({ fabric: "cotton" as const }));

describe("glide", () => {
  it("arrives on time and is the same at any frame rate", () => {
    const at = (hz: number) => { const g = createGlide(0, 500); g.to(1); run((d) => g.step(d), 0.25, hz); return g.value; };
    expect(at(24)).toBeCloseTo(at(120), 6);
    const g = createGlide(0, 500); g.to(1); run((d) => g.step(d), 0.5, 120);
    expect(g.value).toBeCloseTo(1, 6);
  });
  it("turns round without a jump in position or speed", () => {
    const g = createGlide(0, 500); g.to(1); run((d) => g.step(d), 0.25, 100);
    const { value, velocity } = g;
    g.to(0); g.step(1e-4);
    expect(g.value).toBeCloseTo(value, 2); expect(g.velocity).toBeCloseTo(velocity, 1);
    run((d) => g.step(d), 0.6, 100); expect(g.value).toBe(0); expect(g.settled).toBe(true);
  });
});

describe("rail", () => {
  it("snaps to the nearest garment in 300 to 450 ms", () => {
    const r = createRail({ count: 12, index: 3 });
    r.grab(0); r.drag(0.3, 16); r.drag(0.6, 200); r.release(400);
    const t = timeUntil(() => Math.abs(r.value - 4) < 0.01, (d) => r.step(d));
    expect(r.target).toBe(4); expect(t).toBeGreaterThan(0.15); expect(t).toBeLessThan(0.45);
  });
  it("adds rapid presses together instead of queueing them", () => {
    const r = createRail({ count: 12 });
    for (let i = 0; i < 5; i++) { r.nudge(1); r.step(1 / 60); }
    expect(r.target).toBe(5);
    run((d) => r.step(d), 0.6, 60); expect(r.value).toBeCloseTo(5, 1);
  });
  it("gives a little at the ends, then returns", () => {
    const r = createRail({ count: 4 });
    r.grab(0); r.drag(-3, 16); expect(r.value).toBeLessThan(0); expect(r.value).toBeGreaterThan(-0.41);
    r.release(300); run((d) => r.step(d), 1.5, 60); expect(r.value).toBe(0); expect(r.settled).toBe(true);
  });
  it("a hard throw past the end rests on the last garment", () => {
    const r = createRail({ count: 6 });
    r.grab(0); r.drag(1, 16); r.drag(2.5, 48); r.release(49);
    run((d) => r.step(d), 3, 60); expect(r.value).toBe(5); expect(r.settled).toBe(true);
  });
  it("snaps after the wheel stops", () => {
    const r = createRail({ count: 6 });
    r.wheel(0.4); r.step(0.016); r.wheel(0.4); run((d) => r.step(d), 1.5, 60);
    expect(r.value).toBe(1); expect(r.settled).toBe(true);
  });
});

describe("hanger", () => {
  const jolt = (f: keyof typeof fabricSway) => {
    const h = createHanger(fabricSway[f]); let peak = 0, last = 0, t = 0;
    for (let i = 0; i < 240 * 3; i++) {
      t += 1 / 240; h.step(t < 0.3 ? 0.6 : 0, 1 / 240);
      peak = Math.max(peak, Math.abs(h.pose.hem));
      if (!h.settled) last = t;
    }
    return { peak, settle: last - 0.3, h };
  };
  it("leather moves less than cotton, and both come to a full stop", () => {
    const l = jolt("leather"), c = jolt("cotton");
    expect(l.peak).toBeLessThan(c.peak * 0.6);
    for (const r of [l, c]) { expect(r.h.settled).toBe(true); expect(r.h.pose.hem).toBe(0); expect(r.settle).toBeLessThan(2); }
  });
  it("ignores steady travel and never passes its limit", () => {
    const h = createHanger(fabricSway.jersey);
    h.step(1, 1 / 60); run((d) => h.step(1, d), 1, 60); expect(h.pose.roll).toBe(0);
    for (let i = 0; i < 200; i++) { h.step(i % 2 ? 9 : -9, 1 / 60); expect(Math.abs(h.pose.roll)).toBeLessThanOrEqual(fabricSway.jersey.hangerMax); }
  });
  it("matches at 30 and 120 Hz", () => {
    const at = (hz: number) => { const h = createHanger(fabricSway.denim); let t = 0; h.step(0, 1 / hz); run((d) => { t += d; h.step(Math.min(1, t * 5), d); }, 0.4, hz); return h.pose.roll; };
    expect(at(30)).toBeCloseTo(at(120), 3);
  });
});

it("a garment's own sway replaces only what it names", () => {
  expect(swayFor("denim")).toBe(fabricSway.denim);
  const loose = swayFor("denim", { lag: 1 });
  expect(loose.clothGain).toBeCloseTo(fabricSway.denim.clothGain * 2); expect(loose.hangerMs).toBe(fabricSway.denim.hangerMs);
  expect(swayFor("denim", { stiffness: 30 }).hangerMs).toBeLessThan(fabricSway.denim.hangerMs);
  const stiff = createHanger(swayFor("denim", { lag: 0 })); stiff.step(0, 0.016); stiff.step(2, 0.016); expect(stiff.pose.hem).toBe(0);
});

describe("rack", () => {
  const settle = (r: Rack) => run((d) => r.step(d), 3, 60);
  it("keeps garments in order, opens a gap at the focus and then stops drawing", () => {
    const r = createRack({ items: items(9), index: 4 }); settle(r);
    const x = r.poses.map((p) => p.x);
    expect([...x].sort((a, b) => a - b)).toEqual(x);
    expect(x[5] - x[4]).toBeGreaterThan(x[6] - x[5]);
    expect(r.poses[4].focus).toBe(1); expect(r.settled).toBe(true);
  });
  it("presents one garment front to camera and releases the last one", () => {
    const r = createRack({ items: items(9), index: 4 });
    r.present(6); run((d) => r.step(d), 0.1, 60); r.present(2); settle(r);
    expect(r.poses[2].yaw).toBeCloseTo(0); expect(r.poses[2].x).toBeCloseTo(0); expect(r.poses[6].present).toBe(0);
  });
  it("closes the gap when a garment is taken off", () => {
    const r = createRack({ items: items(9), index: 4 }); settle(r);
    const before = r.poses[5].x - r.poses[3].x;
    r.detach(4, true); settle(r); expect(r.poses[5].x - r.poses[3].x).toBeLessThan(before);
  });
  it("has no swing and no travel under reduced motion", () => {
    const r = createRack({ items: items(9), reduced: () => true });
    r.rail.nudge(3); r.step(1 / 60);
    expect(r.rail.value).toBe(3); expect(r.poses[3].focus).toBe(1); expect(r.poses.every((p) => p.roll === 0 && p.hem === 0)).toBe(true);
    r.step(1 / 60); run((d) => r.step(d), 0.3, 60); expect(r.settled).toBe(true);
  });
  it("carousel turns one way only: three-quarter, front, rear three-quarter", () => {
    const yaw = [-1, -0.5, 0, 0.5, 1].map((d) => floatPose(d).yaw);
    for (let i = 1; i < yaw.length; i++) expect(yaw[i]).toBeLessThan(yaw[i - 1]);
    expect(Math.cos(yaw[4])).toBeLessThan(0);
  });
});

describe("carry and wear", () => {
  const home = { x: 0, y: 0, z: 0 };
  it("returns to a hook that is still moving", () => {
    const c = createCarry(fabricSway.cotton);
    c.pick(home); c.move({ x: 1, y: -0.3, z: 0.4 }); run((d) => c.step(d, home), 0.5, 60);
    expect(c.pose.x).toBeCloseTo(1, 1); expect(c.pose.lift).toBe(1);
    c.giveBack(); let t = 0, high = -1;
    run((d) => { t += d; c.step(d, { ...home, x: t * 0.1 }); high = Math.max(high, c.pose.y); }, 2, 60);
    expect(c.state).toBe("home"); expect(c.pose.x).toBeCloseTo(0.2, 3); expect(high).toBeGreaterThan(0.02);
  });
  it("can be caught again on its way back", () => {
    const c = createCarry(fabricSway.cotton);
    c.pick(home); c.move({ x: 1, y: 0, z: 0 }); run((d) => c.step(d, home), 0.5, 60);
    c.giveBack(); run((d) => c.step(d, home), 0.05, 60); const x = c.pose.x;
    c.pick(home); c.step(1 / 600, home); expect(Math.abs(c.pose.x - x)).toBeLessThan(0.05); expect(c.state).toBe("held");
  });
  it("goes from hanger to body continuously and the old garment is clear first", () => {
    const from = { x: -1, y: 0.2, z: 0.4, yaw: 0.3 }, body = { x: 0.5, y: 0, z: 0, yaw: 0 };
    expect(wearPose(0, from, body)).toMatchObject({ ...from, hang: 1, inflate: 0, hanger: 1 });
    expect(wearPose(1, from, body)).toMatchObject({ ...body, hang: 0, inflate: 0, hanger: 0 });
    let prev = wearPose(0, from, body);
    for (let p = 0.01; p <= 1; p += 0.01) { const w = wearPose(p, from, body); expect(Math.abs(w.x - prev.x)).toBeLessThan(0.05); expect(Math.abs(w.hang - prev.hang)).toBeLessThan(0.05); prev = w; }
    expect(Math.abs(unwearPose(0.55, body, from).x - body.x)).toBeGreaterThan(0.5);
    expect(unwearPose(1, body, from)).toMatchObject({ ...from, hang: 1 });
  });
  it("lands within the wear time, settles the folds after, and reverses", () => {
    const w = createWear(); w.dress();
    expect(timeUntil(() => w.progress === 1, w.step)).toBeCloseTo(wardrobeMs.wear / 1000, 1);
    expect(w.settle).toBeGreaterThan(0.5); run(w.step, 1, 60); expect(w.settled).toBe(true);
    w.undo(); run(w.step, 0.2, 60); w.dress(); run(w.step, 2, 60); expect(w.progress).toBe(1); expect(w.settled).toBe(true);
  });
});
