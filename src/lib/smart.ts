/** Smart features of THE WARDROBE: match, complete the look, colour harmony, quick swap, closet only, recently worn. Rules only, no AI. */
import type { ClosetItem, FitMemory, GarmentDef, LibraryData, Outfit, OutfitItem, Slot } from "@/contracts";
import { builtInLook } from "@/data/looks";
import { harmony } from "./color";
import { cohesion } from "./combine";
import { outfitScore, type Conditions } from "./dressing";
import { ownedItem } from "./closet-space";
import { isAvailable, isOwned } from "./owned";
import { itemColor, itemsKey, normalizeItem, placeOf, sortLayers, type GarmentIndex } from "./outfit";
import { garmentIndex, shapeOf } from "./photo-garment";
import { fromGarment, type Piece } from "./pieces";
import { recall } from "./wardrobe";

/** Something that can really be put on the mannequin. */
export interface Choice { garment: GarmentDef; item: OutfitItem; owned: boolean }

/** ownedOnly is MY CLOSET ONLY: just the clean owned clothes that have a wearable stand-in. Otherwise owned pieces come first. */
export function choices(garments: GarmentDef[], closet: ClosetItem[], o: { ownedOnly?: boolean; memory?: Record<string, FitMemory> } = {}): Choice[] {
  const byId = garmentIndex(garments, closet), out: Choice[] = [];
  for (const c of closet) {
    const g = shapeOf(c, byId);
    const item = isAvailable(c) ? ownedItem(c, byId) : null;
    if (g && item) out.push({ garment: g, owned: true, item });
  }
  if (o.ownedOnly) return out;
  for (const g of garments) if (g.glb !== null) {
    const base = recall(g, o.memory ?? {}, byId);
    // Every colour of a garment is a candidate of its own, the preferred one first.
    for (const id of [base.colorId, ...g.colors.map((c) => c.id).filter((id) => id !== base.colorId)]) {
      const item = { ...base, colorId: id };
      if (id !== base.colorId) delete item.hex;
      out.push({ garment: g, owned: false, item });
    }
  }
  return out;
}
const pieceOf = (i: OutfitItem, g: GarmentDef, owned = !!i.closetItemId): Piece => ({ ...fromGarment(g), hex: itemColor(i, g).hex, owned });
const label = (i: OutfitItem, g: GarmentDef) => { const c = itemColor(i, g).name; return c && c !== "Custom" ? `${c} ${g.type}` : g.type; };
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Match extends Choice { /** 0..1 */ score: number }
/** SMART MATCH: what goes with one garment, best first, for every other place on the body. One colour per garment. */
export function smartMatch(anchor: OutfitItem, pool: Choice[], byId: GarmentIndex, o: { conditions?: Conditions | null; perSlot?: number } = {}): Partial<Record<Slot, Match[]>> {
  const g = byId[anchor.garmentId], out: Partial<Record<Slot, Match[]>> = {};
  if (!g) return out;
  const a = pieceOf(anchor, g), best = new Map<string, Match>();
  for (const c of pool) {
    if (placeOf(c.garment) === placeOf(g)) continue;
    const p = pieceOf(c.item, c.garment, c.owned), pair = p.slot === "accessory" || a.slot === "accessory" ? harmony(a.hex, p.hex) : cohesion([a, p]);
    const score = Math.min(1, pair * 0.85 + (o.conditions && p.slot !== "accessory" ? outfitScore([a, p], o.conditions) * 0.1 : 0.05) + (c.owned ? 0.05 : 0));
    const key = c.item.closetItemId ?? c.garment.id, had = best.get(key);
    if (!had || score > had.score) best.set(key, { ...c, score });
  }
  for (const m of [...best.values()].sort((x, y) => y.score - x.score)) {
    const list = (out[m.garment.slot] ??= []);
    if (list.length < (o.perSlot ?? 6)) list.push(m);
  }
  return out;
}

