/**
 * Walk Test gait. Lengths are in leg lengths (hip joint to ankle), so it fits every body; angles in radians.
 * The planted foot moves back exactly as fast as the body moves on, so it never slides.
 */
export interface FootPose { /** Ankle ahead of the pelvis centre. */ z: number; /** Ankle above its standing height. */ y: number; /** Positive: toe down. */ pitch: number; planted: boolean }
export interface WalkPose {
  left: FootPose; right: FootPose;
  /** y: change from standing. x: towards the planted leg, positive = figure's left. yaw: positive = left hip forward. roll: positive = left hip up. */
  pelvis: { y: number; x: number; yaw: number; roll: number };
  /** Counter-rotation of the chest against the pelvis. */ chestYaw: number;
  /** Shoulder swing, positive = forward. */ armLeft: number; armRight: number; /** Extra elbow bend. */ elbowLeft: number; elbowRight: number;
  /** Ground covered since the start; move the figure by this, or the floor under it. */ distance: number;
}
/** Share of the cycle a foot is on the ground, half the ground contact travel, ankle to ball of the foot. */
const STANCE = 0.62, HALF = 0.31, BALL = 0.16, TOE_OFF = 0.5, STRIKE = -0.24;
export const walk = { cycleSeconds: 1.12, stride: (2 * HALF) / STANCE } as const;

const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const wrap = (t: number) => t - Math.floor(t);

function foot(cycle: number): FootPose {
  const u = wrap(cycle);
  // Heel up: the foot rolls over the ball, which stays where it is.
  const rolled = (pitch: number) => ({ y: BALL * Math.sin(Math.max(0, pitch)), dz: BALL * (1 - Math.cos(Math.max(0, pitch))) });
  if (u < STANCE) {
    const pitch = STRIKE * (1 - smooth(u / 0.1)) + TOE_OFF * smooth((u - 0.4) / (STANCE - 0.4));
    const r = rolled(pitch);
    return { z: HALF * (1 - (2 * u) / STANCE) + r.dz, y: r.y, pitch, planted: true };
  }
  const s = (u - STANCE) / (1 - STANCE), off = rolled(TOE_OFF);
  const slope = -walk.stride * (1 - STANCE), a = -HALF + off.dz, b = HALF, s2 = s * s, s3 = s2 * s;
  return {
    z: a * (2 * s3 - 3 * s2 + 1) + slope * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + slope * (s3 - s2),
    y: off.y * (1 - smooth(s / 0.75)) + 0.045 * Math.sin(Math.PI * s) ** 2,
    pitch: TOE_OFF + (STRIKE - TOE_OFF) * smooth(s / 0.85), planted: false,
  };
}

/** t in seconds. weight 0..1 blends from standing: ease it in and out with a glide. */
export function walkPose(t: number, weight = 1): WalkPose {
  const c = t / walk.cycleSeconds, p = 2 * Math.PI * c, w = weight;
  const scale = (f: FootPose): FootPose => ({ z: f.z * w, y: f.y * w, pitch: f.pitch * w, planted: f.planted });
  const swing = Math.cos(p);
  return {
    left: scale(foot(c)), right: scale(foot(c + 0.5)),
    // Lowest just after each foot lands, highest as the legs pass.
    pelvis: { y: w * (-0.034 - 0.02 * Math.cos(2 * p)), x: w * 0.022 * Math.sin(p), yaw: w * 0.08 * swing, roll: w * 0.045 * Math.sin(p) },
    chestYaw: -w * 0.07 * swing, armLeft: -w * 0.34 * swing, armRight: w * 0.34 * swing,
    elbowLeft: w * 0.16 * Math.max(0, -swing), elbowRight: w * 0.16 * Math.max(0, swing), distance: walk.stride * c * w,
  };
}
