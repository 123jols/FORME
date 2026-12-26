import type { BodyKey, BodyMeasurements, BodyModel, BodyProfile, BodyRegion, ExtraMeasure, MeasurementKey, SilhouetteId, StoredMeasure } from "@/contracts";

/**
 * Measured by the 3D engineer on the finished mannequin mesh, so the default body needs almost no morph.
 * Girths are tape measurements. arm: shoulder point to wrist. leg: hip joint to floor. inseam: crotch to floor. torso: neck base to hip joint.
 */
export const DEFAULT_MEASUREMENTS: BodyMeasurements = {
  height: 172, weight: 63, shoulder: 45.5, chest: 91, waist: 74, hip: 93.5, arm: 55.5, leg: 91.5, inseam: 83, torso: 56.5,
  thigh: 53.5, calf: 36, neck: 37.5, shoe: 41, proportion: 0.2,
};

/*
 * WHERE THE NUMBERS COME FROM
 * [A2] ANSUR II, the 2012 US Army survey, public data: 1986 women, 4082 men. https://www.openlab.psu.edu/ansur2/
 * [A1] ANSUR, 1988, public data: 2208 women, 1774 men. https://www.openlab.psu.edu/ansur/
 * Soldiers are not everybody, so the ranges reach further than the survey, and every value can be typed over.
 * EXTRA_FIT was fitted by us to these tables: value = at * (height / 170) ^ h * (weight / 65) ^ w, separately for the women and the men measured.
 * Not from a survey, but chosen by us: the starting heights and weights, the starting shapes, abdomen, highHip and the 0..1 proportions.
 */
export interface Range { min: number; max: number; step: number }
const half = (min: number, max: number): Range => ({ min, max, step: 0.5 }), share: Range = { min: 0, max: 1, step: 0.01 };
/** The widest range of each measure, and the one for bodies without a model. */
export const RANGES: Record<BodyKey, Range> = {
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
  bust: half(72, 146), underbust: half(58, 136), upperChest: half(68, 140), upperArm: half(20, 56), forearm: half(18, 42), wrist: half(12, 24),
  waistHeight: half(80, 136), abdomen: half(56, 150), highHip: half(64, 150), knee: half(27, 60), ankle: half(16, 34), footLength: half(20, 33),
  legToTorso: { min: 1.25, max: 2.1, step: 0.01 }, shoulderSlope: share, volumeBalance: share, muscularity: share, posture: share,
};

export const MEASUREMENT_LABELS: Record<BodyKey, string> = {
  height: "Height", weight: "Weight", shoulder: "Shoulder width", chest: "Chest", waist: "Waist", hip: "Hips",
  arm: "Arm length", leg: "Leg length", inseam: "Inseam", torso: "Torso length", thigh: "Thigh", calf: "Calf",
  neck: "Neck", shoe: "Shoe size", proportion: "Proportion",
  bust: "Bust", underbust: "Underbust", upperChest: "Upper chest", upperArm: "Upper arm", forearm: "Forearm", wrist: "Wrist",
  waistHeight: "Waist position", abdomen: "Abdomen", highHip: "High hip", knee: "Knee", ankle: "Ankle", footLength: "Foot length",
  legToTorso: "Leg to torso", shoulderSlope: "Shoulder slope", volumeBalance: "Volume", muscularity: "Muscle", posture: "Posture",
};
/** Words for both ends of a measure that is not in centimetres. */
export const MEASURE_ENDS: Partial<Record<BodyKey, [low: string, high: string]>> = {
  legToTorso: ["Longer torso", "Longer legs"], shoulderSlope: ["Level", "Sloped"], volumeBalance: ["Upper body", "Lower body"], muscularity: ["Soft", "Defined"], posture: ["Relaxed", "Upright"],
};

/**
 * What the solver really moves the mesh by. A measure outside this list is never offered.
 * 3D engineer: add a key here in the same change that teaches it to src/three/body/solver.ts.
 */
