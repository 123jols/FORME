import { describe, expect, it } from "vitest";
import { feetInches, parseFeetInches, scaleFor, snapToStep } from "./units";

describe("units", () => {
  it("never shows 12 inches", () => {
    expect(feetInches(71.8)).toEqual({ feet: 6, inches: 0 });
    for (let cm = 120; cm <= 220; cm += 0.1) expect(feetInches(cm / 2.54).inches).toBeLessThan(12);
  });
  it("formats height", () => {
    const h = scaleFor("imperial", "height");
    expect(h.format(h.toDisplay(177.8))).toBe("5′10″");
    expect(h.format(h.toDisplay(182.88))).toBe("6′0″");
    expect(h.format(70.5)).toBe("5′10½″");
    expect(h.format(60.5)).toBe("5′½″");
  });
  it("reads heights the way people type them", () => {
    for (const t of ["5'10", "5′10″", "5 ft 10 in", "5 10", "70 in", "70", "5'10\""]) expect(parseFeetInches(t)).toBe(70);
    expect(parseFeetInches("5′10½″")).toBe(70.5);
    expect(parseFeetInches("6")).toBe(72);
    expect(parseFeetInches("177.8 cm")).toBeCloseTo(70);
    for (const t of ["", "tall", "5'13", "-3"]) expect(parseFeetInches(t)).toBeNull();
  });
  it("accepts the other system in a metric field", () => {
    expect(scaleFor("metric", "height").parse("5'10")).toBeCloseTo(177.8);
    expect(scaleFor("metric", "height").parse("70 in")).toBeCloseTo(177.8);
    expect(scaleFor("metric", "weight").parse("150 lb")).toBeCloseTo(68.04, 2);
    expect(scaleFor("metric", "weight").parse("72,5")).toBe(72.5);
  });
  it("round-trips storage", () => {
    for (const k of ["height", "length", "weight"] as const) {
      const s = scaleFor("imperial", k);
      expect(s.toStored(s.toDisplay(81.3))).toBeCloseTo(81.3, 9);
    }
  });
  it("snaps to round ticks inside limits that are not round", () => {
    expect(snapToStep(54.9, 0.5, 55.1, 86.6)).toBe(55.5);
    expect(snapToStep(99, 0.5, 55.1, 86.6)).toBe(86.5);
  });
});
