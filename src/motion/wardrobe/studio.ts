import { beat, clamp01, createGlide, type Glide } from "./spring";
import { wardrobeMs } from "./timing";

/** Every channel is 0..1 from the plain studio (0) to the open wardrobe (1). Mix your own positions with them. */
export interface StudioPose {
  /** Mannequin moves right. */ mannequin: number;
  /** Camera dolly and reframing. */ camera: number;
  light: number;
  /** The rack rolls in from the left. Feed its speed to rack.step as carrierVelocity. */ rack: number;
  /** Caption, swatches and controls opacity. */ controls: number;
  /** Multiply over the canvas. 1 except under reduced motion, where the scene swaps at the dimmest point. */ veil: number;
}

export function studioPose(p: number, reduced = false): StudioPose {
  if (reduced) {
    const on = p >= 0.5 ? 1 : 0;
    return { mannequin: on, camera: on, light: on, rack: on, controls: on, veil: Math.abs(2 * clamp01(p) - 1) };
  }
  return {
    mannequin: beat(p, 0, 0.8), camera: beat(p, 0, 1), light: beat(p, 0.1, 0.9),
    rack: beat(p, 0.18, 1), controls: beat(p, 0.7, 1), veil: 1,
  };
}

/** glide.to(1) opens, glide.to(0) closes, at any moment. Also right for phone modes and inspect. */
export const createStudioMove = (open = false, reduced = false): Glide =>
  createGlide(open ? 1 : 0, reduced ? wardrobeMs.fade : wardrobeMs.studio);
