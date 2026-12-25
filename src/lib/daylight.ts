/** Time of Day: how a studio light changes from dawn to night. Tropical day, sun up from about 6 to 18. */
import type { DayLight } from "@/contracts";

interface Key { h: number; label: string; az: number; el: number; power: number; soft: number; key: string; sky: string; fill: number }
const KEYS: Key[] = [
  { h: 0, label: "Night", az: 25, el: 58, power: 0.42, soft: 0.45, key: "#ffcf9a", sky: "#5a6a92", fill: 0.22 },
  { h: 5, label: "Night", az: 25, el: 58, power: 0.42, soft: 0.45, key: "#ffcf9a", sky: "#5a6a92", fill: 0.22 },
  { h: 6, label: "Sunrise", az: -80, el: 8, power: 0.75, soft: 0.5, key: "#ffc59a", sky: "#b9c4dd", fill: 0.6 },
  { h: 8, label: "Morning", az: -62, el: 30, power: 1.05, soft: 0.3, key: "#fff0dc", sky: "#dfe9fa", fill: 0.9 },
  { h: 12, label: "Midday", az: -10, el: 82, power: 1.3, soft: 0.12, key: "#ffffff", sky: "#e8f0ff", fill: 1.05 },
  { h: 15.5, label: "Afternoon", az: 48, el: 42, power: 1.1, soft: 0.25, key: "#fff1da", sky: "#e2eafa", fill: 0.9 },
  { h: 17.5, label: "Sunset", az: 78, el: 9, power: 0.95, soft: 0.4, key: "#ffa865", sky: "#d9b9c0", fill: 0.6 },
  { h: 18.5, label: "Dusk", az: 60, el: 26, power: 0.5, soft: 0.8, key: "#e9b7a4", sky: "#8593bd", fill: 0.42 },
  { h: 20, label: "Night", az: 25, el: 58, power: 0.42, soft: 0.45, key: "#ffcf9a", sky: "#5a6a92", fill: 0.22 },
  { h: 24, label: "Night", az: 25, el: 58, power: 0.42, soft: 0.45, key: "#ffcf9a", sky: "#5a6a92", fill: 0.22 },
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const mixHex = (a: string, b: string, t: number) => `#${[0, 1, 2].map((i) => Math.round(mix(channel(a, i), channel(b, i), t)).toString(16).padStart(2, "0")).join("")}`;

/** hour 0..24, wraps. Continuous, so a slider can drive it. */
export function daylightAt(hour: number): DayLight {
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  const n = KEYS.findIndex((k, i) => h >= k.h && h < (KEYS[i + 1]?.h ?? 25)), a = KEYS[n], b = KEYS[n + 1] ?? a;
  const x = b === a ? 0 : (h - a.h) / (b.h - a.h), t = x * x * (3 - 2 * x);
  return {
    label: (x < 0.5 ? a : b).label, keyColor: mixHex(a.key, b.key, t), skyColor: mixHex(a.sky, b.sky, t), sky: mix(a.fill, b.fill, t),
    lighting: { azimuth: mix(a.az, b.az, t), elevation: mix(a.el, b.el, t), intensity: mix(a.power, b.power, t), softness: mix(a.soft, b.soft, t) },
  };
}
/** Warm ceiling light in a room, the same at every hour. */
export const INDOOR: DayLight = {
  label: "Indoor", keyColor: "#ffdcb0", skyColor: "#fff1e0", sky: 0.7, lighting: { azimuth: 12, elevation: 78, intensity: 0.8, softness: 0.85 },
};
export const clockLabel = (hour: number) => { const m = Math.round((((hour % 24) + 24) % 24) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
/** Stops for buttons and keyboard jumps. */
export const DAY_STOPS = [{ hour: 8, name: "Morning" }, { hour: 12, name: "Midday" }, { hour: 17.5, name: "Sunset" }, { hour: 21, name: "Night" }];
