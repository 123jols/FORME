import { describe, expect, it } from "vitest";
import type { GarmentDef } from "@/contracts";
import manifest from "../../../public/assets/garments/manifest.json";
import { firstLook, wearableLooks } from "./first-look";

const list = ((manifest as unknown as { garments?: GarmentDef[] }).garments ?? manifest) as unknown as GarmentDef[];
const byId = Object.fromEntries(list.map((g) => [g.id, g]));
describe("first look", () => {
  it("only offers looks that dress top and bottom, in colours that exist", () => {
    for (const l of wearableLooks(byId)) {
      expect(l.items.map((i) => byId[i.garmentId].slot)).toEqual(expect.arrayContaining(["top", "bottom"]));
      for (const i of l.items) expect(byId[i.garmentId].colors.map((c) => c.id)).toContain(i.colorId);
    }
  });
  it("follows the chosen styles before the hint", () => {
    expect(firstLook(byId, { styles: ["sporty"], hint: "runway-01" })?.id).toBe("runway-03");
    const ids = wearableLooks(byId).map((l) => l.id);
    expect(ids.length).toBeGreaterThan(1);
    for (const hint of ids) expect(firstLook(byId, { hint })?.id).toBe(hint);
  });
  it("gives another look each turn and comes round again", () => {
    const n = wearableLooks(byId).length, ids = Array.from({ length: n }, (_, turn) => firstLook(byId, { turn })!.id);
    expect(new Set(ids).size).toBe(n);
    expect(firstLook(byId, { turn: n })!.id).toBe(ids[0]);
  });
  it("changes only tops and outerwear to the chosen fit, where it exists", () => {
    const plain = firstLook(byId, { hint: "runway-01" })!, fitted = firstLook(byId, { hint: "runway-01", fit: "regular" })!;
    fitted.items.forEach((i, n) => { const g = byId[i.garmentId]; expect(i.fit).toBe((g.slot === "top" || g.slot === "outerwear") && g.fits.includes("regular") ? "regular" : plain.items[n].fit); });
  });
  it("is null without clothes", () => expect(firstLook({}, {})).toBeNull());
});
