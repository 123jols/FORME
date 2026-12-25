/**
 * Drag momentum with detents. Pure and closed-form: step(a) then step(b) equals step(a + b),
 * so 30, 60 and 120 Hz displays, and dropped frames, all give the same path.
 *
 * Release picks the resting place first. A throw coasts, with its friction adjusted slightly so it
 * runs out exactly on the snap. When that would take an odd amount of friction (slow release, or
 * the snap is behind), a critically damped spring goes there instead. Velocity is always continuous.
 * Limits are end stops: motion halts there.
 */
export interface MomentumOptions {
  value?: number;
  /** Exponential decay rate, 1/s. Higher stops sooner. */ friction?: number;
  /** Rest positions, or a function returning the nearest one. */ snaps?: readonly number[] | ((v: number) => number);
  /** Snap only when the projected rest is this close. Default: always. */ snapRadius?: number;
  /** Snaps repeat with this period, e.g. 2*PI for yaw. */ period?: number;
  min?: number; max?: number;
  /** Angular frequency of the settling spring, 1/s. */ stiffness?: number;
  /** Units per second under which it counts as still. */ restSpeed?: number;
  /** Distance under which it counts as arrived. */ restDistance?: number;
  /** Cap on release speed, units per second. */ maxSpeed?: number;
}

type Mode =
  | { kind: "rest" }
  | { kind: "drag" }
  | { kind: "coast"; from: number; target: number; v0: number; decay: number; t: number }
  | { kind: "spring"; target: number; x0: number; v0: number; t: number };

export interface Momentum {
  readonly value: number;
  readonly velocity: number;
  readonly settled: boolean;
  /** Where it will stop if left alone. */ readonly target: number;
  grab(timeMs: number): void;
  drag(value: number, timeMs: number): void;
  release(timeMs: number): void;
  /** Throw from the current value, units per second. */ fling(velocity: number): void;
  animateTo(target: number): void;
  set(value: number): void;
  step(dtSeconds: number): number;
}

/** Only movement in this window counts towards release velocity, so pausing before lifting means no throw. */
const WINDOW_MS = 80;

export function createMomentum(o: MomentumOptions = {}): Momentum {
  const friction = o.friction ?? 4;
  const omega = o.stiffness ?? 14;
  const min = o.min ?? -Infinity, max = o.max ?? Infinity;
  const restDistance = o.restDistance ?? 1e-3;
  const restSpeed = o.restSpeed ?? 1e-2;
  const maxSpeed = o.maxSpeed ?? Infinity;
  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  let value = clamp(o.value ?? 0);
  let velocity = 0;
  let mode: Mode = { kind: "rest" };
  let samples: { v: number; t: number }[] = [];

  function nearestSnap(v: number): number | null {
    if (!o.snaps) return null;
    if (typeof o.snaps === "function") return o.snaps(v);
    let best: number | null = null;
    for (const s of o.snaps) {
      const c = o.period ? s + Math.round((v - s) / o.period) * o.period : s;
      if (best === null || Math.abs(c - v) < Math.abs(best - v)) best = c;
    }
    return best;
  }

  function springTo(target: number, v0: number) {
    mode = { kind: "spring", target, x0: value - target, v0, t: 0 };
    velocity = v0;
    settleIfDone();
  }

  function fling(v: number) {
    const v0 = Math.max(-maxSpeed, Math.min(maxSpeed, v));
    const projected = value + v0 / friction;
    const bounded = clamp(projected);
    const snap = nearestSnap(bounded);
    const near = snap !== null && Math.abs(snap - bounded) <= (o.snapRadius ?? Infinity);
    if (!near) return coast(v0, friction, projected);
    const target = clamp(snap);
    // A limit in the way is an end stop: keep the natural friction and run into it.
    const decay = bounded !== projected && target === bounded ? friction : v0 / (target - value);
    if (decay > friction * 0.6 && decay < friction * 1.7) coast(v0, decay, target);
    else springTo(target, v0);
  }

  function coast(v0: number, decay: number, target: number) {
    mode = { kind: "coast", from: value, target, v0, decay, t: 0 };
    velocity = v0;
    settleIfDone();
  }

  function settleIfDone() {
    if (mode.kind === "spring" && Math.abs(value - mode.target) < restDistance && Math.abs(velocity) < restSpeed) {
      value = mode.target; velocity = 0; mode = { kind: "rest" };
    } else if (mode.kind === "coast" && Math.abs(velocity) < restSpeed && Math.abs(velocity / mode.decay) < restDistance) {
      value = clamp(mode.target); velocity = 0; mode = { kind: "rest" };
    }
  }

  return {
    get value() { return value; },
    get velocity() { return velocity; },
    get settled() { return mode.kind === "rest"; },
    get target() {
      if (mode.kind === "spring") return mode.target;
      return mode.kind === "coast" ? clamp(mode.target) : value;
    },
    grab(t) { mode = { kind: "drag" }; velocity = 0; samples = [{ v: value, t }]; },
    drag(v, t) {
      value = clamp(v);
      samples.push({ v: value, t });
      while (samples.length > 2 && t - samples[0].t > WINDOW_MS) samples.shift();
    },
    release(t) {
      const recent = samples.filter((s) => t - s.t <= WINDOW_MS);
      const a = recent[0], b = recent[recent.length - 1];
      samples = [];
      fling(a && b && b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * 1000 : 0);
    },
    fling,
    animateTo(target) { springTo(clamp(target), mode.kind === "drag" ? 0 : velocity); },
    set(v) { value = clamp(v); velocity = 0; mode = { kind: "rest" }; },
    step(dt) {
      if (dt <= 0) return value;
      if (mode.kind === "coast") {
        mode.t += dt;
        const k = Math.exp(-mode.decay * mode.t);
        value = mode.from + (mode.v0 / mode.decay) * (1 - k);
        velocity = mode.v0 * k;
      } else if (mode.kind === "spring") {
        mode.t += dt;
        const b = mode.v0 + omega * mode.x0;
        const k = Math.exp(-omega * mode.t);
        value = mode.target + (mode.x0 + b * mode.t) * k;
        velocity = (b - omega * (mode.x0 + b * mode.t)) * k;
      }
      if (value < min || value > max) { value = clamp(value); velocity = 0; mode = { kind: "rest" }; }
      settleIfDone();
      return value;
    },
  };
}
