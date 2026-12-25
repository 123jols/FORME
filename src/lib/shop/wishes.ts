/** Wishes from before Shop to Closet become things with a status, so that one record lives from wish to wear. */
import type { ClosetItem, LibraryData, WishlistItem } from "@/contracts";
import { findColors } from "@/ai/vocab";
import { hexForName } from "@/ai/color/names";
import { stamp } from "../merge";
import { isHidden, isOwned } from "../owned";
import { emptyProduct } from "./draft";
import { priceOf } from "./price";

/** Fixed, so two devices that convert the same wish end up with one thing. */
const itemId = (wishId: string) => `own-${wishId}`.slice(0, 120);
export function wishToItem(w: WishlistItem, inCloset = false): ClosetItem {
  const at = w.updatedAt ?? w.createdAt, known = w.color ? findColors(w.color)[0] : undefined, hex = known && hexForName(known.name);
  // "Bought" never said that it arrived. If it is in the closet already, the wish has done its work.
  const status = !w.bought ? "want" : inCloset ? "archived" : "delivered";
  return {
    id: itemId(w.id), name: w.name, slot: w.slot, type: w.type, colors: hex ? [hex] : [], season: [], occasions: [], worn: [], laundry: "clean", favorite: false, status,
    ...(w.garmentId ? { garmentId: w.garmentId } : {}), ...(w.note || (w.color && !hex) ? { notes: [w.note, w.color && !hex ? `Color: ${w.color}` : ""].filter(Boolean).join("\n") } : {}), createdAt: w.createdAt, updatedAt: at,
    product: { ...emptyProduct(w.createdAt), ...(w.url ? { url: w.url } : {}), prices: w.pricePHP === undefined ? [] : [{ amount: w.pricePHP, at, source: "you" }], sources: { name: "you", ...(w.pricePHP === undefined ? {} : { price: "you" }), ...(hex ? { colors: "you" } : {}) }, history: [{ status, at }] },
  };
}
/** Null when there is nothing to do. The old rows are marked deleted, or an account would send them back. */
export function convertWishes(d: Pick<LibraryData, "closet" | "wishlist" | "deleted">, now: string): Pick<LibraryData, "closet" | "wishlist" | "deleted"> | null {
  if (!d.wishlist.length) return null;
  const closet = [...d.closet], deleted = { ...d.deleted };
  for (const w of d.wishlist) {
    const id = itemId(w.id), at = closet.findIndex((c) => c.id === id);
    const twin = w.bought && closet.some((c) => c.id !== id && isOwned(c) && c.slot === w.slot && c.name === w.name && !!c.purchasedAt), next = wishToItem(w, twin);
    deleted[w.id] = now;
    if (at >= 0) {
      // Edited once more on a device that still had the old version: take over what a wish knew, keep the rest.
      const had = closet[at];
      if (stamp(w) > stamp(had)) closet[at] = { ...had, name: next.name, slot: next.slot, type: next.type, ...(next.notes ? { notes: next.notes } : {}), updatedAt: now, product: { ...emptyProduct(w.createdAt), ...had.product, ...(w.url ? { url: w.url } : {}), prices: [...(had.product?.prices ?? []), ...(w.pricePHP !== undefined && priceOf(had)?.amount !== w.pricePHP ? next.product?.prices ?? [] : [])] } };
    } else if (!deleted[id] || stamp(w) > deleted[id]) { delete deleted[id]; closet.push(next); }
  }
  return { closet, wishlist: [], deleted };
}
/** A thing in the shape the wishlist screens know. */
export function itemToWish(c: ClosetItem): WishlistItem {
  const price = priceOf(c);
  return { id: c.id, name: c.name, slot: c.slot, type: c.type, bought: false, createdAt: c.createdAt, ...(c.updatedAt ? { updatedAt: c.updatedAt } : {}), ...(c.garmentId ? { garmentId: c.garmentId } : {}), ...(c.product?.url ? { url: c.product.url } : {}), ...(price ? { pricePHP: price.amount } : {}), ...(c.notes ? { note: c.notes } : {}) };
}
export const wishItems = (closet: ClosetItem[]) => closet.filter((c) => !isOwned(c) && !isHidden(c) && c.status !== "unavailable");
