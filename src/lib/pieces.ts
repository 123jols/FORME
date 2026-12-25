/** One shape for owned clothes and catalogue garments, so planning rules work on both. */
import type { AccessoryZone, ClosetItem, GarmentDef, Occasion, Slot } from "@/contracts";
import type { GarmentIndex } from "./outfit";
import { isOwned } from "./owned";
import { shapeOf } from "./photo-garment";

export interface Piece {
  id: string; name: string; slot: Slot; zone?: AccessoryZone; type: string; hex: string; owned: boolean;
  warmth: number; breathable: boolean; formality: number; occasions: Occasion[]; water: boolean; garmentId?: string; closetItemId?: string;
}
const WARMTH: Record<string, number> = { leather: 3, suede: 3, wool: 3, fleece: 3, knit: 2, denim: 2, twill: 2, nylon: 1, pinstripe: 2, cotton: 1, jersey: 1, linen: 0 };
/** Shrugs off a shower. Suede, canvas and most leather soles do not. */
const waterReady = (type: string, fabric?: string) => fabric === "nylon" || fabric === "rubber" || /rain|shell|waterproof|sandal|boot/i.test(type);

export function fromGarment(g: GarmentDef, colorId = g.defaultColor): Piece {
  return {
    id: g.id, name: g.name, slot: g.slot, ...(g.zone ? { zone: g.zone } : {}), type: g.type, hex: g.colors.find((c) => c.id === colorId)?.hex ?? g.colors[0].hex, owned: false,
    warmth: g.warmth, breathable: g.breathable, formality: g.formality, occasions: [], water: waterReady(g.type, g.fabric), garmentId: g.id,
  };
}
export function fromCloset(c: ClosetItem, byId: GarmentIndex): Piece {
  const g = shapeOf(c, byId);
  const fromSeason = c.season.length === 1 ? { hot: 0, mild: 2, cool: 4 }[c.season[0]] : undefined;
  const warmth = fromSeason ?? (c.fabric ? WARMTH[c.fabric] : undefined) ?? g?.warmth ?? 1;
  const smart = c.occasions.some((o) => o === "formal" || o === "work" || o === "dinner"), casual = c.occasions.some((o) => o === "daily" || o === "beach" || o === "university");
  return {
    id: c.id, name: c.name, slot: c.slot, ...(g?.zone ? { zone: g.zone } : {}), type: c.type, hex: c.colors[0] ?? "#C7C3BA", owned: isOwned(c), warmth,
    breathable: c.fabric ? ["linen", "cotton", "jersey"].includes(c.fabric) : g?.breathable ?? c.season.includes("hot"),
    formality: g?.formality ?? (smart ? (casual ? 2 : 3) : 1), occasions: c.occasions, water: waterReady(c.type, c.fabric),
    ...(g ? { garmentId: g.id } : c.garmentId ? { garmentId: c.garmentId } : {}), closetItemId: c.id,
  };
}
