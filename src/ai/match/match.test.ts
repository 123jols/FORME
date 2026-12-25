import { describe as group, expect, it } from "vitest";
import type { DetectedGarment } from "@/contracts";
import { byId, own } from "../../../tests/unit/fixtures";
import { deltaE } from "../color/lab";
import { nameHex } from "../color/names";
import { describe } from "./describe";
import { matchCatalogue, matchCloset } from "./match";
import { describeShift, mirror } from "./mirror";
import { recreate } from "./recreate";

const garments = Object.values(byId);
const seen = (p: Partial<DetectedGarment> & Pick<DetectedGarment, "slot" | "type" | "hex">): DetectedGarment => ({ id: p.type, color: nameHex(p.hex), details: [], confidence: 0.9, ...p });
const LOOK = [
  seen({ slot: "outerwear", type: "jacket", hex: "#4a3a30" }), seen({ slot: "top", type: "T-shirt or sweatshirt", hex: "#f0eeea" }),
  seen({ slot: "bottom", type: "trousers or jeans", hex: "#9fb0bd" }), seen({ slot: "shoes", type: "shoes", hex: "#f2f2f0" }),
];

group("colour", () => {
  it("follows the published CIEDE2000 pairs", () => {
    expect(deltaE([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(deltaE([60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387])).toBeCloseTo(1.2644, 3);
    expect(deltaE([2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514])).toBeCloseTo(0.9082, 3);
  });
  it.each([["#ffffff", "white"], ["#141414", "black"], ["#1f2a44", "navy"], ["#74503a", "brown"], ["#5a3d2b", "dark brown"], ["#aac4da", "light blue"], ["#6a6942", "olive"]])("%s is %s", (hex, name) => expect(nameHex(hex)).toBe(name));
});

group("catalogue", () => {
  it("keeps the slot, prefers the kind, and says what is approximate", () => {
    const m = matchCatalogue(LOOK[0], garments);
    expect(m.garmentId).toBe("jacket");
    expect(m.approximate).toBe(true);
    expect(m.item?.hex).toBe("#4a3a30");
    expect(m.why).toMatch(/tinted/);
  });
  it("uses a swatch when it is close enough", () => {
    const m = matchCatalogue(LOOK[1], garments);
    expect(m.garmentId).toBe("tee"); expect(m.item?.colorId).toBe("white"); expect(m.item?.hex).toBeUndefined(); expect(m.approximate).toBe(false);
  });
  it("never swaps one accessory for another or offers a piece without a mesh", () => {
    expect(matchCatalogue(seen({ slot: "accessory", type: "scarf", hex: "#222222" }), garments).garmentId).toBeNull();
    expect(matchCatalogue(LOOK[0], garments.map((g) => ({ ...g, glb: null }))).garmentId).toBeNull();
  });
});

group("three ways", () => {
  it("recreates the whole look", () => {
    const r = recreate({ mode: "recreate", detected: LOOK, garments, closet: [] });
    expect(r.items.map((i) => i.garmentId).sort()).toEqual(["jacket", "jeans", "sneakers", "tee"].sort());
    expect(r.missing).toEqual([]);
  });
  it("remixes around the kept piece", () => {
    const base = recreate({ mode: "recreate", detected: LOOK, garments, closet: [] });
    const r = recreate({ mode: "remix", detected: LOOK, garments, closet: [], keep: ["jacket"] });
    expect(r.items.find((i) => i.garmentId === "jacket")).toMatchObject({ hex: "#4a3a30" });
    expect(r.items.map((i) => i.garmentId + i.colorId)).not.toEqual(base.items.map((i) => i.garmentId + i.colorId));
    expect(r.items.every((i) => i.locked === undefined)).toBe(true);
  });
  it("uses only owned, clean clothes from the closet", () => {
    const closet = [own("My tee", "tee", { colors: ["#f4f2ec"] }), own("Wet jeans", "jeans", { laundry: "washing" }), own("Old coat", "jacket", { garmentId: undefined, type: "wool coat" })];
    const r = recreate({ mode: "closet", detected: LOOK, garments, closet });
    expect(r.items.map((i) => i.closetItemId)).toEqual(["My tee"]);
    expect(r.matches[0]).toMatchObject({ closetItemId: "Old coat", garmentId: null });
    expect(r.missing.map((d) => d.slot)).toEqual(["bottom", "shoes"]);
    expect(recreate({ mode: "closet", detected: LOOK, garments, closet: [] }).note).toMatch(/empty/);
  });
  it("does not take a wish for something owned", () => {
    expect(matchCloset(LOOK[1], [own("a", "tee", { status: "want" })], byId).closetItemId).toBeUndefined();
  });
  it("does not use one owned piece twice", () => {
    expect(matchCloset(LOOK[1], [own("a", "tee")], byId, new Set(["a"])).closetItemId).toBeUndefined();
  });
});

group("described in words", () => {
  it("gives each word to its own garment", () => {
    const d = describe("Oversized brown leather jacket over a white tee, baggy light-wash jeans and black loafers");
    expect(d.map((x) => [x.slot, x.type, x.color, x.fit, x.material])).toEqual([
      ["outerwear", "leather jacket", "brown", "oversized", "leather"], ["top", "T-shirt", "white", undefined, undefined],
      ["bottom", "jeans", "light blue", "oversized", "denim"], ["shoes", "loafers", "black", undefined, undefined],
    ]);
  });
  it("reads a colour that follows, and leaves an unnamed one empty", () => {
    expect(describe("trousers in navy")[0].color).toBe("navy");
    expect(describe("a hoodie")[0].color).toBe("");
    expect(describe("something nice")).toEqual([]);
  });
});

group("fit mirror", () => {
  it("compares colours piece by piece and offers a nearer swatch", () => {
    const rows = mirror([LOOK[1], LOOK[3]], [{ garmentId: "tee", colorId: "black", fabric: "jersey", fit: "regular", controls: {} }], byId);
    expect(rows[0]).toMatchObject({ closeness: "different", better: { colorId: "white" } });
    expect(rows[0].note).toMatch(/lighter/);
    expect(rows[1].closeness).toBe("missing");
  });
  it("puts the difference in words", () => {
    expect(describeShift("#4a3020", "#404a5a")).toMatch(/warmer/);
    expect(describeShift("#808080", "#818181")).toBe("Hard to tell apart.");
  });
});