export interface Variation { items: OutfitItem[]; score: number; why: string }
/**
 * COMPLETE THE LOOK: outfits around one garment. The garment, locked pieces and accessories stay as they are.
 * Fewer than `count` come back when the clothes do not allow more that really differ. Apply with applyItems.
 */
export function completeLook(current: OutfitItem[], anchor: OutfitItem, pool: Choice[], byId: GarmentIndex, o: { conditions?: Conditions | null; count?: number } = {}): Variation[] {
  const g = byId[anchor.garmentId], count = o.count ?? 3;
  if (!g) return [];
  const slotOf = (i: OutfitItem) => byId[i.garmentId]?.slot;
  const kept = [anchor, ...current.filter((i) => i.garmentId !== anchor.garmentId && byId[i.garmentId] && placeOf(byId[i.garmentId]) !== placeOf(g) && (i.locked || slotOf(i) === "accessory"))];
  const fixed = new Set(kept.map(slotOf)), match = smartMatch(anchor, pool, byId, { conditions: o.conditions, perSlot: 7 });
  const options = (s: Slot, optional = false): (OutfitItem | null)[] => {
    if (fixed.has(s)) return [null];
    const list: (OutfitItem | null)[] = (match[s] ?? []).map((m) => m.item);
    return optional || !list.length ? [null, ...list] : list;
  };
  const all: Variation[] = [];
  for (const t of options("top")) for (const b of options("bottom")) for (const s of options("shoes")) for (const x of options("outerwear", true)) {
    const items = [...kept, ...[t, b, s, x].flatMap((i) => (i ? [i] : []))];
    const pieces = items.map((i) => pieceOf(i, byId[i.garmentId]));
    const layered = x && !o.conditions ? 0.01 : 0; // without weather a jacket is a matter of taste, so barely a tie-breaker
    all.push({ items, why: "", score: cohesion(pieces) * 0.7 + (o.conditions ? outfitScore(pieces, o.conditions) : 0.8) * 0.3 + layered + pieces.filter((p) => p.owned).length * 0.01 });
  }
  all.sort((p, q) => q.score - p.score);
  const now = itemsKey(current), free = (v: Variation) => v.items.filter((i) => !kept.includes(i)).map((i) => i.closetItemId ?? i.garmentId);
  const picked: Variation[] = [];
  // First ask for no shared free piece, then for at most one, then for anything not identical.
  for (const shared of [0, 1, 2]) for (const v of all) {
    if (picked.length >= count) break;
    const ids = free(v);
    if (!ids.length || itemsKey(v.items) === now || picked.some((p) => { const n = free(p).filter((id) => ids.includes(id)).length; return n > shared || n === ids.length; })) continue;
    picked.push(v);
  }
  return picked.map((v) => ({ ...v, items: sortLayers(v.items, byId), why: explain(v.items, byId) }));
}
function explain(items: OutfitItem[], byId: GarmentIndex): string {
  const names = (["outerwear", "top", "bottom", "shoes"] as const).flatMap((s) => items.filter((i) => byId[i.garmentId]?.slot === s).map((i) => lower(label(i, byId[i.garmentId]))));
  return names.length < 2 ? "" : `${cap(names.slice(0, -1).join(", "))} and ${names.at(-1)}.`;
}

export interface ColorSuggestion { colorId: string; name: string; hex: string; score: number; current: boolean }
/** COLOR HARMONY: the colours one garment comes in, ranked against everything else being worn. */
export function harmonize(items: OutfitItem[], garmentId: string, byId: GarmentIndex): ColorSuggestion[] {
  const g = byId[garmentId], me = items.find((i) => i.garmentId === garmentId);
  if (!g) return [];
  const others = items.flatMap((i) => { const d = byId[i.garmentId]; return d && d.id !== g.id && d.slot !== "accessory" ? [itemColor(i, d).hex] : []; });
  return g.colors.map((c) => ({
    colorId: c.id, name: c.name, hex: c.hex, current: !!me && !me.hex && me.colorId === c.id, score: others.length ? others.reduce((n, h) => n + harmony(c.hex, h), 0) / others.length : 1,
  })).sort((a, b) => b.score - a.score);
}

