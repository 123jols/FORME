/** Prices of things that are not owned yet. Nothing here guesses. */
import type { ClosetItem, PricePoint } from "@/contracts";

/** The latest price the user confirmed, in the product's own currency; the chosen variant's when it has its own. */
export function latestPrice(c: Pick<ClosetItem, "product">): (PricePoint & { currency: string }) | null {
  const p = c.product, last = p?.prices.reduce<PricePoint | null>((a, b) => (!a || b.at >= a.at ? b : a), null);
  if (!p) return null;
  const own = p.variants.find((v) => v.id === p.variantId)?.price;
  // A variant's price was read together with the shop's data, so a price typed by hand is newer than it.
  if (own !== undefined && (!last || last.source !== "you")) return { amount: own, at: p.checkedAt ?? last?.at ?? p.importedAt, source: p.sources.variants ?? last?.source ?? "shop", currency: p.currency };
  return last ? { ...last, currency: p.currency } : null;
}
/** What it would cost in PHP, or null when that is not known. */
export function priceOf(c: Pick<ClosetItem, "product" | "pricePHP" | "createdAt">): { amount: number; at: string } | null {
  const p = latestPrice(c);
  if (p) return p.currency === "PHP" ? { amount: p.amount, at: p.at } : null;
  return c.pricePHP !== undefined ? { amount: c.pricePHP, at: c.createdAt } : null;
}
