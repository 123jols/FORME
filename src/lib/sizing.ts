/** Comparing a seller's size chart with the saved body. It explains in words and never promises a fit. */
import type { BodyProfile, FitId, GarmentDef, GarmentMeasures, MeasurementKey, SizeChart, SizeMeasure, Slot } from "@/contracts";
import { DEFAULT_MEASUREMENTS } from "@/data/body";

export const CM_PER_INCH = 2.54;
/** Flat widths that have to be doubled for a circumference. Shoulder, length, sleeve and inseam are straight lines. */
const ROUND: SizeMeasure[] = ["chest", "waist", "hip", "thigh", "legOpening"];
export const toCm = (v: number, unit: SizeChart["unit"]) => (unit === "in" ? v * CM_PER_INCH : v);
/** A value in centimetres, widths as full circumferences. Null while the user has not said what the chart means. */
export function garmentCm(chart: Pick<SizeChart, "unit" | "measure">, k: SizeMeasure, v: number | undefined): number | null {
  if (v === undefined || !(v > 0)) return null;
  if (!ROUND.includes(k)) return toCm(v, chart.unit);
  return chart.measure === null ? null : toCm(v, chart.unit) * (chart.measure === "flat" ? 2 : 1);
}
/** A hint for the question "flat or all around?", from sizes no adult garment has. The user still answers it. */
export function likelyMeasure(chart: SizeChart): "flat" | "around" | null {
  const votes = chart.rows.flatMap((r) => (["chest", "hip"] as const).flatMap((k) => { const v = r.values[k]; return v ? [toCm(v, chart.unit)] : []; }));
  if (!votes.length) return null;
  return votes.every((v) => v < 74) ? "flat" : votes.every((v) => v > 78) ? "around" : null;
}

/** Room between body and cloth in cm, up to which each fit reaches. */
const EASE = { chest: [[7, "fitted"], [15, "regular"], [23, "relaxed"], [35, "oversized"], [Infinity, "extra"]], hip: [[6, "fitted"], [12, "regular"], [20, "relaxed"], [30, "oversized"], [Infinity, "extra"]] } as const satisfies Record<string, readonly (readonly [number, FitId])[]>;
const ORDER: FitId[] = ["fitted", "regular", "relaxed", "oversized", "extra"];
const fitFor = (k: "chest" | "hip", ease: number): FitId => EASE[k].find(([to]) => ease < to)?.[1] ?? "extra";
const FEEL: Record<FitId, string> = { fitted: "Close", regular: "Regular", relaxed: "Relaxed", oversized: "Oversized", extra: "Very oversized" };

export interface SizeRow {
  size: string; /** How it would sit. null: smaller than the body. */ fit: FitId | null;
  /** Short sentences, most important first. */ words: string[];
  /** Room in cm where it could be compared; negative is smaller than the body. */ ease: Partial<Record<"chest" | "waist" | "hip" | "thigh", number>>;
  /** Where the hem ends, in cm from the top of the shoulder (tops) or as the inseam (bottoms), to draw it on the figure. */ hem?: number;
}
export type SizeAdvice =
  | { ok: true; rows: SizeRow[]; /** Closest to the wanted fit. null when every size is too small. */ best: string | null; /** Compared with values that are estimated from height and weight. */ estimated: MeasurementKey[]; note: string }
  | { ok: false; reason: "no-chart" | "flat-or-around" | "missing-measure" | "not-for-this"; words: string; /** what would help */ needs: SizeMeasure[] };
const no = (reason: Extract<SizeAdvice, { ok: false }>["reason"], words: string, needs: SizeMeasure[] = []): SizeAdvice => ({ ok: false, reason, words, needs });

