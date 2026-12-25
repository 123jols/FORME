/** The shopping bag: a view of the closet, with sums that only contain confirmed prices. */
import type { ClosetItem, OutfitItem } from "@/contracts";
import { daysBetween } from "./../id";
import { isHidden, isOwned } from "../owned";
import { latestPrice, priceOf } from "./price";

export const bagItems = (closet: ClosetItem[]) => closet.filter((c) => c.inBag && !isOwned(c) && !isHidden(c));
export interface BagTotals {
  /** Sum of the known PHP prices. With `unpriced` or `foreign` above zero it is not the whole amount, and the screen has to say so. */ products: number;
  unpriced: ClosetItem[]; /** Priced in another currency, so left out of the sum. */ foreign: ClosetItem[];
  /** Known shipping, once per shop and seller (the highest told). null when none is known. */ shipping: number | null; shippingUnknown: number;
  /** products + known shipping */ total: number; complete: boolean;
  /** Against `total`. null without a budget. Negative means over. */ left: number | null; ownedCount: number;
}
/** Owned things cost nothing more. */
export function bagTotals(items: ClosetItem[], budget: number | null = null): BagTotals {
  const buy = items.filter((c) => !isOwned(c)), unpriced: ClosetItem[] = [], foreign: ClosetItem[] = [], parcels = new Map<string, number | null>();
  let products = 0;
  for (const c of buy) {
    const p = priceOf(c), l = latestPrice(c);
    if (p) products += p.amount; else if (l) foreign.push(c); else unpriced.push(c);
    const s = c.product?.shipping, amount = s && c.product?.currency === "PHP" ? s.amount : null, key = c.product?.seller ? `${c.product.shopId ?? c.product.shopName ?? ""}/${c.product.seller}` : c.id, had = parcels.get(key);
    parcels.set(key, had === undefined || had === null ? amount : amount === null ? had : Math.max(had, amount));
  }
  const known = [...parcels.values()].flatMap((v) => (v === null ? [] : [v])), shipping = known.length ? known.reduce((a, b) => a + b, 0) : null, total = products + (shipping ?? 0);
  return { products, unpriced, foreign, shipping, shippingUnknown: parcels.size - known.length, total, complete: !unpriced.length && !foreign.length && known.length === parcels.size, left: budget === null ? null : budget - total, ownedCount: items.length - buy.length };
}
/** The things of an outfit, for its cost. Catalogue pieces that nobody saved are counted, not priced. */
export function outfitCost(items: OutfitItem[], closet: ClosetItem[], budget: number | null = null): BagTotals & { unsaved: number } {
  const real = items.flatMap((i) => closet.find((c) => c.id === i.closetItemId) ?? []);
  return { ...bagTotals(real, budget), unsaved: items.length - real.length };
}
/** Cost per wear for a frequency the user picked. Null without a price or wears. */
export function expectedCostPerWear(c: ClosetItem, wearsPerMonth: number, months = 12): number | null {
  const p = priceOf(c), wears = Math.round(wearsPerMonth * months);
  return p && wears > 0 ? p.amount / wears : null;
}
/** Things whose price the user wanted to look at again by today. */
export const priceDue = (closet: ClosetItem[], today: string) => closet.filter((c) => c.product?.remindOn && !isOwned(c) && !isHidden(c) && daysBetween(c.product.remindOn, today) >= 0);
