"use client";
/** A garment photo laid on the closest simulated shape: points, texture and proportions. Runs in the vision worker, on this device. */
import type { ClosetItem } from "@/contracts";
import { loadBlob } from "@/state/blobs";
import { ProviderError } from "../providers/types";
import type { View } from "../vision/desk";
import { openVision, type VisionSession } from "../vision/session";
import { baseFor, reachOf, shapeTo, sleevesOf, type PhotoBase } from "./bases";
import { SURE, withNeck } from "./points";
import { parseTemplate, type Marks, type PhotoTemplate } from "./template";
import { clothKind } from "./wearable";

export interface OnBase { base: PhotoBase; /** morph name to share */ weights: Record<string, number>; points: Marks; /** what the person should look at */ ask: string[]; atlas: Blob; hex: string; seen: { front: boolean; back: boolean; sleeves: boolean } }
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
  back: "The back is estimated from the front. Add a photo of the back to show the real one.",
};

/** null: no simulated shape is like this piece, or no garment was found in the picture. */
export async function readOnBase(item: Item, o: { points?: Marks | null; signal?: AbortSignal; vision?: VisionSession } = {}): Promise<OnBase | null> {
  if (!item.image || (item.slot !== "top" && item.slot !== "outerwear") || !baseFor(item, null)) return null;
  const file = await loadBlob(item.image, o.signal), back = item.photos?.back ? await loadBlob(item.photos.back, o.signal) : null;
  if (!file) throw new ProviderError("The picture of this piece is not in this browser. Add its photo again to wear it.");
  const view = (b: Blob): View => ({ file: b, turns: 0, box: [0, 0, 1, 1] }), vision = o.vision ?? openVision(), run = { signal: o.signal }, sleeves = sleevesOf(item);
  try {
    const id = `base-${item.id}`, found = await vision.call("points", [id, view(file), sleeves, usable(o.points)], run);
    if (!found) return null;
    const base = baseFor(item, reachOf(found.marks, found.aspect), found.collar), template = base && (await templateOf(base.id));
    if (!base || !template?.islands.front) return null;
    const points = withNeck(found.marks, template.islands.front, found.aspect), behind = back ? await vision.call("points", [`${id}-back`, view(back), sleeves, null], run) : null;
    const made = await vision.call("atlas", [template, { front: { id, view: view(file), marks: points, outline: found.outline, print: null }, ...(back && behind && template.islands.back ? { back: { id: `${id}-back`, view: view(back), marks: withNeck(behind.marks, template.islands.back, behind.aspect), outline: behind.outline, print: null } } : {}) }, clothKind(item.pattern), 2048], run);
    if (!made) return null;
    return { base, weights: shapeTo(base, points, found.aspect, /\b(coat|parka|trench)\b|\blong\b(?![- ]sleeve)/i.test(`${item.type} ${item.category ?? ""}`)), points, ask: found.agree < SURE ? [LOOK.unsure] : [], atlas: made.atlas, hex: made.base, seen: made.seen };
  } finally { if (!o.vision) vision.close(); }
}
