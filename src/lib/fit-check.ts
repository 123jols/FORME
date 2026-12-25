/** FIT CHECK (docs/FIT_CHECK.md): what is worn, what is owned, what is still to buy and what is open. No score, no rating, no word about the body. */
import type { ClosetItem, ItemStatus, LaundryState, Outfit, Slot, WishlistItem } from "@/contracts";
import { familiesOf } from "@/ai/vocab";
import { inBasket } from "./closet-space";
import { itemColor, sortLayers, type GarmentIndex } from "./outfit";
import { isHidden, isOwned, isSample, statusOf } from "./owned";
import { isPhotoGarment } from "./photo-garment";
import { priceOf } from "./shop/price";

export interface FitPiece {
  garmentId: string; name: string; color?: string;
  /** test: a piece of the test closet. wanted: saved, but not owned yet. missing: only from the catalogue. */ state: "owned" | "test" | "wanted" | "missing";
  closetItemId?: string; /** Still to pay. Only a price the user or the shop gave, never an estimate. */ pricePHP?: number;
}
export interface FitCheckSummary {
  /** Skin outwards, accessories last. */ pieces: FitPiece[];
  /** knownPHP adds up the known prices; `unknown` says how many pieces have none. */ toBuy: { count: number; knownPHP: number; unknown: number };
  /** One line per open question. Empty when nothing is open. */ notes: string[];
}
const WASH: Partial<Record<LaundryState, string>> = { laundry: "is in the laundry", washing: "is being washed", drying: "is still drying", ready: "is clean, but still in the basket" };
const WAY: Partial<Record<ItemStatus, string>> = { ordered: "is ordered and has not arrived", delivered: "has arrived, but is not marked as yours yet", unavailable: "is no longer available in the shop" };

export function fitCheck(outfit: Pick<Outfit, "items">, byId: GarmentIndex, closet: ClosetItem[], wishlist: WishlistItem[] = []): FitCheckSummary {
  const used = new Set(outfit.items.flatMap((i) => i.closetItemId ?? [])), notes: string[] = [], about: string[] = [], slots = new Set<Slot>();
  let dress = false;
  const gone = outfit.items.filter((i) => isPhotoGarment(i.garmentId) && !closet.some((c) => c.id === i.closetItemId));
  const pieces = sortLayers(outfit.items.filter((i) => !gone.includes(i)), byId).map((i): FitPiece => {
    const g = byId[i.garmentId], color = itemColor(i, g);
    let c = closet.find((x) => x.id === i.closetItemId && !isHidden(x));
    if (!c) { // chosen from the catalogue, but the user has exactly this
      const alike = closet.filter((x) => isOwned(x) && !used.has(x.id) && x.garmentId === i.garmentId && x.colors[0]?.toLowerCase() === color.hex.toLowerCase());
      c = alike.find((x) => !isSample(x)) ?? alike[0];
      if (c) used.add(c.id);
    }
    if (g) { slots.add(g.slot); dress ||= g.slot === "top" && familiesOf(g.type).includes("dress"); }
    const name = c?.name ?? g?.name ?? "Unknown piece", state = !c ? "missing" : !isOwned(c) ? "wanted" : isSample(c) ? "test" : "owned";
    const open = c && (isOwned(c) ? (inBasket(c.laundry) ? WASH[c.laundry] : undefined) : WAY[statusOf(c)]);
    if (open) about.push(`${name} ${open}.`);
    const price = state === "wanted" && c ? priceOf(c)?.amount : state === "missing" ? wishlist.find((w) => !w.bought && w.garmentId === i.garmentId && w.pricePHP !== undefined)?.pricePHP : undefined;
    return { garmentId: i.garmentId, name, state, ...(color.name && color.name !== "Custom" ? { color: color.name } : {}), ...(c ? { closetItemId: c.id } : {}), ...(price !== undefined ? { pricePHP: price } : {}) };
  });
  if (gone.length) notes.push(gone.length === 1 ? "One piece of this outfit was deleted from your wardrobe." : `${gone.length} pieces of this outfit were deleted from your wardrobe.`);
  if (!pieces.length) notes.push("Nothing is worn yet.");
  else {
    if (!slots.has("top")) notes.push(slots.has("outerwear") ? "Nothing under the jacket yet." : "No top yet.");
    if (!slots.has("bottom") && !dress) notes.push("Nothing on the legs yet.");
    if (!slots.has("shoes")) notes.push("Nothing on the feet yet.");
  }
  const buy = pieces.filter((p) => p.state === "wanted" || p.state === "missing"), known = buy.flatMap((p) => p.pricePHP ?? []);
  return { pieces, toBuy: { count: buy.length, knownPHP: known.reduce((a, b) => a + b, 0), unknown: buy.length - known.length }, notes: [...notes, ...about] };
}
