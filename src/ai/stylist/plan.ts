/** The local stylist: three different outfits from the real catalogue and closet. Rules, not AI. */
import type { ClosetItem, FitId, GarmentDef, OutfitItem, Slot, StylePreferences, WishlistItem } from "@/contracts";
import { outfitBudget } from "@/lib/budget";
import { hsl, isNeutral } from "@/lib/color";
import { cohesion } from "@/lib/combine";
import { outfitScore, type Conditions } from "@/lib/dressing";
import { itemColor, itemsKey, placeOf, sortLayers, type GarmentIndex } from "@/lib/outfit";
import { fromGarment, type Piece } from "@/lib/pieces";
import { choices, type Choice } from "@/lib/smart";
import { garmentIndex } from "@/lib/photo-garment";
import { deltaE, hexToLab } from "../color/lab";
import { hexForName, nameHex } from "../color/names";
import { colorScore } from "../match/match";
import { familiesOf, familyKinship, type Family } from "../vocab";
import { explain } from "./explain";
import { ownership } from "./mine";
import type { StyleRequest } from "./parse";
import { STYLES, type Style } from "./styles";

export interface StylistInput {
  request: StyleRequest; current: OutfitItem[]; garments: GarmentDef[]; closet: ClosetItem[]; wishlist?: WishlistItem[]; preferences?: StylePreferences;
  /** Real weather, when the person turned it on. Used unless the request names another climate. */ weather?: Conditions | null; count?: number;
}
export interface Suggestion { items: OutfitItem[]; name: string; why: string[]; /** PHP still to spend, a range of estimates */ cost: [number, number]; owned: number }
export interface StylistResult { suggestions: Suggestion[]; /** what could not be done, in plain words */ notes: string[] }

const FIT_ORDER: FitId[] = ["fitted", "regular", "relaxed", "oversized", "extra"];
const CLOTHES: Slot[] = ["top", "bottom", "outerwear"];
/** The next fit the garment has in the direction asked for, or the same one at the end. */
export function shiftFit(g: GarmentDef, from: FitId, by: number): FitId {
  const at = FIT_ORDER.indexOf(from), way = FIT_ORDER.filter((f, i) => g.fits.includes(f) && (by > 0 ? i > at : i < at));
  return (by > 0 ? way[0] : way.at(-1)) ?? from;
}
const near = (hex: string, name: string) => { const h = hexForName(name); return h ? (nameHex(hex) === name ? 1 : colorScore(deltaE(hexToLab(hex), hexToLab(h)))) : 0; };
const kin = (g: GarmentDef, f: Family) => Math.max(0, ...familiesOf(g.type).map((x) => familyKinship(x, f)));
const peso = (n: number) => `₱${n.toLocaleString("en-PH")}`;

interface Draft { items: OutfitItem[]; score: number; cost: [number, number]; free: string[] }

