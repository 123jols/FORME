import type { Group, Object3D, Skeleton } from "three";
import type {
  AppearanceId, BodyKey, BodyModel, BodyShape, DayLight, MannequinFinish, OutfitItem, PoseId, SceneId, Slot, StoredMeasure, StageApi, StageCapture, ViewId,
} from "@/contracts";

import type { QualitySettings } from "./quality";

/** One mannequin on the stage. `yaw` is added to the shared rotation (radians), so front vs back is `yaw: Math.PI`. */
export interface StageFigure {
  id: string;
  items: OutfitItem[];
  measurements: BodyShape;
  /** The mannequin this body started from. Missing: as before there was a choice, and without a base layer. */ model?: BodyModel;
  finish: MannequinFinish;
  pose: PoseId;
  yaw?: number;
}

export interface StageLighting {
  /** Key light direction in degrees: 0 is at the camera, positive is the viewer's right. */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** 1 is the studio default. */
  intensity: number;
  /** 0 hard sun, 1 very large softbox. */
  softness: number;
}

export interface StageCamera {
  /** Full-frame equivalent focal length in millimetres. */
  focal: number;
  framing: "full" | "waist" | "close" | "low";
  orthographic: boolean;
}

/** CSS pixels covered by interface, which the mannequin must stay clear of. */
export interface StageInsets { top: number; right: number; bottom: number; left: number }

/** x, y, width and height. Units depend on the call: CSS pixels on the live canvas, or 0..1 of a captured frame. */
export interface StageRect { x: number; y: number; width: number; height: number }

/** "lineup": Look Rotation. Figures are all looks in order; the stage follows `useRotation().index` by itself. */
export type StageLayout = "single" | "side" | "split" | "lineup";

export interface StageOptions {
  figures: StageFigure[];
  appearance: AppearanceId;
  /** A photoshoot set. When null, the appearance decides the surroundings. */
  scene: SceneId | null;
  lighting: StageLighting;
  camera: StageCamera;
  insets: StageInsets;
  layout: StageLayout;
  /** Split position in 0..1 for the before and after slider. */
  split: number;
  reducedMotion: boolean;
  /** Time of day: tints and dims the light of the set. */ day?: DayLight | null;
  /** The outfit as one dark shape on white. */ silhouette?: boolean;
}

export interface TurntableOptions {
  width: number; height: number;
  /** Seconds for one full turn. */ seconds: number;
  /** Called with real progress, 0..1 of frames recorded. */ onProgress?: (p: number) => void;
  signal?: AbortSignal;
}

/** Real sizes in centimetres, taken from the deformed vertices. */
export interface StageMeasure {
  heightCm: number; chestCm: number; waistCm: number; hipCm: number;
  /** Every measure as the mannequin really has it, also those nobody set: the honest number to show, and the way to see that a value was held. shoe is the EU size. */ body: Partial<Record<StoredMeasure, number>>;
  garments: Record<string, { width: number; height: number; depth: number }>;
}

/** How far the studio has opened, each 0..1: light on the figure, floor and backdrop out of the plain paper, camera. */
export interface Opening { ground: number; light: number; camera: number }

/** A figure cut out of the studio, without floor or shadow. */
export interface CutoutOptions {
  /** Pixels. The picture is three quarters as wide. */ height: number;
  /** What the picture covers at the body's own depth, metres against the floor line. The middle of its width is the body's axis. */ top: number; bottom: number;
  /** Metres from the camera to the body. */ away: number; /** Turn as seen from the camera, radians. */ yaw: number;
}
export interface StageControls extends StageApi {
  /** One transparent picture of the first figure. Several with the same top and bottom lie exactly on each other. */ cutout(o: CutoutOptions): Promise<Blob>;
  /** Shared rotation in radians, 0 is front. */
  yaw(): number;
  setYaw(radians: number, animate?: boolean): void;
  rotateBy(radians: number, animate?: boolean): void;
  zoomBy(factor: number): void;
  /** Same keys as `anchors`: "mannequin" plus every worn garment id. 0..1 of the frame. */
  bounds(o: StageCapture): Record<string, StageRect>;
  /** The same for the live view, in CSS pixels relative to the viewport. */
  screenBounds(figureId?: string): Record<string, StageRect>;
  /** Where a tape for this measure lies on the mannequin as it is drawn now: CSS pixels in the viewport, left to right, only the part facing the camera. Lengths give their path. Empty for measures without a place, like weight. */
  tapeLine(key: BodyKey, figureId?: string): { x: number; y: number }[];
  /** Each visible piece of the 3D wardrobe by garment id, CSS pixels in the viewport. Empty while the wardrobe is closed or shown as a list. */
  railBounds(): Record<string, StageRect>;
  /** Viewport y of the floor and the crown, for a ruler. */
  projectHeight(figureId?: string): { floor: number; crown: number; pxPerCm: number };
  /** Plays the opening from outside, one call per frame. null when it is over. */ setOpening(p: Opening | null): void;
  /** Resolves when all requested garments are loaded and drawn. */
  ready(): Promise<void>;
  canRecord(): boolean;
  recordTurntable(o: TurntableOptions): Promise<Blob>;
  measure(figureId?: string): StageMeasure;
  /** What the picture may cost now, for the device check. */ quality(): { level: number; settings: QualitySettings; target: number };
}