export const SOLVED: ReadonlySet<BodyKey> = new Set<BodyKey>([
  "height", "weight", "shoulder", "chest", "bust", "waist", "hip", "arm", "leg", "inseam", "torso", "legToTorso", "thigh", "calf", "neck", "shoe",
  "underbust", "upperChest", "upperArm", "forearm", "wrist", "waistHeight", "abdomen", "highHip", "knee", "ankle", "footLength", "shoulderSlope", "muscularity", "posture",
]);
export const REGIONS: { id: BodyRegion; name: string; keys: BodyKey[] }[] = [
  { id: "overview", name: "Overview", keys: ["height", "weight"] },
  { id: "upper", name: "Upper Body", keys: ["shoulder", "bust", "chest", "underbust", "upperChest", "neck", "arm", "upperArm", "forearm", "wrist"] },
  { id: "waist", name: "Waist", keys: ["waist", "waistHeight", "abdomen", "torso"] },
  { id: "hips", name: "Hips", keys: ["hip", "highHip"] },
  { id: "legs", name: "Legs", keys: ["leg", "inseam", "thigh", "knee", "calf", "ankle", "shoe", "footLength"] },
  { id: "posture", name: "Posture", keys: ["posture", "shoulderSlope", "legToTorso", "volumeBalance", "muscularity"] },
];

type Girth = "shoulder" | "chest" | "waist" | "hip" | "thigh" | "calf" | "neck";
/** A starting shape: a target weight for the height, plus how volume is distributed. */
export interface Silhouette { id: SilhouetteId; name: string; bmi: number | null; shape: Partial<Record<Girth, number>>; /** Used only while the person has not set a height. */ height?: number }
/** Shapes of bodies without a model. Do not change them: saved bodies are drawn with them. */
export const SILHOUETTES: Silhouette[] = [
  { id: "slim", name: "Slim", bmi: 18.8, shape: { shoulder: 0.98 } },
  { id: "regular", name: "Regular", bmi: 21.3, shape: {} },
  { id: "athletic", name: "Athletic", bmi: 23.6, shape: { shoulder: 1.05, chest: 1.04, waist: 0.93, neck: 1.03, calf: 1.02 } },
  { id: "broad", name: "Broad", bmi: 25.5, shape: { shoulder: 1.1, chest: 1.06, hip: 0.97, neck: 1.05 } },
  { id: "curvy", name: "Curvy", bmi: 24, shape: { shoulder: 0.97, waist: 0.93, hip: 1.08, thigh: 1.07 } },
  { id: "plus", name: "Plus size", bmi: 31, shape: {} },
  { id: "custom", name: "Custom", bmi: null, shape: {} },
];
const legacy = (id: SilhouetteId, name?: string): Silhouette => { const s = SILHOUETTES.find((x) => x.id === id)!; return name ? { ...s, name } : s; };
/** What each mannequin starts with. All of it can be changed. */
export const SHAPES: Record<BodyModel, Silhouette[]> = {
  female: [
    { id: "petite", name: "Petite", bmi: 20, shape: { shoulder: 0.97, neck: 0.98 }, height: 152 },
    legacy("slim"), legacy("regular"),
    { id: "athletic", name: "Athletic", bmi: 22.5, shape: { shoulder: 1.05, waist: 0.95, hip: 0.98, thigh: 1.02, calf: 1.02 } },
    { id: "hourglass", name: "Hourglass", bmi: 22.5, shape: { chest: 1.04, waist: 0.92, hip: 1.05, thigh: 1.02 } },
    { id: "pear", name: "Pear", bmi: 22.5, shape: { shoulder: 0.97, chest: 0.96, waist: 0.97, hip: 1.08, thigh: 1.07 } },
    { id: "apple", name: "Apple", bmi: 26, shape: { chest: 1.03, waist: 1.1, hip: 0.96, thigh: 0.95 } },
    { id: "rectangle", name: "Rectangle", bmi: 21, shape: { waist: 1.06, hip: 0.96 } },
    { id: "inverted", name: "Inverted triangle", bmi: 22.5, shape: { shoulder: 1.07, chest: 1.05, hip: 0.95, thigh: 0.96 } },
    { id: "curvy", name: "Curvy", bmi: 25, shape: { chest: 1.05, waist: 0.95, hip: 1.07, thigh: 1.06 } },
    legacy("plus", "Plus"), legacy("custom"),
  ],
  male: [
    legacy("slim"), legacy("regular"), legacy("athletic"),
    { id: "muscular", name: "Muscular", bmi: 26, shape: { shoulder: 1.09, chest: 1.09, waist: 0.92, thigh: 1.05, calf: 1.04, neck: 1.07 } },
    legacy("broad", "Broad shoulders"),
    { id: "stocky", name: "Stocky", bmi: 27.5, shape: { shoulder: 1.04, chest: 1.03, waist: 1.03, neck: 1.05, calf: 1.03 } },
    legacy("plus", "Plus"), legacy("custom"),
  ],
  neutral: [
    { id: "straight", name: "Straight", bmi: 20.5, shape: { waist: 1.05, hip: 0.97 } }, { id: "relaxed", name: "Relaxed", bmi: 21.5, shape: {} },
    { id: "athletic", name: "Athletic", bmi: 23, shape: { shoulder: 1.05, chest: 1.02, waist: 0.94, calf: 1.02 } },
    { id: "broad", name: "Broad", bmi: 25, shape: { shoulder: 1.08, chest: 1.05, hip: 0.97, neck: 1.03 } },
    { id: "soft", name: "Soft", bmi: 25.5, shape: { shoulder: 0.98, waist: 1.04, hip: 1.03, thigh: 1.03 } }, legacy("custom"),
  ],
};
/** proportion: where the body stands between MakeHuman's male (0) and female (1) targets. Male is the mannequin FORME always had. */
export const MODELS: { id: BodyModel; name: string; proportion: number; height: number; shape: SilhouetteId }[] = [
  { id: "female", name: "Female", proportion: 1, height: 162, shape: "regular" },
  { id: "male", name: "Male", proportion: DEFAULT_MEASUREMENTS.proportion, height: DEFAULT_MEASUREMENTS.height, shape: "regular" },
  { id: "neutral", name: "Neutral", proportion: 0.5, height: 167, shape: "relaxed" },
];
/** Where a model differs from RANGES. The narrowest necks and shoulders measured on women lie below what the old ranges allow at small heights [A2]. */
export const MODEL_RANGES: Record<BodyModel, Partial<Record<BodyKey, Range>>> = { female: { neck: half(27, 48), shoulder: half(32, 54) }, male: {}, neutral: { neck: half(28, 50), shoulder: half(33, 56) } };

