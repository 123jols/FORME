/**
 * Clothes whose 3D shape is made from the user's own photo (docs/TRY_ON_PLAN.md, A2). Each gets a garment of its own, made at runtime
 * from the ClosetItem, so everything that works with garments works with them. Nothing here is saved: only the item is.
 */
import type { ClosetItem, FabricId, GarmentDef } from "@/contracts";
import { nameHex } from "@/ai/color/names";
import { familiesOf, type Family } from "@/ai/vocab";
import { hash } from "./hash";
import type { GarmentIndex } from "./outfit";

/** True since figure, rack and saved pictures can build a garment that has `photo`: one of our simulated shapes with the photo on it (src/ai/fit/bases.ts). */
export const PHOTO_SHAPES = { ready: true };

const PREFIX = "photo-";
export const photoGarmentId = (itemId: string): string => `${PREFIX}${itemId}`;
/** Also true when the item is gone, so a saved look can say that a piece was deleted. */
export const isPhotoGarment = (garmentId: string): boolean => garmentId.startsWith(PREFIX);

interface Kind { layer: number; warmth: GarmentDef["warmth"]; formality: GarmentDef["formality"]; fabric: FabricId }
const kind = (layer: number, warmth: Kind["warmth"], formality: Kind["formality"], fabric: FabricId): Kind => ({ layer, warmth, formality, fabric });
const BASE = { top: kind(4, 1, 1, "cotton"), bottom: kind(3, 1, 1, "twill"), outerwear: kind(6, 3, 2, "twill") };
const KINDS: Partial<Record<Family, Kind>> = {
  tee: kind(4, 1, 1, "jersey"), tank: kind(4, 0, 0, "jersey"), polo: kind(4, 1, 2, "cotton"), shirt: kind(4, 1, 2, "cotton"), dress: kind(4, 1, 2, "cotton"),
  hoodie: kind(5, 3, 1, "fleece"), sweatshirt: kind(5, 3, 1, "fleece"), sweater: kind(5, 3, 2, "knit"),
  jeans: kind(3, 2, 1, "denim"), shorts: kind(3, 0, 1, "twill"), joggers: kind(3, 2, 0, "fleece"), trousers: kind(3, 1, 3, "twill"),
  "leather jacket": kind(6, 3, 2, "leather"), "denim jacket": kind(6, 2, 1, "denim"), blazer: kind(6, 2, 4, "wool"), coat: kind(7, 4, 3, "wool"), puffer: kind(7, 4, 1, "nylon"), bomber: kind(6, 2, 1, "nylon"), cardigan: kind(6, 2, 2, "knit"), overshirt: kind(6, 2, 1, "twill"),
};
const LIGHT: FabricId[] = ["cotton", "jersey", "linen", "mesh"];

/** Null for shoes and accessories, which need a real template, and for things without a picture. */
export function photoGarment(c: ClosetItem): GarmentDef | null {
  if (!c.image || c.slot === "shoes" || c.slot === "accessory") return null;
  const family = familiesOf(c.type)[0] ?? familiesOf(c.category ?? "")[0] ?? familiesOf(c.name)[0], k = (family && KINDS[family]) ?? BASE[c.slot], fabric = c.fabric ?? k.fabric, hex = c.colors[0] ?? "#8f9091";
  const back = c.photos?.back, photo = { itemId: c.id, front: c.image, ...(back ? { back } : {}), ...(c.photoMarks ? { marks: c.photoMarks } : {}) };
  return {
    id: photoGarmentId(c.id), name: c.name, label: c.name, slot: c.slot, type: c.type,
    // Not an address. It changes with the pictures and points, so a cache keyed by it is never out of date.
    glb: `photo:${c.id}:${hash(JSON.stringify([c.slot, c.type, photo]))}`, photo, thumb: null,
    fabric, fabrics: [fabric], colors: [{ id: "own", name: nameHex(hex), hex }], defaultColor: "own", defaultFit: c.fit ?? "regular", fits: ["fitted", "regular", "relaxed", "oversized", "extra"], controls: [],
    layer: k.layer, tags: [], warmth: k.warmth, breathable: LIGHT.includes(fabric), formality: k.formality, estimatePHP: [0, 0],
  };
}
/** By garment id. Definitions that did not change keep their identity, and so does the whole record, so nothing is rebuilt after a wash. */
export function photoGarments(closet: ClosetItem[], before: GarmentIndex = {}): GarmentIndex {
  if (!PHOTO_SHAPES.ready) return Object.keys(before).length ? {} : before;
  const out: GarmentIndex = {};
  let changed = false;
  for (const c of closet) {
    const g = photoGarment(c);
    if (!g) continue;
    const old = before[g.id], same = old && JSON.stringify(old) === JSON.stringify(g);
    out[g.id] = same ? old : g;
    changed ||= !same;
  }
  return changed || Object.keys(before).length !== Object.keys(out).length ? out : before;
}
/** Catalogue and own shapes together, for rules that are given lists and not the store. */
export const garmentIndex = (garments: GarmentDef[], closet: ClosetItem[]): GarmentIndex => ({ ...Object.fromEntries(garments.map((g) => [g.id, g])), ...photoGarments(closet) });
/** What the mannequin wears for this thing: the template that was chosen, or else the shape from its photo. `closetItem.garmentId` alone does not tell. */
export function shapeOf(c: Pick<ClosetItem, "id" | "garmentId">, byId: GarmentIndex): GarmentDef | undefined {
  const chosen = c.garmentId ? byId[c.garmentId] : undefined;
  return chosen?.glb ? chosen : byId[photoGarmentId(c.id)] ?? chosen;
}
export const isWearable = (c: Pick<ClosetItem, "id" | "garmentId">, byId: GarmentIndex): boolean => !!shapeOf(c, byId)?.glb;
