import type { Vec3 } from "./carry";
import { beat, clamp01, createGlide, mix, type Glide } from "./spring";
import { wardrobeMs } from "./timing";

export interface Placement extends Vec3 { yaw: number }
export interface WearPose extends Placement {
  /** Morph weight: 1 on the hanger, 0 on the body. */ hang: number;
  /** Metres to push vertices out along their normals, so it closes onto the body instead of cutting through it. */ inflate: number;
  /** Fade the hanger itself. */ hanger: number; opacity: number;
}

const EASE = 0.028;

/**
 * Hanger to body along one path: out in front of the body, across, then back onto it while `hang` runs out.
 * p from createWear().progress. The garment coming off uses unwearPose with the same p.
 */
export function wearPose(p: number, from: Placement, body: Placement, reduced = false): WearPose {
  if (reduced) {
    const on = p >= 0.5, at = on ? body : from;
    return { ...pick(at), hang: on ? 0 : 1, inflate: 0, hanger: on ? 0 : 1, opacity: Math.abs(2 * clamp01(p) - 1) };
  }
  const across = beat(p, 0, 0.72), front = beat(p, 0, 0.35) * (1 - beat(p, 0.5, 0.92));
  return {
    x: mix(from.x, body.x, across), y: mix(from.y, body.y, across) + 0.03 * front,
    z: mix(from.z, body.z, beat(p, 0.45, 0.92)) + 0.16 * front,
    yaw: mix(from.yaw, body.yaw, beat(p, 0.05, 0.75)),
    hang: 1 - beat(p, 0.34, 0.94), inflate: EASE * beat(p, 0.2, 0.5) * (1 - beat(p, 0.7, 1)),
    hanger: 1 - beat(p, 0.12, 0.36), opacity: 1,
  };
}

/** The previous garment: clears the body before the new one lands (gone from it by p = 0.55), then returns to its hook. */
export function unwearPose(p: number, body: Placement, home: Placement, reduced = false): WearPose {
  if (reduced) return wearPose(1 - p, home, body, true);
  return wearPose(1 - clamp01(p / 0.86), home, body);
}

const pick = (a: Placement): Placement => ({ x: a.x, y: a.y, z: a.z, yaw: a.yaw });

export interface Wear {
  readonly progress: number;
  /** 0..1 pulse for the shader after landing: folds drop into place over 900 ms. Multiply your fold or sway amplitude by it. */
  readonly settle: number;
  readonly settled: boolean;
  /** Start, or turn round halfway: dress() and undo() can alternate at any moment. */ dress(): void; undo(): void;
  step(dtSeconds: number): void;
}

export function createWear(reduced: () => boolean = () => false): Wear {
  const p: Glide = createGlide(0, wardrobeMs.wear), fold = createGlide(0, 900);
  let landed = false;
  const go = (v: number) => p.to(v, reduced() ? wardrobeMs.fade : wardrobeMs.wear);
  return {
    get progress() { return p.value; },
    get settle() { return fold.value; },
    get settled() { return p.settled && fold.settled; },
    dress() { go(1); landed = false; },
    undo() { go(0); landed = true; },
    step(dt) {
      p.step(dt); fold.step(dt);
      if (!landed && p.target === 1 && p.value > 0.86) {
        landed = true;
        if (!reduced()) { fold.set(1); fold.to(0); }
      }
    },
  };
}
