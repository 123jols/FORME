import { createRail, type Rail } from "./rail";
import { beat, createGlide, mix } from "./spring";
import { wardrobeMs } from "./timing";

/** Look Rotation: whole dressed mannequins on a shallow curve. Metres and radians, relative to the chosen look's place. */
export interface LookPose {
  x: number; z: number; /** Slightly turned towards the middle. */ yaw: number;
  /** 0 full colour, 1 gone into the studio white. Mix towards the backdrop colour rather than using transparency. */ fade: number;
  /** 0 sharp, 1 softest. */ blur: number;
  /** false: do not draw. */ visible: boolean;
  /** Only this one needs the full-detail mesh and live editing. */ front: boolean;
}
export interface LookLine {
  readonly rail: Rail; readonly poses: readonly LookPose[]; readonly settled: boolean;
  /** Camera offset: it leans into the travel and eases back a little while looks pass. */ readonly camera: Readonly<{ x: number; z: number }>;
  /** The look whose information to show, and how visible that text is. It changes only while hidden. */ readonly info: Readonly<{ index: number; opacity: number }>;
  /** 0..1 along the thin progress line. */ readonly progress: number;
  /** 1 = the chosen look alone, for editing: the others withdraw into the white. */ edit(on: boolean): void;
  step(dtSeconds: number): void;
}
export const lookShape = { spacing: 1.05, bend: 0.3, depth: 1.5, reach: 3.6 } as const;

/** d: looks from the front one. Always sharp and full at 0, white by `reach`. */
export function lookPose(d: number, alone = 0): Omit<LookPose, "front"> {
  const a = Math.abs(d), back = lookShape.depth * (1 - 1 / (1 + 0.9 * a * a));
  const fade = Math.max(0.62 * beat(a, 0.25, 1.6) + 0.38 * beat(a, 1.4, lookShape.reach), alone * beat(a, 0, 0.5));
  // The first neighbour stands clear of the front figure, the following ones close up as they recede.
  return { x: Math.sign(d) * lookShape.spacing * (a + 0.12 * beat(a, 0, 1)) * (1 + 0.25 * alone), z: -back - 0.5 * alone * beat(a, 0, 1), yaw: -Math.sign(d) * 0.22 * beat(a, 0, 1.5), fade, blur: beat(a, 0.3, 2.4), visible: fade < 0.995 };
}

/** Metres the camera gives way while looks pass: a little with the travel and a little back. Zero again when they stand. */
export interface Lean { readonly x: number; readonly z: number; readonly settled: boolean; /** velocity: looks per second. */ step(velocity: number, dtSeconds: number): void }
export function createLean(): Lean {
  let x = 0, z = 0;
  return {
    get x() { return x; }, get z() { return z; }, get settled() { return x === 0 && z === 0; },
    step(velocity, dt) {
      if (dt <= 0) return;
      const v = Math.tanh(velocity / 4), k = 1 - Math.exp(-dt / 0.14);
      x = mix(x, v * 0.1, k); z = mix(z, Math.abs(v) * 0.22, k);
      if (Math.abs(v) < 1e-3 && Math.abs(x) < 2e-4 && z < 2e-4) x = z = 0;
    },
  };
}

export function createLookLine(o: { count: number; index?: number; reduced?: () => boolean }): LookLine {
  const rail = createRail(o), reduced = () => o.reduced?.() ?? false;
  const alone = createGlide(0, wardrobeMs.select);
  const poses: LookPose[] = Array.from({ length: o.count }, () => ({ x: 0, z: 0, yaw: 0, fade: 1, blur: 1, visible: false, front: false }));
  const lean = createLean(), info = { index: 0, opacity: 1 };
  let settled = false;
  const place = () => {
    const front = Math.min(o.count - 1, Math.max(0, Math.round(rail.value)));
    poses.forEach((p, i) => { Object.assign(p, lookPose(i - rail.value, alone.value)); p.front = i === front; });
    info.index = front; info.opacity = 1 - beat(Math.abs(rail.value - front), 0.12, 0.42);
  };
  place();
  return {
    rail, poses, camera: lean, info,
    get settled() { return settled; },
    get progress() { return o.count > 1 ? Math.min(1, Math.max(0, rail.value / (o.count - 1))) : 0; },
    edit(on) { if (reduced()) alone.set(on ? 1 : 0); else alone.to(on ? 1 : 0); settled = false; },
    step(dt) {
      if (dt <= 0) return;
      rail.step(dt); alone.step(dt);
      lean.step(reduced() ? 0 : rail.velocity, dt);
      settled = rail.settled && alone.settled && lean.settled;
      place();
    },
  };
}