/** QUICK SWAP: the next garment for the same place, in rail order and around the end. Null when there is no other. */
export function quickSwap(garments: GarmentDef[], garmentId: string, step: 1 | -1): GarmentDef | null {
  const here = garments.find((g) => g.id === garmentId);
  if (!here) return null;
  const rail = garments.filter((g) => g.glb !== null && placeOf(g) === placeOf(here));
  const at = rail.findIndex((g) => g.id === garmentId), next = rail[(at + step + rail.length) % rail.length];
  return next && next.id !== garmentId ? next : null;
}

/** RECENTLY WORN: outfits from the wear history that still exist, newest first, each once. */
export function recentlyWorn(d: Pick<LibraryData, "wears" | "looks">, byId: GarmentIndex, limit = 12): { date: string; outfit: Outfit }[] {
  const seen = new Set<string>(), out: { date: string; outfit: Outfit }[] = [];
  for (const w of [...d.wears].sort((a, b) => (b.date + b.createdAt < a.date + a.createdAt ? -1 : 1))) {
    const o = w.lookId && !seen.has(w.lookId) ? d.looks.find((l) => l.id === w.lookId) ?? builtInLook(w.lookId) : undefined;
    if (!o || !w.lookId) continue;
    seen.add(w.lookId);
    out.push({ date: w.date, outfit: { ...o, items: o.items.map((i) => normalizeItem(i, byId[i.garmentId])) } });
    if (out.length >= limit) break;
  }
  return out;
}

export interface Unlock extends Choice { /** outfits it makes possible with what is owned */ combinations: number }
/**
 * WARDROBE INTELLIGENCE: garments not owned yet, by how many new outfits each makes with the owned clothes.
 * Only top, bottom and shoes make an outfit, so a jacket counts for the outfits it goes over. One colour per garment.
 */
export function unlocks(garments: GarmentDef[], closet: ClosetItem[], o: { limit?: number; memory?: Record<string, FitMemory> } = {}): Unlock[] {
  const clean = closet.filter(isOwned).map((c): ClosetItem => ({ ...c, laundry: "clean" })); // laundry is a matter of days, buying is not
  const mine = choices(garments, clean, { ownedOnly: true }), have = new Set(mine.map((c) => c.garment.id));
  const of = (s: Slot) => mine.filter((c) => c.garment.slot === s).map((c) => pieceOf(c.item, c.garment, true));
  const slots: Record<"top" | "bottom" | "shoes", Piece[]> = { top: of("top"), bottom: of("bottom"), shoes: of("shoes") };
  const works = (ps: Piece[]) => cohesion(ps) >= 0.8;
  const count = (s: { top: Piece[]; bottom: Piece[]; shoes: Piece[] }, extra?: Piece) => {
    let n = 0;
    for (const t of s.top) for (const b of s.bottom) for (const f of s.shoes) if (works(extra ? [t, b, f, extra] : [t, b, f])) n++;
    return n;
  };
  const best = new Map<string, Unlock>();
  for (const c of choices(garments, [], { memory: o.memory })) {
    const slot = c.garment.slot;
    if (have.has(c.garment.id) || slot === "accessory") continue;
    const p = pieceOf(c.item, c.garment, false), n = slot === "outerwear" ? count(slots, p) : count({ ...slots, [slot]: [p] });
    if (n > (best.get(c.garment.id)?.combinations ?? 0)) best.set(c.garment.id, { ...c, combinations: n });
  }
  return [...best.values()].sort((a, b) => b.combinations - a.combinations || a.garment.estimatePHP[0] - b.garment.estimatePHP[0]).slice(0, o.limit ?? 5);
}
/** ONE PIECE, FIVE LOOKS and REVERSE STYLING are completeLook with the chosen piece as anchor; shoes and accessories work too. */
export const fiveLooks = (anchor: OutfitItem, pool: Choice[], byId: GarmentIndex, conditions?: Conditions | null) => completeLook([anchor], anchor, pool, byId, { count: 5, conditions });
