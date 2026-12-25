/** Would this go with what I own? Every number here is a count of real outfits that can be shown. */
import type { ClosetItem, OutfitItem, Slot } from "@/contracts";
import { familiesOf, type Family } from "@/ai/vocab";
import { nameHex } from "@/ai/color/names";
import { ownedItem } from "../closet-space";
import { harmony, isNeutral } from "../color";
import { cohesion } from "../combine";
import { sortLayers, type GarmentIndex } from "../outfit";
import { isOwned } from "../owned";
import { fromCloset, type Piece } from "../pieces";

/** Below this, colours or formality disagree. Same line as Wardrobe Intelligence. */
const WORKS = 0.8, PER_SLOT = 30;
export interface Combination { itemIds: string[]; score: number; /** Ready to wear. null when a piece has no similar 3D shape yet. */ items: OutfitItem[] | null }
export interface Compatibility {
  /** Distinct outfits of this thing and owned ones, best first. The length is the number to show. */ combinations: Combination[];
  /** Owned things that appear in at least one of them. */ goesWith: Partial<Record<Slot, ClosetItem[]>>;
  /** What the closet lacks for a whole outfit. */ missing: Slot[]; /** true: only the first 30 things per kind were tried, so there may be more */ more: boolean;
}
const MAIN: Slot[] = ["top", "bottom", "shoes"];
const familyOf = (c: ClosetItem): Family[] => familiesOf(`${c.type} | ${c.category ?? ""}`);
const isDress = (c: ClosetItem) => familyOf(c).includes("dress");

/** Laundry does not matter here: buying is not about today. An owned item works too, then it is never paired with itself. */
export function compatibility(item: ClosetItem, closet: ClosetItem[], byId: GarmentIndex): Compatibility {
  const mine = closet.filter((c) => isOwned(c) && c.id !== item.id), piece = new Map<string, Piece>([item, ...mine].map((c) => [c.id, fromCloset(c, byId)]));
  const all = (s: Slot) => mine.filter((c) => c.slot === s), of = (s: Slot): ClosetItem[] => (item.slot === s ? [item] : all(s).slice(0, PER_SLOT));
  const missing = MAIN.filter((s) => s !== item.slot && !all(s).length && !(s === "bottom" && (isDress(item) || (item.slot !== "top" && all("top").some(isDress)))));
  const combinations: Combination[] = [], worn = new Map([item, ...mine].map((c) => [c.id, ownedItem(c, byId)]));
  const add = (row: ClosetItem[]) => {
    const ps = row.flatMap((c) => piece.get(c.id) ?? []), it = piece.get(item.id);
    // cohesion leaves accessories out, so theirs is judged by colour against the clothes.
    const score = item.slot === "accessory" && it ? Math.min(cohesion(ps), ps.filter((p) => p.slot !== "accessory").reduce((n, p) => n + harmony(it.hex, p.hex), 0) / Math.max(1, ps.length - 1)) : cohesion(ps);
    if (score < WORKS) return;
    const items = row.flatMap((c) => worn.get(c.id) ?? []);
    combinations.push({ itemIds: row.map((c) => c.id), score, items: items.length === row.length ? sortLayers(items, byId) : null });
  };
  for (const t of of("top")) for (const b of isDress(t) && item.slot !== "bottom" ? [null] : of("bottom")) for (const s of of("shoes")) add([t, ...(b ? [b] : []), s, ...(item.slot === "outerwear" || item.slot === "accessory" ? [item] : [])]);
  combinations.sort((a, b) => b.score - a.score);
  const used = new Set(combinations.flatMap((c) => c.itemIds)), goesWith: Compatibility["goesWith"] = {};
  for (const c of mine) if (used.has(c.id)) (goesWith[c.slot] ??= []).push(c);
  // Jackets are an extra over an outfit, never a condition for one, so they are listed without multiplying the count.
  if (item.slot !== "outerwear" && item.slot !== "accessory") {
    const over = all("outerwear").filter((x) => combinations.some((c) => cohesion([...c.itemIds, x.id].flatMap((id) => piece.get(id) ?? [])) >= WORKS));
    if (over.length) goesWith.outerwear = over;
  }
  return { combinations, goesWith, missing, more: MAIN.some((s) => s !== item.slot && all(s).length > PER_SLOT) };
}

