import { expect, it } from "vitest";
import type { Weather } from "@/lib/weather";
import { greeting, listed, weatherLine } from "./day";

it("greets by the hour", () => {
  expect([4, 5, 11, 12, 17, 18, 23].map(greeting)).toEqual(["Good evening", "Good morning", "Good morning", "Good afternoon", "Good afternoon", "Good evening", "Good evening"]);
});
it("says only what the weather service said", () => {
  const w = (rain: number, name = "Cebu") => ({ city: { name }, now: { summary: "Showers", feels: 32.6, rain } }) as Weather;
  expect(weatherLine(w(80))).toBe("Showers in Cebu, feels like 33°. Rain is likely in the next hours.");
  expect(weatherLine(w(10, "Current location"))).toBe("Showers, feels like 33°.");
});
it("joins names", () => { expect([[], ["a"], ["a", "b", "c"]].map(listed)).toEqual(["", "a", "a, b and c"]); });