export function sizeAdvice(chart: SizeChart | undefined, body: Pick<BodyProfile, "measurements" | "overrides">, want: FitId, slot: Slot): SizeAdvice {
  if (slot === "shoes" || slot === "accessory") return no("not-for-this", "Sizes can be compared for tops, jackets and bottoms.");
  if (!chart?.rows.length) return no("no-chart", "Not enough information. Add a picture of the seller's size chart, or type the measurements.");
  const upper = slot !== "bottom", lead = upper ? "chest" : chart.rows.some((r) => r.values.hip) ? "hip" : "waist", m = body.measurements;
  if (!chart.rows.some((r) => r.values[lead])) return no("missing-measure", `Not enough information. The chart has no ${upper ? "chest width" : "waist or hip"}.`, upper ? ["chest"] : ["waist", "hip"]);
  if (chart.measure === null) return no("flat-or-around", "Is the width measured flat, or all the way around?");
  // A jacket goes over other clothes, so the same room feels closer.
  const over = slot === "outerwear" ? 5 : 0, used = new Set<MeasurementKey>();
  const rows = chart.rows.flatMap((r): (SizeRow & { v: number })[] => {
    const g = (k: SizeMeasure) => garmentCm(chart, k, r.values[k]), ease: SizeRow["ease"] = {}, words: string[] = [];
    const room = (k: "chest" | "waist" | "hip" | "thigh") => { const v = g(k); if (v !== null) { ease[k] = Math.round((v - m[k]) * 10) / 10; used.add(k); } return ease[k]; };
    let fit: FitId | null = null, v = 0, hem: number | undefined;
    if (upper) {
      const e = room("chest");
      if (e === undefined) return [];
      v = e - over;
      fit = e < 0 ? null : fitFor("chest", v);
      words.push(fit === null ? "Smaller than your chest measurement." : `${FEEL[fit]} through the chest.`);
      const shoulder = g("shoulder"), length = g("length"), sleeve = g("sleeve");
      if (shoulder !== null) { const d = shoulder - m.shoulder; used.add("shoulder"); if (d >= 4) words.push("The shoulder seam drops down the arm."); else if (d <= -2) words.push("Narrower than your shoulders."); }
      if (length !== null) { const d = length - m.torso; used.add("torso"); hem = length; words.push(d < -5 ? "Cropped, ends above the hips." : d < 6 ? "Ends around the hips." : d < 16 ? "Covers the hips." : "Long, ends on the thighs."); }
      // Short sleeves are meant to be short.
      if (sleeve !== null && sleeve > m.arm * 0.75) { const d = sleeve + ((shoulder ?? m.shoulder) - m.shoulder) / 2 - m.arm; used.add("arm"); if (d > 4) words.push("The sleeves reach over the hands."); else if (d < -3) words.push("The sleeves end above the wrist."); }
    } else {
      const w = room("waist"), h = room("hip"), t = room("thigh"), e = lead === "hip" ? h : w;
      if (e === undefined) return [];
      v = lead === "hip" ? e : e * 2;
      fit = e < 0 ? null : fitFor("hip", v);
      if (h !== undefined) words.push(h < 0 ? "Smaller than your hip measurement." : `${FEEL[fitFor("hip", h)]} through the hips.`);
      if (w !== undefined) { words.push(w < -1 ? "The waist is smaller than yours. It only works if it stretches." : w <= 5 ? "Sits at the waist without a belt." : "Loose at the waist, so plan a belt."); if (w < -1) fit = null; }
      if (t !== undefined && t < 2) words.push("Tight at the thighs.");
      const inseam = g("inseam");
      if (inseam !== null) { const d = inseam - m.inseam; used.add("inseam"); hem = inseam; words.push(d < -12 ? "Ends well above the ankle." : d < -5 ? "Ends at the ankle." : d < 3 ? "Ends at the shoe." : "Long enough to stack over the shoe."); }
    }
    return [{ size: r.size, fit, words, ease, v, ...(hem === undefined ? {} : { hem: Math.round(hem * 10) / 10 }) }];
  });
  if (!rows.length) return no("missing-measure", "Not enough information in this chart.", [lead]);
  const edges = EASE[upper ? "chest" : "hip"], at = ORDER.indexOf(want), lo = at ? edges[at - 1][0] : 0, hi = edges[at][0], goal = Number.isFinite(hi) ? (lo + hi) / 2 : lo + 6;
  const best = rows.filter((r) => r.fit !== null).sort((a, b) => Math.abs(a.v - goal) - Math.abs(b.v - goal))[0]?.size ?? null;
  return {
    ok: true, best, estimated: [...used].filter((k) => !body.overrides.includes(k)), note: "A comparison of measurements, not a guarantee. Cloth, cut and how the seller measures all change the fit.",
    rows: rows.map((r) => ({ size: r.size, fit: r.fit, words: r.words, ease: r.ease, ...(r.hem === undefined ? {} : { hem: r.hem }) })),
  };
}

