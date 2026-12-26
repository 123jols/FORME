/** Rules of the one rack (docs/RACK_PLAN.md). Pure. */
import type { ClosetItem, ClothesCategory, GarmentDef, OutfitItem, RackCategory, RackPiece, Slot } from "@/contracts";
import { familiesOf, findGarments, type Family } from "@/ai/vocab";
import { CLOTHES_CATEGORIES, MAIN_CATEGORIES, RACK_CATEGORIES, type RackCategoryInfo } from "@/data/rack";
import { inBasket, ownedItem } from "./closet-space";
import { layerOf, makeItem, placeOf, sameItem, sortLayers, wear, type GarmentIndex } from "./outfit";
import { isHidden, isOwned, isSample } from "./owned";
import { shapeOf } from "./photo-garment";

type Kind = Pick<ClosetItem, "slot" | "type"> & Partial<Pick<ClosetItem, "category" | "name" | "rackCategory">>;
/** The slot is certain, so the words only choose within it. The type speaks first, the name last. */
function detect(c: Kind): ClothesCategory {
  if (c.slot === "shoes") return "shoes";
  if (c.slot === "accessory") return [c.type, c.category ?? "", c.name ?? ""].some((t) => familiesOf(t).includes("bag") && !/\bwallets?\b/i.test(t)) ? "bags" : "accessories";
  const by = (text: string): ClothesCategory | null => {
    const f = familiesOf(text), has = (...x: Family[]) => x.some((k) => f.includes(k));
    if (c.slot === "bottom") return /shorts\b/i.test(text) ? "shorts" : has("skirt") ? "skirts" : has("cargo", "joggers") ? "pants" : has("jeans") ? "jeans" : has("trousers") ? "pants" : null;
    if (has("hoodie", "sweatshirt")) return "hoodies";
    if (c.slot === "outerwear") return null;
    return has("dress") && !has("shirt") ? "dresses" : /\bblouses?\b/i.test(text) ? "blouses" : has("tee", "polo", "shirt", "tank", "sweater") ? "shirts" : null;
  };
  return by(c.type) ?? by(c.category ?? "") ?? by(c.name ?? "") ?? (c.slot === "bottom" ? "pants" : c.slot === "outerwear" ? "jackets" : "shirts");
}
/** Where a thing hangs. What the user said wins. Also takes a garment of the catalogue. */
export const rackCategoryOf = (c: Kind): ClothesCategory => c.rackCategory ?? detect(c);

const SLOT_OF: Record<ClothesCategory, Slot> = { shirts: "top", hoodies: "top", dresses: "top", jackets: "outerwear", pants: "bottom", shorts: "bottom", shoes: "shoes", accessories: "accessory", blouses: "top", jeans: "bottom", skirts: "bottom", bags: "accessory" };
const WORD: Record<ClothesCategory, string> = { shirts: "shirt", hoodies: "hoodie", dresses: "dress", jackets: "jacket", pants: "trousers", shorts: "shorts", shoes: "shoes", accessories: "accessory", blouses: "blouse", jeans: "jeans", skirts: "skirt", bags: "bag" };
/** Jeans hang under Pants too, so whoever has Pants open finds them there. Jeans is only a narrower view. */
const WIDER: Partial<Record<ClothesCategory, ClothesCategory>> = { jeans: "pants" };
const hangsIn = (category: ClothesCategory, own: ClothesCategory) => own === category || WIDER[own] === category;
/** The rack to open for a thing: the one that is open when it hangs there, otherwise the wider one. */
export const viewFor = (own: ClothesCategory, open?: RackCategory): ClothesCategory => (own === open ? own : (WIDER[own] ?? own));
/** What the category list shows: the eight main ones, others when something of that kind hangs on the rack, and the one that is open. */
export function rackMenu(closet: ClosetItem[], open?: RackCategory): RackCategoryInfo[] {
  const own = new Set(closet.filter((c) => !isHidden(c)).map(rackCategoryOf));
  return RACK_CATEGORIES.filter(({ id }) => MAIN_CATEGORIES.includes(id) || (id !== "all" && id !== "outfits" && id !== "favorites" && (id === open || (own.has(id) && (id !== "jeans" || own.has("pants"))))));
}
/** The user says it is something else. The slot follows, because it decides what the piece replaces; a shape for another slot no longer fits. */
export function correctCategory(c: ClosetItem, to: ClothesCategory, byId: GarmentIndex): Partial<ClosetItem> {
  const slot = SLOT_OF[to], template = c.garmentId ? byId[c.garmentId] : undefined;
  // "T-shirt" says nothing against trousers inside the bottom slot, but it names a thing of another slot.
  const wrongWord = !hangsIn(to, detect({ ...c, slot })) || (findGarments(c.type)[0]?.slot ?? slot) !== slot;
  return {
    rackCategory: to, slot, ...(wrongWord ? { type: WORD[to], ...(c.category || !c.type ? {} : { category: c.type }) } : {}),
    ...(template && template.slot !== slot ? { garmentId: undefined } : {}),
    // Points of a sleeve mean nothing on a trouser leg.
    ...(c.photoMarks && c.slot !== slot ? { photoMarks: undefined } : {}),
  };
}

