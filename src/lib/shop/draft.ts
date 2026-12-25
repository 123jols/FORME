/** Putting together what link, pictures and the user say about one product. A correction by the user always stays. */
import type { FieldSource, ImportDraft, ItemDraft, ProductField, ProductInfo, ProductVariant } from "@/contracts";
import type { ShopLinkAnswer, ShopSource } from "@/server/shop/types";
import { findColors, findGarments } from "@/ai/vocab";
import { hexForName } from "@/ai/color/names";

export const emptyProduct = (now: string): ProductInfo => ({ currency: "PHP", prices: [], variants: [], sizes: [], images: [], sources: {}, importedAt: now, history: [] });
export const emptyDraft = (now: string): ImportDraft => ({ item: {}, product: emptyProduct(now), found: [], notes: [] });

/** Which keys a field covers. Kind and stand-in belong together: correcting the type must not leave the old shape behind. */
const ITEM_KEYS: Partial<Record<ProductField, (keyof ItemDraft)[]>> = {
  name: ["name"], brand: ["brand"], category: ["category"], type: ["type", "slot", "garmentId"], colors: ["colors"], fabric: ["fabric"], fit: ["fit"], size: ["size"], pattern: ["pattern"],
  neckline: ["neckline"], sleeve: ["sleeve"], length: ["length"], details: ["details"], image: ["image", "original", "photos", "print", "imageHash"],
};
const PRODUCT_KEYS: Partial<Record<ProductField, (keyof ProductInfo)[]>> = {
  seller: ["seller"], shipping: ["shipping"], sizes: ["sizes"], sizeChart: ["sizeChart"], variants: ["variants"], productId: ["productId"], price: ["prices"],
};
export const FIELDS = [...new Set([...Object.keys(ITEM_KEYS), ...Object.keys(PRODUCT_KEYS)])] as ProductField[];
const TRUST: Record<FieldSource, number> = { estimate: 1, link: 2, screenshot: 3, shop: 4, you: 5 };
const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);

type Bag = Record<string, unknown>;
/** Adds a new reading. A field changes only when the new source is at least as good, and never when the user set it. */
export function mergeReading(old: ImportDraft, next: { item?: ItemDraft; product?: Partial<ProductInfo>; found?: ImportDraft["found"]; chosen?: string; notes?: string[] }): ImportDraft {
  const item: Bag = { ...old.item }, product: Bag = { ...old.product }, sources = { ...old.product.sources };
  const from: [Bag, Bag, typeof ITEM_KEYS | typeof PRODUCT_KEYS][] = [[item, (next.item ?? {}) as Bag, ITEM_KEYS], [product, (next.product ?? {}) as Bag, PRODUCT_KEYS]];
  const handled = new Set<string>();
  for (const f of FIELDS) for (const [to, read, keys] of from) {
    const mine = keys[f] as string[] | undefined;
    mine?.forEach((k) => handled.add(k));
    if (!mine || mine.every((k) => empty(read[k]))) continue;
    const s = next.product?.sources?.[f] ?? "estimate", had = sources[f];
    if (f === "price") {
      // Prices are a history, so a new one joins the others.
      const all = [...(to.prices as ProductInfo["prices"]), ...(read.prices as ProductInfo["prices"])];
      to.prices = all.filter((p, i) => all.findIndex((q) => q.at === p.at && q.amount === p.amount) === i).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : TRUST[a.source] - TRUST[b.source]));
      if (!had || TRUST[s] >= TRUST[had]) sources[f] = s;
      continue;
    }
    if (had === "you" || (had && TRUST[s] < TRUST[had] && !mine.every((k) => empty(to[k])))) continue;
    for (const k of mine) if (!empty(read[k])) to[k] = k === "photos" ? { ...(to[k] as object), ...(read[k] as object) } : read[k];
    sources[f] = s;
  }
  // What has no source of its own, such as the shop's name, the link or the season, fills gaps only.
  for (const [to, read] of from) for (const [k, v] of Object.entries(read)) if (k !== "sources" && !handled.has(k) && empty(to[k])) to[k] = v;
  return {
    item: item as ItemDraft, product: { ...(product as unknown as ProductInfo), sources }, found: next.found ?? old.found, notes: [...new Set([...old.notes, ...(next.notes ?? [])])].slice(0, 20),
    ...(next.chosen ?? old.chosen ? { chosen: next.chosen ?? old.chosen } : {}),
  };
}
/** Applies what the user typed or chose. Every field touched is theirs from now on, also when they empty it. */
export function correct(old: ImportDraft, change: { item?: ItemDraft; product?: Partial<ProductInfo>; chosen?: string }): ImportDraft {
  const sources = { ...old.product.sources, ...change.product?.sources };
  for (const f of FIELDS) for (const [part, keys] of [[change.item, ITEM_KEYS], [change.product, PRODUCT_KEYS]] as const)
    if (part && keys[f]?.some((k) => k in part)) sources[f] = "you";
  return { ...old, item: { ...old.item, ...change.item }, product: { ...old.product, ...change.product, sources }, ...(change.chosen ? { chosen: change.chosen } : {}) };
}

