import { describe, expect, it } from "vitest";
import { STARTER_LOOKS } from "@/data/looks";
import { sketchOf } from "./sketch";

describe("drawing of a look", () => {
  it("draws something above, something below and shoes for every starter look, even without a catalogue", () => {
    for (const look of STARTER_LOOKS) {
      const shapes = sketchOf(look, {}).map((p) => p.shape);
      expect(shapes.some((s) => ["jacket", "long", "short"].includes(s)), look.name).toBe(true);
      expect(shapes.some((s) => ["trousers", "shorts", "skirt"].includes(s)), look.name).toBe(true);
      expect(shapes, look.name).toContain("shoes");
    }
  });
  it("draws a jacket over what is under it, and leaves small things out", () => {
    expect(sketchOf(STARTER_LOOKS[1], {}).map((p) => p.id)).toEqual(["court-sneakers", "loose-denim", "tee-heavyweight", "denim-zip-jacket"]);
    expect(sketchOf(STARTER_LOOKS[1], {})[2].shape).toBe("under");
  });
  it("leaves out a piece whose colour nobody knows", () => {
    const [item] = STARTER_LOOKS[0].items;
    expect(sketchOf({ items: [{ ...item, colorId: "unheard-of" }] }, {})).toEqual([]);
  });
});
