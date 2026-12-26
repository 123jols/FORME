import type { BodyModel, PoseId } from "@/contracts";
import type { ArmSpec, LegSpec, PoseSpec, V3 } from "./solve";

/** An arm that hangs with a soft elbow, clear of hip and jacket. */
const hang: ArmSpec = { at: "hipSide", offset: [0.07, 0.018, 0.03], elbow: [0.25, 0, -1], hand: [-6, 14, 4], curl: 0.42 };
/** Wrist at the pocket opening, hand along the front of the thigh. */
const pocket: ArmSpec = { at: "pocket", offset: [0.026, 0.035, 0.012], elbow: [1, 0.05, -0.75], hand: [16, 10, 6], curl: 0.2 };

export const POSES: Record<PoseId, PoseSpec> = {
  pocket: {
    pelvis: [0.018, 0, 0], hips: [0, 0, -1.6], spine: [1, 2, 2.6], neck: [2, -1, -0.6], head: [-1, -2, 0],
    shoulders: { r: [0, 0, 2] },
    arms: { l: { ...hang, offset: [0.074, 0.016, 0.026] }, r: pocket },
    legs: { l: { foot: [-0.043, 0, -0.012], turn: 8 }, r: { foot: [-0.018, 0, 0.03], turn: 14 } }, pockets: ["r"],
  },
  relaxed: {
    pelvis: [-0.02, 0, 0], hips: [0, 0, 1.8], spine: [1, 0, -2.6], neck: [2, 0, 0.8], head: [-1, 1, 0],
    arms: { l: { ...hang, offset: [0.068, 0.02, 0.045] }, r: { ...hang, offset: [0.074, 0.014, 0.02] } },
    legs: { l: { foot: [-0.02, 0, 0.035], turn: 14 }, r: { foot: [-0.046, 0, -0.01], turn: 7 } },
  },
  pockets: {
    pelvis: [-0.014, 0, 0.012], hips: [-2, 0, 1.2], spine: [3, 0, -1.6], neck: [3, 0, 0], head: [-2, 0, 0],
    shoulders: { l: [0, 0, 3], r: [0, 0, 3] },
    arms: { l: pocket, r: pocket },
    legs: { l: { foot: [-0.018, 0, 0.028], turn: 13 }, r: { foot: [-0.038, 0, -0.01], turn: 9 } }, pockets: ["l", "r"],
  },
  walk: {
    pelvis: [0.005, -0.004, 0.03], hips: [1, -7, -1], spine: [2, 13, 1], neck: [1, -4, 0], head: [-1, -3, 0],
    arms: { l: { ...hang, offset: [0.06, 0.07, -0.13], curl: 0.55 }, r: { ...hang, offset: [0.055, 0.085, 0.17], curl: 0.55 } },
    legs: { l: { foot: [-0.045, 0, 0.29], turn: 5 }, r: { foot: [-0.045, 0, -0.27], turn: 6, heel: 32 } },
  },
  turn: {
    yaw: 28, pelvis: [0.022, 0, 0], hips: [0, -6, -2], spine: [1, -14, 3], neck: [2, -8, 0], head: [-1, -10, 1],
    arms: { l: { ...hang, offset: [0.07, 0.018, 0.015] }, r: { ...hang, offset: [0.074, 0.018, 0.045] } },
    legs: { l: { foot: [-0.048, 0, -0.02], turn: 6 }, r: { foot: [-0.018, 0, 0.09], turn: 18 } },
  },
  crossed: {
    pelvis: [0.016, 0, 0], hips: [-1, 0, -1.4], spine: [1, 0, 2], neck: [2, 0, 0], head: [-1, 2, 0],
    shoulders: { l: [0, -7, 0], r: [0, -7, 0] },
    arms: {
      l: { at: "chest", offset: [-0.075, -0.1, 0.1], elbow: [1, -0.9, -0.1], hand: [14, 0, 14], curl: 0.3 },
      r: { at: "chest", offset: [-0.06, -0.135, 0.045], elbow: [1, -0.9, -0.1], hand: [8, 0, 6], curl: 0.15 },
    },
    legs: { l: { foot: [-0.042, 0, -0.01], turn: 8 }, r: { foot: [-0.013, 0, 0.03], turn: 15 } },
  },
  rear: {
    yaw: 180, pelvis: [-0.02, 0, 0], hips: [0, 0, 1.8], spine: [1, 6, -2.4], neck: [1, 10, 0], head: [0, 16, -1],
    arms: { l: { ...hang, offset: [0.07, 0.018, 0.015] }, r: { ...hang, offset: [0.074, 0.016, 0.015] } },
    legs: { l: { foot: [-0.018, 0, -0.03], turn: 13 }, r: { foot: [-0.048, 0, 0.01], turn: 8 } },
  },
  lean: {
    yaw: -14, pelvis: [0.05, 0, -0.03], hips: [-3, 4, -5], spine: [4, 6, 9], neck: [3, -4, -3], head: [1, -6, -2],
    shoulders: { r: [0, 0, 3] },
    arms: { l: { ...hang, offset: [0.07, 0.02, 0.025] }, r: pocket },
    legs: { l: { foot: [-0.068, 0, -0.03], turn: 10 }, r: { foot: [-0.085, 0, 0.17], turn: 20, knee: [0.35, 0, 1] } }, pockets: ["r"],
  },
  seated: {
    pelvis: [0, -0.395, -0.12], hips: [-4, 0, 0], spine: [17, 0, 0], neck: [-3, 0, 0], head: [-5, 0, 0], seated: true,
    arms: {
      l: { at: "pocket", offset: [0.03, 0.035, 0.27], elbow: [1, -0.2, -0.55], hand: [10, 40, 0], curl: 0.35, world: true },
      r: { at: "pocket", offset: [0.02, 0.035, 0.31], elbow: [1, -0.2, -0.55], hand: [10, 40, 0], curl: 0.35, world: true },
    },
    legs: { l: { foot: [0.055, 0, 0.27], turn: 12, knee: [0.18, 0.5, 1] }, r: { foot: [0.03, 0, 0.33], turn: 9, knee: [0.12, 0.5, 1] } },
  },
};

