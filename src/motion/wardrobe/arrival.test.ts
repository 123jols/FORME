import { describe, expect, it } from "vitest";
import { arrivalCue, arrivalLength, arrivalPose, createArrival, createDrawer, fabricSway, type Destination } from ".";

const all: Destination[] = ["rail", "drawer", "shelf", "shoes", "tray", "body"];
const show = { x: 0, y: 1.2, z: 1, yaw: 0 }, place = { x: 0.7, y: 1.8, z: 0, yaw: 1 };

describe("arrival of a product", () => {
  it.each(all)("%s: screenshot gone, then the shape, then the furniture, then put away", (to) => {
    let last = arrivalCue(0, to);
    expect(last).toMatchObject({ screenshot: 1, photo: 1, model: 0, travel: 0, unfold: 1, open: false, done: false });
    for (let t = 5; t <= arrivalLength(to); t += 5) {
      const c = arrivalCue(t, to);
      expect(Math.max(c.photo, c.model)).toBeGreaterThan(0.999);
      if (c.model > 0) expect(c.screenshot).toBe(0);
      if (c.travel > 0) { expect(c.turn).toBe(0); expect(c.gap).toBe(true); }
      expect(c.travel).toBeGreaterThanOrEqual(last.travel); last = c;
    }
    expect(last).toMatchObject({ travel: 1, open: false, done: true, photo: 0, model: 1 }); expect(arrivalLength(to)).toBeLessThan(5000);
  });
  it("is folded before it enters an open drawer, which shuts only after it", () => {
    const d = createDrawer({ travel: 0.45 });
    for (let t = 0; t < arrivalLength("drawer"); t += 5) {
      const c = arrivalCue(t, "drawer");
      d.animateTo(c.open ? 0.45 : 0); d.step(0.005);
      if (c.travel > 0.2 && c.travel < 1) { expect(c.unfold).toBeLessThan(0.05); expect(d.value).toBeGreaterThan(0.44); }
    }
    expect(d.value).toBeLessThan(0.01);
  });
  it.each(all)("%s: starts where it is shown, ends in its place, without a jump", (to) => {
    const near = (a: object, b: object) => { for (const k of ["x", "y", "z", "yaw"] as const) expect((a as typeof show)[k]).toBeCloseTo((b as typeof show)[k], 6); };
    near(arrivalPose(0, to, show, place), show); near(arrivalPose(1, to, show, place), place);
    let last = show;
    for (let p = 0.01; p <= 1; p += 0.01) { const a = arrivalPose(p, to, show, place); expect(Math.hypot(a.x - last.x, a.y - last.y, a.z - last.z)).toBeLessThan(0.06); last = a; }
  });
  it("comes down onto its hook from above", () => {
    for (let p = 0.6; p < 0.97; p += 0.02) expect(arrivalPose(p, "rail", show, place).y).toBeGreaterThan(place.y);
  });
  it("swings on the rail, then rests; skip goes to the furniture first and to the end next", () => {
    const a = createArrival({ to: "rail", sway: fabricSway.jersey }); let most = 0;
    a.skip(); expect(a.cue.travel).toBe(0); expect(a.cue.model).toBe(1);
    for (let i = 0; i < 60 * 6; i++) { a.step(1 / 60, show, place); most = Math.max(most, Math.abs(a.hang.roll)); }
    expect(most).toBeGreaterThan(0.01); expect(a.done).toBe(true); expect(a.hang.roll).toBe(0); expect(a.pose.x).toBeCloseTo(place.x, 6);
    const b = createArrival({ to: "shelf", sway: fabricSway.jersey }); b.skip(); b.skip(); b.step(1 / 60, show, place); expect(b.done).toBe(true); expect(b.pose).toEqual(place);
  });
  it("only fades under reduced motion, and never turns a photo without a shape", () => {
    const r = createArrival({ to: "drawer", sway: fabricSway.jersey, reduced: () => true });
    for (let i = 0; i < 120; i++) { r.step(1 / 60, show, place); expect(r.pose.x === show.x || r.pose.x === place.x).toBe(true); }
    expect(r.done).toBe(true);
    for (let t = 0; t < 4000; t += 20) expect(arrivalCue(t, "rail", false)).toMatchObject({ photo: 1, model: 0, turn: 0 });
  });
});
