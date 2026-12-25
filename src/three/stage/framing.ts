import type { PerspectiveCamera } from "three";
import type { StageCamera, StageInsets } from "../types";

/** Where the camera is, in numbers that can be eased. */
export interface Shot {
  /** The point in the middle of the picture, metres. */ x: number; y: number; z: number;
  /** Log of CSS pixels per metre at that point. */ scale: number;
  /** Log of focal length in millimetres. */ focal: number;
  /** Camera height. */ eye: number;
  /** Middle of the free area against the middle of the canvas, 0..1 of its size. */ shiftX: number; shiftY: number;
}
export interface FrameInput {
  width: number; height: number; insets: StageInsets; camera: StageCamera;
  /** Crown above the floor and total width of the line-up, metres. */ tall: number; wide: number;
  zoom: number; pan: number;
}
/** So long a lens that perspective is gone: under 0.2 percent over the depth of a figure. */
const ORTHO_MM = 9000;

export function frameShot(o: FrameInput): Shot {
  const { width: w, height: h, insets: i, camera: c, tall } = o;
  const freeW = Math.max(80, w - i.left - i.right), freeH = Math.max(80, h - i.top - i.bottom);
  const from = c.framing === "waist" ? tall * 0.5 : c.framing === "close" ? tall * 0.74 : 0;
  const span = tall - from, bottom = from ? from : -span * 0.055, top = tall + span * 0.045;
  const wide = c.framing === "close" ? Math.min(o.wide, 0.62) : o.wide;
  const ppm = Math.min(freeH / (top - bottom), freeW / wide) * o.zoom, y = (top + bottom) / 2 + o.pan;
  return {
    x: 0, y, z: 0, scale: Math.log(ppm), focal: Math.log(c.orthographic ? ORTHO_MM : c.focal),
    eye: c.framing === "low" ? 0.28 : y,
    shiftX: (i.left - i.right) / 2 / w, shiftY: (i.top - i.bottom) / 2 / h,
  };
}

/** Moves one shot towards another in place, starting and stopping softly: a critically damped spring, exact at any frame rate.
 *  `speed` keeps what each number is doing, so a new goal half way does not jolt. seconds: about when it has arrived; dt 0 jumps. */
export function easeShot(now: Shot, speed: Partial<Shot>, goal: Shot, dt: number, seconds: number): boolean {
  const w = 6 / seconds, fall = Math.exp(-w * dt);
  let far = 0;
  for (const p of Object.keys(goal) as (keyof Shot)[]) {
    const d = now[p] - goal[p], v = speed[p] ?? 0, c = v + w * d;
    if (dt <= 0 || (Math.abs(d) < 2e-4 && Math.abs(v) < 2e-3)) { now[p] = goal[p]; speed[p] = 0; continue; }
    now[p] = goal[p] + (d + c * dt) * fall; speed[p] = (v - w * c * dt) * fall;
    far = Math.max(far, Math.abs(d), Math.abs(v) * 0.1);
  }
  return far > 2e-4;
}

/** jx, jy: offset in the same pixels as width and height. */
export function applyShot(cam: PerspectiveCamera, s: Shot, width: number, height: number, jx = 0, jy = 0): void {
  // A camera held upright uses the long side of the frame for height.
  const tan = (height >= width ? 36 : 24) / 2 / Math.exp(s.focal);
  const d = height / (Math.exp(s.scale) * 2 * tan);
  cam.fov = (Math.atan(tan) * 360) / Math.PI; cam.aspect = width / height;
  // The floor right under a low picture is close to the camera and must not be cut off.
  cam.near = d < 40 ? 0.3 : d - 5; cam.far = d + 26;
  cam.position.set(s.x, s.eye, s.z + Math.sqrt(Math.max(0.04, d * d - (s.eye - s.y) ** 2)));
  cam.lookAt(s.x, s.y, s.z);
  cam.setViewOffset(width, height, -s.shiftX * width + jx, -s.shiftY * height + jy, width, height);
  cam.updateMatrixWorld();
}
