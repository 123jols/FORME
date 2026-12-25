import type { Group, Object3D, PerspectiveCamera, WebGLRenderer } from "three";
import type { BodyData } from "../body/data";
import type { QualitySettings } from "../quality";
import type { StageRect } from "../types";

/** What the stage shows beside the mannequin. "rack": the person's own clothes (docs/RACK_PLAN.md). "rail" and "closet": the old wardrobe and its furniture. */
export type StageModeId = "rail" | "closet" | "rack";

/** What a mode gets when it is mounted. */
export interface ModeHost {
  gl: WebGLRenderer; data: BodyData; anisotropy: number;
  reduced(): boolean;
  /** Something changed outside of update(): ask for a new picture. */ invalidate(): void;
  /** A message that the person sees. */ fail(message: string): void;
  /** What the device can afford now. Read it every frame; it changes seldom. */ quality(): QualitySettings;
  /** Prepares shaders and textures of something that is not shown yet, so that showing it does not stop the picture. */ warm(o: Object3D): Promise<void>;
}
/** Part of the canvas that belongs to the mode, in metres at the mannequin's plane (z = 0). x and y are its middle. */
export interface ModeRoom { x: number; y: number; width: number; height: number; /** CSS pixels per metre. */ ppm: number }
export interface ModeFrame {
  /** Seconds, never more than 0.05. */ dt: number;
  /** null: the mode is closed or closing. */ room: ModeRoom | null;
  /** Number of the exposure. 0 while something moves; still pictures average 128 of them. */ sample: number;
  /** The studio is dark. */ dark: boolean;
}
/** A camera stop. The engine eases to it (about 600 ms, interruptible) and centres it on the mode's room. */
export interface ModeCamera {
  /** The point to look at, world metres. */ x: number; y: number; z: number;
  /** Metres that must fit into the room, at that point. */ width: number; height: number;
  /** Camera height, metres. Above y it looks down, for example into a drawer. */ eye: number;
  /** Full-frame millimetres. Default: the studio's. */ focal?: number;
}
/** CSS pixels in the canvas, and the camera of the last picture. */
export interface ModePointer { x: number; y: number; /** Event time, ms. */ t: number; camera: PerspectiveCamera; width: number; height: number }

/**
 * World: metres, Y up, floor at 0, camera on +Z. The mannequin stands at the origin, facing +Z.
 * Lights and paper are the stage's. Meshes set castShadow and receiveShadow; do not add shadow-casting lights.
 */
export interface StageMode {
  /** Added to the scene by the engine. */ readonly group: Group;
  /** The mannequin is hidden while this is true. */ readonly alone: boolean;
  /** What light and shadow must cover: middle and half width, metres. Must include the mannequin when it is in sight. Keep it small: shadows lose detail with it. */ readonly reach: { x: number; half: number };
  /** Once per frame, before the picture. Returns whether something still moves. When false and nothing else moves, no more frames are drawn. */
  update(f: ModeFrame): boolean;
  /** World metres at the mannequin's plane: a soft light falls on the paper behind this point. */ readonly backlight?: { x: number; y: number } | null;
  /** Camera height for the studio's own framing, metres. Undefined: level with the middle of the picture. */ readonly eye?: number;
  /** null: the studio's own framing of the mannequin. */ camera(): ModeCamera | null;
  /** Whether a pointer that goes down here belongs to the mode. false: it turns the mannequin. */ hits(p: ModePointer): boolean;
  /** Id of what is under the pointer. Must be cheap: ray against boxes, not triangles. */ pick(p: ModePointer): string | null;
  /** The mouse moves with no button down. */ hover(p: ModePointer): void;
  down(p: ModePointer): void; move(p: ModePointer): void; up(p: ModePointer, cancelled: boolean): void;
  /** by: about 0.4 per notch of the wheel, positive is down or right. */ wheel(by: number): void;
  /** Id to box, 0..1 of the canvas. For labels and tests. */ boxes(camera: PerspectiveCamera): Record<string, StageRect>;
  /** The canvas in the viewport, CSS pixels. Set by the engine. */ box: StageRect;
  dispose(): void;
}
/** Every mode's module exports this as `mount`. */
export type MountMode = (host: ModeHost) => StageMode;
