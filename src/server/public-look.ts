import type { Outfit, OutfitItem, SavedLook } from "@/contracts";
import { isPhotoGarment } from "@/lib/photo-garment";
import { HttpError } from "./security";

export type PublicItem = Pick<OutfitItem, "garmentId" | "colorId" | "hex" | "fabric" | "fit" | "controls">;
export type PublicOutfit = Pick<Outfit, "id" | "number" | "name" | "pose" | "appearance" | "tags" | "occasions" | "createdAt" | "updatedAt"> & { items: PublicItem[] };

/** The only way a look leaves an account. Field by field, so nothing new slips through: no body, notes, sizes, closet links or source.
 *  Pieces made from the owner's photographs stay behind: nobody else may see those pictures. */
export const publicOutfit = (o: Outfit): PublicOutfit => ({
  id: o.id, number: o.number, name: o.name, pose: o.pose, appearance: o.appearance, tags: o.tags, occasions: o.occasions, createdAt: o.createdAt, updatedAt: o.updatedAt,
  items: o.items.filter((i) => !isPhotoGarment(i.garmentId)).map((i) => ({ garmentId: i.garmentId, colorId: i.colorId, ...(i.hex ? { hex: i.hex } : {}), fabric: i.fabric, fit: i.fit, controls: i.controls })),
});
export const privatePieces = (o: Outfit): number => o.items.filter((i) => isPhotoGarment(i.garmentId)).length;
/** Refuses a look of which nothing would be left. */
export function showable<O extends Outfit>(o: O): O {
  if (o.items.length > 0 && privatePieces(o) === o.items.length) throw new HttpError(422, "private_look", "Every piece of this look is made from your own photos, and those stay private. Share it as a picture instead.");
  return o;
}
/** For private links: also how the studio was lit, and how many pieces were left out. */
export const sharedLook = (l: SavedLook) => ({
  ...publicOutfit(l), scene: l.scene, lighting: l.lighting, ...(l.camera ? { camera: l.camera } : {}), ...(privatePieces(l) ? { privatePieces: privatePieces(l) } : {}),
});
