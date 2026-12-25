import type { Vec3 } from "./carry";
import { closetMs } from "./closet-timing";
import { createGlide } from "./spring";

/** One framing of the furniture: the whole closet, a drawer from above, a shelf straight on. */
export interface CameraStop { position: Vec3; look: Vec3; /** Vertical, degrees. */ fov: number }
export interface CameraMove {
  /** Same object every frame. */ readonly pose: Readonly<CameraStop>;
  readonly settled: boolean;
  /** Multiply over the canvas. 1 except just after a cut under reduced motion. */ readonly veil: number;
  /** Go there from wherever it is, keeping its speed. 520 to 880 ms by distance. */ to(stop: CameraStop): void;
  /** Without movement, e.g. on resize. */ set(stop: CameraStop): void;
  step(dtSeconds: number): void;
}

const flat = (s: CameraStop) => [s.position.x, s.position.y, s.position.z, s.look.x, s.look.y, s.look.z, s.fov];

export function createCameraMove(start: CameraStop, reduced: () => boolean = () => false): CameraMove {
  const parts = flat(start).map((v) => createGlide(v, closetMs.cameraFar)), veil = createGlide(1, closetMs.fade);
  const pose: CameraStop = { position: { ...start.position }, look: { ...start.look }, fov: start.fov };
  const write = () => {
    const [x, y, z, a, b, c, fov] = parts.map((p) => p.value);
    Object.assign(pose.position, { x, y, z }); Object.assign(pose.look, { x: a, y: b, z: c }); pose.fov = fov;
  };
  const set = (stop: CameraStop) => { flat(stop).forEach((v, i) => parts[i].set(v)); write(); };
  return {
    pose, set,
    get settled() { return veil.settled && parts.every((p) => p.settled); },
    get veil() { return veil.value; },
    to(stop) {
      const goal = flat(stop);
      if (goal.every((v, i) => v === parts[i].target)) return;
      if (reduced()) { set(stop); veil.set(0); veil.to(1); return; }
      const gap = (at: number[]) => Math.hypot(...at.map((i) => goal[i] - parts[i].value));
      const ms = Math.min(closetMs.cameraFar, closetMs.cameraNear + 200 * Math.max(gap([0, 1, 2]), gap([3, 4, 5])));
      // Every part restarts together, also those already on target, so the path stays one curve.
      goal.forEach((v, i) => parts[i].to(v, ms, parts[i].velocity));
    },
    step(dt) { for (const p of parts) p.step(dt); veil.step(dt); write(); },
  };
}
