import type { ClosetItem, Outfit, WishlistItem } from "@/contracts";
import { localDay } from "./id";
import type { GarmentIndex } from "./outfit";
import { isOwned, isSample } from "./owned";
import { isPhotoGarment } from "./photo-garment";
import { priceOf } from "./shop/price";

/** Total worn and paid. Null until there is a price and at least one wear, and always for a test piece. */
export const costPerWear = (c: Pick<ClosetItem, "pricePHP" | "worn" | "sample">): number | null =>
  isSample(c) || c.pricePHP === undefined || !c.worn.length ? null : c.pricePHP / c.worn.length;

export type PriceKind = "owned" | "yours" | "estimate" | "unknown";
export interface PricedPiece { garmentId: string; name: string; kind: PriceKind; /** what is left to pay, PHP */ range: [number, number] }
export interface Budget {
  pieces: PricedPiece[]; total: [number, number];
  /** Null without a limit. Negative means over. Measured against the high end, so "within" is a safe answer. */ left: number | null;
  verdict: "within" | "maybe" | "over" | "none"; unknown: number;
}
/** What the outfit still costs. "yours" is a price the user typed or confirmed; everything else is an estimate and must be labelled so. */
export function outfitBudget(outfit: Pick<Outfit, "items">, byId: GarmentIndex, closet: ClosetItem[], wishlist: WishlistItem[], limit: number | null): Budget {
  const pieces = outfit.items.map((i): PricedPiece => {
    const g = byId[i.garmentId], own = closet.find((c) => c.id === i.closetItemId);
    const base = { garmentId: i.garmentId, name: own?.name ?? g?.name ?? (isPhotoGarment(i.garmentId) ? "Deleted piece" : i.garmentId) };
    if (own && isOwned(own)) return { ...base, kind: "owned", range: [0, 0] };
    const price = own && priceOf(own);
    if (price) return { ...base, kind: "yours", range: [price.amount, price.amount] };
    if (own?.product?.url) return { ...base, kind: "unknown", range: [0, 0] }; // a real product without a price is not guessed
    const wish = wishlist.find((w) => w.garmentId === i.garmentId && w.pricePHP !== undefined && !w.bought);
    if (wish?.pricePHP !== undefined) return { ...base, kind: "yours", range: [wish.pricePHP, wish.pricePHP] };
    return g && !g.photo ? { ...base, kind: "estimate", range: g.estimatePHP } : { ...base, kind: "unknown", range: [0, 0] };
  });
  const total = pieces.reduce<[number, number]>((t, p) => [t[0] + p.range[0], t[1] + p.range[1]], [0, 0]);
  const verdict = limit === null ? "none" : total[1] <= limit ? "within" : total[0] <= limit ? "maybe" : "over";
  return { pieces, total, left: limit === null ? null : limit - total[1], verdict, unknown: pieces.filter((p) => p.kind === "unknown").length };
}
/** Wear the owned version of each piece where there is one. */
export function preferOwned(outfit: Outfit, closet: ClosetItem[]): Outfit {
  const used = new Set(outfit.items.flatMap((i) => i.closetItemId ?? []));
  return { ...outfit, items: outfit.items.map((i) => {
    if (i.closetItemId) return i;
    const fits = closet.filter((c) => isOwned(c) && c.garmentId === i.garmentId && !used.has(c.id)), own = fits.find((c) => !isSample(c)) ?? fits[0];
    if (!own) return i;
    used.add(own.id);
    return { ...i, closetItemId: own.id, ...(own.colors[0] ? { hex: own.colors[0] } : {}), ...(own.size ? { size: own.size } : {}) };
  }) };
}
export function closetTotals(all: ClosetItem[], today = localDay()) {
  const closet = all.filter((c) => isOwned(c) && !isSample(c));
  const priced = closet.filter((c) => c.pricePHP !== undefined), since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return { spent: priced.reduce((n, c) => n + (c.pricePHP ?? 0), 0), priced: priced.length, wears: closet.reduce((n, c) => n + c.worn.length, 0), untouched: closet.filter((c) => !c.worn.some((d) => d >= since)) };
}
