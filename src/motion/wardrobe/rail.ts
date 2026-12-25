import { createMomentum } from "../momentum";

/** Position along the rail in garments: 0 is the first centred, 2.5 is halfway between the third and fourth. */
export interface Rail {
  readonly value: number;
  /** Garments per second, smoothed over about 30 ms. Valid during a drag too. */ readonly velocity: number;
  /** The garment it will rest on. */ readonly target: number;
  readonly settled: boolean; readonly dragging: boolean;
  setCount(n: number): void;
  grab(timeMs: number): void;
  /** delta: garments moved since grab. Dragging left by one spacing = +1. */ drag(delta: number, timeMs: number): void;
  release(timeMs: number): void;
  /** Keyboard and arrow buttons. Repeats add to the target, so ten quick presses are one move. */ nudge(by: number): void;
  goTo(index: number): void;
  /** Mouse wheel or trackpad, in garments. Snaps once the events stop. */ wheel(delta: number): void;
  set(index: number): void;
  step(dtSeconds: number): number;
}

const GIVE = 0.4;
const WHEEL_IDLE = 0.12;
const TAU = 0.03;

export function createRail(o: { count: number; index?: number; reduced?: () => boolean }): Rail {
  let count = Math.max(1, o.count);
  const reduced = () => o.reduced?.() ?? false;
  const inside = (v: number) => Math.min(count - 1, Math.max(0, v));
  const snap = (v: number) => inside(Math.round(v));
  const m = createMomentum({
    value: inside(o.index ?? 0), snaps: snap, friction: 5, stiffness: 17.5, maxSpeed: 26, restSpeed: 0.02, restDistance: 0.002,
  });
  let start = 0, dragging = false, velocity = 0, wheelIdle = -1, prev = m.value;

  /** Past the ends it still follows, less and less, and never beyond GIVE. */
  const rubber = (v: number) => { const c = inside(v), over = v - c; return c + GIVE * Math.tanh(over / GIVE / 1.6); };

  function go(index: number) {
    wheelIdle = -1; dragging = false;
    if (reduced()) m.set(snap(index)); else m.animateTo(snap(index));
  }

  return {
    get value() { return m.value; },
    get velocity() { return velocity; },
    get target() { return dragging ? snap(m.value) : snap(m.target); },
    get settled() { return !dragging && wheelIdle < 0 && m.settled && velocity === 0; },
    get dragging() { return dragging; },
    setCount(n) { count = Math.max(1, n); if (!dragging && inside(m.target) !== m.target) go(m.target); },
    grab(t) { start = m.value; dragging = true; wheelIdle = -1; m.grab(t); },
    drag(delta, t) { if (dragging) m.drag(rubber(start + delta), t); },
    release(t) {
      if (!dragging) return;
      dragging = false;
      m.release(t);
      if (reduced()) m.set(snap(m.target));
      // A short hop snaps; only a real throw coasts.
      else if (Math.abs(m.target - m.value) < 1.5 || m.target !== snap(m.target)) m.animateTo(snap(m.target));
    },
    nudge(by) { go(this.target + by); },
    goTo: go,
    wheel(delta) { dragging = false; m.set(rubber(m.value + delta)); wheelIdle = 0; },
    set(index) { m.set(inside(index)); velocity = 0; dragging = false; wheelIdle = -1; prev = m.value; },
    step(dt) {
      if (dt <= 0) return m.value;
      if (wheelIdle >= 0 && (wheelIdle += dt) > WHEEL_IDLE) go(m.value);
      const v = m.step(dt);
      if (reduced() && !dragging) { velocity = 0; prev = v; return v; }
      velocity += ((v - prev) / dt - velocity) * (1 - Math.exp(-dt / TAU));
      if (m.settled && !dragging && Math.abs(velocity) < 0.01) velocity = 0;
      prev = v;
      return v;
    },
  };
}
