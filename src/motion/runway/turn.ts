/**
 * The one number that turns the runway, counted in places: 0 is the first look in front, 1 the second, and so on
 * without end both ways. Pure and closed-form, so 30, 60 and 120 Hz give the same path.
 *
 * `createMomentum` is not used here: it settles by friction, in whatever time that takes. The runway has to land
 * within 450-700 ms, so every movement is one quintic that starts with the present speed and arrives with none.
 */
export interface TurnOptions {
  /** How many looks stand on the curve. */ count: number;
  /** Landing after a throw, ms: for under a quarter place, and for one place or more. */ snapMs?: readonly [number, number];
  /** After a press, arrow or key, ms: one place, and more. */ pressMs?: readonly [number, number];
  /** Turning by itself, places per second. */ driftSpeed?: number;
  /** Seconds a throw would carry on before it picks its place. Higher throws further. */ carry?: number;
  /** Most looks one throw can pass. Default 3, or fewer on a small runway. */ maxPass?: number;
}
export interface Glide { from: number; to: number; v0: number; ms: number; t: number }

/** Up to this start speed (as a share of distance / time) the quintic never passes its end. */
const NO_OVERSHOOT = 2.5;
/** Only movement this recent counts as the throw, so holding still before lifting means no throw. */
const WINDOW_MS = 80;

export const wrap = (i: number, count: number) => ((i % count) + count) % count;
/** The unbounded place nearest to `turn` that shows look `index`: the shortest way round. */
export const nearestTurn = (index: number, turn: number, count: number) => index + Math.round((turn - index) / count) * count;

export function glideAt(g: Glide): { value: number; velocity: number } {
  const s = Math.min(1, g.t / g.ms), d = g.to - g.from, T = g.ms / 1000, r = g.v0 * T;
  if (s >= 1) return { value: g.to, velocity: 0 };
  const s2 = s * s, s3 = s2 * s;
  return {
    value: g.from + r * s + s3 * (10 * d - 6 * r + s * (8 * r - 15 * d + s * (6 * d - 3 * r))),
    velocity: ((1 - s) ** 2 * (r + 2 * r * s + (30 * d - 15 * r) * s2)) / T,
  };
}

export interface Turn {
  readonly value: number;
  /** Places per second. */ readonly velocity: number;
  /** Where it will stop. While held: the nearest place. */ readonly target: number;
  readonly mode: "rest" | "held" | "glide" | "drift";
  grab(timeMs: number): void;
  drag(value: number, timeMs: number): void;
  release(timeMs: number): void;
  /** Goes to an unbounded place, keeping the present speed. */ glideTo(target: number): void;
  /** Turns slowly by itself until something else happens. */ drift(): void;
  set(value: number): void;
  step(dtMs: number): void;
}

/** Drifting takes this long to get going, seconds. */
const DRIFT_IN = 0.6;

export function createTurn(o: TurnOptions, first = 0): Turn {
  const [shortest, longest] = o.snapMs ?? [450, 700];
  const carry = o.carry ?? 0.25;
  const maxPass = Math.max(1, o.maxPass ?? Math.min(3, Math.floor(o.count / 3)));
  const [onePlace, morePlaces] = o.pressMs ?? [600, 700];
  const driftSpeed = o.driftSpeed ?? 0.1;

  let value = first, velocity = 0;
  let mode: Turn["mode"] = "rest";
  let glide: Glide | null = null;
  let drift = { from: 0, t: 0 };
  let samples: { v: number; t: number }[] = [];

  function rest(at: number) { value = wrap(at, o.count); velocity = 0; mode = "rest"; glide = null; }

  function start(to: number, natural: number) {
    const d = Math.abs(to - value);
    if (d < 1e-6 && Math.abs(velocity) < 1e-3) return rest(to);
    let ms = natural;
    if (velocity * (to - value) > 0) ms = Math.max(shortest, Math.min(ms, (NO_OVERSHOOT * d * 1000) / Math.abs(velocity)));
    glide = { from: value, to, v0: velocity, ms, t: 0 };
    mode = "glide";
  }

  return {
    get value() { return value; },
    get velocity() { return velocity; },
    get target() { return glide ? glide.to : Math.round(value); },
    get mode() { return mode; },
    grab(t) { mode = "held"; glide = null; velocity = 0; samples = [{ v: value, t }]; },
    drag(v, t) {
      if (mode !== "held") return;
      value = v;
      samples.push({ v, t });
      while (samples.length > 2 && t - samples[0].t > WINDOW_MS) samples.shift();
    },
    release(t) {
      if (mode !== "held") return;
      const recent = samples.filter((s) => t - s.t <= WINDOW_MS);
      const a = recent[0], b = recent[recent.length - 1];
      const v = a && b && b.t > a.t ? ((b.v - a.v) / (b.t - a.t)) * 1000 : 0;
      samples = [];
      const way = Math.sign(v), furthest = Math.round(value) + way * maxPass;
      const need = (Math.abs(v) * shortest) / 1000 / NO_OVERSHOOT;
      let to = Math.round(value + v * carry);
      const ahead = () => (to - value) * way;
      // Too close to stop at without swinging past: take the next one along. A slow drag that lifts right on a place stays there.
      if (Math.abs(v) > 1 && ahead() < need) to = way > 0 ? Math.ceil(value + need) : Math.floor(value - need);
      if ((to - furthest) * way > 0) to = furthest;
      velocity = ahead() >= 0 && ahead() < need ? (v * ahead()) / need : v;
      start(to, shortest + (longest - shortest) * Math.min(1, Math.max(0, (Math.abs(to - value) - 0.25) / 0.75)));
    },
    glideTo(to) {
      const d = Math.abs(to - value);
      start(to, d > 1.5 ? morePlaces : shortest + (onePlace - shortest) * Math.min(1, d));
    },
    drift() { mode = "drift"; glide = null; velocity = 0; drift = { from: value, t: 0 }; },
    set: rest,
    step(dt) {
      if (mode === "drift") {
        drift.t += dt / 1000;
        const k = Math.exp(-drift.t / DRIFT_IN);
        value = drift.from + driftSpeed * (drift.t - DRIFT_IN * (1 - k));
        velocity = driftSpeed * (1 - k);
      }
      if (!glide || dt <= 0) return;
      glide.t += dt;
      if (glide.t >= glide.ms) return rest(glide.to);
      ({ value, velocity } = glideAt(glide));
    },
  };
}
