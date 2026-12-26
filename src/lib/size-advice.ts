/**
 * A seller's size chart next to the measures a person confirmed, size by size. Room and length in plain words, nothing else:
 * no verdict on the body, no promise of fit, and a missing dimension is named instead of guessed. Pure.
 * lib/sizing.ts answers another question: which fit a garment has, also from estimates.
 */
import type { BodyProfile, ClosetItem, MeasurementKey, SizeChart, SizeMeasure, Slot } from "@/contracts";
import { garmentCm } from "./sizing";

type Around = "chest" | "waist" | "hip" | "thigh";
/** The body measure each dimension is held against. */
const BODY: Partial<Record<SizeMeasure, MeasurementKey>> = { chest: "chest", shoulder: "shoulder", waist: "waist", hip: "hip", thigh: "thigh", length: "torso", sleeve: "arm", inseam: "inseam" };
const AT: Record<Around, string> = { chest: "around the chest", waist: "around the waist", hip: "around the hips", thigh: "around the thighs" };
const NAME: Record<SizeMeasure, string> = { chest: "chest", shoulder: "shoulder width", waist: "waist", hip: "hips", thigh: "thigh", length: "length", sleeve: "sleeve length", inseam: "inseam", rise: "rise", legOpening: "leg opening" };
const YOURS: Partial<Record<MeasurementKey, string>> = { chest: "chest", shoulder: "shoulder width", waist: "waist", hip: "hips", thigh: "thigh", torso: "torso length", arm: "arm length", inseam: "inseam" };
/** What matters for each kind of thing, most important first. */
const ASKED: Partial<Record<Slot, SizeMeasure[]>> = { top: ["chest", "shoulder", "length", "sleeve"], outerwear: ["chest", "shoulder", "length", "sleeve"], bottom: ["waist", "hip", "thigh", "inseam"] };
const isAround = (k: SizeMeasure): k is Around => k in AT;
const cm = (v: number) => `${Math.round(Math.abs(v))} cm`;
const list = (w: string[]) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`);

export interface SizeLine { measure: SizeMeasure; /** Garment minus body in cm. Around: all the way around. */ difference: number; words: string }
export interface SizeComparison {
  sizes: { size: string; lines: SizeLine[] }[];
  /** From each size to the next one in the chart: "L has more room around the hips than M." */ steps: { from: string; to: string; words: string }[];
  /** Not in the chart. */ missingInChart: SizeMeasure[]; /** In the chart, but the person has not confirmed the measure, so it is not compared. */ missingOnYou: MeasurementKey[];
  /** The chart does not say whether widths are flat or all around. Ask; widths are left out until then. */ askFlatOrAround: boolean;
  /** What is missing, as sentences. Always shown with the result. */ notes: string[];
}
function words(k: SizeMeasure, d: number): string {
  const n = Math.round(d);
  if (isAround(k)) return n < 0 ? `${cm(n)} smaller than your measurement ${AT[k]}.` : n === 0 ? `The same as your measurement ${AT[k]}.` : `${cm(n)} of room ${AT[k]}.`;
  if (k === "shoulder") return n === 0 ? "As wide as your shoulders." : `${cm(n)} ${n > 0 ? "wider" : "narrower"} than your shoulders.`;
  const what = { length: ["Ends level with your hip joint.", "below your hip joint", "above your hip joint"], sleeve: ["The sleeves are as long as your arms.", "longer than your arms", "shorter than your arms"], inseam: ["The inseam is the same as yours.", "longer than your inseam", "shorter than your inseam"] }[k as "length" | "sleeve" | "inseam"];
  return n === 0 ? what[0] : `${k === "length" ? "Ends about " : k === "sleeve" ? "The sleeves are " : ""}${cm(n)} ${n > 0 ? what[1] : what[2]}.`;
}

export function compareSizes(chart: SizeChart | undefined, body: Pick<BodyProfile, "measurements" | "overrides">, slot: Slot): SizeComparison {
  const out: SizeComparison = { sizes: [], steps: [], missingInChart: [], missingOnYou: [], askFlatOrAround: false, notes: [] }, asked = ASKED[slot];
  if (!asked) { out.notes.push("Charts for shoes and accessories cannot be compared with your measurements."); return out; }
  if (!chart?.rows.length) { out.missingInChart = asked; out.notes.push("There is no size chart for this piece yet."); return out; }
  const has = (k: SizeMeasure) => chart.rows.some((r) => (r.values[k] ?? 0) > 0);
  // A dress has a waist and hips although it hangs with the tops, so whatever the chart holds is compared.
  const keys = [...new Set([...asked, ...(Object.keys(BODY) as SizeMeasure[]).filter(has)])];
  out.missingInChart = asked.filter((k) => !has(k));
  out.askFlatOrAround = chart.measure === null && keys.some((k) => isAround(k) && has(k));
  out.missingOnYou = [...new Set(keys.filter(has).map((k) => BODY[k]!).filter((k) => !body.overrides.includes(k)))];
  const value = (r: SizeChart["rows"][number], k: SizeMeasure) => garmentCm(chart, k, r.values[k]);
  out.sizes = chart.rows.map((r) => ({
    size: r.size,
    lines: keys.flatMap((k): SizeLine[] => {
      const v = value(r, k), of = BODY[k]!;
      if (v === null || !body.overrides.includes(of)) return [];
      const d = Math.round((v - body.measurements[of]) * 10) / 10;
      // A short sleeve is short on purpose; its distance to the wrist says nothing.
      if (k === "sleeve" && v < body.measurements.arm * 0.75) return [{ measure: k, difference: d, words: "Short sleeves." }];
      return [{ measure: k, difference: d, words: words(k, d) }];
    }),
  }));
  out.steps = chart.rows.slice(1).flatMap((r, i) => {
    const was = chart.rows[i], room: string[] = [], less: string[] = [], long: string[] = [];
    for (const k of keys) {
      const a = value(was, k), b = value(r, k);
      if (a === null || b === null || Math.abs(b - a) < 0.5) continue;
      if (isAround(k)) (b > a ? room : less).push(AT[k]); else long.push(k === "shoulder" ? `${cm(b - a)} ${b > a ? "wider" : "narrower"} at the shoulders` : `${cm(b - a)} ${b > a ? "longer" : "shorter"} in the ${k === "length" ? "body" : k === "sleeve" ? "sleeves" : "leg"}`);
    }
    const parts = [...(room.length ? [`has more room ${list(room)}`] : []), ...(less.length ? [`has less room ${list(less)}`] : []), ...(long.length ? [`is ${list(long)}`] : [])];
    return parts.length ? [{ from: was.size, to: r.size, words: `Compared with ${was.size}, ${r.size} ${list(parts)}.` }] : [];
  });
  if (out.askFlatOrAround) out.notes.push("The chart does not say whether widths are measured flat or all the way around, so they are not compared yet.");
  if (out.missingInChart.length) out.notes.push(`The chart does not give: ${list(out.missingInChart.map((k) => NAME[k]))}.`);
  if (out.missingOnYou.length) out.notes.push(`Add your ${list(out.missingOnYou.map((k) => YOURS[k] ?? k))} to compare ${out.missingOnYou.length > 1 ? "them" : "it"}.`);
  return out;
}
/** For something from a shop. */
export const compareItemSizes = (item: Pick<ClosetItem, "slot" | "product">, body: Pick<BodyProfile, "measurements" | "overrides">): SizeComparison => compareSizes(item.product?.sizeChart, body, item.slot);
