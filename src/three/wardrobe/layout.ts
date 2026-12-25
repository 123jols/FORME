import { beat, mix } from "@/motion/wardrobe";

/** People never hang two pieces alike: share of the resting turn, by place on the rail. */
export const turnOf = (i: number): number => 0.42 + 0.62 * ((i * 0.618034 + 0.35) % 1);

/** Trousers that stand by themselves: the chosen pair in front, a turned pair behind it on each side. d: places from the middle. */
export function standPose(d: number): { x: number; z: number; yaw: number; scale: number; fade: number } {
  const a = Math.abs(d), s = Math.sign(d), near = beat(a, 0, 1), far = beat(a, 1, 2);
  return { x: s * (0.5 * near + 0.42 * far), z: -0.62 * near - 0.5 * far, yaw: mix(0.2, s * 0.62, near), scale: mix(1, 0.86, near), fade: 1 - far };
}
