/** Which finished picture belongs to what is on the mannequin now. Pure. */
import type { BodyProfile, ClosetItem, Outfit } from "@/contracts";
import { hash } from "./hash";
import { itemsKey } from "./outfit";
import { isPhotoGarment } from "./photo-garment";

/** Changes when anything visible changes: clothes, their photo and print, pose, body or mannequin finish. Laundry, names and prices do not count. */
export function fitKey(outfit: Pick<Outfit, "items" | "pose" | "appearance">, body: Pick<BodyProfile, "measurements" | "finish">, closet: ClosetItem[]): string {
  const cloth = outfit.items.flatMap((i) => {
    const c = i.closetItemId ? closet.find((x) => x.id === i.closetItemId) : undefined;
    const shape = c && isPhotoGarment(i.garmentId) ? [c.image, c.photos?.back, c.photoMarks] : null;
    return c && (shape || c.photoCloth || c.print) ? [[i.garmentId, shape, c.id, c.photoCloth?.garmentId === i.garmentId ? c.photoCloth.atlas : null, c.print ?? null]] : [];
  }).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
  return hash(JSON.stringify([itemsKey(outfit.items), cloth, outfit.pose, outfit.appearance, body.finish, Object.entries(body.measurements).sort(([a], [b]) => (a < b ? -1 : 1))]));
}