export function suggest(input: StylistInput): StylistResult {
  const { request: r, current, garments, closet, wishlist = [], preferences, count = 3 } = input;
  const byId = garmentIndex(garments, closet), notes: string[] = [];
  const styles = STYLES.filter((s) => r.styles.includes(s.id)), climate = r.climate?.conditions ?? input.weather ?? null;
  const conditions: Conditions | null = climate || r.occasion ? { ...(climate ?? { feels: 26, humidity: 60, rain: 0 }), ...(r.occasion ? { occasion: r.occasion } : {}) } : null;
  const slotOf = (i: OutfitItem) => byId[i.garmentId]?.slot, isMine = ownership(closet), stays = (i: OutfitItem) => i.locked || r.keep.includes(byId[i.garmentId].slot);
  // "Only my clothes" also leaves out what is merely tried on, unless the person locked it or asked to keep it.
  const now = current.filter((i) => byId[i.garmentId] && (!r.ownedOnly || isMine(i) || stays(i)));
  const pool = choices(garments, closet, { ownedOnly: r.ownedOnly });

  // What must stay: locks, "keep my shoes", and the piece to build around.
  const asWorn = now.filter((i) => { const g = byId[i.garmentId]; return i.locked || (r.keep.includes(g.slot) && (!r.keepFamilies.length || r.keepFamilies.some((f) => kin(g, f) > 0.8))); });
  const kept = [...asWorn];
  if (r.keep.length < 5) for (const s of r.keep) if (!now.some((i) => slotOf(i) === s)) notes.push(`There is nothing to keep as ${s === "accessory" ? "an accessory" : s === "bottom" ? "trousers" : s}, because none is on.`);
  if (r.anchor) {
    const { item, note } = findAnchor(r.anchor, asWorn, now, pool, byId, r.ownedOnly, isMine);
    if (item) kept.push(item);
    if (note) notes.push(note);
  }
  const fixed = new Set(kept.map((i) => placeOf(byId[i.garmentId])));
  const refit = (i: OutfitItem): OutfitItem => {
    const g = byId[i.garmentId];
    if (asWorn.includes(i) || !CLOTHES.includes(g.slot)) return i;
    if (r.fitShift) return { ...i, fit: shiftFit(g, i.fit, r.fitShift) };
    const wanted = r.fit ? [r.fit] : r.refine ? [] : styles.flatMap((s) => s.fits), fit = wanted.find((f) => g.fits.includes(f));
    return fit ? { ...i, fit } : i;
  };

  const options = (s: Slot): (Choice | null)[] => {
    if (fixed.has(s) || r.avoidSlots.includes(s)) return [null];
    const worn = now.find((i) => slotOf(i) === s), all = pool.filter((c) => c.garment.slot === s && !r.avoid.some((f) => kin(c.garment, f) > 0.8));
    const mustChange = r.change.includes(s) && worn !== undefined && (s === "outerwear" || all.some((c) => c.garment.id !== worn.garmentId));
    // When refining, a slot nobody asked to change offers what is worn first.
    const mine: Choice[] = worn && r.refine && !r.change.includes(s) ? [{ garment: byId[worn.garmentId], item: worn, owned: isMine(worn) }] : [];
    const seen = new Map<string, number>();
    const list = all.map((c) => ({ c, v: pieceScore(c, r, styles, preferences) })).sort((a, b) => b.v - a.v).map(({ c }) => c).filter((c) => {
      const n = seen.get(c.garment.id) ?? 0;
      seen.set(c.garment.id, n + 1);
      return n < 2 && !(mustChange && worn?.garmentId === c.garment.id);
    }).slice(0, 7);
    if (s === "outerwear") return [...mine, null, ...list];
    return mine.length || list.length ? [...mine, ...list] : [null];
  };
  const [tops, bottoms, shoes, outer] = [options("top"), options("bottom"), options("shoes"), options("outerwear")];
  const value = new Map<OutfitItem, number>([...tops, ...bottoms, ...shoes, ...outer].flatMap((c) => (c ? [[c.item, pieceScore(c, r, styles, preferences)] as const] : [])));
  const extras = r.anchor || r.refine || kept.length ? now.filter((i) => slotOf(i) === "accessory" && !fixed.has(placeOf(byId[i.garmentId])) && !r.avoidSlots.includes("accessory") && !r.change.includes("accessory")) : [];

  const drafts: Draft[] = [];
  let lowest = Infinity;
  for (const t of tops) for (const b of bottoms) for (const s of shoes) for (const x of outer) {
    const free = [t, b, s, x].flatMap((c) => (c ? [c.item] : [])), items = [...kept, ...free, ...extras].map(refit);
    const pieces: Piece[] = items.map((i) => ({ ...fromGarment(byId[i.garmentId]), hex: itemColor(i, byId[i.garmentId]).hex, owned: isMine(i) }));
    const bill = outfitBudget({ items }, byId, closet, wishlist, r.budget ?? null);
    lowest = Math.min(lowest, bill.total[1]);
    if (r.budget !== undefined && bill.verdict !== "within") continue;
    const changed = r.refine ? items.filter((i) => !now.some((n) => n.garmentId === i.garmentId)).length : 0;
    let score = cohesion(pieces) * 1.1 + (free.reduce((n, i) => n + (value.get(i) ?? 0), 0) / Math.max(1, free.length)) * 1.4 - changed * 0.06;
    if (conditions) score += outfitScore(pieces, conditions) * 1.3; else if (x) score += 0.02;
    if (r.thrifty) score -= Math.min(0.8, bill.total[1] / 20_000);
    if (styles.some((k) => k.palette === "mono")) score += oneColour(pieces);
    drafts.push({ items, score, cost: bill.total, free: free.map((i) => i.closetItemId ?? i.garmentId) });
  }
  drafts.sort((a, b) => b.score - a.score);
  if (!drafts.length) {
    notes.push(r.budget !== undefined && Number.isFinite(lowest) ? `Nothing complete fits ${peso(r.budget)} by our estimates. The lowest is about ${peso(lowest)}.` : "There are not enough clothes to build this.");
    return { suggestions: [], notes };
  }
  // First outfits that share no free piece, then one, and so on, so three ideas are three ideas.
  const picked: Draft[] = [], here = itemsKey(now);
  for (const shared of [0, 1, 2, 3]) for (const d of drafts) {
    if (picked.length >= count) break;
    const key = itemsKey(d.items);
    if (key === here || !d.items.length || picked.some((p) => itemsKey(p.items) === key || p.free.filter((f) => d.free.includes(f)).length > shared)) continue;
    picked.push(d);
  }
  if (r.ownedOnly && !pool.length) notes.push("Your closet has nothing that can go on the mannequin yet.");
  if (picked.length < count) notes.push(picked.length ? `The clothes available allow only ${picked.length} ${picked.length === 1 ? "outfit" : "outfits"} for this.` : "The clothes available allow nothing different from what is on.");
  if (r.fitShift && now.some((i) => { const g = byId[i.garmentId]; return CLOTHES.includes(g.slot) && shiftFit(g, i.fit, r.fitShift) === i.fit; })) notes.push(`Some pieces are already as ${r.fitShift > 0 ? "wide" : "close"} as they go.`);
  for (const w of r.want) if (!picked.some((p) => p.items.some((i) => kin(byId[i.garmentId], w.family) > 0.8))) notes.push(`No ${[w.color, w.family].filter(Boolean).join(" ")} is available, so the nearest pieces were used.`);

  const names = new Map<string, number>();
  return { notes, suggestions: picked.map((d) => {
    const items = sortLayers(d.items, byId), pick = (l: OutfitItem[]) => CLOTHES.map((s) => l.find((i) => slotOf(i) === s)), lead = [...pick(d.items.filter((i) => !kept.includes(i))), ...pick(d.items)].find(Boolean) ?? items[0];
    const base = title(lead, byId), n = (names.get(base) ?? 0) + 1;
    names.set(base, n);
    return { items, cost: d.cost, owned: items.filter(isMine).length, name: n > 1 ? `${base}, ${n}` : base, why: explain(items, byId, { request: r, conditions, climateLabel: r.climate?.label ?? null, cost: d.cost, isMine }) };
  }) };
}

