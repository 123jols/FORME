/** What goes to Claude for styling and how the answer is checked. Shared by the browser and the server. */
import { z } from "zod";
import type { ClosetItem, FitId, GarmentDef, OutfitItem } from "@/contracts";
import { outfitBudget } from "@/lib/budget";
import { applyKeepingLocked, itemColor, placeOf, sortLayers } from "@/lib/outfit";
import { choices, type Choice } from "@/lib/smart";
import { garmentIndex } from "@/lib/photo-garment";
import { nameHex } from "../color/names";
import { explain } from "./explain";
import { ownership } from "./mine";
import { parseRequest } from "./parse";
import type { StylistResult } from "./plan";

const short = z.string().max(80);
/** No names, photos, notes, prices paid or measurements: only what the clothes are. */
export const stylistInput = z.object({
  request: z.string().trim().min(2).max(500), budget: z.number().min(0).max(100_000_000).nullable(), weather: z.string().max(120).nullable(),
  pieces: z.array(z.object({ ref: z.string().regex(/^p\d{1,3}$/), slot: short, zone: short.nullable(), type: short, colour: short, fabric: short, fits: z.array(short).max(5), warmth: z.number(), formality: z.number(), pesos: z.tuple([z.number(), z.number()]), owned: z.boolean() })).min(1).max(240),
  wearing: z.array(z.object({ ref: z.string().max(5), fit: short, locked: z.boolean() })).max(24),
});
export type StylistPayload = z.infer<typeof stylistInput>;
export const stylistAnswer = z.object({ outfits: z.array(z.object({ name: z.string(), pieces: z.array(z.object({ ref: z.string(), fit: z.string() })), reasons: z.array(z.string()) })), note: z.string().nullable() });
export type StylistAnswer = z.infer<typeof stylistAnswer>;

export interface Exchange { payload: StylistPayload; refs: Map<string, Choice>; closet: ClosetItem[] }
export function prepare(o: { text: string; current: OutfitItem[]; garments: GarmentDef[]; closet: ClosetItem[]; budget: number | null; weather: string | null }): Exchange {
  const byId = garmentIndex(o.garments, o.closet), refs = new Map<string, Choice>(), isMine = ownership(o.closet);
  const worn = o.current.filter((i) => byId[i.garmentId]), all = [...worn.map((item): Choice => ({ garment: byId[item.garmentId], item, owned: isMine(item) })), ...choices(o.garments, o.closet)];
  const pieces = all.slice(0, 240).map((c, i) => {
    const ref = `p${i + 1}`, g = c.garment;
    refs.set(ref, c);
    return { ref, slot: g.slot, zone: g.zone ?? null, type: g.type, colour: nameHex(itemColor(c.item, g).hex), fabric: c.item.fabric, fits: g.fits, warmth: g.warmth, formality: g.formality, pesos: c.owned ? [0, 0] as [number, number] : g.estimatePHP, owned: c.owned };
  });
  return { refs, closet: o.closet, payload: { request: o.text.trim().slice(0, 500), budget: o.budget, weather: o.weather, pieces, wearing: worn.map((i, n) => ({ ref: `p${n + 1}`, fit: i.fit, locked: !!i.locked })) } };
}

const ABOUT_PEOPLE = /\b(flatter\w*|slimming|sexy|attractive|hot body|your (body|figure|curves|physique|legs|waist))\b/i;
/** Turns an answer into outfits. Unknown pieces are dropped, locks win, and a claim over budget is refused. */
export function accept(a: StylistAnswer, x: Exchange, current: OutfitItem[], garments: GarmentDef[]): StylistResult {
  const byId = garmentIndex(garments, x.closet), request = parseRequest(x.payload.request), seen = new Set<string>(), isMine = ownership(x.closet);
  const suggestions = a.outfits.slice(0, 3).flatMap((o) => {
    const places = new Set<string>(), chosen = o.pieces.flatMap(({ ref, fit }) => {
      const c = x.refs.get(ref);
      if (!c || places.has(placeOf(c.garment))) return [];
      places.add(placeOf(c.garment));
      return [c.garment.fits.includes(fit as FitId) && !c.item.locked ? { ...c.item, fit: fit as FitId } : c.item];
    });
    const items = sortLayers(applyKeepingLocked(current, chosen, byId), byId), key = items.map((i) => `${i.closetItemId ?? i.garmentId}:${i.colorId}:${i.fit}`).sort().join();
    const has = (s: string) => items.some((i) => byId[i.garmentId]?.slot === s), bill = outfitBudget({ items }, byId, x.closet, [], x.payload.budget), cost = bill.total;
    if (!has("top") || !has("bottom") || seen.has(key) || (bill.verdict !== "none" && cost[1] > (x.payload.budget ?? Infinity))) return [];
    seen.add(key);
    const why = o.reasons.map((r) => r.replace(/\s+/g, " ").trim().slice(0, 200)).filter((r) => r && !ABOUT_PEOPLE.test(r)).slice(0, 5);
    return [{ items, cost, owned: items.filter(isMine).length, name: o.name.trim().slice(0, 60) || "Untitled", why: why.length ? why : explain(items, byId, { request, conditions: null, climateLabel: null, cost, isMine }) }];
  });
  return { suggestions, notes: a.note && !ABOUT_PEOPLE.test(a.note) ? [a.note.trim().slice(0, 300)] : [] };
}
