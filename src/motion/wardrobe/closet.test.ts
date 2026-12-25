import { describe, expect, it } from "vitest";
import { basketPose, closetMs, createCameraMove, createDrawer, createPiece, createRun, doorAngles, liftPose, stackDrop, unfoldPose, type CameraStop } from ".";

const run = (step: (dt: number) => void, seconds: number, hz = 120) => { for (let i = 0; i < Math.round(seconds * hz); i++) step(1 / hz); };
const timeUntil = (done: () => boolean, step: (dt: number) => void) => { let t = 0; while (!done() && t < 5) { step(1 / 240); t += 1 / 240; } return t * 1000; };
const place = { x: 0, y: 0.5, z: 0, yaw: 0 }, hand = { x: 0.2, y: 1.2, z: 0.6, yaw: 0.3 };
const T = 0.45, drawer = (o = {}) => createDrawer({ travel: T, ...o });

describe("drawer", () => {
  it("opens and closes within the brief's times", () => {
    const s = drawer();
    s.animateTo(T); const open = timeUntil(() => s.value === T, (d) => s.step(d));
    s.animateTo(0); const close = timeUntil(() => s.value === 0, (d) => s.step(d));
    expect(open).toBeGreaterThan(400); expect(open).toBeLessThan(650); expect(close).toBeGreaterThan(350); expect(close).toBeLessThan(550);
  });
  it("stays under the finger; shut is shut, fully out it gives a little", () => {
    const s = drawer();
    s.grab(0); s.drag(0.3, 16); s.step(1 / 60); expect(s.value).toBeCloseTo(0.3, 9);
    s.drag(2, 32); expect(s.value).toBeGreaterThan(T); expect(s.value).toBeLessThan(T * 1.021);
    s.drag(-2, 48); expect(s.value).toBe(0);
  });
  it("follows a throw, otherwise goes to the nearer end", () => {
    const go = (points: [number, number][], up: number) => { const s = drawer(); s.grab(0); for (const [v, t] of points) s.drag(v * T, t); s.release(up); return s.isOpen; };
    expect(go([[0.1, 30], [0.25, 60]], 62)).toBe(true);
    expect(go([[0.3, 60]], 500)).toBe(false); expect(go([[0.7, 60]], 500)).toBe(true);
    expect(go([[0.9, 60], [0.7, 90]], 92)).toBe(false);
  });
  it("never passes its end or turns back after a hard throw", () => {
    for (const start of [0.2, 0.5, 0.9]) {
      const s = drawer(); s.grab(0); s.drag((start - 0.15) * T, 10); s.drag(start * T, 20); s.release(20);
      let last = s.value;
      run((d) => { s.step(d); expect(s.value).toBeGreaterThanOrEqual(last - 1e-9); expect(s.value).toBeLessThanOrEqual(T); last = s.value; }, 1);
      expect(s.value).toBe(T);
    }
  });
  it("can be turned round halfway without a jump", () => {
    const s = drawer(); s.toggle(); run((d) => s.step(d), 0.25);
    const { value, velocity } = s; s.toggle(); s.step(1e-4);
    expect(s.value).toBeCloseTo(value, 2); expect(s.velocity).toBeCloseTo(velocity, 1); expect(s.isOpen).toBe(false);
    run((d) => s.step(d), 1.5); expect(s.value).toBe(0); expect(s.settled).toBe(true);
  });
  it("shifts the contents a few millimetres, then rests", () => {
    const s = drawer(); let most = 0;
    s.toggle(); run((d) => { s.step(d); most = Math.max(most, Math.abs(s.slip)); }, 1.8);
    expect(most).toBeGreaterThan(0.001); expect(most).toBeLessThanOrEqual(0.007); expect(s.settled).toBe(true);
  });
  it("is the same at any frame rate", () => {
    const at = (hz: number) => { const s = drawer(); s.toggle(); run((d) => s.step(d), 0.3, hz); return s.value; };
    expect(at(30)).toBeCloseTo(at(120), 6);
  });
  it("only fades under reduced motion, and still follows a finger", () => {
    const s = drawer({ reduced: () => true }); s.toggle();
    expect(s.value).toBe(T); expect(s.fade).toBe(0); run((d) => s.step(d), 0.3); expect(s.fade).toBe(1); expect(s.settled).toBe(true);
    s.grab(0); s.drag(0.2, 16); expect(s.value).toBeCloseTo(0.2);
  });
  it("closes and opens both doors fully", () => {
    expect(doorAngles(0)).toEqual({ first: 0, second: 0 }); expect(doorAngles(1, 1.5)).toEqual({ first: 1.5, second: 1.5 });
  });
});