const free = (forward: number): ArmSpec => ({ at: "hipSide", offset: [0.115, 0.06, 0.05 + forward], elbow: [0.5, 0, -1], hand: [-6, 14, 4], curl: 0.4 });
/** For a piece on show by itself: upright and even, arms free of the body so that sleeves keep their volume. */
export const DISPLAY: PoseSpec = {
  pelvis: [0, 0, 0], hips: [0, 0, 0], spine: [2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], arms: { l: free(0), r: free(0) },
  legs: { l: { foot: [-0.02, 0, 0], turn: 9 }, r: { foot: [-0.02, 0, 0], turn: 9 } },
};

/** Trouser legs stand off the thigh, so a seated hand rests this much higher on cloth, metres. */
const ON_CLOTH = 0.04;
/** Pocket poses need pockets: without trousers the same stance is held with the arms down. */
export function poseFor(id: PoseId, hasPockets: boolean): PoseSpec {
  const p = POSES[id];
  if (p.seated && hasPockets) {
    const up = (a: ArmSpec): ArmSpec => ({ ...a, offset: [a.offset[0], a.offset[1] + ON_CLOTH, a.offset[2]] });
    return { ...p, arms: { l: up(p.arms.l), r: up(p.arms.r) } };
  }
  if (hasPockets || !p.pockets) return p;
  const arms = { ...p.arms };
  for (const s of p.pockets) arms[s] = { ...hang, offset: [0.072, 0.018, s === "l" ? 0.035 : 0.015] };
  return { ...p, arms, pockets: undefined };
}

/**
 * How this body carries itself in a pose. The female mannequin rests more of her weight on one leg, stands with her feet closer and tucks the pelvis, which takes the hollow out of her back; the neutral one half of that.
 * posture: 0 relaxed, 0.5 the mannequin's own, 1 upright. The gaze stays level.
 */
export function carriage(p: PoseSpec, model?: BodyModel, posture = 0.5): PoseSpec {
  const f = p.seated ? 0 : model === "female" ? 1 : model === "neutral" ? 0.5 : 0, up = (posture - 0.5) * 2;
  if (!f && !up) return p;
  const lean = 1 + 0.6 * f, bend = up > 0 ? -3.5 * up : -4.5 * up, nod = up > 0 ? -3 * up : -5 * up, back = up > 0 ? 5 * up : 7 * up;
  const shoulder = (s?: V3): V3 => { const [x, y, z] = s ?? [0, 0, 0]; return [x, y + back, z]; };
  /** The free leg is the one placed less far in: it goes a little forward and turns out, with its knee soft. */
  const free = (l: LegSpec) => l.foot[0] === Math.max(p.legs.l.foot[0], p.legs.r.foot[0]) && Math.abs(l.foot[2]) < 0.1;
  const foot = (l: LegSpec): LegSpec => ({ ...l, turn: l.turn + (free(l) ? 3 * f : 0), foot: [l.foot[0] - (Math.abs(l.foot[2]) < 0.1 ? 0.03 : 0.012) * f, l.foot[1], l.foot[2] + (free(l) ? 0.022 * f : 0)] });
  // Narrower shoulders let the arms fall closer.
  const arm = (a: ArmSpec): ArmSpec => (a.at === "hipSide" ? { ...a, offset: [a.offset[0] - 0.022 * f, a.offset[1], a.offset[2]] } : a);
  return {
    ...p, arms: { l: arm(p.arms.l), r: arm(p.arms.r) }, pelvis: [p.pelvis[0] * lean, p.pelvis[1], p.pelvis[2]], hips: [p.hips[0] - 7 * f, p.hips[1], p.hips[2] * lean],
    spine: [p.spine[0] + bend + 4.5 * f, p.spine[1], p.spine[2] * lean], neck: [p.neck[0] + nod - f, p.neck[1], p.neck[2]],
    head: [p.head[0] - (bend + nod) * 0.85 + 3 * f, p.head[1], p.head[2] - 0.8 * f * Math.sign(p.hips[2])],
    shoulders: up ? { l: shoulder(p.shoulders?.l), r: shoulder(p.shoulders?.r) } : p.shoulders, legs: { l: foot(p.legs.l), r: foot(p.legs.r) },
  };
}
