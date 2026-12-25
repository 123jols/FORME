/** Scoring photographed or described garments against the catalogue and the closet. Rules, not AI. */
import type { ClosetItem, DetectedGarment, GarmentDef, GarmentMatch, OutfitItem } from "@/contracts";
import { isAvailable } from "@/lib/owned";
import { makeItem } from "@/lib/outfit";
import { deltaE, hexToLab } from "../color/lab";
import { nameHex } from "../color/names";
import { familiesOf, familyKinship } from "../vocab";

/** alternatives: the next best pieces of the same slot. closetItemId without an item: owned, but nothing on the mannequin stands in for it. */
export interface PieceMatch extends GarmentMatch { item: OutfitItem | null; closetItemId?: string; alternatives: OutfitItem[] }
const MIN_SCORE = 0.4;

/** 0..1, how far two type descriptions mean the same kind of piece. */
export function typeScore(a: string, b: string): number {
  const fa = familiesOf(a), fb = familiesOf(b);
  return Math.max(0, ...fa.flatMap((x) => fb.map((y) => familyKinship(x, y))));
}
export const colorScore = (d: number) => Math.exp(-((d / 22) ** 2));

interface Candidate { type: string; hex: string; fabric?: string; fits: string[] }
function score(d: DetectedGarment, c: Candidate): { total: number; type: number; dE: number } {
  const type = typeScore(d.type, c.type), dE = deltaE(hexToLab(d.hex), hexToLab(c.hex));
  let sum = type * 0.6 + colorScore(dE) * 0.3, weight = 0.9;
  if (d.material) { sum += c.fabric === d.material ? 0.12 : 0; weight += 0.12; }
  if (d.fit) { sum += c.fits.includes(d.fit) ? 0.08 : 0; weight += 0.08; }
  return { total: sum / weight, type, dE };
}
const tint = (dE: number) => (dE < 6 ? "same colour" : dE < 14 ? "close colour" : "different colour");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The catalogue piece nearest to a garment. Its colour follows the photo when no swatch is near. */
export function matchCatalogue(d: DetectedGarment, garments: GarmentDef[]): PieceMatch {
  const ranked = garments.filter((g) => g.glb !== null && g.slot === d.slot).flatMap((g) => {
    const best = g.colors.map((c) => ({ c, ...score(d, { type: g.type, hex: c.hex, fabric: g.fabric, fits: g.fits }) })).reduce((a, b) => (b.total > a.total ? b : a));
    // A belt never stands in for a watch.
    if (best.type === 0 && d.slot === "accessory") return [];
    const item = makeItem(g, { colorId: best.c.id, ...(best.dE >= 10 ? { hex: d.hex } : {}), ...(d.fit && g.fits.includes(d.fit) ? { fit: d.fit } : {}), ...(d.material && g.fabrics.includes(d.material) ? { fabric: d.material } : {}) });
    return [{ g, item, ...best }];
  }).sort((a, b) => b.total - a.total);
  const [top, ...rest] = ranked;
  if (!top || top.total < MIN_SCORE) return { detected: d, garmentId: null, item: null, score: top?.total ?? 0, approximate: true, why: `Nothing in the catalogue is close to this ${d.type}.`, alternatives: ranked.slice(0, 4).map((r) => r.item) };
  const exact = top.type === 1 && top.dE < 6;
  const kind = top.type >= 0.85 ? "Same kind of piece" : `Nearest kind is a ${top.g.type}`;
  const colour = top.dE >= 10 ? `tinted to the ${d.color} you see here` : `${tint(top.dE)}, ${top.c.name.toLowerCase()}`;
  return { detected: d, garmentId: top.g.id, item: top.item, score: top.total, approximate: !exact, why: `${kind}, ${colour}.`, alternatives: rest.slice(0, 4).map((r) => r.item) };
}

/** The owned piece nearest to a garment. Clothes in the wash are skipped. */
export function matchCloset(d: DetectedGarment, closet: ClosetItem[], byId: Record<string, GarmentDef>, used: ReadonlySet<string> = new Set()): PieceMatch {
  const ranked = closet.filter((c) => c.slot === d.slot && isAvailable(c) && !used.has(c.id)).flatMap((c) => {
    const g = c.garmentId ? byId[c.garmentId] : undefined, hex = c.colors[0] ?? g?.colors[0]?.hex;
    if (!hex) return [];
    const s = score(d, { type: `${c.type} ${c.name}`, hex, fabric: c.fabric, fits: c.fit ? [c.fit] : [] });
    if (s.type === 0 && d.slot === "accessory") return [];
    const item = g && g.glb !== null ? makeItem(g, { closetItemId: c.id, hex, ...(c.fit ? { fit: c.fit } : {}), ...(c.fabric ? { fabric: c.fabric } : {}), ...(c.size ? { size: c.size } : {}) }) : null;
    return [{ c, item, ...s }];
  }).sort((a, b) => b.total - a.total);
  const top = ranked[0], alternatives = ranked.slice(1, 5).flatMap((r) => (r.item ? [r.item] : []));
  if (!top || top.total < MIN_SCORE) return { detected: d, garmentId: null, item: null, score: top?.total ?? 0, approximate: true, why: `Nothing in your closet is close to this ${d.type}.`, alternatives: ranked.slice(0, 4).flatMap((r) => (r.item ? [r.item] : [])) };
  const why = `Your ${top.c.name}: ${top.type >= 0.85 ? "same kind of piece" : "a different kind of piece"}, ${tint(top.dE)}.`;
  return {
    detected: d, garmentId: top.item?.garmentId ?? null, item: top.item, closetItemId: top.c.id, score: top.total, approximate: true, alternatives,
    why: top.item ? cap(why) : `${why} Choose a stand-in for it in the closet to see it on the mannequin.`,
  };
}

export const withColor = (d: DetectedGarment, hex: string): DetectedGarment => ({ ...d, hex, color: nameHex(hex) });
