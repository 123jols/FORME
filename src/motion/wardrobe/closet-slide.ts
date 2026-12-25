import type { Momentum } from "../momentum";
import { closetMs } from "./closet-timing";
import { beat, clamp01, createGlide, omegaFor, stepSpring, type Spring } from "./spring";

/**
 * A drawer, a cabinet door or a pull-out shelf. Same interface as createMomentum: `value` runs from 0 (closed) to `travel` (open),
 * in metres for a drawer, radians for a door.
 */
export interface Drawer extends Momentum {
  /** Where it is, or is heading. For the button's label. */ readonly isOpen: boolean;
  /** Contents slip against the movement, same unit as value, positive = towards open. At most 7 mm in a 45 cm drawer. */ readonly slip: number;
  /** Opacity of the contents. 1, except just after a jump under reduced motion. */ readonly fade: number;
  toggle(): void;
}

const WINDOW_MS = 80, FLICK = 0.9;

export function createDrawer(o: { travel: number; open?: boolean; reduced?: () => boolean }): Drawer {
  const reduced = () => o.reduced?.() ?? false, { travel } = o;
  const at = createGlide(o.open ? travel : 0, closetMs.open), fade = createGlide(1, closetMs.fade);
  const cargo: Spring = { x: 0, v: 0 }, omega = omegaFor(420, 1), most = travel * 0.0155, give = travel * 0.02;
  let held = false, last = at.value, speed = 0, heading = o.open ?? false;
  let samples: { v: number; t: number }[] = [];

  /** Shut is shut; fully out, the runner gives a little. */
  const limit = (v: number) => (v <= 0 ? 0 : v <= travel ? v : travel + give * Math.tanh((v - travel) / (give * 6)));

  /** The soft stop: speed runs out evenly and never passes the end, however hard the throw. */
  function run(end: number, throwSpeed: number) {
    held = false; heading = end > travel / 2;
    const d = end - at.value, size = Math.abs(d) / travel;
    if (reduced()) {
      if (size > 0.02) { fade.set(0); fade.to(1); }
      at.set(end); last = end; speed = 0; return;
    }
    if (size < 1e-4) { at.set(end); return; }
    const toward = throwSpeed * Math.sign(d);
    let ms = (d > 0 ? closetMs.open : closetMs.close) * Math.max(0.5, Math.sqrt(Math.min(1, size)));
    // createGlide passes its target when speed * time exceeds 2.5 times the distance.
    if (toward > 0) ms = Math.min(ms, (2400 * Math.abs(d)) / toward);
    at.to(end, ms, throwSpeed);
  }
  const fling = (v: number) => run((Math.abs(v) > FLICK * travel ? v > 0 : at.value >= travel / 2) ? travel : 0, v);

  return {
    get value() { return at.value; },
    get velocity() { return held ? speed : at.velocity; },
    get target() { return held ? at.value : at.target; },
    get settled() { return !held && at.settled && fade.settled && cargo.x === 0; },
    get isOpen() { return heading; },
    get slip() { return most * Math.tanh(cargo.x / most); },
    get fade() { return fade.value; },
    grab(t) { at.set(at.value); held = true; samples = [{ v: at.value, t }]; },
    drag(v, t) {
      if (!held) return;
      at.set(limit(v));
      samples.push({ v: at.value, t });
      while (samples.length > 2 && t - samples[0].t > WINDOW_MS) samples.shift();
    },
    release(t) {
      if (!held) return;
      const recent = samples.filter((s) => t - s.t <= WINDOW_MS), a = recent[0], b = recent[recent.length - 1];
      fling(a && b && b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * 1000 : 0);
    },
    fling,
    animateTo(end) {
      const goal = end > travel / 2 ? travel : 0;
      if (!held && !at.settled && at.target === goal) return;
      run(goal, held ? 0 : at.velocity);
    },
    toggle() { run(heading ? 0 : travel, held ? 0 : at.velocity); },
    set(v) { held = false; at.set(limit(v)); last = at.value; speed = 0; heading = v > travel / 2; },
    step(dt) {
      if (dt <= 0) return at.value;
      at.step(dt); fade.step(dt);
      const now = (at.value - last) / dt, a = reduced() ? 0 : (now - speed) / dt;
      last = at.value; speed = now;
      stepSpring(cargo, -a * 0.0011, omega, 1, dt);
      if (Math.abs(a) < 1e-3 && Math.abs(cargo.x) < 2e-5 && Math.abs(cargo.v) < 1e-3) { cargo.x = 0; cargo.v = 0; }
      return at.value;
    },
  };
}

/** A pair of cabinet doors on one drawer value. p: value / travel. Radians; the second leaf follows the first and both arrive together. Mirror the sign for the right leaf. */
export function doorAngles(p: number, max = 1.75): { first: number; second: number } {
  return { first: max * clamp01(p), second: max * beat(p, 0.1, 1) };
}
