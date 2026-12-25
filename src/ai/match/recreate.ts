/** RECREATE, REMIX and MY CLOSET on top of the matcher. */
import type { ClosetItem, DetectedGarment, GarmentDef, OutfitItem, RemixMode } from "@/contracts";
import { placeOf, sortLayers, type GarmentIndex } from "@/lib/outfit";
import { choices, completeLook } from "@/lib/smart";
import { garmentIndex } from "@/lib/photo-garment";
import { matchCatalogue, matchCloset, type PieceMatch } from "./match";

export interface Recreation { matches: PieceMatch[]; items: OutfitItem[]; /** garments that could not be matched */ missing: DetectedGarment[]; note: string | null }

/** One item per place and never the same garment twice; the surer match wins. */
function assemble(matches: PieceMatch[], byId: GarmentIndex): OutfitItem[] {
  const out: OutfitItem[] = [], places = new Set<string>();
  for (const { item } of [...matches].sort((a, b) => b.score - a.score)) {
    const g = item && byId[item.garmentId];
    if (!item || !g || places.has(placeOf(g))) continue;
    places.add(placeOf(g)); out.push(item);
  }
  return sortLayers(out, byId);
}

export interface RecreateInput {
  mode: RemixMode; detected: DetectedGarment[]; garments: GarmentDef[]; closet: ClosetItem[];
  /** remix: ids of detected garments that must stay */ keep?: string[]; /** remix: 0, 1, 2 for the next idea */ variation?: number;
}
export function recreate({ mode, detected, garments, closet, keep, variation = 0 }: RecreateInput): Recreation {
  const byId: GarmentIndex = garmentIndex(garments, closet);
  const finish = (matches: PieceMatch[], items: OutfitItem[], note: string | null): Recreation => ({ matches, items, note, missing: matches.filter((m) => !m.item && !m.closetItemId).map((m) => m.detected) });
  if (mode === "closet") {
    const used = new Set<string>(), matches = detected.map((d) => {
      const m = matchCloset(d, closet, byId, used);
      if (m.closetItemId) used.add(m.closetItemId);
      return m;
    });
    return finish(matches, assemble(matches, byId), closet.length ? null : "Your closet is empty. Add what you own first.");
  }
  const matches = detected.map((d) => matchCatalogue(d, garments)), items = assemble(matches, byId);
  if (mode === "recreate" || items.length < 2) return finish(matches, items, mode === "remix" && items.length ? "There is only one piece to work with, so nothing was changed." : null);

  const kept = matches.filter((m) => m.item && items.includes(m.item) && (keep?.length ? keep.includes(m.detected.id) : m === leading(matches, items))).flatMap((m) => (m.item ? [m.item] : []));
  // The same clothes without the photo's tint would be no remix.
  const look = (i: OutfitItem) => `${i.garmentId}:${i.closetItemId ?? i.colorId}`, had = new Set(items.map(look));
  const different = (v: OutfitItem[]) => v.filter((i) => !had.has(look(i))).length;
  const anchor = kept[0] ?? items[0];
  const locked = items.map((i) => ({ ...i, locked: kept.includes(i) }));
  const ideas = completeLook(locked, { ...anchor }, choices(garments, closet), byId, { count: 6 }).filter((v) => different(v.items) > 0).sort((a, b) => different(b.items) - different(a.items)).slice(0, 3);
  if (!ideas.length) return finish(matches, items, "The catalogue has no other pieces that suit what you kept.");
  const next = ideas[variation % ideas.length];
  return finish(matches, next.items.map((i) => { const c = { ...i }; delete c.locked; return c; }), next.why);
}
/** The piece that defines a look: the outer layer, otherwise the top. */
function leading(matches: PieceMatch[], items: OutfitItem[]): PieceMatch | undefined {
  for (const s of ["outerwear", "top", "bottom", "shoes"] as const) { const m = matches.find((x) => x.detected.slot === s && x.item && items.includes(x.item)); if (m) return m; }
  return undefined;
}
