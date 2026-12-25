import type { Outfit, OutfitItem, SavedLook } from "@/contracts";

export type PublicItem = Pick<OutfitItem, "garmentId" | "colorId" | "hex" | "fabric" | "fit" | "controls">;
export type PublicOutfit = Pick<Outfit, "id" | "number" | "name" | "pose" | "appearance" | "tags" | "occasions" | "createdAt" | "updatedAt"> & { items: PublicItem[] };

/** The only way a look leaves an account. Field by field, so nothing new slips through: no body, notes, sizes, closet links or source. */
export const publicOutfit = (o: Outfit): PublicOutfit => ({
  id: o.id, number: o.number, name: o.name, pose: o.pose, appearance: o.appearance, tags: o.tags, occasions: o.occasions, createdAt: o.createdAt, updatedAt: o.updatedAt,
  items: o.items.map((i) => ({ garmentId: i.garmentId, colorId: i.colorId, ...(i.hex ? { hex: i.hex } : {}), fabric: i.fabric, fit: i.fit, controls: i.controls })),
});
/** For private links: also how the studio was lit. */
export const sharedLook = (l: SavedLook) => ({ ...publicOutfit(l), scene: l.scene, lighting: l.lighting, ...(l.camera ? { camera: l.camera } : {}) });
