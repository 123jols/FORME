/** Outfit editing rules. Pure: every function returns new values and never mutates. */
import type { GarmentDef, Outfit, OutfitItem, Slot } from "@/contracts";

export type GarmentIndex = Record<string, GarmentDef>;
const SLOT_ORDER: Slot[] = ["top", "bottom", "shoes", "outerwear", "accessory"];

/** One item per place: a slot, or a body zone for accessories. */
export const placeOf = (g: Pick<GarmentDef, "slot" | "zone" | "id">): string => (g.slot === "accessory" ? `accessory:${g.zone ?? g.id}` : g.slot);

export const makeItem = (g: GarmentDef, patch: Partial<OutfitItem> = {}): OutfitItem =>
  normalizeItem({ colorId: g.defaultColor, fabric: g.fabric, fit: g.defaultFit, controls: {}, ...patch, garmentId: g.id, ...(g.photo ? { closetItemId: g.photo.itemId } : {}) }, g);

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
/** Fit an item to what its garment really supports. Returns the same object when nothing has to change. */
export function normalizeItem(i: OutfitItem, g: GarmentDef | undefined): OutfitItem {
  if (!g) return i;
  const colorOk = g.colors.some((c) => c.id === i.colorId), fabricOk = i.fabric === g.fabric || g.fabrics.includes(i.fabric), fitOk = g.fits.includes(i.fit);
  const names = Object.keys(i.controls), usable = g.controls.filter((k) => k !== "hang");
  const controlsOk = names.every((k) => usable.includes(k) && i.controls[k] >= 0 && i.controls[k] <= 1);
  if (colorOk && fabricOk && fitOk && controlsOk) return i;
  return {
    ...i, colorId: colorOk ? i.colorId : g.defaultColor, fabric: fabricOk ? i.fabric : g.fabric, fit: fitOk ? i.fit : g.defaultFit,
    controls: controlsOk ? i.controls : Object.fromEntries(names.filter((k) => usable.includes(k)).map((k) => [k, clamp01(i.controls[k])])),
  };
}

/** Draw order from the skin outwards, with the user's own order first. */
export const layerOf = (i: OutfitItem, g: GarmentDef): number => i.layer ?? g.layer;
const outermost = (items: OutfitItem[], byId: GarmentIndex) =>
  items.reduce<OutfitItem | undefined>((a, b) => (!a || layerOf(b, byId[b.garmentId]) >= layerOf(a, byId[a.garmentId]) ? b : a), undefined);
/** Everything worn in one place, inner first. Usually one item; two when layered. */
export const inPlace = (items: OutfitItem[], g: GarmentDef, byId: GarmentIndex): OutfitItem[] =>
  sortLayers(items.filter((i) => { const d = byId[i.garmentId]; return !!d && placeOf(d) === placeOf(g); }), byId);
