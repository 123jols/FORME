import type { Weather } from "@/lib/weather";

export const greeting = (hour: number): string => (hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening");

/** One line about the weather, only from numbers the service sent. */
export function weatherLine(w: Weather): string {
  const place = w.city.name === "Current location" ? "" : ` in ${w.city.name}`;
  const rain = w.now.rain >= 60 ? " Rain is likely in the next hours." : "";
  return `${w.now.summary}${place}, feels like ${Math.round(w.now.feels)}°.${rain}`;
}
/** "a, b and c" */
export const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
