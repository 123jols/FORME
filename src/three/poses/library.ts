import type { PoseId } from "@/contracts";
import type { ArmSpec, PoseSpec } from "./solve";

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

/** Pocket poses need pockets: without trousers the same stance is held with the arms down. */
export function poseFor(id: PoseId, hasPockets: boolean): PoseSpec {
  const p = POSES[id];
  if (hasPockets || !p.pockets) return p;
  const arms = { ...p.arms };
  for (const s of p.pockets) arms[s] = { ...hang, offset: [0.072, 0.018, s === "l" ? 0.035 : 0.015] };
  return { ...p, arms, pockets: undefined };
}
