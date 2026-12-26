import { browserClock, createDriver, type Clock, type Driver } from "./driver";
import { blankPlace, placeInto, type Place, type RunwayLayout, type RunwayStage } from "./place";
import { mixInto, type TintMix } from "./tint";
import { reducedMs } from "./timeline";
import { createTurn, nearestTurn, wrap, type TurnOptions } from "./turn";

export interface RunwayFrame {
  /** In places, unbounded. */ turn: number;
  /** The look nearest the front. */ front: number;
  /** Nothing moves: the live body may stand in for the front picture. */ resting: boolean;
  /** Opacity of all figures. Leaves 1 only under reduced motion, where looks change by a short fade. */ fade: number;
  /** Background, by angle: for applyTint and tintInto. */ mix: TintMix;
  /** By look index. The same objects every frame: read them, do not keep them. */ places: Place[];
}
/** Changes only a few times per movement; safe for React. */
export interface RunwayState {
  /** Nearest the front now: for the name and number. */ front: number;
  /** Where it will stop: for the selector. */ chosen: number;
  resting: boolean;
  /** `off`: no pause button (reduced motion, never started, or somebody touched the runway). */ idle: "off" | "running" | "paused";
}
export interface Timers { set(f: () => void, ms: number): number; clear(id: number): void }
export interface RunwayOptions extends Omit<TurnOptions, "count" | "driftSpeed"> {
  layout: RunwayLayout;
  start?: number;
  /** Idle turning: how long after it is asked for, and how fast. */ idle?: { afterMs: number; degreesPerSecond: number };
  reduced?: () => boolean;
  clock?: Clock; timers?: Timers;
}

export interface Runway extends Pick<Driver, "drive" | "tick"> {
  state(): RunwayState;
  /** For useSyncExternalStore. */ subscribe(f: () => void): () => void;
  /** Called at once and then once per frame while something moves. */ onFrame(f: (frame: RunwayFrame) => void): () => void;
  /** To a look, the shortest way. */ go(index: number): void;
  next(): void;
  previous(): void;
  grab(timeMs: number): void;
  /** Places moved since grab (or since the last `grab` while held); finger left is positive. */ drag(places: number, timeMs: number): void;
  release(timeMs: number): void;
  /** First-time visitors only, after the opening. Any touch or choice ends it for good; under reduced motion it never starts. */ startIdle(): void;
  /** Settles on the nearest look. */ pauseIdle(): void;
  resumeIdle(): void;
  setLayout(layout: RunwayLayout): void;
  /** From the timelines. */ setStage(stage: Partial<RunwayStage>): void;
  setVisible(visible: boolean): void;
  /** The reduced-motion setting changed. */ refresh(): void;
  layout(): RunwayLayout;
  dispose(): void;
}

const browserTimers: Timers = { set: (f, ms) => window.setTimeout(f, ms), clear: (id) => window.clearTimeout(id) };
const HALF_FADE = reducedMs / 2;