/** The body length that carries a garment's length along: a longer torso pulls the same template further down. */
const CARRIED: Partial<Record<SizeMeasure, "torso" | "arm" | "inseam">> = { length: "torso", sleeve: "arm", inseam: "inseam" };
export interface MeasuredFit {
  /** null: no width that can be compared, so the fit stays what it was. */ fit: FitId | null; controls: Record<string, number>;
  /** The thing is smaller than the body here. It is drawn as close as the template goes; say so. */ tooSmall: SizeMeasure[];
  /** Beyond what the template can show. */ capped: SizeMeasure[]; /** Known measures that change nothing in the picture. */ unused: SizeMeasure[];
}
/**
 * What the measures of a garment mean for its 3D shape on this body. Width picks the fit, lengths set their own control: nothing is
 * ever scaled as a whole. Values read off a photo do not count, because a photo has no scale.
 */
export function fitFromMeasures(g: Pick<GarmentDef, "slot" | "fits" | "measured">, m: GarmentMeasures, body: Pick<BodyProfile, "measurements">): MeasuredFit {
  const out: MeasuredFit = { fit: null, controls: {}, tooSmall: [], capped: [], unused: [] }, b = body.measurements, used = new Set<SizeMeasure>();
  const cm = (k: SizeMeasure) => (m.sources[k] === "estimate" ? null : garmentCm(m, k, m.values[k]));
  if (g.slot !== "shoes" && g.slot !== "accessory") {
    const hip = cm("hip"), waist = cm("waist"), chest = cm("chest"), over = g.slot === "outerwear" ? 5 : 0;
    const [k, room, table]: [SizeMeasure, number | null, "chest" | "hip"] = g.slot !== "bottom" ? ["chest", chest === null ? null : chest - b.chest, "chest"] : hip !== null ? ["hip", hip - b.hip, "hip"] : ["waist", waist === null ? null : (waist - b.waist) * 2, "hip"];
    if (room !== null && g.fits.length) {
      const want = room < 0 ? 0 : ORDER.indexOf(fitFor(table, room - over));
      out.fit = [...g.fits].sort((x, y) => Math.abs(ORDER.indexOf(x) - want) - Math.abs(ORDER.indexOf(y) - want))[0];
      used.add(k);
      if (room < 0) out.tooSmall.push(k); else if (out.fit !== ORDER[want]) out.capped.push(k);
    }
  }
  for (const [name, c] of Object.entries(g.measured ?? {})) {
    const v = c && cm(c.measure);
    if (!c || v === null || v === undefined || c.cm[0] === c.cm[1]) continue;
    const along = CARRIED[c.measure], t = (v * (along ? DEFAULT_MEASUREMENTS[along] / b[along] : 1) - c.cm[0]) / (c.cm[1] - c.cm[0]);
    used.add(c.measure);
    out.controls[name] = Math.min(1, Math.max(0, Math.round(t * 1000) / 1000));
    if ((t < -0.02 || t > 1.02) && !out.capped.includes(c.measure)) out.capped.push(c.measure);
  }
  out.unused = (Object.keys(m.values) as SizeMeasure[]).filter((k) => m.values[k] !== undefined && !used.has(k));
  return out;
}
