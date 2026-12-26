import type { BodyKey, BodyMeasurements, BodyModel, BodyProfile, BodyRegion, BodyShape, ExtraMeasure, MeasurementKey, SilhouetteId, StoredMeasure } from "@/contracts";
import { DEFAULT_MEASUREMENTS as D, EXTRA_FIT, EXTRA_MEASURES, MODEL_GIRTHS, MODEL_RANGES, MODELS, RANGES, REGIONS, SHAPES, SILHOUETTES, SOLVED, type Range } from "@/data/body";

/** What a measure may be. With a model, the wheels should use this instead of RANGES. */
export const rangeOf = (key: BodyKey, model?: BodyModel): Range => (model && MODEL_RANGES[model][key]) || RANGES[key];
export const clampMeasure = (key: BodyKey, v: number, model?: BodyModel): number => {
  const r = rangeOf(key, model);
  return Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : key in D ? D[key as MeasurementKey] : (r.min + r.max) / 2;
};
const round = (v: number) => Math.round(v * 10) / 10;

/** How strongly each girth follows weight at a fixed height. The waist takes the most, bone-led measures the least. */
const WEIGHT_RESPONSE = { shoulder: 0.16, chest: 0.5, waist: 0.78, hip: 0.46, thigh: 0.52, calf: 0.38, neck: 0.36 } as const;
/** Change from the default (0.2) to fully feminine (1). */
const FEMININE = { shoulder: -0.09, chest: -0.03, waist: -0.06, hip: 0.05, thigh: 0.03, calf: -0.02, neck: -0.14 } as const;
type Girth = keyof typeof WEIGHT_RESPONSE;

const shapeFor = (id: SilhouetteId, model?: BodyModel) => (model && SHAPES[model].find((s) => s.id === id)) || SILHOUETTES.find((s) => s.id === id);
/** Plausible measurements for a height, weight, proportion and starting silhouette. An approximation, not anthropometry. */
export function estimate(height: number, weight: number, proportion: number, silhouette: SilhouetteId, model?: BodyModel): BodyMeasurements {
  const h = height / D.height;
  const mass = weight / D.weight / (h * h);
  const f = (proportion - D.proportion) / (1 - D.proportion);
  const shape = shapeFor(silhouette, model)?.shape ?? {};
  const out = { ...D, height, weight, proportion };
  for (const k of Object.keys(WEIGHT_RESPONSE) as Girth[])
    out[k] = D[k] * h * mass ** WEIGHT_RESPONSE[k] * (1 + FEMININE[k] * f) * (shape[k] ?? 1) * ((model && MODEL_GIRTHS[model][k]) ?? 1);
  // Taller people carry slightly more of their height in the legs; the torso takes what is left below the neck.
  out.leg = D.leg * h ** 1.08;
  out.torso = height - out.leg - (D.height - D.leg - D.torso) * h;
  out.inseam = D.inseam + (out.leg - D.leg);
  out.arm = D.arm * h ** 1.03;
  out.shoe = D.shoe + (height - D.height) * 0.16 - f * 1.5;
  for (const k of Object.keys(out) as MeasurementKey[]) if (k !== "proportion") out[k] = clampMeasure(k, round(out[k]), model);
  out.shoe = Math.round(out.shoe * 2) / 2;
  return out;
}

/** Foot length and EU size: a size is two thirds of a centimetre of last length (Paris points), and a last is about 1.5 cm longer than the foot. */
export const footOf = (shoe: number) => round(shoe / 1.5 - 1.5);
export const shoeOf = (foot: number) => clampMeasure("shoe", Math.round((foot + 1.5) * 3) / 2);

/** Re-derive everything the user has not set directly. */
export function resolveBody(p: BodyProfile): BodyProfile {
  const m = p.measurements;
  const est = estimate(m.height, m.weight, m.proportion, p.silhouette, p.model);
  const set = new Set(p.overrides);
  const out: BodyShape = { ...est };
  for (const k of p.overrides) { const v = m[k]; if (v !== undefined) out[k] = v; }
  if (out.footLength !== undefined && !set.has("shoe")) out.shoe = shoeOf(out.footLength);
  // Leg, torso and inseam share one height: moving one moves the ones the user left alone.
  if (!set.has("leg")) {
    if (set.has("torso")) out.leg = clampMeasure("leg", round(est.leg - (out.torso - est.torso)));
    else if (set.has("inseam")) out.leg = clampMeasure("leg", round(est.leg + (out.inseam - est.inseam)));
  }
  if (!set.has("torso")) out.torso = clampMeasure("torso", round(est.torso - (out.leg - est.leg)));
  if (!set.has("inseam")) out.inseam = clampMeasure("inseam", round(est.inseam + (out.leg - est.leg)));
  return { ...p, measurements: out };
}

