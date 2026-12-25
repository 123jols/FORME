import type { MeasurementKey } from "@/contracts";

export type UnitSystem = "metric" | "imperial";
export type MeasureKind = "height" | "length" | "weight";

export const CM_PER_IN = 2.54;
export const KG_PER_LB = 0.45359237;

/** A wheel's scale, in the unit shown to the person. Stored values stay in cm and kg. */
export interface Scale {
  unit: string; step: number;
  /** Steps between numbered ticks, and between half-length ticks. */ major: number; medium: number;
  toDisplay(stored: number): number; toStored(display: number): number;
  /** Readout. */ format(display: number): string;
  /** Numeral engraved on the drum. */ tick(display: number): string;
  /** Spoken by screen readers. */ speak(display: number): string;
  /** Free text to display units, or null. */ parse(text: string): number | null;
}

const trim = (n: number) => String(Math.round(n * 10) / 10);
const number = (s: string) => {
  const m = s.trim().replace(",", ".").match(/^(\d+(?:\.\d+)?)\s*(?:cm|kg|lbs?|in|["″])?$/i);
  return m ? Number(m[1]) : null;
};
const same = (n: number) => n;

/** Rounds first, so 71.8 in becomes 6 ft 0 in and never 5 ft 12 in. */
export function feetInches(totalInches: number, step = 0.5): { feet: number; inches: number } {
  const total = Math.round(totalInches / step) * step;
  const feet = Math.floor(total / 12);
  return { feet, inches: total - feet * 12 };
}
const halves = (inches: number) => `${Math.floor(inches) || (inches % 1 ? "" : "0")}${inches % 1 ? "½" : ""}`;

/** Accepts 5'10, 5′10″, 5 ft 10.5 in, 5 10, 70 in, and 178 cm. Returns inches. */
export function parseFeetInches(text: string): number | null {
  const s = text.trim().toLowerCase().replace(",", ".").replace(/½/g, ".5").replace(/\s+\.5/g, ".5");
  const cm = s.match(/^(\d+(?:\.\d+)?)\s*cm$/);
  if (cm) return Number(cm[1]) / CM_PER_IN;
  const ft = s.match(/^(\d+)\s*(?:'|′|’|ft|feet|foot|\s(?=\s*\d))\s*(\d*(?:\.\d+)?)\s*(?:"|″|”|''|in|inches)?$/);
  if (ft) {
    const inches = Number(ft[2] || 0);
    return inches < 12 ? Number(ft[1]) * 12 + inches : null;
  }
  const bare = s.match(/^(\d+(?:\.\d+)?)\s*("|″|in|inches)?$/);
  if (!bare) return null;
  const n = Number(bare[1]);
  // A bare 5 or 6 can only mean feet.
  return !bare[2] && n < 9 ? n * 12 : n;
}

const metricLength = (step: number): Scale => ({
  unit: "cm", step, major: 10, medium: 5, toDisplay: same, toStored: same,
  format: step === 1 ? trim : (v) => v.toFixed(1), tick: trim, speak: (v) => `${trim(v)} centimetres`,
  parse: (t) => {
    const imperial = /['′’]|ft/i.test(t) ? parseFeetInches(t) : null;
    if (imperial !== null) return imperial * CM_PER_IN;
    const n = number(t);
    return n !== null && /in|["″]/i.test(t) ? n * CM_PER_IN : n;
  },
});

const scales: Record<UnitSystem, Record<MeasureKind, Scale>> = {
  metric: {
    height: metricLength(1),
    length: metricLength(0.5),
    weight: {
      unit: "kg", step: 0.5, major: 10, medium: 5, toDisplay: same, toStored: same,
      format: (v) => v.toFixed(1), tick: trim, speak: (v) => `${trim(v)} kilograms`,
      parse: (t) => { const n = number(t); return n !== null && /lb/i.test(t) ? n * KG_PER_LB : n; },
    },
  },
  imperial: {
    height: {
      unit: "", step: 0.5, major: 12, medium: 6,
      toDisplay: (cm) => cm / CM_PER_IN, toStored: (i) => i * CM_PER_IN,
      format: (v) => { const { feet, inches } = feetInches(v); return `${feet}′${halves(inches)}″`; },
      tick: (v) => { const { feet, inches } = feetInches(v); return inches ? `${feet}′${inches}` : `${feet}′`; },
      speak: (v) => { const { feet, inches } = feetInches(v); return `${feet} feet ${trim(inches)} inches`; },
      parse: parseFeetInches,
    },
    length: {
      unit: "in", step: 0.25, major: 8, medium: 4,
      toDisplay: (cm) => cm / CM_PER_IN, toStored: (i) => i * CM_PER_IN,
      format: (v) => (Math.round(v * 4) / 4).toFixed(2), tick: trim, speak: (v) => `${Math.round(v * 4) / 4} inches`,
      parse: (t) => { const n = number(t); return n !== null && /cm/i.test(t) ? n / CM_PER_IN : n; },
    },
    weight: {
      unit: "lb", step: 1, major: 10, medium: 5,
      toDisplay: (kg) => kg / KG_PER_LB, toStored: (lb) => lb * KG_PER_LB,
      format: (v) => String(Math.round(v)), tick: trim, speak: (v) => `${Math.round(v)} pounds`,
      parse: (t) => { const n = number(t); return n !== null && /kg/i.test(t) ? n / KG_PER_LB : n; },
    },
  },
};

export const scaleFor = (system: UnitSystem, kind: MeasureKind): Scale => scales[system][kind];
/** Shoe size and proportion are not lengths; use <Wheel> directly for those. */
export const kindOf = (key: MeasurementKey): MeasureKind => (key === "height" ? "height" : key === "weight" ? "weight" : "length");

/** Snap to multiples of step, so numerals stay on round numbers, inside the limits. */
export function snapToStep(v: number, step: number, min: number, max: number): number {
  const lo = Math.ceil(min / step - 1e-6), hi = Math.floor(max / step + 1e-6);
  const n = Math.min(hi, Math.max(lo, Math.round(v / step)));
  return Number((n * step).toFixed(6));
}
