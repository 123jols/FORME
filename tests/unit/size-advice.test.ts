import { describe, expect, it } from "vitest";
import type { SizeChart } from "@/contracts";
import { DEFAULT_MEASUREMENTS as D } from "@/data/body";
import { compareItemSizes, compareSizes } from "@/lib/size-advice";

const chart = (p: Partial<SizeChart> = {}): SizeChart => ({ unit: "cm", measure: "flat", source: "shop", rows: [{ size: "M", values: { waist: 36, hip: 48, inseam: 76 } }, { size: "L", values: { waist: 38, hip: 51, inseam: 78 } }], ...p });
const body = { measurements: { ...D, waist: 74, hip: 94, inseam: 78 }, overrides: ["waist", "hip"] as ("waist" | "hip" | "inseam" | "chest")[] };

describe("size comparison", () => {
  it("speaks of room and length per size, and of the step to the next one", () => {
    const r = compareSizes(chart(), { ...body, overrides: ["waist", "hip", "inseam"] }, "bottom");
    expect(r.sizes.map((s) => s.lines.map((l) => l.words))).toEqual([
      ["2 cm smaller than your measurement around the waist.", "2 cm of room around the hips.", "2 cm shorter than your inseam."],
      ["2 cm of room around the waist.", "8 cm of room around the hips.", "The inseam is the same as yours."],
    ]);
    expect(r.steps[0].words).toBe("Compared with M, L has more room around the waist and around the hips and is 2 cm longer in the leg.");
  });
  it("names what is missing and never uses an estimate", () => {
    const r = compareSizes(chart(), body, "bottom");
    expect(r.sizes[0].lines.map((l) => l.measure)).toEqual(["waist", "hip"]); expect(r.missingOnYou).toEqual(["inseam"]); expect(r.missingInChart).toEqual(["thigh"]);
    expect(r.notes).toEqual(["The chart does not give: thigh.", "Add your inseam to compare it."]);
  });
  it("leaves widths out until it is known what they mean, and reads inches", () => {
    const r = compareSizes(chart({ measure: null }), { ...body, overrides: ["waist", "hip", "inseam"] }, "bottom");
    expect(r.askFlatOrAround).toBe(true); expect(r.sizes[0].lines.map((l) => l.measure)).toEqual(["inseam"]);
    const inch = compareSizes({ unit: "in", measure: "around", source: "you", rows: [{ size: "S", values: { waist: 30 } }] }, body, "bottom"); expect(inch.sizes[0].lines[0].difference).toBeCloseTo(2.2);
  });
  it("has an answer without a chart, for shoes, and for the hips of a dress", () => {
    expect(compareItemSizes({ slot: "top" }, body)).toMatchObject({ sizes: [], notes: ["There is no size chart for this piece yet."] }); expect(compareSizes(chart(), body, "shoes").sizes).toEqual([]);
    expect(compareSizes({ ...chart(), rows: [{ size: "M", values: { hip: 50 } }] }, body, "top").sizes[0].lines[0].words).toBe("6 cm of room around the hips.");
  });
  it("judges and promises nothing", () => {
    const all = JSON.stringify([compareSizes(chart(), { ...body, overrides: ["waist", "hip", "inseam"] }, "bottom"), compareSizes(chart(), body, "top")]);
    expect(all).not.toMatch(/perfect|flatter|too (big|small|tight)|fits you|recommend|guarantee/i);
  });
});
