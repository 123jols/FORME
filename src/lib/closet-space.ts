/** Where owned things are, in what order, and what a move does to them. Pure: patches are returned, never applied. */
import type { BodyProfile, ClosetItem, ClosetSort, GarmentPrint, LaundryState, OutfitItem, StorageKind, StoragePlace, StorageUnit, WardrobeLayout } from "@/contracts";
import { DEFAULT_LAYOUT } from "@/data/closet-space";
import { familiesOf, type Family } from "@/ai/vocab";
import { colorOrder } from "./color";
import { daysBetween, localDay } from "./id";
import { makeItem, type GarmentIndex } from "./outfit";
import { isHidden, isOwned } from "./owned";
import { shapeOf } from "./photo-garment";
import { fitFromMeasures } from "./sizing";

export type ItemPatches = Record<string, Partial<Omit<ClosetItem, "id">>>;

export const layoutOf = (d: { layout?: WardrobeLayout }): WardrobeLayout => d.layout ?? DEFAULT_LAYOUT;
export const unitsOf = (l: WardrobeLayout): StorageUnit[] => [...l.units].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
export { isAvailable } from "./owned";
/** States in which a thing lies in the basket, whatever its place says. */
export const inBasket = (s: LaundryState) => s === "laundry" || s === "washing" || s === "drying" || s === "ready";
/** Units that hold things. The basket and the favourites only show them. */
export const isStorage = (u: Pick<StorageUnit, "kind">) => u.kind !== "basket" && u.kind !== "favorites";

const HANGS: Family[] = ["leather jacket", "bomber", "denim jacket", "blazer", "coat", "puffer", "jacket", "overshirt", "cardigan", "shirt", "polo", "dress", "skirt", "tie"];
const SHELVES: Family[] = ["hoodie", "sweatshirt", "sweater", "scarf"];
/** The furniture that suits a thing, best first. */
export function kindsFor(c: Pick<ClosetItem, "slot" | "type" | "category" | "name">): StorageKind[] {
  const f = familiesOf(c.type)[0] ?? familiesOf(c.category ?? "")[0] ?? familiesOf(c.name)[0];
  if (c.slot === "shoes") return ["cabinet", "shelf", "drawer", "rail"];
  if (f === "bag" && !/wallet|purse/i.test(`${c.type} ${c.name}`)) return ["bag", "shelf", "cabinet", "drawer"];
  if (c.slot === "accessory" && f !== "scarf" && f !== "tie") return f === "hat" ? ["shelf", "tray", "drawer"] : ["tray", "drawer", "shelf"];
  if (c.slot === "outerwear" || (f && HANGS.includes(f))) return ["rail", "shelf", "drawer"];
  return f && SHELVES.includes(f) ? ["shelf", "drawer", "rail"] : ["drawer", "shelf", "rail"];
}
/** What a storage choice is remembered for: "hoodie", "jeans", or the slot when the kind is unknown. */
export const storageKey = (c: Pick<ClosetItem, "slot" | "type" | "category">): string => familiesOf(c.type)[0] ?? familiesOf(c.category ?? "")[0] ?? c.slot;
/** Suggested unit: what the user chose last time, then the right furniture, then the drawer whose name speaks of this kind of thing. Stable, so nothing jumps between visits. */
export function suggestUnit(c: Pick<ClosetItem, "slot" | "type" | "category" | "name">, l: WardrobeLayout, not?: string): StorageUnit | undefined {
  const units = unitsOf(l).filter((u) => isStorage(u) && u.id !== not), mine = familiesOf(`${c.type} ${c.category ?? ""}`), chosen = units.find((u) => u.id === l.preferred?.[storageKey(c)]);
  if (chosen) return chosen;
  for (const kind of kindsFor(c)) {
    const same = units.filter((u) => u.kind === kind);
    if (same.length) return same.find((u) => familiesOf(u.name).some((f) => mine.includes(f))) ?? same[0];
  }
  return units[0];
}

/** Where a thing belongs, if that unit still exists. */
const homeOf = (c: ClosetItem, has: (id: string) => boolean): StoragePlace | undefined => [c.home, c.place].find((p) => p && has(p.unitId));

export interface Arrangement { units: StorageUnit[]; /** Everything in or shown by a unit, in the order to draw. */ in: Record<string, ClosetItem[]>; /** item id -> the unit it lies in now */ unitOf: Record<string, string>; /** item id -> the unit it goes back to */ homeOf: Record<string, string> }
/**
 * The single answer to "what is where". Things without a place, from before My Wardrobe or whose unit is gone, get the
 * suggested one here, without writing anything, so opening the closet never counts as an edit.
 */