/** "You already own two similar black oversized shirts." Same kind and colour, same fit when both have one. */
export function similarOwned(item: Pick<ClosetItem, "slot" | "type" | "colors"> & Partial<ClosetItem>, closet: ClosetItem[]): ClosetItem[] {
  const families = familiesOf(`${item.type} | ${item.category ?? ""}`), color = item.colors[0] && nameHex(item.colors[0]);
  if (!families.length || !color) return [];
  const wide = (f: string) => f === "oversized" || f === "extra";
  return closet.filter((c) => isOwned(c) && c.id !== item.id && c.slot === item.slot && familyOf(c).some((f) => families.includes(f)) && !!c.colors[0] && nameHex(c.colors[0]) === color &&
    (!item.fit || !c.fit || c.fit === item.fit || (wide(c.fit) && wide(item.fit))));
}

export type TryId = "best" | "casual" | "streetwear" | "minimal" | "experimental";
export const TRY_LOOKS: { id: TryId; name: string }[] = [
  { id: "best", name: "Best match" }, { id: "casual", name: "Casual" }, { id: "streetwear", name: "Streetwear" }, { id: "minimal", name: "Minimal" }, { id: "experimental", name: "Experimental" },
];
export interface TryLook { id: TryId; name: string; itemIds: string[]; items: OutfitItem[] }
const STREET: Family[] = ["hoodie", "cargo", "sneakers", "jeans", "bomber", "joggers", "tee"];
/**
 * TRY BEFORE BUYING: up to five different outfits of this thing and owned ones, for Look Rotation. A mood only gets a look that
 * really has something of it, so fewer than five come back from a small closet.
 */
export function tryLooks(item: ClosetItem, closet: ClosetItem[], byId: GarmentIndex): TryLook[] {
  const info = new Map([item, ...closet].map((c) => [c.id, c])), outer = closet.filter((c) => isOwned(c) && c.id !== item.id && c.slot === "outerwear" && ownedItem(c, byId)).slice(0, 6);
  const base = compatibility(item, closet, byId).combinations.filter((c) => c.items).slice(0, 400);
  const rows = base.flatMap((c) => [c.itemIds, ...(item.slot === "outerwear" ? [] : outer.map((x) => [...c.itemIds, x.id]))]).map((ids) => {
    const things = ids.flatMap((id) => info.get(id) ?? []), pieces = things.map((c) => fromCloset(c, byId)), n = things.length;
    return {
      ids, score: cohesion(pieces), layered: things.some((c) => c.slot === "outerwear" && c.id !== item.id), formal: pieces.reduce((a, p) => a + p.formality, 0) / n,
      street: things.filter((c) => c.fit === "oversized" || c.fit === "extra" || familyOf(c).some((f) => STREET.includes(f))).length / n, neutral: pieces.filter((p) => isNeutral(p.hex)).length / n,
    };
  }).filter((r) => r.score >= WORKS);
  type Row = (typeof rows)[number];
  const mood: Record<TryId, [ok: (r: Row) => boolean, value: (r: Row) => number]> = {
    best: [() => true, (r) => r.score - (r.layered ? 0.02 : 0)], casual: [(r) => r.formal <= 1.5, (r) => r.score - r.formal * 0.1 - (r.layered ? 0.05 : 0)],
    streetwear: [(r) => r.street >= 0.6, (r) => r.street + r.score * 0.3 + (r.layered ? 0.05 : 0)], minimal: [(r) => r.neutral === 1, (r) => r.score - r.ids.length * 0.03],
    experimental: [(r) => r.neutral < 1 || r.layered, (r) => 1 - r.neutral + (r.layered ? 0.3 : 0) + r.score * 0.2],
  };
  const taken = new Set<string>(), used = new Map<string, number>(), out: TryLook[] = [];
  for (const { id, name } of TRY_LOOKS) {
    const [ok, value] = mood[id];
    let pick: Row | null = null, top = -Infinity;
    for (const r of rows) {
      if (!ok(r) || taken.has([...r.ids].sort().join())) continue;
      const v = value(r) - r.ids.reduce((n, x) => n + (x === item.id ? 0 : (used.get(x) ?? 0) * 0.06), 0);
      if (v > top) { pick = r; top = v; }
    }
    if (!pick) continue;
    taken.add([...pick.ids].sort().join());
    for (const x of pick.ids) used.set(x, (used.get(x) ?? 0) + 1);
    out.push({ id, name, itemIds: pick.ids, items: sortLayers(pick.ids.flatMap((x) => { const c = info.get(x); return (c && ownedItem(c, byId)) || []; }), byId) });
  }
  return out;
}
