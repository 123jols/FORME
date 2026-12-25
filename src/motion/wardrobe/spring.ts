/** Exact solution of x'' = -w2 (x - target) - 2 z w x' over one step, for a target that is constant in the step. */
export interface Spring { x: number; v: number }

export function stepSpring(s: Spring, target: number, omega: number, zeta: number, dt: number): void {
  if (dt <= 0) return;
  const d = s.x - target;
  if (zeta >= 0.9999) {
    const b = s.v + omega * d, k = Math.exp(-omega * dt);
    s.x = target + (d + b * dt) * k;
    s.v = (b - omega * (d + b * dt)) * k;
    return;
  }
  const r = zeta * omega, w = omega * Math.sqrt(1 - zeta * zeta);
  const k = Math.exp(-r * dt), c = Math.cos(w * dt), n = Math.sin(w * dt);
  const b = (s.v + r * d) / w;
  s.x = target + k * (d * c + b * n);
  s.v = k * (s.v * c - (r * b + w * d) * n);
}

/** Angular frequency that settles to 2 percent in `ms`. */
export const omegaFor = (ms: number, zeta: number) => (zeta >= 0.9999 ? 5.83 : 3.91 / zeta) / (ms / 1000);

/**
 * A value that travels to its target in a fixed time with no jerk at either end. Retarget at any moment:
 * it carries its position and speed over, so nothing jumps and nothing queues.
 */
export interface Glide {
  readonly value: number; readonly velocity: number; readonly target: number; readonly settled: boolean;
  /** velocity: replaces the speed it carries over, e.g. a throw. */ to(target: number, ms?: number, velocity?: number): void;
  set(value: number): void;
  /** Returns the new value. */ step(dtSeconds: number): number;
}

export function createGlide(value: number, defaultMs: number): Glide {
  let target = value, from = value, v0 = 0, velocity = 0, t = 0, T = 0;
  return {
    get value() { return value; },
    get velocity() { return velocity; },
    get target() { return target; },
    get settled() { return T === 0; },
    to(next, ms = defaultMs, speed) {
      if (next === target && speed === undefined) return;
      if (speed !== undefined) velocity = speed;
      if (ms <= 0) { this.set(next); return; }
      target = next; from = value; v0 = velocity; t = 0; T = ms / 1000;
    },
    set(next) { value = target = from = next; velocity = v0 = t = T = 0; },
    step(dt) {
      if (T === 0 || dt <= 0) return value;
      t += dt;
      if (t >= T) { value = target; velocity = 0; T = 0; return value; }
      const u = t / T, d = target - from, m = v0 * T;
      const u2 = u * u, u3 = u2 * u;
      value = from + m * u + (10 * d - 6 * m) * u3 + (8 * m - 15 * d) * u3 * u + (6 * d - 3 * m) * u3 * u2;
      velocity = (m + 3 * (10 * d - 6 * m) * u2 + 4 * (8 * m - 15 * d) * u3 + 5 * (6 * d - 3 * m) * u2 * u2) / T;
      return value;
    },
  };
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Exact at both ends. */
export const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;
/** 0 before a, 1 after b, smooth between. Slices one progress value into overlapping beats. */
export const beat = (p: number, a: number, b: number) => { const t = clamp01((p - a) / (b - a)); return t * t * (3 - 2 * t); };
