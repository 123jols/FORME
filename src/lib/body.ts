import type { BodyMeasurements, BodyProfile, MeasurementKey, SilhouetteId } from "@/contracts";
import { DEFAULT_MEASUREMENTS as D, RANGES, SILHOUETTES } from "@/data/body";

export const clampMeasure = (key: MeasurementKey, v: number): number => {
  const r = RANGES[key];
  return Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : D[key];
};
const round = (v: number) => Math.round(v * 10) / 10;

/** How strongly each girth follows weight at a fixed height. The waist takes the most, bone-led measures the least. */
const WEIGHT_RESPONSE = { shoulder: 0.16, chest: 0.5, waist: 0.78, hip: 0.46, thigh: 0.52, calf: 0.38, neck: 0.36 } as const;
/** Change from the default (0.2) to fully feminine (1). */
const FEMININE = { shoulder: -0.09, chest: -0.03, waist: -0.06, hip: 0.05, thigh: 0.03, calf: -0.02, neck: -0.14 } as const;
type Girth = keyof typeof WEIGHT_RESPONSE;

/** Plausible measurements for a height, weight, proportion and starting silhouette. An approximation, not anthropometry. */
export function estimate(height: number, weight: number, proportion: number, silhouette: SilhouetteId): BodyMeasurements {
  const h = height / D.height;
  const mass = weight / D.weight / (h * h);
  const f = (proportion - D.proportion) / (1 - D.proportion);
  const shape = SILHOUETTES.find((s) => s.id === silhouette)?.shape ?? {};
  const out = { ...D, height, weight, proportion };
  for (const k of Object.keys(WEIGHT_RESPONSE) as Girth[])
    out[k] = D[k] * h * mass ** WEIGHT_RESPONSE[k] * (1 + FEMININE[k] * f) * (shape[k] ?? 1);
  // Taller people carry slightly more of their height in the legs; the torso takes what is left below the neck.
  out.leg = D.leg * h ** 1.08;
  out.torso = height - out.leg - (D.height - D.leg - D.torso) * h;
  out.inseam = D.inseam + (out.leg - D.leg);
  out.arm = D.arm * h ** 1.03;
  out.shoe = D.shoe + (height - D.height) * 0.16 - f * 1.5;
  for (const k of Object.keys(out) as MeasurementKey[]) if (k !== "proportion") out[k] = clampMeasure(k, round(out[k]));
  out.shoe = Math.round(out.shoe * 2) / 2;
  return out;
}

/** Re-derive everything the user has not set directly. */
export function resolveBody(p: BodyProfile): BodyProfile {
  const m = p.measurements;
  const est = estimate(m.height, m.weight, m.proportion, p.silhouette);
  const set = new Set(p.overrides);
  const out = { ...est };
  for (const k of p.overrides) out[k] = m[k];
  // Leg, torso and inseam share one height: moving one moves the ones the user left alone.
  if (!set.has("leg")) {
    if (set.has("torso")) out.leg = clampMeasure("leg", round(est.leg - (out.torso - est.torso)));
    else if (set.has("inseam")) out.leg = clampMeasure("leg", round(est.leg + (out.inseam - est.inseam)));
  }
  if (!set.has("torso")) out.torso = clampMeasure("torso", round(est.torso - (out.leg - est.leg)));
  if (!set.has("inseam")) out.inseam = clampMeasure("inseam", round(est.inseam + (out.leg - est.leg)));
  return { ...p, measurements: out };
}

const DRIVERS: MeasurementKey[] = ["height", "weight", "proportion"];
export function withMeasurement(p: BodyProfile, key: MeasurementKey, value: number): BodyProfile {
  const measurements = { ...p.measurements, [key]: clampMeasure(key, value) };
  const overrides = DRIVERS.includes(key) || p.overrides.includes(key) ? p.overrides : [...p.overrides, key];
  return resolveBody({ ...p, measurements, overrides });
}
/** Hand one measurement back to the estimate. */
export const withoutOverride = (p: BodyProfile, key: MeasurementKey): BodyProfile =>
  resolveBody({ ...p, overrides: p.overrides.filter((k) => k !== key) });

export function withSilhouette(p: BodyProfile, id: SilhouetteId): BodyProfile {
  const s = SILHOUETTES.find((x) => x.id === id);
  // "Custom" keeps the shape on screen and stops estimating.
  if (!s || s.bmi === null)
    return { ...p, silhouette: "custom", overrides: (Object.keys(D) as MeasurementKey[]).filter((k) => !DRIVERS.includes(k)) };
  const weight = clampMeasure("weight", Math.round(s.bmi * (p.measurements.height / 100) ** 2 * 2) / 2);
  return resolveBody({ ...p, silhouette: id, overrides: [], measurements: { ...p.measurements, weight } });
}
export const resetBody = (p: BodyProfile): BodyProfile =>
  ({ ...p, silhouette: "regular", measurements: { ...D }, overrides: [] });