describe("piece", () => {
  it("lifts out of a drawer before moving forward, and out of a shelf the other way", () => {
    const up = liftPose(0.3, place, hand, "up"), out = liftPose(0.3, place, hand, "out");
    expect((up.y - 0.5) / 0.7).toBeGreaterThan(up.z / 0.6 + 0.15); expect(out.z / 0.6).toBeGreaterThan((out.y - 0.5) / 0.7 + 0.15);
    expect(liftPose(1, place, hand, "up")).toEqual(hand); expect(liftPose(0, place, hand, "out")).toEqual(place);
  });
  it("is never see-through while it unfolds", () => {
    for (let p = 0; p <= 1; p += 0.01) { const s = unfoldPose(p); expect(Math.max(s.folded, s.open)).toBeGreaterThan(0.999); }
    expect(unfoldPose(1)).toMatchObject({ folded: 0, open: 1, drop: 1, spread: 1, slack: 0 });
  });
  it("lifts, unfolds, folds and returns; settled only when all is done", () => {
    const p = createPiece({ way: "up" }), step = (d: number) => p.step(d, place, hand);
    p.to("held"); const lift = timeUntil(() => p.lift === 1, step); expect(lift).toBeGreaterThan(250); expect(lift).toBeLessThan(400);
    p.to("unfolded"); const open = timeUntil(() => p.unfold === 1, step); expect(open).toBeGreaterThan(450); expect(open).toBeLessThan(800);
    p.to("placed"); step(1 / 60); expect(p.settled).toBe(false);
    timeUntil(() => p.settled, step); expect(p.pose).toEqual(place); expect(p.unfold).toBe(0);
  });
  it("changes its mind without a jump", () => {
    const p = createPiece({ way: "up" }), step = (d: number) => p.step(d, place, hand);
    p.to("unfolded"); run(step, 0.5); p.to("placed");
    let last = p.pose.y;
    for (let i = 0; i < 240; i++) { if (i === 40) p.to("unfolded"); step(1 / 120); expect(Math.abs(p.pose.y - last)).toBeLessThan(0.05); last = p.pose.y; }
    expect(p.unfold).toBe(1);
  });
  it("follows a moving hand and a moving drawer", () => {
    const p = createPiece({ way: "up" }); p.to("held"); run((d) => p.step(d, place, hand), 0.5);
    const moved = { ...hand, x: 0.8 }; p.step(1 / 60, place, moved); expect(p.pose.x).toBeLessThan(0.8); expect(p.settled).toBe(false);
    run((d) => p.step(d, place, moved), 0.6); expect(p.pose.x).toBeCloseTo(0.8, 3);
    p.to("placed"); run((d) => p.step(d, { ...place, z: 0.3 }, moved), 1); expect(p.pose.z).toBeCloseTo(0.3, 6);
  });
  it("jumps and fades under reduced motion", () => {
    const p = createPiece({ way: "up", reduced: () => true }); p.to("unfolded"); p.step(1e-3, place, hand);
    expect(p.pose).toEqual(hand); expect(p.fade).toBeLessThan(0.1); run((d) => p.step(d, place, hand), 0.4); expect(p.settled).toBe(true);
  });
  it("lets the pile settle into the gap", () => {
    expect(stackDrop(0, 0.03)).toBeCloseTo(0); expect(stackDrop(0.25, 0.03)).toBeGreaterThan(0); expect(stackDrop(1, 0.03)).toBeCloseTo(-0.03);
  });
});

describe("basket", () => {
  const mouth = { x: 1, y: 0.6, z: 0 }, rest = { x: 1.02, y: 0.2, z: 0, yaw: 0.6 };
  it("clears the rim, falls, and is reversible", () => {
    for (let p = 0; p <= 1; p += 0.01) { const b = basketPose(p, hand, mouth, rest); if (b.y < mouth.y) expect(Math.abs(b.x - mouth.x)).toBeLessThan(0.05); }
    expect(basketPose(1, hand, mouth, rest)).toMatchObject({ x: 1.02, y: 0.2, crumple: 1, tip: 0 });
    const r = createRun(closetMs.basket); r.to(1); run(r.step, 0.36); expect(r.value).toBeCloseTo(0.5, 1); r.to(0); run(r.step, 0.4); expect(r.value).toBe(0);
  });
  it("has no jump anywhere on the path", () => {
    let last = basketPose(0, hand, mouth, rest);
    for (let p = 0.005; p <= 1; p += 0.005) { const b = basketPose(p, hand, mouth, rest); expect(Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z)).toBeLessThan(0.04); last = b; }
  });
});

describe("camera", () => {
  const far: CameraStop = { position: { x: 0, y: 1.4, z: 5 }, look: { x: 0, y: 1.1, z: 0 }, fov: 28 };
  const near: CameraStop = { position: { x: 0.6, y: 1.5, z: 2 }, look: { x: 0.6, y: 0.6, z: 0 }, fov: 30 };
  it("takes 500 to 900 ms and turns round smoothly", () => {
    const c = createCameraMove(far); c.to(near); const t = timeUntil(() => c.settled, c.step);
    expect(t).toBeGreaterThan(500); expect(t).toBeLessThan(900); expect(c.pose).toEqual(near);
    c.to(far); run(c.step, 0.3); const z = c.pose.position.z; c.to(near); c.step(1 / 120);
    expect(Math.abs(c.pose.position.z - z)).toBeLessThan(0.08); run(c.step, 1); expect(c.pose.position.z).toBeCloseTo(2, 6);
  });
  it("cuts and fades under reduced motion", () => {
    const c = createCameraMove(far, () => true); c.to(near); expect(c.pose).toEqual(near); expect(c.veil).toBe(0); run(c.step, 0.3); expect(c.veil).toBe(1);
  });
});