export const DEFAULT_LIGHTING: StageLighting = { azimuth: -38, elevation: 46, intensity: 1, softness: 0.6 };
export const DEFAULT_CAMERA: StageCamera = { focal: 85, framing: "full", orthographic: false };
export const VIEW_YAW: Record<ViewId, number> = {
  front: 0, threequarter: -Math.PI / 5, side: -Math.PI / 2, back: Math.PI,
};

/**
 * What a garment layer needs from the mannequin it dresses. One per figure; arrays are updated in place.
 * Bones have identity rotation in the bind pose. Positions are rest pose metres in canonical vertex order.
 */
export interface FigureBody {
  readonly skeleton: Skeleton;
  /** Base mannequin plus `delta`, 13380 * 3. */ readonly rest: Float32Array;
  /** Displacement from the base mannequin for the current measurements, 13380 * 3. */ readonly delta: Float32Array;
  /** Rest pose joint positions for the current measurements, 53 * 3. */ readonly joints: Float32Array;
  readonly triangles: Uint16Array;
  /** Four bones per body vertex, 13380 * 4, and their weights, 0..255. */ readonly skinIndex?: ArrayLike<number>; readonly skinWeight?: ArrayLike<number>;
  /**
   * Cloth against the pose. After shaping a top or a piece of outerwear, and before its normals, hand over the rest positions of all
   * its parts: a hand in a pocket lifts the hem above it. Changes them in place.
   */
  drape?(slot: Slot, parts: readonly Float32Array[]): void;
  /** 1 for body vertices that a lifted hem lays bare: treat them as not covered by tops and outerwear. */ readonly exposed?: Uint8Array;
}

/**
 * Implemented by src/three/garments/index.ts as
 * `createWardrobe(body: FigureBody, o: WardrobeOptions): Wardrobe`.
 * Meshes are SkinnedMesh bound to `body.skeleton` with an identity bind matrix, and carry `userData.garmentId`.
 */
export interface Wardrobe {
  /** The stage adds this to the figure. */ readonly group: Group;
  /** Resolves when everything asked for is loaded and visible. A later call supersedes an earlier one. */
  update(items: readonly OutfitItem[]): Promise<void>;
  /** Called after `body.delta` changed. Must be cheap: it runs on every frame of a measurement drag. */ bodyChanged(): void;
  /** `drape` or `exposed` now give something else: shape tops and outerwear again and update what is covered. Also called once when a pose has arrived, with the skeleton up to date. */ poseChanged?(): void;
  /** 1 for each body vertex that is completely covered. Read after onHidden. */ readonly hidden: Uint8Array;
  /** Optional. While set, the garment is whole: nothing of it is left out because other layers cover it. For product shots. */
  isolate?(garmentId: string | null): void;
  /** Height in metres that the shoes add under the feet. */ readonly lift: number;
  dispose(): void;
}
export interface WardrobeOptions {
  /** Ask for a new frame. */ invalidate(): void;
  /** `hidden` or `lift` changed. */ onHidden(): void;
  anisotropy: number; reducedMotion: boolean;
  /** Prepares shaders and textures of a new garment. Await it before the garment is shown. */ warm?(o: Object3D): Promise<void>;
}