const SOURCE: Record<ShopSource, FieldSource> = { link: "link", page: "shop" };
/** What the shop's answer says, as a reading. Pictures are fetched by the store. Words are only sorted here, nothing is added. */
export function readingOf(a: ShopLinkAnswer): Parameters<typeof mergeReading>[1] | null {
  if (a.result === "not-a-link") return null;
  const { link } = a, product: Partial<ProductInfo> = { url: link.url, shopId: link.shop.id, shopName: link.shop.name }, item: ItemDraft = {}, sources: ProductInfo["sources"] = {};
  if (link.productId) { product.productId = link.productId; sources.productId = "link"; }
  const p = a.result === "read" ? a.product : null, from = (k: keyof NonNullable<typeof p>): FieldSource => SOURCE[(a.result === "read" && a.sources[k]) || "page"];
  const title = p?.title ?? link.name, titleFrom: FieldSource = p?.title ? from("title") : "link";
  if (title) {
    product.title = title; item.name = title.slice(0, 300); sources.name = titleFrom;
    const kind = findGarments(title)[0];
    if (kind) { item.type = kind.label; item.slot = kind.slot; sources.type = titleFrom; }
  }
  if (p && a.result === "read") {
    product.checkedAt = a.readAt;
    if (p.brand) { item.brand = p.brand; sources.brand = from("brand"); }
    if (p.productId) { product.productId = p.productId; sources.productId = from("productId"); }
    if (p.price?.currency) { product.currency = p.price.currency; product.prices = [{ amount: p.price.amount, at: a.readAt, source: from("price") }]; sources.price = from("price"); }
    const colors = new Map<string, ProductVariant>(), sizes = new Set<string>();
    for (const v of p.variants) {
      if (v.size) sizes.add(v.size);
      const name = v.color ?? (v.size ? undefined : v.name);
      if (!name) continue;
      const had = colors.get(name.toLowerCase()), known = findColors(name)[0], hex = known && hexForName(known.name);
      if (had) { had.available = had.available || v.available; continue; }
      colors.set(name.toLowerCase(), { id: v.id, name, ...(hex ? { hex } : {}), ...(v.price !== undefined && v.price !== p.price?.amount ? { price: v.price } : {}), ...(v.available !== undefined ? { available: v.available } : {}) });
    }
    if (colors.size) { product.variants = [...colors.values()]; sources.variants = from("variants"); }
    if (sizes.size) { product.sizes = [...sizes]; sources.sizes = from("variants"); }
    const known = p.color && findColors(p.color)[0], hex = known && hexForName(known.name);
    if (hex) { item.colors = [hex]; sources.colors = from("color"); }
  }
  return { item, product: { ...product, sources }, notes: p?.price && !p.price.currency ? ["The page names a price without a currency, so it was left out."] : p?.price?.from ? ["The shop shows a price that starts from this amount."] : [] };
}
