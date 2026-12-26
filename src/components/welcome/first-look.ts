import type { FitId, GarmentDef, Outfit, StyleTagId } from "@/contracts";
import { RUNWAY, runwayPieces } from "@/data/runway";

/** Looks of the runway that can be worn now: at least a top and a bottom exist. Pieces still to be made are left out. */
export function wearableLooks(byId: Record<string, GarmentDef>): Outfit[] {
  return RUNWAY.flatMap((l) => {
    const { ready } = runwayPieces(l, byId), has = (slot: string) => ready.some((i) => byId[i.garmentId].slot === slot);
    return has("top") && has("bottom") ? [{ ...l.outfit, items: ready.map((i) => { const g = byId[i.garmentId]; return g.colors.some((c) => c.id === i.colorId) ? i : { ...i, colorId: g.colors[0].id }; }) }] : [];
  });
}
/**
 * The first look: the wearable look that shares most of the chosen styles; the look behind "Get Started" decides between equals, and alone when nothing was chosen.
 * `turn` walks on through the others. The chosen fit goes to tops and outerwear that come in it. FORME's sample clothes, never recorded as owned.
 */
export function firstLook(byId: Record<string, GarmentDef>, o: { styles?: StyleTagId[]; hint?: string; fit?: FitId; turn?: number }): Outfit | null {
  const styles = new Set(o.styles ?? []), score = (id: string) => (RUNWAY.find((l) => l.id === id)?.styles.filter((s) => styles.has(s)).length ?? 0) * 2 + (id === o.hint ? 1 : 0);
  const looks = wearableLooks(byId).map((l, i) => ({ l, i })).sort((a, b) => score(b.l.id) - score(a.l.id) || a.i - b.i).map((x) => x.l);
  if (!looks.length) return null;
  const look = looks[(o.turn ?? 0) % looks.length], { fit } = o;
  if (!fit) return look;
  return { ...look, items: look.items.map((i) => { const g = byId[i.garmentId]; return (g.slot === "top" || g.slot === "outerwear") && g.fits.includes(fit) ? { ...i, fit } : i; }) };
}
