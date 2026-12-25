import { createGlide } from "./wardrobe/spring";

/**
 * The Fit Check turn: the interface steps back, one slow full turn that starts and stops softly, then the summary arrives while it settles.
 * One clock in ms. A drag takes over at once and keeps the speed (hand it to the stage's momentum); the summary then comes without waiting.
 */
export const fitCheckMs = { stepBack: 320, turnAt: 240, turn: 6000, summaryBefore: 700, summary: 420, /** reduced motion, for each view */ view: 1400, fade: 180 } as const;
const TAU = 2 * Math.PI;
/** Share of the turn spent gathering speed, and again losing it. Between them it turns evenly, so every side gets the same look. */
const RAMP = 0.22;

/** 0..1 with no jerk at the ends and a steady middle: the integral of a smoothstep, a plateau and a smoothstep back. */
export function turnShare(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const v = 1 / (1 - RAMP), rise = (x: number) => { const s = x / RAMP; return v * RAMP * (s ** 3 - s ** 4 / 2); };
  if (u < RAMP) return rise(u);
  if (u > 1 - RAMP) return 1 - rise(1 - u);
  return v * (u - RAMP / 2);
}
export const fitCheckLength = (reduced = false) => (reduced ? 3 * fitCheckMs.view + fitCheckMs.summary : fitCheckMs.turnAt + fitCheckMs.turn);

export type FitView = "front" | "side" | "back";
export interface FitCheckPose {
  /** Opacity of the studio's controls. */ controls: number;
  /** Radians to add to the yaw at the start. Ends on a full turn, the same way round. */ yaw: number;
  /** Reduced motion: the view to show, set without turning. Otherwise null. */ view: FitView | null;
  /** Multiply over the canvas: 1, except while the views change under reduced motion. */ veil: number;
  summary: number;
}
const part = (t: number, start: number, length: number) => Math.min(1, Math.max(0, (t - start) / length));
const soft = (x: number) => x * x * (3 - 2 * x);

export function fitCheckPose(t: number, reduced = false): FitCheckPose {
  const controls = 1 - soft(part(t, 0, fitCheckMs.stepBack));
  if (reduced) {
    const { view, fade } = fitCheckMs, i = Math.min(2, Math.max(0, Math.floor(t / view)));
    // The view changes at the dimmest moment, half a fade on either side of it. It ends on the front again with the summary.
    const last = t >= 3 * view, near = Math.min(...[1, 2, 3].map((k) => Math.abs(t - k * view)));
    return { controls, yaw: 0, view: last ? "front" : (["front", "side", "back"] as const)[i], veil: Math.min(1, near / fade), summary: soft(part(t, 3 * view, fitCheckMs.summary)) };
  }
  const end = fitCheckMs.turnAt + fitCheckMs.turn;
  return { controls, yaw: TAU * turnShare(part(t, fitCheckMs.turnAt, fitCheckMs.turn)), view: null, veil: 1, summary: soft(part(t, end - fitCheckMs.summaryBefore, fitCheckMs.summary)) };
}

export interface FitCheck {
  readonly pose: Readonly<FitCheckPose>;
  /** Radians per second. Hand it to createMomentum().fling when a drag or a key takes over. */ readonly velocity: number;
  readonly state: "idle" | "turning" | "taken" | "done";
  start(): void;
  /** A finger, key or press on the stage: it lets go of the mannequin now and brings the summary. */ takeOver(): void;
  /** Close the summary: the controls come back. */ close(): void;
  step(dtSeconds: number): void;
}
export function createFitCheck(reduced: () => boolean = () => false): FitCheck {
  const still: FitCheckPose = { controls: 1, yaw: 0, view: null, veil: 1, summary: 0 };
  const controls = createGlide(1, fitCheckMs.stepBack), summary = createGlide(0, fitCheckMs.summary);
  let state: FitCheck["state"] = "idle", t = 0, calm = false, pose = still, velocity = 0;
  return {
    get pose() { return pose; }, get velocity() { return velocity; }, get state() { return state; },
    start() { if (state === "turning") return; state = "turning"; t = 0; calm = reduced(); controls.to(0); summary.to(0); pose = { ...still, controls: controls.value, summary: summary.value, view: calm ? "front" : null }; },
    takeOver() { if (state !== "turning") return; state = "taken"; velocity = 0; summary.to(1); pose = { ...pose, veil: 1 }; },
    close() { state = "idle"; velocity = 0; summary.to(0); controls.to(1); pose = { ...still, controls: controls.value, summary: summary.value }; },
    step(dt) {
      if (dt <= 0) return;
      controls.step(dt); summary.step(dt);
      if (state === "turning") {
        t += dt * 1000;
        const next = fitCheckPose(t, calm);
        velocity = (next.yaw - pose.yaw) / dt; pose = next;
        if (next.summary > 0) summary.to(1);
        if (t >= fitCheckLength(calm)) { state = "done"; velocity = 0; }
      }
      pose = { ...pose, controls: controls.value, summary: summary.value };
    },
  };
}