/** The piece to build around: worn, owned or from the catalogue, in that order when equally close. */
function findAnchor(a: NonNullable<StyleRequest["anchor"]>, asWorn: OutfitItem[], now: OutfitItem[], pool: Choice[], byId: GarmentIndex, ownedOnly: boolean, isMine: (i: OutfitItem) => boolean): { item?: OutfitItem; note?: string } {
  const label = [a.color, a.label].filter(Boolean).join(" "), held = asWorn.find((i) => byId[i.garmentId].slot === a.slot && (a.slot !== "accessory" || kin(byId[i.garmentId], a.family) > 0.8));
  if (held) return kin(byId[held.garmentId], a.family) >= 0.8 ? {} : { note: `The ${byId[held.garmentId].type} is locked, so it stays instead of the ${label}.` };
  const worn = now.filter((i) => byId[i.garmentId].slot === a.slot).map((i): Choice => ({ garment: byId[i.garmentId], item: i, owned: isMine(i) }));
  const rank = (c: Choice) => kin(c.garment, a.family) * 2 + (a.color ? near(itemColor(c.item, c.garment).hex, a.color) : 0.5) + (c.owned ? (a.mine ? 1 : 0.2) : 0) + (worn.includes(c) ? 0.3 : 0);
  const best = [...worn, ...pool].filter((c) => c.garment.slot === a.slot && kin(c.garment, a.family) >= 0.5).sort((x, y) => rank(y) - rank(x))[0];
  if (!best) return { note: `There is no ${label} in ${ownedOnly ? "your closet" : "the catalogue"} to build around yet.` };
  return { item: best.item, ...(a.mine && !best.owned && !worn.includes(best) ? { note: `Your closet has no ${label}, so this uses ${best.garment.name} as a stand-in.` } : {}) };
}

