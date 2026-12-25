import type { ClosetItem, GarmentDef } from "@/contracts";

const def = (p: Partial<GarmentDef> & Pick<GarmentDef, "id" | "slot" | "type">): GarmentDef => ({
  name: p.id, label: p.id, glb: `/${p.id}.glb`, thumb: null, fabric: "cotton", fabrics: ["cotton"],
  colors: [{ id: "white", name: "White", hex: "#F4F2EC" }, { id: "black", name: "Black", hex: "#161616" }], defaultColor: "white",
  defaultFit: "regular", fits: ["regular", "relaxed", "oversized"], controls: [], layer: 1, tags: [], warmth: 1, breathable: true, formality: 1, estimatePHP: [500, 1000], ...p,
});
const list = [
  def({ id: "tee", slot: "top", type: "T-shirt", fabric: "jersey", fabrics: ["jersey"], controls: ["tuck"] }),
  def({ id: "sweat", slot: "top", type: "sweatshirt", fabric: "fleece", fabrics: ["fleece"], warmth: 3, breathable: false }),
  def({ id: "linen", slot: "top", type: "linen shirt", fabric: "linen", fabrics: ["linen"], warmth: 0, formality: 2 }),
  def({ id: "jeans", slot: "bottom", type: "wide-leg denim", fabric: "denim", fabrics: ["denim"], controls: ["break"], warmth: 2, breathable: false }),
  def({ id: "trousers", slot: "bottom", type: "pleated trousers", formality: 3, warmth: 1 }),
  def({ id: "jacket", slot: "outerwear", type: "leather jacket", fabric: "leather", fabrics: ["leather", "suede"], controls: ["open"], layer: 4, warmth: 3, breathable: false, estimatePHP: [2000, 6000] }),
  def({ id: "sneakers", slot: "shoes", type: "sneakers" }), def({ id: "loafers", slot: "shoes", type: "loafers", formality: 3 }),
  def({ id: "watch", slot: "accessory", zone: "wrist", type: "watch", layer: 0 }), def({ id: "glasses", slot: "accessory", zone: "face", type: "glasses", layer: 0 }),
  def({ id: "bracelet", slot: "accessory", zone: "wrist", type: "bracelet", layer: 0 }),
];
export const byId: Record<string, GarmentDef> = Object.fromEntries(list.map((g) => [g.id, g]));
export const own = (id: string, garmentId: string, p: Partial<ClosetItem> = {}): ClosetItem => ({
  id, name: id, slot: byId[garmentId].slot, type: byId[garmentId].type, colors: ["#161616"], season: [], occasions: [], garmentId, worn: [], laundry: "clean",
  favorite: false, createdAt: "2026-01-01T00:00:00.000Z", ...p,
});
