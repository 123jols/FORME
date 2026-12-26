"use client";
/** A garment photo laid on the closest simulated shape: points, texture and proportions. Runs in the vision worker, on this device. */
import type { ClosetItem } from "@/contracts";
import { loadBlob } from "@/state/blobs";
import { ProviderError } from "../providers/types";
import type { View } from "../vision/desk";
import { openVision, type VisionSession } from "../vision/session";
import { baseFor, legBaseFor, filled, hasHood, oddTop, reachOf, shapeLegs, shapeTo, sleevesOf, type PhotoBase, type TopShape } from "./bases";
import { LEG_POINTS, LEGS_SURE, legSizes } from "./legs";
import { SURE, withNeck } from "./points";
import { parseTemplate, type Marks, type PhotoTemplate } from "./template";
import { clothKind } from "./wearable";

export interface OnBase { base: PhotoBase; /** morph name to share */ weights: Record<string, number>; /** For railWeights(). null: trousers. */ top: TopShape | null; points: Marks; /** what the person should look at */ ask: string[]; /** The photo does not show one garment laid out: ask before making anything of it. */ unsure: boolean; atlas: Blob; hex: string; /** the ribbed neck */ neck: string; seen: { front: boolean; back: boolean; sleeves: boolean } }
type Item = Pick<ClosetItem, "id" | "image" | "photos" | "slot" | "type" | "category" | "name" | "pattern" | "sleeve">;

const templates = new Map<string, Promise<PhotoTemplate | null>>();
function templateOf(id: string): Promise<PhotoTemplate | null> {
  let p = templates.get(id);
  if (!p) { p = fetch(`/assets/bases/${id}.photo.json`).then(async (r) => (r.ok ? parseTemplate(await r.json()) : null)); templates.set(id, p); p.catch(() => templates.delete(id)); }
  return p;
}
/** Points in the names that this reading uses. Others were made for the older outline shape. */
const usable = (m?: Marks | null): Marks | null => (m && m.armpitL && m.armpitR && m.hemL && m.hemR && m.neckL && m.neckR && !m.neckFront ? m : null);
export const LOOK = {
  unsure: "The shape of this piece was hard to read in the photo. Check the points.",
  hood: "The hood is not made yet: only the front, the sleeves and the print are shown.",
  legs: "The legs lie together in the photo, so the crotch is a guess. Check that point.",
  back: "The back is estimated from the front. Add a photo of the back to show the real one.",
};

/** null: no simulated shape is like this piece, or no garment was found in the picture. */
export async function readOnBase(item: Item, o: { points?: Marks | null; signal?: AbortSignal; vision?: VisionSession } = {}): Promise<OnBase | null> {
  if (!item.image || !baseFor(item, null)) return null;
  const file = await loadBlob(item.image, o.signal), back = item.photos?.back ? await loadBlob(item.photos.back, o.signal) : null;
  if (!file) throw new ProviderError("The picture of this piece is not in this browser. Add its photo again to wear it.");
  if (item.slot === "bottom") return legsOnBase(item, file, back, o);
  const view = (b: Blob): View => ({ file: b, turns: 0, box: [0, 0, 1, 1] }), vision = o.vision ?? openVision(), run = { signal: o.signal }, sleeves = sleevesOf(item), hood = hasHood(item);
  try {
    const id = `base-${item.id}`, found = await vision.call("points", [id, view(file), sleeves, usable(o.points), hood], run);
    if (!found) return null;
    const base = baseFor(item, reachOf(found.marks, found.aspect), found.collar), template = base && (await templateOf(base.id));
    if (!base || !template?.islands.front) return null;
    const points = withNeck(found.marks, template.islands.front, found.aspect), behind = back ? await vision.call("points", [`${id}-back`, view(back), sleeves, null, hood], run) : null;
    const made = await vision.call("atlas", [template, { front: { id, view: view(file), marks: points, outline: found.outline, print: null }, ...(back && behind && template.islands.back ? { back: { id: `${id}-back`, view: view(back), marks: withNeck(behind.marks, template.islands.back, behind.aspect), outline: behind.outline, print: null } } : {}) }, clothKind(item.pattern), 2048], run);
    if (!made) return null;
    const long = /\b(coat|parka|trench)\b|\blong\b(?![- ]sleeve)/i.test(`${item.type} ${item.category ?? ""}`), top = shapeTo(base, points, found.aspect, { long, hood, outline: found.outline }), unsure = !o.points && oddTop(points, found.aspect, long);
    return { base, weights: top.weights, top, points, ask: [...(unsure || found.agree < SURE ? [LOOK.unsure] : []), ...(hood ? [LOOK.hood] : [])], unsure, atlas: made.atlas, hex: made.base, neck: made.neck, seen: made.seen };
  } finally { if (!o.vision) vision.close(); }
}
/** The same for trousers and shorts. */
async function legsOnBase(item: Item, file: Blob, back: Blob | null | undefined, o: { points?: Marks | null; signal?: AbortSignal; vision?: VisionSession }): Promise<OnBase | null> {
  const view = (b: Blob): View => ({ file: b, turns: 0, box: [0, 0, 1, 1] }), vision = o.vision ?? openVision(), run = { signal: o.signal }, id = `base-${item.id}`;
  try {
    const found = await vision.call("legs", [id, view(file), o.points && LEG_POINTS.every((n) => o.points?.[n]) ? o.points : null], run), seen = found && legSizes(found.marks, found.outline, found.aspect);
    const base = found && legBaseFor(item, seen && found.agree >= LEGS_SURE ? seen.length : null), template = base && (await templateOf(base.id));
    if (!found || !base || !template) return null;
    const behind = back ? await vision.call("legs", [`${id}-back`, view(back), null], run) : null;
    const size = (f: typeof found) => { const s = legSizes(f.marks, f.outline, f.aspect); return s ? filled(base, s) : 0; };
    const made = await vision.call("atlas", [template, { front: { id, view: view(file), marks: found.marks, outline: found.outline, print: null, round: size(found) }, ...(back && behind ? { back: { id: `${id}-back`, view: view(back), marks: behind.marks, outline: behind.outline, print: null, round: size(behind) } } : {}) }, clothKind(item.pattern), 2048], run);
    if (!made) return null;
    const unsure = found.agree < LEGS_SURE;
    return { base, weights: shapeLegs(base, seen, found.closed), top: null, points: found.marks, ask: unsure ? [LOOK.unsure] : found.closed ? [LOOK.legs] : [], unsure, atlas: made.atlas, hex: made.base, neck: made.neck, seen: made.seen };
  } finally { if (!o.vision) vision.close(); }
}