function title(i: OutfitItem, byId: GarmentIndex): string {
  const g = byId[i.garmentId], s = `${nameHex(itemColor(i, g).hex)} ${g.type}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** How well one piece answers the request, around 0 to 1. */
function pieceScore(c: Choice, r: StyleRequest, styles: Style[], prefs?: StylePreferences): number {
  const g = c.garment, hex = itemColor(c.item, g).hex, kinds = familiesOf(g.type);
  let s = 0.4;
  for (const st of styles) {
    if (st.families.some((f) => kinds.includes(f))) s += 0.2 / styles.length;
    s += Math.min(0.2, g.tags.filter((t) => st.tags.includes(t)).length * 0.1) / styles.length;
    if (st.formality && g.slot !== "accessory") s -= Math.max(0, st.formality[0] - g.formality, g.formality - st.formality[1]) * 0.12;
    if (st.palette === "neutral") s += isNeutral(hex) ? 0.08 : -0.15;
    if (st.palette === "dark") s += hsl(hex).l < 0.25 ? 0.2 : -0.12;
  }
  const want = r.want.filter((w) => w.slot === g.slot);
  if (want.length) s += Math.max(...want.map((w) => { const k = kin(g, w.family); return (k > 0.8 ? 0.9 : k * 0.3) + (w.color && k > 0.5 ? near(hex, w.color) * 0.4 : 0); }));
  if (r.colors.length) s += Math.max(...r.colors.map((n) => near(hex, n))) * 0.45;
  if (r.avoidColors.length) s -= Math.max(...r.avoidColors.map((n) => near(hex, n))) * 0.9;
  s += (g.formality - 1.5) * 0.12 * r.formalityShift;
  if (r.fit && CLOTHES.includes(g.slot) && !g.fits.includes(r.fit)) s -= 0.15;
  if (c.owned) s += 0.12;
  if (prefs) {
    const has = (l: string[]) => l.includes(nameHex(hex)) || l.some((x) => x.toLowerCase() === hex.toLowerCase());
    if (has(prefs.likedColors)) s += 0.06;
    if (has(prefs.avoidedColors)) s -= 0.3;
  }
  return s;
}
/** Up to half a point when the clothes share one hue and similar depth. */
function oneColour(ps: Piece[]): number {
  const main = ps.filter((p) => p.slot !== "accessory" && p.slot !== "shoes").map((p) => hexToLab(p.hex));
  let d = 0, n = 0;
  main.forEach((a, i) => main.slice(i + 1).forEach((b) => { d += Math.hypot(a[1] - b[1], a[2] - b[2]) + Math.abs(a[0] - b[0]) * 0.4; n++; }));
  return n ? Math.max(-0.6, 0.5 - d / n / 30) : 0;
}
