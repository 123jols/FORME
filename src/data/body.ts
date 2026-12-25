import type { BodyMeasurements, BodyProfile, MeasurementKey, SilhouetteId } from "@/contracts";

/**
 * Measured by the 3D engineer on the finished mannequin mesh, so the default body needs almost no morph.
 * Girths are tape measurements. arm: shoulder point to wrist. leg: hip joint to floor. inseam: crotch to floor. torso: neck base to hip joint.
 */
export const DEFAULT_MEASUREMENTS: BodyMeasurements = {
  height: 172, weight: 63, shoulder: 45.5, chest: 91, waist: 74, hip: 93.5, arm: 55.5, leg: 91.5, inseam: 83, torso: 56.5,
  thigh: 53.5, calf: 36, neck: 37.5, shoe: 41, proportion: 0.2,
};

export const RANGES: Record<MeasurementKey, { min: number; max: number; step: number }> = {
  height: { min: 145, max: 205, step: 1 },
  weight: { min: 38, max: 150, step: 0.5 },
  shoulder: { min: 34, max: 58, step: 0.5 },
  chest: { min: 72, max: 146, step: 0.5 },
  waist: { min: 54, max: 146, step: 0.5 },
  hip: { min: 76, max: 152, step: 0.5 },
  arm: { min: 45, max: 70, step: 0.5 },
  leg: { min: 72, max: 114, step: 0.5 },
  inseam: { min: 60, max: 100, step: 0.5 },
  torso: { min: 45, max: 70, step: 0.5 },
  thigh: { min: 40, max: 88, step: 0.5 },
  calf: { min: 28, max: 56, step: 0.5 },
  neck: { min: 29, max: 52, step: 0.5 },
  shoe: { min: 34, max: 48, step: 0.5 },
  proportion: { min: 0, max: 1, step: 0.01 },
};

export const MEASUREMENT_LABELS: Record<MeasurementKey, string> = {
  height: "Height", weight: "Weight", shoulder: "Shoulder width", chest: "Chest", waist: "Waist", hip: "Hips",
  arm: "Arm length", leg: "Leg length", inseam: "Inseam", torso: "Torso length", thigh: "Thigh", calf: "Calf",
  neck: "Neck", shoe: "Shoe size", proportion: "Proportion",
};

type Girth = "shoulder" | "chest" | "waist" | "hip" | "thigh" | "calf" | "neck";
/** A starting shape: a target weight for the height, plus how volume is distributed. */
export interface Silhouette { id: SilhouetteId; name: string; bmi: number | null; shape: Partial<Record<Girth, number>> }
export const SILHOUETTES: Silhouette[] = [
  { id: "slim", name: "Slim", bmi: 18.8, shape: { shoulder: 0.98 } },
  { id: "regular", name: "Regular", bmi: 21.3, shape: {} },
  { id: "athletic", name: "Athletic", bmi: 23.6, shape: { shoulder: 1.05, chest: 1.04, waist: 0.93, neck: 1.03, calf: 1.02 } },
  { id: "broad", name: "Broad", bmi: 25.5, shape: { shoulder: 1.1, chest: 1.06, hip: 0.97, neck: 1.05 } },
  { id: "curvy", name: "Curvy", bmi: 24, shape: { shoulder: 0.97, waist: 0.93, hip: 1.08, thigh: 1.07 } },
  { id: "plus", name: "Plus size", bmi: 31, shape: {} },
  { id: "custom", name: "Custom", bmi: null, shape: {} },
];

export const BODY_NOTE =
  "Height and weight give an approximate shape. Add more measurements to bring it closer. This is a styling aid, not a medical model or a size guarantee.";

/** updatedAt is the epoch so an untouched default never wins over a real profile when syncing. */
export const DEFAULT_PROFILE: BodyProfile = {
  id: "body-default", name: "Default", silhouette: "regular", measurements: DEFAULT_MEASUREMENTS,
  overrides: [], finish: "porcelain", updatedAt: "1970-01-01T00:00:00.000Z",
};
