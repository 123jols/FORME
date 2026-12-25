import { expect, test } from "vitest";
import type { GarmentDef, Outfit } from "@/contracts";
import { makeItem } from "@/lib/outfit";
import { pairFor } from "./variants";

const g = (id: string, slot: GarmentDef["slot"], cost: [number, number], o: Partial<GarmentDef> = {}): GarmentDef => ({
  id, name: id, label: id, slot, type: id, glb: "/x.glb", thumb: null, fabric: "cotton", fabrics: ["cotton"], colors: [{ id: "a", name: "A", hex: "#111111" }, { id: "b", name: "B", hex: "#eeeeee" }],
  defaultColor: "a", defaultFit: "relaxed", fits: ["regular", "relaxed", "oversized"], controls: [], layer: 1, tags: [], warmth: 1, breathable: true, formality: 1, estimatePHP: cost, ...o });
const garments = [g("tee", "top", [300, 600]), g("silk", "top", [3000, 6000]), g("ghost", "top", [1, 2], { glb: null }), g("jeans", "bottom", [800, 1500])];
const byId = Object.fromEntries(garments.map((x) => [x.id, x])), around = { garments, byId, closet: [] };
const now: Outfit = { id: "o", number: 1, name: "n", items: [makeItem(byId.tee), makeItem(byId.jeans)], pose: "relaxed", appearance: "porcelain", tags: [], occasions: [], createdAt: "", updatedAt: "" };

test("fits change only where the garment has them", () => {
  const pair = pairFor("fit", now, null, around);
  expect(pair?.map((o) => o.items[0].fit)).toEqual(["regular", "oversized"]);
});
test("another color for every piece, locked ones stay", () => {
  const locked = { ...now, items: [{ ...now.items[0], locked: true }, now.items[1]] };
  expect(pairFor("color", locked, null, around)?.[1].items.map((i) => i.colorId)).toEqual(["a", "b"]);
});
test("cost never uses a piece without a mesh", () => {
  expect(pairFor("budget", now, null, around)?.map((o) => o.items.map((i) => i.garmentId))).toEqual([["tee", "jeans"], ["silk", "jeans"]]);
});
test("nothing to compare gives null", () => {
  expect(pairFor("edited", now, now, around)).toBeNull();
  expect(pairFor("owned", now, null, around)).toBeNull();
});
