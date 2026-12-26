import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE } from "@/data/body";
import { withMeasurement, withModel } from "@/lib/body";
import { heldMeasures } from "./held";

describe("heldMeasures", () => {
  const body = withMeasurement(withMeasurement(withModel(DEFAULT_PROFILE, "female"), "waist", 60), "hip", 120);
  it("names every value that was missed, the furthest first", () => expect(heldMeasures(body, { waist: 66, hip: 117 })).toMatchObject([{ key: "waist", asked: 60, got: 66 }, { key: "hip", asked: 120, got: 117 }]));
  it("says nothing about estimates or rounding", () => expect(heldMeasures(body, { waist: 60.4, hip: 119.6, neck: 10 })).toEqual([]));
  it("names a weight that is a few kilos off", () => expect(heldMeasures(withMeasurement(body, "weight", 60), { weight: 57.4 })).toMatchObject([{ key: "weight", asked: 60, got: 57.4 }]));
});