const DRIVERS: StoredMeasure[] = ["height", "weight", "proportion"];
/** The name a measure is stored under. */
const stored = (k: BodyKey): StoredMeasure => (k === "bust" ? "chest" : k === "legToTorso" ? "leg" : k);

/** The mannequin this body started from. Bodies from before that choice are read by their proportion. */
export const modelOf = (p: Pick<BodyProfile, "model" | "measurements">): BodyModel => p.model ?? (p.measurements.proportion < 0.35 ? "male" : p.measurements.proportion > 0.65 ? "female" : "neutral");
/** The person gave this value themselves. */
export const isSet = (p: Pick<BodyProfile, "overrides">, key: BodyKey): boolean => p.overrides.includes(stored(key)) || (key === "legToTorso" && p.overrides.includes("torso"));

/** Any measure to show: the one that was set, or an estimate. Only a set one reaches the mannequin, so mark the others as estimates. */
export function bodyValue(p: BodyProfile, key: BodyKey): number {
  const m = p.measurements;
  if (key === "legToTorso") return Math.round((m.leg / m.torso) * 100) / 100;
  const v = m[stored(key)];
  return v ?? estimateExtra(p, key as ExtraMeasure);
}
function estimateExtra(p: BodyProfile, key: ExtraMeasure): number {
  const m = p.measurements, fit = EXTRA_FIT[key];
  if (key === "footLength") return clampMeasure(key, footOf(m.shoe));
  if (key === "abdomen") return clampMeasure(key, round((m.waist + m.hip) / 2));
  if (key === "highHip") return clampMeasure(key, round(m.waist + (m.hip - m.waist) * 0.75));
  if (!fit) return 0.5;
  const of = ([at, h, w]: [number, number, number]) => at * (m.height / 170) ** h * (m.weight / 65) ** w, t = Math.min(1, Math.max(0, (m.proportion - D.proportion) / (1 - D.proportion)));
  // The ribcage follows the bust that was typed in.
  const near = key === "underbust" || key === "upperChest" ? m.chest / estimate(m.height, m.weight, m.proportion, p.silhouette, p.model).chest : 1;
  return clampMeasure(key, round((of(fit.male) * (1 - t) + of(fit.female) * t) * near));
}
/** What to offer in a region: only measures the mannequin really follows. The one chest tape is called bust on the female mannequin. */
export const measuresFor = (region: BodyRegion, model: BodyModel, solved: ReadonlySet<BodyKey> = SOLVED): BodyKey[] =>
  (REGIONS.find((r) => r.id === region)?.keys ?? []).filter((k) => solved.has(k) && k !== (model === "female" ? "chest" : "bust"));

/** "Custom" with a model keeps the shape on screen. When height or weight changes, everything the person has not set moves in step instead of jumping to an estimate. */
function carry(was: BodyProfile, now: BodyProfile): BodyProfile {
  const est = (p: BodyProfile) => estimate(p.measurements.height, p.measurements.weight, p.measurements.proportion, "custom", p.model);
  const a = est(was), b = est(now), m = { ...now.measurements }, set = new Set(now.overrides);
  for (const k of Object.keys(D) as MeasurementKey[]) if (!DRIVERS.includes(k) && !set.has(k) && m[k] === was.measurements[k]) m[k] = clampMeasure(k, round((m[k] * b[k]) / a[k]), now.model);
  if (m.footLength !== undefined && m.footLength !== was.measurements.footLength && !set.has("shoe")) m.shoe = shoeOf(m.footLength);
  // One height is shared here too.
  const by = (k: "leg" | "torso" | "inseam") => (was.measurements.height === m.height ? m[k] - was.measurements[k] : 0), leg = by("leg") || -by("torso") || by("inseam");
  if (leg) for (const [k, d] of [["leg", leg], ["torso", -leg], ["inseam", leg]] as const) if (!set.has(k) && m[k] === was.measurements[k]) m[k] = clampMeasure(k, round(m[k] + d), now.model);
  return { ...now, measurements: m };
}
const settle = (was: BodyProfile, now: BodyProfile) => (now.model && now.silhouette === "custom" ? carry(was, now) : resolveBody(now));

