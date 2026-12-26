import { bezier } from "../bezier";
import { durationMs, ease as curves } from "../tokens";
import { browserClock, createDriver, type Clock, type Driver } from "./driver";

/** A sequence is a table: for every channel, when it starts, how long it takes, and between which values. */
export interface Segment { at: number; ms: number; from: number; to: number; ease?: keyof typeof curves }
export interface Track { /** Something travels: under reduced motion it is simply there. The rest fades. */ moves?: true; parts: readonly Segment[] }
export interface Timeline<C extends string = string> { ms: number; tracks: Record<C, Track> }
export type Values<C extends string = string> = Record<C, number>;

const shape = { out: bezier(curves.out), in: bezier(curves.in), inOut: bezier(curves.inOut) };
/** docs/RUNWAY_DESIGN.md: every sequence becomes one short cross-fade. */
export const reducedMs = 200;
export const lengthOf = (l: Timeline, reduced = false) => (reduced ? reducedMs : l.ms);

export function sample<C extends string>(line: Timeline<C>, t: number, reduced = false): Values<C> {
  const out = {} as Values<C>;
  for (const name in line.tracks) {
    const { parts, moves } = line.tracks[name], first = parts[0].from, last = parts[parts.length - 1].to;
    if (reduced) { const p = Math.min(1, Math.max(0, t / reducedMs)); out[name] = moves ? (t > 0 ? last : first) : first + (last - first) * p; continue; }
    let v = first;
    for (const s of parts) if (t >= s.at) v = s.from + (s.to - s.from) * shape[s.ease ?? "out"]((t - s.at) / s.ms);
    out[name] = v;
  }
  return out;
}

export interface PlayerOptions { reduced?: () => boolean; clock?: Clock }
export interface Player extends Pick<Driver, "drive" | "tick"> {
  /** Starts a sequence. If another is running, its values blend over instead of jumping. `done` runs at the end, not when interrupted. */
  play(line: Timeline, done?: () => void): void;
  /** Runs the present sequence back from where it is (or turns it round again). `ms`: how long the whole way takes. `done` runs when it is there. */ reverse(done?: () => void, ms?: number): void;
  /** Clothes still loading: the clock waits. */ hold(wait: boolean): void;
  /** To the end now (the start, if it runs backwards), and `done`. */ skip(): void;
  /** Freezes; `done` does not run. */ stop(): void;
  readonly playing: boolean;
}
const BLEND = durationMs.control;

/** `apply` gets every value of every sequence played so far, once per frame while one runs. Read them, do not keep the object. */
export function createPlayer(apply: (v: Values) => void, o: PlayerOptions = {}): Player {
  const values: Values = {};
  let line: Timeline | null = null, t = 0, way: 1 | -1 = 1, still = false, playing = false, waiting = false, since = 0, rate = 1;
  let shift: Values = {};
  let done: (() => void) | undefined;

  function draw() {
    if (!line) return;
    const now = sample(line, t, still), left = 1 - shape.out(since / BLEND);
    for (const name in now) values[name] = now[name] + (shift[name] ?? 0) * left;
    apply(values);
  }
  function finish() {
    if (!line || !playing) return;
    t = way > 0 ? lengthOf(line, still) : 0; shift = {}; playing = false;
    driver.stop(); draw();
    const f = done; done = undefined; f?.();
  }
  const driver = createDriver((dt) => {
    if (!line || !playing || waiting) return false;
    t += dt * way * rate; since += dt;
    if (way > 0 ? t >= lengthOf(line, still) : t <= 0) { finish(); return playing; }
    draw();
    return true;
  }, o.clock ?? browserClock);

  return {
    drive: driver.drive, tick: driver.tick,
    get playing() { return playing; },
    play(next, f) {
      still = o.reduced?.() ?? false; line = next; t = 0; way = 1; since = 0; done = f; playing = true; waiting = false; rate = 1; shift = {};
      const from = sample(next, 0, still);
      for (const name in from) if (name in values) shift[name] = values[name] - from[name];
      draw(); driver.wake();
    },
    reverse(f, ms) {
      if (!line) return;
      way = way > 0 ? -1 : 1; done = f; playing = true; waiting = false; rate = ms && !still ? line.ms / ms : 1;
      driver.wake();
    },
    hold(w) { waiting = w; if (!w && playing) driver.wake(); },
    skip: finish,
    stop() { playing = false; done = undefined; driver.stop(); },
  };
}

/** Any press, key, wheel or touch ends the sequence, and still does its own work. Returns the undo. */
export function skipOnInput(player: Player): () => void {
  const inputs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  const off = () => { for (const i of inputs) removeEventListener(i, skip, true); };
  const skip = () => { off(); player.skip(); };
  for (const i of inputs) addEventListener(i, skip, { capture: true, passive: true });
  return off;
}
