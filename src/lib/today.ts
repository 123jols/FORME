/**
 * WHAT SHOULD I WEAR TODAY? Three outfits from the user's own closet, by local rules. Only things that are owned, clean and have a
 * wearable shape are considered, every piece carries its real closetItemId, and fewer than three come back when there is not more.
 */
import type { ClosetItem, LibraryData, Occasion, OutfitItem, StylePreferences } from "@/contracts";
import { familiesOf } from "@/ai/vocab";
import { ownedItem } from "./closet-space";
import { harmony, isNeutral } from "./color";
import { cohesion } from "./combine";
import { outfitScore, type Conditions } from "./dressing";
import { daysBetween, localDay } from "./id";
import { isAvailable, isOwned } from "./owned";
import { applyKeepingLocked, itemsKey, placeOf, sortLayers, type GarmentIndex } from "./outfit";
import { fromCloset, type Piece } from "./pieces";
import { styleFit } from "./style-fit";

export type TodayId = "casual" | "elevated" | "experimental";
export const TODAY: { id: TodayId; name: string }[] = [{ id: "casual", name: "Casual" }, { id: "elevated", name: "Elevated" }, { id: "experimental", name: "Experimental" }];
export interface TodayLook<Id extends string = TodayId> { id: Id; name: string; /** Ready for studio.applyItems. */ items: OutfitItem[]; itemIds: string[]; /** Plain facts about this choice. */ why: string }
export interface TodayAnswer<Id extends string = TodayId> {
  looks: TodayLook<Id>[]; /** What is missing or was left out, in plain words. Empty when there is nothing to say. */ notes: string[];
  considered: number; left: { inLaundry: number; /** clean, but without a similar 3D shape */ noShape: number };
}
/** One of the outfits asked for. A higher score fits it better. formal: 0..4 mean; bold: share of colour and contrast; rested: 0..1. */
export interface Mood<Id extends string> { id: Id; name: string; score(x: { formal: number; bold: number; rested: number; things: ClosetItem[] }): number }
export interface TodayOptions {
  /** Null when weather is off. */ conditions?: Conditions | null; occasion?: Occasion; preferences?: StylePreferences; wears?: LibraryData["wears"];
  /** Must be in every outfit: "style my black oversized shirt". */ anchorIds?: string[]; /** Things that may be used although they are not owned yet. */ allowIds?: string[];
  /** On the mannequin now; locked owned pieces stay. */ current?: OutfitItem[]; today?: string;
}
interface Candidate { c: ClosetItem; item: OutfitItem; piece: Piece; fresh: number; /** 0..1, how well it goes with the chosen styles */ style: number }
const PER_SLOT = 14;
const isDress = (c: ClosetItem) => familiesOf(`${c.type} ${c.category ?? ""}`).includes("dress");
const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

