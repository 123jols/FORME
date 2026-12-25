"use client";
/** Any saved garment, ready to be made into something to wear: outline, points and texture from its own picture. Runs in the vision worker, on this device. */
import type { ClosetItem } from "@/contracts";
import { loadBlob } from "@/state/blobs";
import { ProviderError } from "../providers/types";
import type { Made, View } from "../vision/desk";
import { openVision, type VisionSession } from "../vision/session";
import type { ClothKind } from "./atlas";
import type { WearKind } from "./shape";
import type { Marks } from "./template";

export interface Wearable extends Made { kind: WearKind }
type Item = Pick<ClosetItem, "id" | "image" | "photos" | "slot" | "type" | "category" | "pattern" | "sleeve">;

/** null: not a garment that goes round the body. */
export function wearKind({ slot, type, category }: Pick<ClosetItem, "slot" | "type" | "category">): WearKind | null {
  const words = `${type} ${category ?? ""}`.toLowerCase();
  if (/\b(dress|gown|jumpsuit)\b/.test(words) && !/\bdress (shirt|shoes?|pants|trousers)\b/.test(words)) return "dress";
  if (slot === "top" || slot === "outerwear") return "top";
  if (slot === "bottom") return /\bskirts?\b/.test(words) ? "skirt" : "bottom";
  return null;
}
const REPEATS = /stripe|check|plaid|floral|camo|dots|all-over/i;
export const clothKind = (pattern?: string): ClothKind => (REPEATS.test(pattern ?? "") ? "repeat" : /tie-dye/i.test(pattern ?? "") ? "once" : "plain");

const NOTHING = "The garment could not be told apart from the background. Take the photo on a plain surface, or crop it to this one piece.";
export async function readWearable(item: Item, o: { points?: Marks | null; signal?: AbortSignal; vision?: VisionSession } = {}): Promise<Wearable> {
  const kind = wearKind(item);
  if (!kind) throw new ProviderError("Only clothes that go round the body can be made from a photo.");
  if (!item.image) throw new ProviderError("This piece has no picture yet. Add a photo to wear it.");
  const file = await loadBlob(item.image, o.signal), back = item.photos?.back ? await loadBlob(item.photos.back, o.signal) : null;
  if (!file) throw new ProviderError("The picture of this piece is not in this browser. Add its photo again to wear it.");
  const view = (b: Blob): View => ({ file: b, turns: 0, box: [0, 0, 1, 1] }), vision = o.vision ?? openVision();
  try {
    const made = await vision.call("wear", [`wear-${item.id}`, view(file), kind, /\b(tank|vest|gilet|sleeveless|strap|slip|cami|tube)/i.test(`${item.type} ${item.category ?? ""} ${item.sleeve ?? ""}`), clothKind(item.pattern), o.points ?? null, back ? { id: `wear-${item.id}-back`, view: view(back) } : null], { signal: o.signal });
    if (!made) throw new ProviderError(NOTHING);
    return { ...made, kind };
  } finally { if (!o.vision) vision.close(); }
}