export function arrange(closet: ClosetItem[], layout: WardrobeLayout): Arrangement {
  const units = unitsOf(layout), byId = new Map(units.map((u) => [u.id, u]));
  const has = (id: string) => { const u = byId.get(id); return !!u && isStorage(u); };
  const basket = units.find((u) => u.kind === "basket");
  const out: Arrangement = { units, in: Object.fromEntries(units.map((u) => [u.id, []])), unitOf: {}, homeOf: {} };
  const key = new Map<string, number>();
  for (const c of closet) {
    const home = homeOf(c, has);
    // A wish stands in the furniture only when the user put it there; what went back to the shop does not.
    if (isHidden(c) || (!isOwned(c) && !c.home && !c.place)) continue;
    const homeId = home?.unitId ?? suggestUnit(c, layout)?.id;
    if (homeId) out.homeOf[c.id] = homeId;
    const washed = basket && (inBasket(c.laundry) || c.place?.unitId === basket.id);
    const at = washed ? basket.id : homeId;
    if (!at) continue;
    out.unitOf[c.id] = at;
    out.in[at].push(c);
    const p = c.place?.unitId === at ? c.place : washed ? undefined : home;
    if (p) key.set(c.id, p.index);
  }
  for (const u of units) {
    if (u.kind === "favorites") out.in[u.id] = closet.filter((c) => c.favorite && !isHidden(c));
    // Without a place of its own a thing stands behind the placed ones, oldest first.
    const manual = [...out.in[u.id]].sort((a, b) => (u.kind === "favorites" ? 0 : (key.get(a.id) ?? 1e12) - (key.get(b.id) ?? 1e12)) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
    out.in[u.id] = sortItems(manual, u.sort ?? "manual");
  }
  return out;
}

/** Ties keep the order they had. */
export function sortItems(items: ClosetItem[], by: ClosetSort): ClosetItem[] {
  const text = (f: (c: ClosetItem) => string | undefined) => (a: ClosetItem, b: ClosetItem) => { const x = f(a), y = f(b); return x && y ? x.localeCompare(y, "en", { sensitivity: "base" }) : x ? -1 : y ? 1 : 0; };
  const order: Record<Exclude<ClosetSort, "manual">, (a: ClosetItem, b: ClosetItem) => number> = {
    color: (a, b) => { const p = colorOrder(a.colors[0]), q = colorOrder(b.colors[0]); return p[0] - q[0] || p[1] - q[1]; },
    category: text((c) => c.category || c.type), brand: text((c) => c.brand), occasion: text((c) => c.occasions[0]),
    added: (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0),
    "most-worn": (a, b) => b.worn.length - a.worn.length, "least-worn": (a, b) => a.worn.length - b.worn.length,
    favorite: (a, b) => Number(b.favorite) - Number(a.favorite),
  };
  return by === "manual" ? items : [...items].sort(order[by]);
}

/** Writes down where unplaced things stand now. Before the furniture changes, or a new drawer name would pull them somewhere else. */
export function freeze(closet: ClosetItem[], layout: WardrobeLayout): ItemPatches {
  const manual = arrange(closet, { ...layout, units: layout.units.map((u) => ({ ...u, sort: "manual" as const })) }), out: ItemPatches = {}, end: Record<string, number> = {};
  const real = new Set(layout.units.filter(isStorage).map((u) => u.id)), placed = (c: ClosetItem) => homeOf(c, (id) => real.has(id));
  for (const c of closet) { const p = placed(c); if (p) end[p.unitId] = Math.max(end[p.unitId] ?? -1, p.index); }
  const waiting = closet.filter((c) => !placed(c) && manual.homeOf[c.id]).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
  for (const c of waiting) {
    const unitId = manual.homeOf[c.id], home = { unitId, index: (end[unitId] = (end[unitId] ?? -1) + 1) };
    out[c.id] = { home, ...(manual.unitOf[c.id] === unitId ? { place: home } : {}) };
  }
  return out;
}

/** Patches that put `id` at a position in a unit. Usually one item changes; the whole unit only when its keys leave no room. */
export function placeAt(a: Arrangement, id: string, unitId: string, at = Infinity): ItemPatches {
  const row = (a.in[unitId] ?? []).filter((c) => c.id !== id), n = Math.max(0, Math.min(row.length, Math.round(at)));
  const unit = a.units.find((u) => u.id === unitId), sorted = !!unit?.sort && unit.sort !== "manual";
  const key = (c: ClosetItem | undefined) => (c?.place?.unitId === unitId ? c.place.index : undefined);
  const lo = key(row[n - 1]), hi = key(row[n]);
  const index = !row.length ? 0 : n === row.length ? (lo === undefined ? undefined : lo + 1) : n === 0 ? (hi === undefined ? undefined : hi - 1) : lo !== undefined && hi !== undefined && hi - lo > 1e-6 ? (lo + hi) / 2 : undefined;
  const set = (index: number) => { const p: StoragePlace = { unitId, index }; return { place: p, home: p }; };
  // In a sorted unit the keys say nothing about what is seen, so the seen order becomes the user's own.
  if (index !== undefined && !sorted) return { [id]: set(index) };
  const ids = row.map((c) => c.id);
  ids.splice(n, 0, id);
  return Object.fromEntries(ids.map((x, i) => [x, set(i)]));
}

/** What a laundry change does. The home stays, so the way back is known. */
export function laundryPatch(c: ClosetItem, to: LaundryState, a: Arrangement, now: string): ItemPatches[string] {
  const basket = a.units.find((u) => u.kind === "basket")?.id, homeId = a.homeOf[c.id];
  // No stored home means the suggested one. It stays unstored, so the thing returns to exactly the spot it had.
  const home = [c.home, c.place].find((p) => p && p.unitId === homeId);
  const stamp = to === c.laundry ? {} : { laundry: to, laundryAt: now }, keep = home ? { home } : {};
  if (inBasket(to)) return { ...stamp, ...keep, ...(basket ? { place: { unitId: basket, index: c.place?.unitId === basket ? c.place.index : a.in[basket].reduce((m, x) => Math.max(m, x.place?.unitId === basket ? x.place.index : 0), 0) + 1 } } : {}) };
  // Clean but still in the basket until it is put away. Anything that never left stays where it is.
  if (to === "clean" && a.unitOf[c.id] === basket) return { ...stamp, ...keep, ...(basket && c.place?.unitId !== basket ? { place: { unitId: basket, index: 0 } } : {}) };
  return { ...stamp, ...keep, ...(c.place && c.place !== home ? { place: home } : {}) };
}
/** Back to its own place, which also says that it is clean. */
export function homePatch(c: ClosetItem, a: Arrangement, now: string): ItemPatches[string] {
  const p = laundryPatch(c, "worn", a, now), out: ItemPatches[string] = { ...p, laundry: "clean" };
  if (c.laundry === "clean") delete out.laundryAt; else out.laundryAt = now;
  return out;
}

/** The unit without which things would have nowhere to be stays: the only basket and the only real storage. */
export const canRemoveUnit = (l: WardrobeLayout, id: string): boolean => {
  const u = l.units.find((x) => x.id === id);
  if (!u || u.kind === "favorites") return !!u;
  return l.units.some((x) => x.id !== id && (u.kind === "basket" ? x.kind === "basket" : isStorage(x)));
};
/** Moves everything that lies in or belongs to the unit. Nothing is deleted. */
export function emptyUnit(closet: ClosetItem[], l: WardrobeLayout, id: string): ItemPatches {
  const a = arrange(closet, l), rest: WardrobeLayout = { ...l, units: l.units.filter((u) => u.id !== id) }, out: ItemPatches = {}, end: Record<string, number> = {};
  const next = (unitId: string) => (end[unitId] = (end[unitId] ?? (a.in[unitId] ?? []).reduce((m, c) => Math.max(m, c.place?.unitId === unitId ? c.place.index : m), (a.in[unitId] ?? []).length)) + 1);
  for (const c of [...(a.in[id] ?? []), ...closet.filter((x) => a.homeOf[x.id] === id && a.unitOf[x.id] !== id)]) {
    if (a.unitOf[c.id] !== id && a.homeOf[c.id] !== id) continue; // only shown there, as in the favourites
    const patch: ItemPatches[string] = {};
    if (a.homeOf[c.id] === id) { const to = suggestUnit(c, rest); if (to) patch.home = { unitId: to.id, index: next(to.id) }; }
    if (a.unitOf[c.id] === id) {
      const basket = rest.units.find((u) => u.kind === "basket");
      const p = a.homeOf[c.id] === id ? patch.home : basket ? { unitId: basket.id, index: next(basket.id) } : undefined;
      if (p) patch.place = p;
    }
    out[c.id] = patch;
  }
  return out;
}

/** An owned thing as something the mannequin can wear: the chosen 3D shape, or the one made from its photo, in its own colour, fit and size. Null when there is none.
 *  With `body`, the measures of the thing decide fit and lengths. */
export function ownedItem(c: ClosetItem, byId: GarmentIndex, body?: Pick<BodyProfile, "measurements">): OutfitItem | null {
  const g = shapeOf(c, byId);
  if (!g || g.glb === null) return null;
  const sized = body && c.measures ? fitFromMeasures(g, c.measures, body) : null;
  return makeItem(g, {
    closetItemId: c.id, ...(c.colors[0] ? { hex: c.colors[0] } : {}), ...(c.fabric ? { fabric: c.fabric } : {}), ...(c.fit ? { fit: c.fit } : {}), ...(sized?.fit ? { fit: sized.fit } : {}), ...(sized ? { controls: sized.controls } : {}), ...(c.size ? { size: c.size } : {}),
  });
}
export const printOf = (closet: ClosetItem[], closetItemId: string | undefined): GarmentPrint | undefined => (closetItemId ? closet.find((c) => c.id === closetItemId)?.print : undefined);

/** Things that have waited in the basket for longer than the user asked to be told. Empty when reminders are off. */
export function laundryDue(closet: ClosetItem[], l: WardrobeLayout, today = localDay()): ClosetItem[] {
  const days = l.remindAfterDays;
  return days === null ? [] : closet.filter((c) => inBasket(c.laundry) && c.laundryAt && daysBetween(localDay(new Date(c.laundryAt)), today) >= days);
}