const ORDER = CLOTHES_CATEGORIES.map((c) => c.id);
const pieceOf = (c: ClosetItem, byId: GarmentIndex, unsaved: boolean): RackPiece => {
  const garment = shapeOf(c, byId) ?? null, item = ownedItem(c, byId);
  return {
    id: c.id, thing: c, name: c.name, slot: c.slot, category: rackCategoryOf(c), garment: item ? garment : null, item, ...(c.image ? { picture: c.image } : {}),
    wanted: !isOwned(c), test: isSample(c), sample: false, inWash: inBasket(c.laundry), unsaved,
  };
};
export const samplePieceId = (garmentId: string) => `sample:${garmentId}`;
const sampleOf = (g: GarmentDef): RackPiece => ({ id: samplePieceId(g.id), thing: null, name: g.name, slot: g.slot, category: rackCategoryOf(g), garment: g, item: makeItem(g), wanted: false, test: false, sample: true, inWash: false, unsaved: false });

/** What hangs on the rack: the user's own things, a piece being tried first. The catalogue only when asked for. "outfits" has no pieces: Look Rotation stands there. */
export function rackPieces(category: RackCategory, closet: ClosetItem[], tries: ClosetItem[], byId: GarmentIndex, samples: GarmentDef[] | null = null): RackPiece[] {
  if (category === "outfits") return [];
  const all = samples ? samples.filter((g) => g.glb !== null && !g.photo).map(sampleOf) : [...tries.map((c) => pieceOf(c, byId, true)), ...closet.filter((c) => !isHidden(c)).map((c) => pieceOf(c, byId, false))];
  if (category === "favorites") return samples ? [] : all.filter((p) => p.thing?.favorite).sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
  return category === "all" ? all.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category)) : all.filter((p) => hangsIn(category, p.category));
}

export const isDress = (g: GarmentDef | undefined) => g?.slot === "top" && rackCategoryOf(g) === "dresses";
const isMid = (g: GarmentDef | undefined) => g?.slot === "top" && rackCategoryOf(g) === "hoodies";
/** Two pieces that cannot be worn together: one takes the other's place. A hoodie goes over a shirt, and a dress stands for top and bottom. */
function excludes(a: GarmentDef, b: GarmentDef): boolean {
  if (isDress(a) || isDress(b)) { const other = isDress(a) ? b : a; return isDress(other) || other.slot === "bottom" || other.slot === "top"; }
  return placeOf(a) === placeOf(b) && isMid(a) === isMid(b);
}
/**
 * Puts one piece on and leaves the rest alone. `start` is the outfit the user came from: when a dress is swapped for a shirt again,
 * the trousers it had pushed aside return from there.
 */
export function putOn(now: OutfitItem[], item: OutfitItem, byId: GarmentIndex, start: OutfitItem[] = now): OutfitItem[] {
  const g = byId[item.garmentId];
  if (!g) return now;
  const def = (i: OutfitItem) => byId[i.garmentId], stays = now.filter((i) => { const d = def(i); return i.garmentId !== g.id && (!d || !excludes(g, d)); });
  let next: OutfitItem[];
  const same = stays.find((i) => { const d = def(i); return d && d.slot === "top" && g.slot === "top"; });
  if (same) {
    // Shirt and hoodie together: the hoodie is always the outer one, in whatever order they were put on.
    const inner = isMid(g) ? same : makeItem(g, item), outer = isMid(g) ? makeItem(g, item) : same, low = layerOf({ ...inner, layer: undefined }, byId[inner.garmentId]);
    const fixed = { ...outer, layer: Math.max(byId[outer.garmentId].layer, low + 0.5) };
    const base = { ...inner }; delete base.layer;
    next = sortLayers([...stays.filter((i) => i !== same), base, fixed], byId);
  } else next = wear(stays, g, byId, { ...item, layer: undefined });
  const has = (slot: Slot) => next.some((i) => def(i)?.slot === slot), dressed = next.some((i) => isDress(def(i)));
  for (const slot of ["top", "bottom"] as const) if (!dressed && !has(slot)) next = sortLayers([...next, ...start.filter((i) => def(i)?.slot === slot && !isDress(def(i)))], byId);
  return next;
}
/** Exactly the same clothes, also the same owned things. */
export const sameClothes = (a: OutfitItem[], b: OutfitItem[]): boolean => a.length === b.length && a.every((i) => sameItem(i, b.find((x) => x.garmentId === i.garmentId)));
