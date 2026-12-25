/** Rules behind THE WARDROBE. Pure. */
import type { ClosetItem, FitMemory, GarmentDef, OutfitItem, Slot, WardrobeCategory, WardrobePeek, WardrobeRack } from "@/contracts";
import { WARDROBE_CATEGORIES } from "@/data/studio";
import { isOwned } from "./owned";
import { makeItem, wear, type GarmentIndex } from "./outfit";

export const isWardrobeCategory = (v: unknown): v is WardrobeCategory => WARDROBE_CATEGORIES.some((c) => c.id === v);
const isHoodie = (g: GarmentDef) => g.tags.includes("hoodie");
/** Where a tap on a worn garment leads. */
export const categoryOf = (g: GarmentDef): WardrobeCategory => (isHoodie(g) ? "hoodie" : g.slot);
/** The garments on one rail, in manifest order. Only pieces with a real mesh. */
export const railFor = (garments: GarmentDef[], c: WardrobeCategory, only?: ReadonlySet<string>): GarmentDef[] =>
  garments.filter((g) => g.glb !== null && (c === "hoodie" ? isHoodie(g) : g.slot === c) && (!only || only.has(g.id)));

const RACK_ORDER: Slot[] = ["outerwear", "top", "bottom", "shoes", "accessory"];
/** What hangs on the rail right now. The favourite rack mixes categories: hanging pieces first, then shoes and accessories. */
export function rackFor(garments: GarmentDef[], s: { rack: WardrobeRack; category: WardrobeCategory; favorites: string[] }, closet: Pick<ClosetItem, "garmentId" | "status">[]): GarmentDef[] {
  if (s.rack === "favorites")
    return s.favorites.flatMap((id) => garments.find((g) => g.id === id && g.glb !== null) ?? []).sort((a, b) => RACK_ORDER.indexOf(a.slot) - RACK_ORDER.indexOf(b.slot));
  return railFor(garments, s.category, s.rack === "owned" ? new Set(closet.flatMap((c) => (isOwned(c) && c.garmentId) || [])) : undefined);
}

export const toMemory = (i: OutfitItem): FitMemory =>
  ({ colorId: i.colorId, fabric: i.fabric, fit: i.fit, controls: i.controls, ...(i.hex ? { hex: i.hex } : {}), ...(i.size ? { size: i.size } : {}) });
/** How a garment is first shown: as remembered, otherwise in the fit chosen most often for that kind of piece. */
export function recall(g: GarmentDef, memory: Record<string, FitMemory>, byId: GarmentIndex): OutfitItem {
  if (memory[g.id]) return makeItem(g, memory[g.id]);
  if (g.slot === "shoes" || g.slot === "accessory") return makeItem(g);
  const votes = new Map<OutfitItem["fit"], number>();
  for (const [id, m] of Object.entries(memory)) if (byId[id]?.slot === g.slot && g.fits.includes(m.fit)) votes.set(m.fit, (votes.get(m.fit) ?? 0) + 1);
  const [fit, n] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [];
  return makeItem(g, fit && n && n >= 2 ? { fit } : {});
}

/** What the mannequin shows. The outfit itself is only read. */
export function stageItems(outfit: OutfitItem[], s: { preview: OutfitItem | null; comparing: boolean; peek: WardrobePeek; layering?: boolean }, byId: GarmentIndex): OutfitItem[] {
  const g = s.preview ? byId[s.preview.garmentId] : undefined;
  const items = s.preview && g && !s.comparing ? wear(outfit, g, byId, s.preview, s.layering) : outfit;
  if (!s.peek || g?.slot === "outerwear") return items;
  if (!items.some((i) => byId[i.garmentId]?.slot === "outerwear")) return items;
  return items.flatMap((i) => {
    const d = byId[i.garmentId];
    if (d?.slot !== "outerwear") return [i];
    return s.peek === "open" && d.controls.includes("open") ? [{ ...i, controls: { ...i.controls, open: 1 } }] : [];
  });
}