/**
 * On top of FEMININE in lib/body.ts, only for bodies with a model: without it the start weighs less than asked. Checked against the 104 women near 162 cm and 56 kg in [A2]:
 * chest 86.7, buttock 94.4, thigh 55.6, calf 34.8. The waist is judged by us, because [A2] tapes it at the navel and FORME at the narrowest point; neutral lies between.
 */
export const MODEL_GIRTHS: Record<BodyModel, Partial<Record<Girth, number>>> = {
  female: { chest: 1.035, waist: 1.05, hip: 1.02, thigh: 1.05, calf: 1.015 }, male: {}, neutral: { chest: 1.015, waist: 1.02, hip: 1.01, thigh: 1.025 },
};

/** [at 170 cm and 65 kg, power of height, power of weight] */
type Fit = [at: number, h: number, w: number];
/** Upper arm and forearm were measured flexed, so relaxed ones are a little smaller. upperChest [A1] at the armpits, underbust and knee [A1], waistHeight [A1] natural waist, the rest [A2]. */
export const EXTRA_FIT: Partial<Record<ExtraMeasure, { female: Fit; male: Fit }>> = {
  underbust: { female: [77.5, -0.36, 0.44], male: [85.8, -0.46, 0.5] }, upperChest: { female: [89.4, -0.32, 0.42], male: [95.3, -0.33, 0.44] },
  upperArm: { female: [28.9, -0.75, 0.63], male: [31.5, -0.63, 0.55] }, forearm: { female: [25.8, -0.21, 0.38], male: [28.3, -0.19, 0.37] }, wrist: { female: [15.6, 0.29, 0.19], male: [16.6, 0.26, 0.19] },
  waistHeight: { female: [110.7, 1.08, 0.03], male: [108.3, 1.06, 0.03] }, knee: { female: [37.1, -0.11, 0.41], male: [36.2, -0.05, 0.36] }, ankle: { female: [21.5, 0.09, 0.25], male: [21.3, 0.06, 0.27] },
};
export const EXTRA_MEASURES: ExtraMeasure[] = ["underbust", "upperChest", "upperArm", "forearm", "wrist", "waistHeight", "abdomen", "highHip", "knee", "ankle", "footLength", "shoulderSlope", "volumeBalance", "muscularity", "posture"];
export const STORED_MEASURES: StoredMeasure[] = [...(Object.keys(DEFAULT_MEASUREMENTS) as MeasurementKey[]), ...EXTRA_MEASURES];

export const BODY_NOTE =
  "Height and weight give an approximate shape. Add more measurements to bring it closer. This is a styling aid, not a medical model or a size guarantee.";

/** updatedAt is the epoch so an untouched default never wins over a real profile when syncing. */
export const DEFAULT_PROFILE: BodyProfile = {
  id: "body-default", name: "Default", silhouette: "regular", measurements: DEFAULT_MEASUREMENTS,
  overrides: [], finish: "porcelain", updatedAt: "1970-01-01T00:00:00.000Z",
};
