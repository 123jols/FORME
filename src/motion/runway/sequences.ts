import type { Segment, Timeline, Track } from "./timeline";

const part = (at: number, end: number, from: number, to: number, ease?: Segment["ease"]): Track => ({ parts: [{ at, ms: end - at, from, to, ease }] });
const travel = (at: number, end: number, from: number, to: number, ease?: Segment["ease"]): Track => ({ ...part(at, end, from, to, ease), moves: true });

/**
 * Times: docs/RUNWAY_DESIGN.md, Transitions. Channels are 0..1 unless noted. `leave`, `near` and `far` go to runway.setStage;
 * `camera` counts from the framing before to the framing after; `...Shift` is times the pixels of the design; the rest is opacity or strength.
 */

/** Get Started, once. The pairs come 12 degrees along the curve into place, the near pair first. */
export const openingLine: Timeline<"light" | "front" | "leave" | "near" | "far" | "word" | "controls"> = {
  ms: 1100,
  tracks: {
    light: part(0, 300, 0, 1), front: part(100, 700, 0, 1), leave: travel(300, 900, 0.2, 0), near: part(300, 700, 0, 1), far: part(500, 900, 0, 1),
    word: part(500, 900, 0, 1), controls: part(700, 1100, 0, 1),
  },
};
/** Get Started or Sign in. Back: `player.reverse(done, getStartedBackMs)`. */
export const getStartedLine: Timeline<"controls" | "leave" | "near" | "far" | "word" | "camera" | "form" | "formShift"> = {
  ms: 900,
  tracks: {
    controls: part(0, 220, 1, 0, "in"), leave: travel(0, 560, 0, 1, "in"), near: part(0, 480, 1, 0, "in"), far: part(0, 480, 1, 0, "in"), word: part(0, 320, 1, 0, "in"),
    camera: travel(120, 860, 0, 1, "inOut"), form: part(560, 900, 0, 1), formShift: travel(560, 900, 1, 0),
  },
};
export const getStartedBackMs = 600;
/** Between two steps. `text` is the old words, `next` the new; `nextShift` times 8 px in the direction of travel; `stage` for tint and framing. */
export const stepLine: Timeline<"text" | "next" | "nextShift" | "stage"> = {
  ms: 420,
  tracks: { text: part(0, 140, 1, 0, "in"), next: part(160, 380, 0, 1), nextShift: travel(160, 380, 1, 0), stage: travel(0, 420, 0, 1, "inOut") },
};
/** Step 1 to 2, after or with stepLine: the clothes go, then the other two mannequins walk in along the curve. */
export const chooserLine: Timeline<"clothes" | "leave" | "near" | "far"> = {
  ms: 1020,
  tracks: { clothes: part(0, 420, 1, 0, "inOut"), leave: travel(420, 1020, 1, 0), near: part(420, 800, 0, 1), far: part(420, 800, 0, 1) },
};
/** Meet your FORME. `orbit` is in degrees: out to -35 while it is dressed, over to +20, back to the front. */
export const revealLine: Timeline<"light" | "bottom" | "top" | "outer" | "shoes" | "accessories" | "orbit" | "words"> = {
  ms: 3000,
  tracks: {
    light: part(0, 400, 0, 1), top: part(300, 700, 0, 1), bottom: part(600, 1000, 0, 1), outer: part(900, 1300, 0, 1), shoes: part(1200, 1600, 0, 1), accessories: part(1200, 1600, 0, 1),
    orbit: { moves: true, parts: [{ at: 200, ms: 1200, from: 0, to: -35, ease: "inOut" }, { at: 1400, ms: 750, from: -35, to: 20, ease: "inOut" }, { at: 2150, ms: 550, from: 20, to: 0, ease: "inOut" }] },
    words: part(2600, 3000, 0, 1),
  },
};
/** Enter FORME, and signed in: the same live figure moves to its place in Home. */
export const enterLine: Timeline<"words" | "camera" | "home"> = {
  ms: 700,
  tracks: { words: part(0, 200, 1, 0, "in"), camera: travel(0, 700, 0, 1, "inOut"), home: part(420, 700, 0, 1) },
};
