import { ProviderError } from "@/ai/providers/types";
import type { ClosetItem } from "@/contracts";
import { PHOTO_SHAPES } from "@/lib/photo-garment";
import { onBase, shapeFrom, wearableOf } from "./asset";

/** Where the parts of a garment are in its photo, 0..1 of the picture. Left and right as the viewer sees them. */
export interface PhotoPoints { kind: "top" | "bottom" | "dress"; at: Record<string, [number, number]> }
export type Prepared = { ok: true; points: PhotoPoints; /** The simulated shape that carries the photo. null: a simpler shape cut from the outline. */ base: { id: string; name: string } | null; /** What the person should look at, in sentences. Empty: sure. */ ask: string[] } | { ok: false; why: "no-cutout" | "no-shape" | "unsure"; points?: PhotoPoints; /** The same sentences. */ ask?: string[] };

/** Finds the points in a garment's own photo and makes its shape. The caller saves the points; afterwards the piece is worn like any other. */
export async function prepareWear(item: ClosetItem, o: { points?: PhotoPoints; signal?: AbortSignal } = {}): Promise<Prepared> {
  let points: PhotoPoints | undefined = o.points;
  try {
    const w = await wearableOf(item, o.points?.at, o.signal);
    if (onBase(w) && w.unsure && !o.points) return { ok: false, why: "unsure", points: { kind: w.base.kind, at: w.points }, ask: w.ask };
    if (onBase(w)) return { ok: true, points: { kind: w.base.kind, at: w.points }, base: { id: w.base.id, name: w.base.name }, ask: w.ask };
    points = { kind: w.kind === "dress" ? "dress" : w.kind === "top" ? "top" : "bottom", at: w.points };
    // Points that a person has set are taken as they are.
    if (w.unsure.length && !o.points) return { ok: false, why: "unsure", points, ask: w.unsure };
    await shapeFrom(w, item);
    return { ok: true, points, base: null, ask: w.unsure };
  } catch (e) {
    if (o.signal?.aborted) throw e;
    if (e instanceof ProviderError) return { ok: false, why: "no-cutout" };
    console.error("No shape could be made from this photo.", e);
    return { ok: false, why: "no-shape", ...(points ? { points } : {}) };
  }
}
/** Its points are known, so it can be put on without asking anything first. */
export const hasShape = (item: ClosetItem): boolean => PHOTO_SHAPES.ready && !!item.photoMarks?.front;