export function withMeasurement(p: BodyProfile, key: BodyKey, value: number): BodyProfile {
  if (key === "legToTorso") {
    // Leg and torso share what is left of the height, so the ratio decides both.
    const { leg, torso } = p.measurements, r = clampMeasure(key, value), free = { ...p, overrides: p.overrides.filter((k) => k !== "torso") };
    return withMeasurement(free, "leg", round(((leg + torso) * r) / (1 + r)));
  }
  const k = stored(key), measurements = { ...p.measurements, [k]: clampMeasure(k, value, p.model) };
  const overrides = p.overrides.includes(k) || k === "proportion" || (!p.model && DRIVERS.includes(k)) ? p.overrides : [...p.overrides, k];
  return settle(p, { ...p, measurements, overrides });
}
/** Hand one measurement back to the estimate. */
export function withoutOverride(p: BodyProfile, key: BodyKey): BodyProfile {
  const gone: StoredMeasure[] = key === "legToTorso" ? ["leg", "torso"] : [stored(key)], free = { ...p, overrides: p.overrides.filter((k) => !gone.includes(k)) };
  if (p.model && (gone[0] === "height" || gone[0] === "weight")) return start(free, p.model, p.silhouette);
  if (!p.model || p.silhouette !== "custom") return resolveBody(free);
  const m = { ...p.measurements }, est = estimate(m.height, m.weight, m.proportion, "custom", p.model);
  for (const k of gone) if (k in est) m[k] = est[k as MeasurementKey]; else delete m[k];
  return { ...free, measurements: m };
}

const weightFor = (bmi: number, height: number) => clampMeasure("weight", Math.round(bmi * (height / 100) ** 2 * 2) / 2);
/** For bodies without a model, where a shape also sets the weight and drops what was set. New screens use withShape. */
export function withSilhouette(p: BodyProfile, id: SilhouetteId): BodyProfile {
  const s = SILHOUETTES.find((x) => x.id === id);
  // "Custom" keeps the shape on screen and stops estimating.
  if (!s || s.bmi === null)
    return { ...p, silhouette: "custom", overrides: [...(Object.keys(D) as MeasurementKey[]).filter((k) => !DRIVERS.includes(k)), ...p.overrides.filter((k) => EXTRA_MEASURES.includes(k as ExtraMeasure))] };
  return resolveBody({ ...p, silhouette: id, overrides: [], measurements: { ...p.measurements, weight: weightFor(s.bmi, p.measurements.height) } });
}

/** Gives a body from before the choice its model, without changing how it looks. */
function adopt(p: BodyProfile): BodyProfile {
  if (p.model) return p;
  // Height and weight were not marked then. Whatever differs from the default was typed in. "Custom" marked everything, so there it says nothing.
  const own = p.silhouette === "custom" ? [] : p.overrides, given = (["height", "weight"] as const).filter((k) => p.measurements[k] !== D[k]);
  return { ...p, model: modelOf(p), overrides: [...given, ...own.filter((k) => !DRIVERS.includes(k))] };
}
/** What was set stays; height and weight nobody gave come from the model and the shape. */
function start(p: BodyProfile, model: BodyModel, shape: SilhouetteId, proportion = p.measurements.proportion): BodyProfile {
  const s = shapeFor(shape, model), was = p.measurements, set = (k: StoredMeasure) => p.overrides.includes(k);
  const height = set("height") ? was.height : (s?.height ?? (p.model === model && shape === "custom" ? was.height : MODELS.find((m) => m.id === model)!.height));
  const weight = set("weight") ? was.weight : s?.bmi ? weightFor(s.bmi, height) : weightFor(was.weight / (was.height / 100) ** 2, height);
  return settle(p, { ...p, model, silhouette: shape, measurements: { ...was, height, weight, proportion } });
}
/** Another mannequin to start from. Measures the person gave stay, and so does a shape that this mannequin has too. */
export function withModel(p: BodyProfile, model: BodyModel): BodyProfile {
  if (p.model === model) return p;
  const a = adopt(p), info = MODELS.find((m) => m.id === model)!, shape = SHAPES[model].some((s) => s.id === a.silhouette) ? a.silhouette : info.shape;
  return start(a, model, shape, info.proportion);
}
/** A starting shape of the body's own mannequin. Never replaces a measure, height or weight that was set. */
export function withShape(p: BodyProfile, id: SilhouetteId): BodyProfile {
  const a = adopt(p), model = modelOf(a);
  // The numbers on screen stay; from here on they only move in step.
  if (id === "custom") return { ...a, silhouette: "custom", measurements: p.measurements };
  return start(a, model, SHAPES[model].some((s) => s.id === id) ? id : MODELS.find((m) => m.id === model)!.shape);
}
/** Back to how the mannequin came. Name, finish, preferred fit, pose and looks stay. */
export function resetBody(p: BodyProfile): BodyProfile {
  if (!p.model) return { ...p, silhouette: "regular", measurements: { ...D }, overrides: [] };
  const { proportion, shape } = MODELS.find((m) => m.id === p.model)!;
  return start({ ...p, overrides: [], measurements: { ...D } }, p.model, shape, proportion);
}
/** The same body for the eye and for the person: everything except when it was saved. */
export const sameBody = (a: BodyProfile, b: BodyProfile): boolean => {
  const key = ({ measurements, overrides, ...rest }: BodyProfile) => JSON.stringify([Object.entries(measurements).sort(), [...overrides].sort(), Object.entries({ ...rest, updatedAt: "" }).filter(([, v]) => v !== undefined).sort()]);
  return a === b || key(a) === key(b);
};
