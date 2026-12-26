import type { BodyKey, BodyProfile, StoredMeasure } from "@/contracts";
import { MEASUREMENT_LABELS } from "@/data/body";
import { isSet } from "@/lib/body";

export interface Held { key: BodyKey; label: string; asked: number; got: number }
const SKIP = new Set<StoredMeasure>(["proportion", "shoulderSlope", "volumeBalance", "muscularity", "posture"]);

/** Every value the person gave whose whole number the mannequin does not reach, the furthest first. `real` is what the mannequin measures. Under half a unit is rounding. */
export function heldMeasures(body: BodyProfile, real: Partial<Record<StoredMeasure, number>>): Held[] {
  return (Object.keys(real) as StoredMeasure[]).flatMap((k) => {
    const asked = body.measurements[k], got = real[k];
    if (SKIP.has(k) || asked === undefined || got === undefined || !isSet(body, k) || Math.round(asked) === Math.round(got) || Math.abs(asked - got) < 0.5) return [];
    return [{ key: k, label: MEASUREMENT_LABELS[k], asked, got }];
  }).sort((a, b) => Math.abs(b.asked - b.got) - Math.abs(a.asked - a.got));
}
