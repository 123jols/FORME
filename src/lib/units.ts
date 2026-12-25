import type { MeasurementKey } from "@/contracts";
import { CM_PER_IN, KG_PER_LB, feetInches } from "@/components/wheel/units";

/** Read-only text for a stored value. The wheels have their own scales in components/wheel/units.ts. */
export function formatMeasure(key: MeasurementKey, value: number, units: "metric" | "imperial"): string {
  const n = (v: number) => String(Math.round(v * 10) / 10);
  if (key === "shoe") return `EU ${n(value)}`;
  if (key === "proportion") return value < 0.35 ? "Masculine" : value > 0.65 ? "Feminine" : "Neutral";
  if (units === "metric") return `${n(value)} ${key === "weight" ? "kg" : "cm"}`;
  if (key === "weight") return `${Math.round(value / KG_PER_LB)} lb`;
  if (key !== "height") return `${n(value / CM_PER_IN)} in`;
  const { feet, inches } = feetInches(value / CM_PER_IN);
  return `${feet} ft ${n(inches)} in`;
}
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
export const formatPHP = (v: number) => peso.format(v);
export const formatRange = ([a, b]: [number, number]) => (Math.round(a) === Math.round(b) ? formatPHP(a) : `${formatPHP(a)} to ${formatPHP(b)}`);