export function createRunway(o: RunwayOptions): Runway {
  const count = o.layout.count;
  const reduced = o.reduced ?? (() => false);
  const timers = o.timers ?? browserTimers;
  const idleTime = o.idle ?? { afterMs: 2500, degreesPerSecond: 4 };
  const maxPass = o.maxPass ?? Math.max(1, Math.min(3, Math.floor(count / 3)));
  const turn = createTurn({ ...o, count, maxPass, driftSpeed: (idleTime.degreesPerSecond * count) / 360 }, wrap(o.start ?? 0, count));

  let layout = o.layout;
  const stage: RunwayStage = { leave: 0, near: 1, far: 1 };
  let idle: RunwayState["idle"] = "off", touched = false, visible = true;
  let timer: number | null = null;
  let grabbedAt = 0;
  /** Reduced motion: out until HALF_FADE, the change, in again. `to` null: only coming back in. */
  let fade: { t: number; to: number | null } | null = null;

  const frame: RunwayFrame = { turn: 0, front: 0, resting: true, fade: 1, mix: { from: 0, to: 0, amount: 0 }, places: Array.from({ length: count }, (_, i) => blankPlace(i)) };
  const frames = new Set<(f: RunwayFrame) => void>(), listeners = new Set<() => void>();
  const target = () => fade?.to ?? turn.target;
  // A finger that only presses, or starts to scroll the page, has not moved anything.
  const resting = () => !fade && (turn.mode === "rest" || turn.mode === "held") && Math.abs(turn.value - turn.target) < 1e-6;
  const read = (): RunwayState => ({ front: wrap(Math.round(turn.value), count), chosen: wrap(target(), count), resting: resting(), idle: reduced() ? "off" : idle });
  let state = read();

  function compute() {
    frame.turn = turn.value;
    frame.front = wrap(Math.round(turn.value), count);
    frame.resting = resting();
    frame.fade = fade ? Math.abs(1 - fade.t / HALF_FADE) : 1;
    mixInto(frame.mix, turn.value, count);
    for (const p of frame.places) placeInto(p, turn.value, layout, stage);
    return frame;
  }
  function publish() {
    const s = read();
    if (s.front !== state.front || s.chosen !== state.chosen || s.resting !== state.resting || s.idle !== state.idle) { state = s; listeners.forEach((f) => f()); }
    plan();
  }

  const driver = createDriver((dt) => {
    turn.step(dt);
    if (fade) {
      const before = fade.t < HALF_FADE;
      fade.t += dt;
      if (before && fade.t >= HALF_FADE) { fade.t = HALF_FADE; if (fade.to !== null) turn.set(fade.to); fade.to = null; }
      if (fade.t >= HALF_FADE * 2) fade = null;
    }
    compute();
    frames.forEach((f) => f(frame));
    publish();
    return turn.mode === "glide" || turn.mode === "drift" || fade !== null;
  }, o.clock ?? browserClock);

  const changed = () => { publish(); if (visible) driver.wake(); };

  /** One timer before idle turning starts, no frames. */
  function plan() {
    const wanted = idle === "running" && visible && resting() && !reduced();
    if (!wanted) { if (timer !== null) timers.clear(timer); timer = null; return; }
    timer ??= timers.set(() => { timer = null; if (idle === "running" && visible && resting() && !reduced()) { turn.drift(); changed(); } }, idleTime.afterMs);
  }
  function touch() { touched = true; idle = "off"; }

  function moveTo(to: number) {
    if (!reduced()) { if (turn.mode !== "glide" || turn.target !== to) turn.glideTo(to); return; }
    if (Math.abs(to - turn.value) < 1e-6 && turn.mode === "rest") { if (fade) fade.to = null; return; }
    // Past the change it turns back from the opacity it has.
    fade = { t: fade ? Math.min(fade.t, 2 * HALF_FADE - fade.t) : 0, to };
  }
  const land = () => { const to = target(); fade = null; turn.set(to); };
  function stepBy(way: 1 | -1) {
    touch();
    const to = target() + way;
    // A held-down arrow key walks round; it does not wind up a spin.
    if (Math.abs(to - turn.value) <= maxPass + 1) moveTo(to);
    changed();
  }

  return {
    drive: driver.drive, tick: driver.tick,
    state: () => state,
    subscribe(f) { listeners.add(f); return () => { listeners.delete(f); }; },
    onFrame(f) { frames.add(f); f(compute()); return () => { frames.delete(f); }; },
    go(index) { touch(); moveTo(nearestTurn(wrap(index, count), turn.value, count)); changed(); },
    next: () => stepBy(1),
    previous: () => stepBy(-1),
    grab(t) {
      touch();
      if (fade) fade = { t: Math.max(fade.t, 2 * HALF_FADE - fade.t), to: null };
      turn.grab(t); grabbedAt = turn.value;
      changed();
    },
    drag(places, t) { if (turn.mode !== "held") return; turn.drag(grabbedAt + places, t); changed(); },
    release(t) {
      if (turn.mode !== "held") return;
      if (reduced() && Math.abs(turn.value - turn.target) > 1e-6) { fade = { t: 0, to: turn.target }; } else turn.release(t);
      changed();
    },
    startIdle() { if (touched || idle !== "off" || reduced()) return; idle = "running"; publish(); },
    pauseIdle() { if (idle !== "running") return; idle = "paused"; if (turn.mode === "drift") moveTo(turn.target); changed(); },
    resumeIdle() { if (idle !== "paused" || reduced()) return; idle = "running"; publish(); },
    setLayout(l) { if (l.count !== count) throw new Error("A runway keeps its number of places; make a new one."); layout = l; changed(); },
    setStage(s) { Object.assign(stage, s); changed(); },
    setVisible(v) {
      if (v === visible) return;
      if (!v) { land(); visible = false; driver.stop(); publish(); return; }
      visible = true; changed();
    },
    refresh() { if (reduced() && (turn.mode === "glide" || turn.mode === "drift")) land(); else if (!reduced() && fade) land(); changed(); },
    layout: () => layout,
    dispose() { if (timer !== null) timers.clear(timer); timer = null; idle = "off"; visible = false; driver.stop(); frames.clear(); listeners.clear(); },
  };
}