const MOODS: Mood<TodayId>[] = [
  { ...TODAY[0], score: (x) => -Math.abs(x.formal - 0.8) * 0.12 }, { ...TODAY[1], score: (x) => x.formal * 0.14 },
  // Unusual, not random: colour and pieces that have rested, still within what goes together.
  { ...TODAY[2], score: (x) => x.bold * 0.25 + x.rested * 0.1 },
];
export function wearToday(all: ClosetItem[], byId: GarmentIndex, o?: TodayOptions): TodayAnswer;
export function wearToday<Id extends string>(all: ClosetItem[], byId: GarmentIndex, o: TodayOptions, moods: Mood<Id>[]): TodayAnswer<Id>;
export function wearToday(all: ClosetItem[], byId: GarmentIndex, o: TodayOptions = {}, moods: Mood<string>[] = MOODS): TodayAnswer<string> {
  const mine = (c: ClosetItem) => isOwned(c) || !!o.allowIds?.includes(c.id), closet = all.filter(mine), ready = (c: ClosetItem) => mine(c) && c.laundry === "clean";
  const today = o.today ?? localDay(), conditions = o.conditions ? { ...o.conditions, ...(o.occasion ? { occasion: o.occasion } : {}) } : null;
  const clean = closet.filter(ready), last = (c: ClosetItem) => c.worn.reduce((m, d) => (d > m ? d : m), "");
  const pool = clean.flatMap((c): Candidate[] => {
    const item = ownedItem(c, byId), rest = last(c) ? Math.max(0, daysBetween(last(c), today)) : 60;
    if (!item) return [];
    const piece = fromCloset(c, byId), text = [c.name, c.type, c.category, c.pattern, c.length, ...(c.details ?? []), ...(byId[item.garmentId]?.tags ?? [])].filter(Boolean).join(" | ");
    return [{ c, item, piece, fresh: Math.min(1, rest / 30), style: styleFit({ text, fit: item.fit, hex: piece.hex, formality: piece.formality }, o.preferences) }];
  });
  const left = { inLaundry: closet.length - clean.length, noShape: clean.length - pool.length }, notes: string[] = [];
  const answer = (looks: TodayLook<string>[]): TodayAnswer<string> => ({ looks, notes, considered: pool.length, left });

  const locked = new Set((o.current ?? []).flatMap((i) => (i.locked && i.closetItemId ? [i.closetItemId] : [])));
  const must = pool.filter((x) => locked.has(x.c.id) || o.anchorIds?.includes(x.c.id)), missing = (o.anchorIds ?? []).filter((id) => !must.some((x) => x.c.id === id));
  for (const id of missing) { const c = all.find((x) => x.id === id); if (c) notes.push(!mine(c) ? `${c.name} is not yours yet, so it is not part of today.` : ready(c) ? `${c.name} has no similar 3D shape yet, so it cannot be put on the mannequin.` : `${c.name} is not clean right now.`); }
  if (missing.length) return answer([]);

  const taste = (x: Candidate) => {
    const p = o.preferences;
    if (!p) return 0;
    const near = (h: string) => x.c.colors[0]?.toLowerCase() === h.toLowerCase();
    return (p.likedColors.some(near) ? 0.5 : 0) + (p.fits.includes(x.item.fit) ? 0.25 : 0) + (p.fabrics.includes(x.item.fabric) ? 0.25 : 0) - (p.avoidedColors.some(near) ? 1 : 0) + x.style * 0.5;
  };
  const of = (slot: Piece["slot"], optional = false): (Candidate | null)[] => {
    const fixed = must.filter((x) => x.piece.slot === slot);
    if (fixed.length) return fixed.slice(0, 1);
    const row = pool.filter((x) => x.piece.slot === slot).sort((a, b) => b.fresh + taste(b) + Number(b.c.favorite) * 0.2 - a.fresh - taste(a) - Number(a.c.favorite) * 0.2).slice(0, PER_SLOT);
    return optional || !row.length ? [null, ...row] : row;
  };
  const tops = of("top"), bottoms = of("bottom"), shoes = of("shoes"), outer = of("outerwear", true);
  const dressed = tops.some((t) => t && isDress(t.c));
  if (!tops[0]) notes.push("There is no clean top that can be worn on the mannequin.");
  if (!bottoms[0] && !dressed) notes.push("There are no clean bottoms that can be worn on the mannequin.");
  if (!shoes[0] && (tops[0] || bottoms[0])) notes.push("No clean shoes to choose from, so the outfits come without.");

  // The same combination twice within two weeks is not a suggestion.
  const recent = (o.wears ?? []).filter((w) => { const n = daysBetween(w.date, today); return n >= 0 && n <= 14; }).map((w) => new Set(w.closetItemIds));
  const outfits: { row: Candidate[]; base: number; formal: number; bold: number }[] = [];
  for (const t of tops) if (t) for (const b of isDress(t.c) ? [null] : bottoms) if (b || isDress(t.c)) for (const s of shoes) for (const x of outer) {
    const row = [t, b, s, x].flatMap((c) => (c ? [c] : [])), pieces = row.map((r) => r.piece), main = [t, ...(b ? [b] : [])];
    if (must.some((m) => m.piece.slot !== "accessory" && !row.includes(m))) continue;
    const again = recent.some((set) => main.every((r) => set.has(r.c.id))), colors = pieces.map((p) => p.hex), contrast = colors.length > 1 ? 1 - harmony(colors[0], colors[1]) : 0;
    outfits.push({
      row, formal: mean(pieces.map((p) => p.formality)), bold: colors.filter((h) => !isNeutral(h)).length / colors.length + contrast * 0.5 + (x ? 0.15 : 0),
      base: cohesion(pieces) * 0.35 + (conditions ? outfitScore(pieces, conditions) : o.occasion ? outfitScore(pieces, { feels: 26, humidity: 60, rain: 0, occasion: o.occasion }) : x ? 0.68 : 0.7) * 0.35 + mean(row.map((r) => r.fresh)) * 0.2 + mean(row.map(taste)) * 0.1 + mean(row.map((r) => r.style)) * 0.08 + (row.some((r) => r.c.favorite) ? 0.03 : 0) - (again ? 0.35 : 0),
    });
  }
  const looks: TodayLook<string>[] = [], taken: Set<string>[] = [], extras = pool.filter((x) => x.piece.slot === "accessory").sort((a, b) => b.fresh - a.fresh), used = new Set<string>();
  for (const { id, name, score: fits } of moods) {
    let best: (typeof outfits)[number] | null = null, top = -Infinity;
    for (const x of outfits) {
      const ids = x.row.map((r) => r.c.id), core = x.row.filter((r) => r.piece.slot === "top" || r.piece.slot === "bottom");
      if (taken.some((t) => t.size === ids.length && ids.every((i) => t.has(i)))) continue;
      // Another pair of shoes alone does not make another idea, so a new top or bottom counts for more.
      const shared = taken.reduce((n, t) => n + core.filter((r) => t.has(r.c.id) && !must.includes(r)).length, 0), score = x.base + fits({ formal: x.formal, bold: x.bold, rested: mean(x.row.map((r) => r.fresh)), things: x.row.map((r) => r.c) }) - shared * 0.18;
      if (score > top) { best = x; top = score; }
    }
    if (!best) break;
    const row = [...best.row], places = new Set<string>();
    taken.push(new Set(row.map((r) => r.c.id)));
    for (const x of must) if (x.piece.slot === "accessory") { row.push(x); places.add(placeOf(byId[x.item.garmentId])); }
    const extra = extras.find((x) => !used.has(x.c.id) && !must.includes(x) && !places.has(placeOf(byId[x.item.garmentId]))) ?? null;
    if (extra) { row.push(extra); used.add(extra.c.id); }
    looks.push({ id, name, itemIds: row.map((r) => r.c.id), items: sortLayers(row.map((r) => r.item), byId), why: explain(row, conditions, today, last) });
  }
  if (looks.length && looks.length < 3) notes.push(looks.length === 1 ? "Your clean clothes make one outfit right now." : "Your clean clothes make two outfits right now.");
  if (looks.length < 3 && left.inLaundry) notes.push(left.inLaundry === 1 ? "One piece is not clean, so it was left out." : `${left.inLaundry} pieces are not clean, so they were left out.`);
  if (looks.length < 3 && left.noShape) notes.push(left.noShape === 1 ? "One clean piece has no similar 3D shape yet." : `${left.noShape} clean pieces have no similar 3D shape yet.`);
  return answer(looks);
}
function explain(row: Candidate[], c: Conditions | null, today: string, last: (c: ClosetItem) => string): string {
  const names = `${list(row.map((r) => r.c.name))}.`, rested = [...row].filter((r) => r.piece.slot !== "accessory").sort((a, b) => b.fresh - a.fresh)[0], when = rested && last(rested.c), days = when ? daysBetween(when, today) : 0;
  const age = !rested ? "" : !when ? ` ${rested.c.name} has no recorded wear yet.` : days >= 14 ? ` ${rested.c.name} was last worn ${days} days ago.` : "";
  return `${names}${c ? ` It feels like ${Math.round(c.feels)}°.` : ""}${age}`;
}

/** Another clean owned outfit at random. Locked pieces stay. Null when nothing different is possible. `random` is for tests. */
export function shuffleOwned(current: OutfitItem[], closet: ClosetItem[], byId: GarmentIndex, random: () => number = Math.random): OutfitItem[] | null {
  const pool = closet.filter(isAvailable).flatMap((c) => ownedItem(c, byId) ?? []), pick = (slot: Piece["slot"]) => { const row = pool.filter((i) => byId[i.garmentId].slot === slot); return row[Math.floor(random() * row.length)]; };
  for (let n = 0; n < 12; n++) {
    const next = (["top", "bottom", "shoes", "outerwear"] as const).flatMap((s) => (s === "outerwear" && random() < 0.5 ? [] : pick(s) ?? []));
    // What the closet cannot replace stays on.
    const slots = new Set(next.map((i) => byId[i.garmentId].slot)), kept = current.filter((i) => { const s = byId[i.garmentId]?.slot; return s && s !== "outerwear" && !slots.has(s); });
    const items = applyKeepingLocked(current, [...kept, ...next], byId);
    if (next.length && (itemsKey(items) !== itemsKey(current) || items.some((i) => !current.some((x) => x.closetItemId === i.closetItemId)))) return items;
  }
  return null;
}