/** Skin outwards, accessories last. Garments missing from the manifest go to the end. */
export function sortLayers(items: OutfitItem[], byId: GarmentIndex): OutfitItem[] {
  const rank = (i: OutfitItem) => {
    const g = byId[i.garmentId];
    return g ? layerOf(i, g) * 10 + SLOT_ORDER.indexOf(g.slot) + (g.slot === "accessory" ? 1e5 : 0) : 1e6;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}
/** Tops and outerwear can carry a second garment of the same slot, such as an open shirt over a tee. */
export const canLayer = (g: GarmentDef) => g.slot === "top" || g.slot === "outerwear";
/** The worn item that putting `g` on would take off. Layered, that is the outer one of two, so the inner stays. */
export function displaced(items: OutfitItem[], g: GarmentDef, byId: GarmentIndex, over = false): OutfitItem | undefined {
  const same = inPlace(items, g, byId);
  return same.find((i) => i.garmentId === g.id) ?? (over && canLayer(g) && same.length < 2 ? undefined : outermost(same, byId));
}
/** Put a garment on, replacing what is in the same place. `over` keeps it and layers the new one on top. */
export function wear(items: OutfitItem[], g: GarmentDef, byId: GarmentIndex, patch: Partial<OutfitItem> = {}, over = false): OutfitItem[] {
  const index = { ...byId, [g.id]: g }, gone = displaced(items, g, index, over), rest = items.filter((i) => i !== gone && i.garmentId !== g.id);
  const item = makeItem(g, patch), inner = outermost(inPlace(rest, g, index), index);
  delete item.layer;
  if (gone?.garmentId === g.id && gone.layer !== undefined) item.layer = gone.layer; // restyled, not moved
  else if (inner && g.layer <= layerOf(inner, index[inner.garmentId])) item.layer = layerOf(inner, index[inner.garmentId]) + 0.5;
  return sortLayers([...rest, item], index);
}
/** Whether an item can go one step out (1) or in (-1): only past its neighbour in the same slot. A jacket never goes under a tee. */
export function layerNeighbour(items: OutfitItem[], garmentId: string, step: 1 | -1, byId: GarmentIndex): OutfitItem | undefined {
  const g = byId[garmentId];
  if (!g || !canLayer(g)) return undefined;
  const same = inPlace(items, g, byId);
  return same[same.findIndex((i) => i.garmentId === garmentId) + step];
}
export function moveLayer(items: OutfitItem[], garmentId: string, step: 1 | -1, byId: GarmentIndex): OutfitItem[] {
  const other = layerNeighbour(items, garmentId, step, byId), me = items.find((i) => i.garmentId === garmentId);
  if (!other || !me) return items;
  const a = layerOf(me, byId[me.garmentId]), b = layerOf(other, byId[other.garmentId]), swap = a === b ? b + step * 0.5 : b;
  return sortLayers(items.map((i) => (i === me ? { ...i, layer: swap } : i === other ? { ...i, layer: a } : i)), byId);
}
export const takeOff = (items: OutfitItem[], garmentId: string) => items.filter((i) => i.garmentId !== garmentId);
export type ItemPatch = Partial<Omit<OutfitItem, "garmentId">>;
export const patchItem = (items: OutfitItem[], garmentId: string, patch: ItemPatch, g?: GarmentDef): OutfitItem[] =>
  items.map((i) => (i.garmentId === garmentId ? normalizeItem({ ...i, ...patch, controls: { ...i.controls, ...patch.controls } }, g) : i));
export const inSlot = (items: OutfitItem[], slot: Slot, byId: GarmentIndex) => items.filter((i) => byId[i.garmentId]?.slot === slot);

/** Swap in a new set of items while keeping what the user locked. */
export function applyKeepingLocked(current: OutfitItem[], next: OutfitItem[], byId: GarmentIndex): OutfitItem[] {
  const locked = current.filter((i) => i.locked);
  const taken = new Set(locked.flatMap((i) => (byId[i.garmentId] ? [placeOf(byId[i.garmentId])] : [])));
  const free = next.filter((i) => {
    const g = byId[i.garmentId];
    return !locked.some((l) => l.garmentId === i.garmentId) && (!g || !taken.has(placeOf(g)));
  });
  return sortLayers([...locked, ...free], byId);
}
/** The colour shown on screen. */
export function itemColor(i: OutfitItem, g: GarmentDef | undefined): { name: string; hex: string } {
  const c = g?.colors.find((x) => x.id === i.colorId) ?? g?.colors.find((x) => x.id === g.defaultColor);
  if (!i.hex) return { name: c?.name ?? "", hex: c?.hex ?? "#C7C3BA" };
  return { name: c && i.hex.toLowerCase() === c.hex.toLowerCase() ? c.name : "Custom", hex: i.hex };
}
export const lookNumber = (n: number) => String(n).padStart(3, "0");
export const pieceCount = (n: number) => `${String(n).padStart(2, "0")} ${n === 1 ? "Piece" : "Pieces"}`;

/** The same choice of garment, colour, fit and owned piece. */
export const sameItem = (a: OutfitItem | undefined, b: OutfitItem | undefined) =>
  a === b || (!!a && !!b && a.closetItemId === b.closetItemId && itemsKey([a]) === itemsKey([b]));

/** Identity of a set of clothes: ignores order, locks, closet links and controls left at zero. */
export function itemsKey(items: OutfitItem[]): string {
  const rows = items.map((i) => JSON.stringify([
    i.garmentId, i.colorId, i.hex?.toLowerCase() ?? "", i.fabric, i.fit, i.size ?? "", i.layer ?? "",
    Object.entries(i.controls).filter(([, v]) => v !== 0).sort(([a], [b]) => (a < b ? -1 : 1)),
  ]));
  return rows.sort().join("|");
}
export const sameOutfit = (a: Outfit, b: Outfit) => a.pose === b.pose && a.appearance === b.appearance && itemsKey(a.items) === itemsKey(b.items);
