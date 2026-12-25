import { omegaFor, stepSpring, type Spring } from "./spring";
import type { Sway } from "./timing";

export interface HangerPose {
  /** Swing about the hook, in the plane of the rail. Radians, positive = the hem goes towards +x. */ roll: number;
  /** Turn about the hook. */ twist: number;
  /** Extra shear of the cloth relative to the hanger, radians at the lowest point. Scale by (distance below the shoulders)^2. */
  hem: number; sleeve: number;
  /** Drawstrings and zip pulls. */ cord: number;
}
export interface Hanger {
  readonly pose: Readonly<HangerPose>;
  readonly settled: boolean;
  /** velocity: how fast the hook moves along the rail right now, m/s. Speed changes make it swing; steady travel does not. */
  step(velocity: number, dtSeconds: number): void;
  /** Forget the previous speed (after a teleport), so no false jolt. */ reset(): void;
}

const STILL = 4e-4;
/** Keeps the physics linear, and so exact at any frame rate, while the visible angle never passes max. */
const soft = (x: number, max: number) => (max > 0 ? max * Math.tanh(x / max) : 0);

/** seed: any number per garment, e.g. its index. Neighbours then differ slightly, as real ones do. */
export function createHanger(s: Sway, seed = 0): Hanger {
  const vary = 1 + 0.08 * Math.sin(seed * 12.9898 + 1);
  const roll: Spring = { x: 0, v: 0 }, twist: Spring = { x: 0, v: 0 };
  const hem: Spring = { x: 0, v: 0 }, sleeve: Spring = { x: 0, v: 0 }, cord: Spring = { x: 0, v: 0 };
  const all = [roll, twist, hem, sleeve, cord];
  const wHanger = omegaFor(s.hangerMs * vary, s.damping);
  const wCloth = omegaFor(s.clothMs * vary, s.damping);
  const pose: HangerPose = { roll: 0, twist: 0, hem: 0, sleeve: 0, cord: 0 };
  let last: number | null = null, settled = true;
  return {
    pose,
    get settled() { return settled; },
    reset() {
      for (const p of all) { p.x = 0; p.v = 0; }
      pose.roll = pose.twist = pose.hem = pose.sleeve = pose.cord = 0;
      last = null; settled = true;
    },
    step(velocity, dt) {
      if (dt <= 0) return;
      const a = last === null ? 0 : (velocity - last) / dt;
      last = velocity;
      if (settled && Math.abs(a) < 1e-4) return;
      stepSpring(roll, -a * s.hangerGain, wHanger, s.damping, dt);
      stepSpring(twist, a * s.hangerGain * 0.7 * Math.sign(Math.sin(seed * 7.3 + 0.5)), wHanger * 0.85, s.damping, dt);
      stepSpring(hem, -a * s.clothGain, wCloth, s.damping, dt);
      stepSpring(sleeve, -a * s.clothGain * 1.3, wCloth * 1.12, s.damping, dt);
      stepSpring(cord, -a * 0.03, wCloth * 1.3, 0.55, dt);
      pose.roll = soft(roll.x, s.hangerMax);
      pose.twist = soft(twist.x, s.hangerMax);
      pose.hem = soft(hem.x, s.clothMax);
      pose.sleeve = soft(sleeve.x, s.clothMax * 1.3);
      pose.cord = soft(cord.x, 0.35);
      settled = Math.abs(a) < 1e-3 && all.every((p) => Math.abs(p.x) < STILL && Math.abs(p.v) < STILL * 10);
      if (settled) {
        for (const p of all) { p.x = 0; p.v = 0; }
        pose.roll = pose.twist = pose.hem = pose.sleeve = pose.cord = 0;
      }
    },
  };
}
