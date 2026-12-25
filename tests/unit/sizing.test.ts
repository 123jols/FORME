import { describe, expect, it } from "vitest";
import type { BodyProfile, GarmentMeasures, SizeChart } from "@/contracts";
import { DEFAULT_MEASUREMENTS } from "@/data/body";
import { ownedItem } from "@/lib/closet-space";
import { fitKey } from "@/lib/fit-key";
import { fitFromMeasures, garmentCm, likelyMeasure, sizeAdvice } from "@/lib/sizing";
import { byId, own } from "./fixtures";

const body: Pick<BodyProfile, "measurements" | "overrides" | "finish"> = { measurements: DEFAULT_MEASUREMENTS, overrides: ["chest"], finish: "porcelain" as BodyProfile["finish"] };
const tall = { ...body, measurements: { ...DEFAULT_MEASUREMENTS, torso: DEFAULT_MEASUREMENTS.torso * 1.1 } };
const measures = (values: GarmentMeasures["values"], p: Partial<GarmentMeasures> = {}): GarmentMeasures => ({ unit: "cm", measure: "flat", values, sources: {}, ...p });
const tee = { ...byId.tee, fits: ["fitted", "regular", "relaxed", "oversized", "extra"] as const, controls: ["length", "sleeveLength"], measured: { length: { measure: "length" as const, cm: [60, 80] as [number, number] }, sleeveLength: { measure: "sleeve" as const, cm: [20, 30] as [number, number] } } };
const g = { ...tee, fits: [...tee.fits] };

describe("measures of a garment", () => {
  it("doubles flat widths only, and compares nothing until the kind is known", () => {
    const chart = { unit: "in", measure: "flat" } as const;
    expect(garmentCm(chart, "chest", 20)).toBeCloseTo(101.6); expect(garmentCm(chart, "length", 20)).toBeCloseTo(50.8);
    expect(garmentCm({ unit: "cm", measure: null }, "chest", 50)).toBeNull(); expect(garmentCm({ unit: "cm", measure: null }, "length", 50)).toBe(50);
  });
  it("lets the width choose the fit", () => {
    expect(fitFromMeasures(g, measures({ chest: 48 }), body).fit).toBe("fitted");
    expect(fitFromMeasures(g, measures({ chest: 51 }), body).fit).toBe("regular");
    expect(fitFromMeasures(g, measures({ chest: 60 }), body).fit).toBe("oversized");
    expect(fitFromMeasures(g, measures({ chest: 120 }, { measure: "around" }), body).fit).toBe("oversized");
    expect(fitFromMeasures(g, measures({ chest: 42 }), body)).toMatchObject({ fit: "fitted", tooSmall: ["chest"] });
    expect(fitFromMeasures({ ...g, fits: ["regular"] }, measures({ chest: 60 }), body)).toMatchObject({ fit: "regular", capped: ["chest"] });
  });
  it("sets each length on its own and leaves the rest alone", () => {
    expect(fitFromMeasures(g, measures({ length: 70 }), body)).toEqual({ fit: null, controls: { length: 0.5 }, tooSmall: [], capped: [], unused: [] });
    // The same shirt ends higher on a longer torso, so its control is lower.
    expect(fitFromMeasures(g, measures({ length: 70 }), tall).controls.length).toBeLessThan(0.5);
    expect(fitFromMeasures(g, measures({ length: 95, shoulder: 50 }), body)).toMatchObject({ controls: { length: 1 }, capped: ["length"], unused: ["shoulder"] });
  });
  it("does not trust sizes read off a photo", () => {
    expect(fitFromMeasures(g, measures({ chest: 60, length: 70 }, { sources: { chest: "estimate", length: "you" } }), body)).toMatchObject({ fit: null, controls: { length: 0.5 }, unused: ["chest"] });
  });
  it("reaches the worn piece", () => {
    const c = own("t", "tee", { fit: "regular", measures: measures({ chest: 60, length: 70 }) });
    expect(ownedItem(c, { tee: g }, body)).toMatchObject({ fit: "oversized", controls: { length: 0.5 }, closetItemId: "t" });
    expect(ownedItem(c, { tee: g })).toMatchObject({ fit: "regular", controls: {} });
  });
});

describe("a seller's size chart", () => {
  const chart = (measure: SizeChart["measure"]): SizeChart => ({ unit: "cm", measure, source: "you", rows: [{ size: "M", values: { chest: 52, length: 68 } }, { size: "L", values: { chest: 56, length: 71 } }, { size: "XL", values: { chest: 60, length: 74 } }] });
  it("asks what the width means before it compares", () => {
    expect(sizeAdvice(chart(null), body, "regular", "top")).toMatchObject({ ok: false, reason: "flat-or-around" });
    expect(likelyMeasure(chart(null))).toBe("flat");
    expect(sizeAdvice(undefined, body, "regular", "top")).toMatchObject({ ok: false, reason: "no-chart" });
    expect(sizeAdvice(chart("flat"), body, "regular", "shoes")).toMatchObject({ ok: false, reason: "not-for-this" });
  });
  it("picks the size for the wanted fit and says what it assumed", () => {
    const r = sizeAdvice(chart("flat"), body, "oversized", "top");
    if (!r.ok) throw new Error("advice expected");
    expect(r.best).toBe("XL"); expect(r.rows.map((x) => x.fit)).toEqual(["regular", "relaxed", "oversized"]);
    expect(r.estimated).toEqual(["torso"]); expect(r.note).toMatch(/not a guarantee/);
  });
  it("recommends nothing when every size is too small", () => {
    expect(sizeAdvice(chart("around"), body, "regular", "top")).toMatchObject({ ok: true, best: null });
  });
});

describe("the key of a finished picture", () => {
  const outfit = { items: [{ ...ownedItem(own("t", "tee"), byId)! }], pose: "standing", appearance: "porcelain" } as unknown as Parameters<typeof fitKey>[0];
  const cloth = (n: number) => own("t", "tee", { photoCloth: { garmentId: "tee", atlas: { kind: "idb", key: `a-${n}` }, base: "#161616", seen: { front: true, back: false, sleeves: true }, marks: {} } });
  it("changes with what can be seen and with nothing else", () => {
    const key = fitKey(outfit, body, [cloth(1)]);
    expect(fitKey(outfit, body, [{ ...cloth(1), laundry: "washing", name: "Other", updatedAt: "2027-01-01T00:00:00.000Z" }])).toBe(key);
    expect(fitKey(outfit, body, [cloth(2)])).not.toBe(key); expect(fitKey(outfit, tall, [cloth(1)])).not.toBe(key);
    expect(fitKey({ ...outfit, items: [{ ...outfit.items[0], fit: "oversized" }] }, body, [cloth(1)])).not.toBe(key);
  });
});
