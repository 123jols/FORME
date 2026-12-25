/** Which test pieces can be added now, and where they go. Pure. */
import type { ClosetItem, StorageUnit, WardrobeLayout } from "@/contracts";
import { TEST_CLOSET } from "@/data/test-closet";
import { suggestUnit } from "./closet-space";
import type { GarmentIndex } from "./outfit";

export type SampleItem = Omit<ClosetItem, "id" | "createdAt" | "worn" | "laundry" | "favorite"> & { sample: string };
/** `items`: not there yet and wearable. `missing`: names of pieces whose garment has no 3D shape so far; they are left out, not shown empty. */
export function missingSamples(closet: ClosetItem[], byId: GarmentIndex): { items: SampleItem[]; missing: string[] } {
  const there = new Set(closet.map((c) => c.sample)), items: SampleItem[] = [], missing: string[] = [];
  for (const s of TEST_CLOSET) {
    const g = byId[s.garmentId];
    if (there.has(s.key)) continue;
    if (!g?.glb) { missing.push(s.name); continue; }
    items.push({
      name: s.name, slot: g.slot, type: g.type, colors: [s.hex], season: s.season, occasions: ["daily"], garmentId: g.id, status: "owned", sample: s.key,
      fabric: s.fabric && g.fabrics.includes(s.fabric) ? s.fabric : g.fabric, fit: s.fit && g.fits.includes(s.fit) ? s.fit : g.defaultFit,
    });
  }
  return { items, missing };
}
/** Tops go in the shirt drawers, as the user asked, also those that would normally hang. Small things in the tray. A bag goes where bags go. */
export function sampleUnit(c: ClosetItem, l: WardrobeLayout): StorageUnit | undefined {
  const like = c.slot === "top" ? "T-shirt" : c.slot === "bottom" ? "jeans" : c.slot === "outerwear" ? "jacket" : c.slot === "accessory" && /\b(cap|hat)\b/.test(c.type) ? "watch" : null;
  return suggestUnit(like ? { slot: c.slot, type: like, name: like } : c, l);
}
