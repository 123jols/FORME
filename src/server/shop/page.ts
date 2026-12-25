/** Product data that a shop states on its own page for other programs: schema.org Product in JSON-LD, then Open Graph. Nothing is guessed. */
import type { ShopProduct, ShopVariant } from "./types";

type Json = Record<string, unknown>;
/** Pictures are still the shop's own addresses here. */
export type PageProduct = Omit<ShopProduct, "pictures" | "variants"> & { pictures: string[]; variants: (Omit<ShopVariant, "picture"> & { picture?: string })[] };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", eacute: "é", trade: "™", reg: "®", copy: "©", hellip: "…" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, e: string) => {
  if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : "";
});
/** One line of plain text. Shop text is never shown as anything else. */
export function plain(v: unknown, max: number): string | undefined {
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  const text = decode(decode(String(v).slice(0, max * 8)).replace(/<[^<>]{0,2000}>/g, " "))
     
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  return text || undefined;
}
/** Machine-readable amounts only. "1.299" could mean two things, but schema.org fixes the point as the decimal sign. */
export function amount(v: unknown): number | undefined {
  const s = String(typeof v === "number" || typeof v === "string" ? v : "").trim(), n = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? Number(s.replaceAll(",", "")) : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  return n > 0 && n < 100_000_000 ? n : undefined;
}
const code = (v: unknown) => { const s = typeof v === "string" ? v.trim().toUpperCase() : ""; return /^[A-Z]{3}$/.test(s) ? s : undefined; };
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const typed = (o: Json, ...names: string[]) => listOf(o["@type"]).some((t) => typeof t === "string" && names.includes(t.replace(/^https?:\/\/schema\.org\//, "")));
const nameOf = (v: unknown, max: number): string | undefined => { const x = listOf(v)[0]; return plain(isObject(x) ? x.name : x, max); };

function* walk(v: unknown, depth = 0): Generator<Json> {
  if (depth > 6) return;
  if (Array.isArray(v)) { for (const x of v.slice(0, 200)) yield* walk(x, depth + 1); return; }
  if (!isObject(v)) return;
  yield v;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement"]) if (v[k]) yield* walk(v[k], depth + 1);
}
const pictures = (v: unknown): string[] => listOf(v).flatMap((x) => { const u = isObject(x) ? x.contentUrl ?? x.url : x; return listOf(u).filter((s): s is string => typeof s === "string").map((s) => decode(s.trim())); });
const available = (v: unknown) => (typeof v !== "string" ? undefined : /(InStock|OnlineOnly|LimitedAvailability|InStoreOnly)$/i.test(v) ? true : /(OutOfStock|SoldOut|Discontinued)$/i.test(v) ? false : undefined);

interface Offer { amount?: number; currency?: string; from: boolean; available?: boolean }
function offer(v: unknown, depth = 0): Offer {
  const all = listOf(v).filter(isObject).flatMap((o) => {
    const spec = listOf(o.priceSpecification).find(isObject), low = amount(o.lowPrice);
    const nested = low === undefined && o.offers && depth < 4 ? [offer(o.offers, depth + 1)] : [];
    return [{ amount: low ?? amount(o.price) ?? amount(spec?.price), currency: code(o.priceCurrency) ?? code(spec?.priceCurrency), from: low !== undefined && low !== amount(o.highPrice), available: available(o.availability) }, ...nested];
  });
  const priced = all.filter((o) => o.amount !== undefined), one = new Set(priced.map((o) => o.currency)).size === 1;
  const best = one ? priced.reduce((a, b) => (b.amount! < a.amount! ? b : a)) : priced[0];
  const stock = all.map((o) => o.available).filter((x) => x !== undefined);
  return { amount: best?.amount, currency: best?.currency, from: !!best && (best.from || new Set(priced.map((o) => o.amount)).size > 1), available: stock.length ? stock.includes(true) : undefined };
}
const priceOf = (o: Offer): ShopProduct["price"] => (o.amount === undefined ? undefined : { amount: o.amount, from: o.from, ...(o.currency ? { currency: o.currency } : {}) });

/** Walks forward only, and ends at the first block that is never closed: a hostile page must not make this start over again and again. */
function* jsonBlocks(html: string): Generator<string> {
  const start = /<script\b[^<>]{0,1000}>/gi, end = /<\/script\s*>/gi;
  for (let n = 0; n < 50; ) {
    const tag = start.exec(html);
    if (!tag) return;
    if (!/\btype\s*=\s*["']?application\/ld\+json/i.test(tag[0])) continue;
    end.lastIndex = start.lastIndex;
    const close = end.exec(html);
    if (!close) return;
    yield html.slice(start.lastIndex, close.index);
    start.lastIndex = end.lastIndex; n++;
  }
}
function fromJsonLd(html: string): PageProduct | null {
  const nodes: Json[] = [];
  for (const block of jsonBlocks(html)) {
    // Some shops leave line breaks inside texts, which JSON does not allow.
     
    try { nodes.push(...walk(JSON.parse(block.replace(/^\s*(<!--|\/\/<!\[CDATA\[)|(-->|\/\/\]\]>)\s*$/g, "").replace(/[\u0000-\u001f]+/g, " ")))); } catch { /* damaged block */ }
  }
  const p = nodes.find((n) => typed(n, "ProductGroup") && nameOf(n.name, 300)) ?? nodes.find((n) => typed(n, "Product") && nameOf(n.name, 300));
  if (!p) return null;
  const children = [...listOf(p.hasVariant), ...(typed(p, "ProductGroup") ? nodes.filter((n) => n !== p && typed(n, "Product") && isObject(n.isVariantOf) && n.isVariantOf["@id"] === p["@id"] && p["@id"]) : [])].filter(isObject).slice(0, 200);
  const o = offer(p.offers ?? children.flatMap((c) => listOf(c.offers)));
  const variants = children.flatMap((c, i) => {
    const color = nameOf(c.color, 80), size = nameOf(c.size, 40), name = [color, size].filter(Boolean).join(", ") || nameOf(c.name, 120);
    if (!name) return [];
    const v = offer(c.offers);
    return [{ id: plain(c.sku ?? c.productID ?? c["@id"], 100) ?? `v${i + 1}`, name, color, size, price: v.amount, available: v.available, picture: pictures(c.image)[0] }];
  });
  return {
    title: nameOf(p.name, 300), brand: nameOf(p.brand ?? p.manufacturer, 120), description: plain(p.description, 2000), productId: plain(p.productGroupID ?? p.sku ?? p.productID ?? p.mpn, 100), color: nameOf(p.color, 80),
    material: nameOf(p.material, 200), price: priceOf(o), available: o.available, pictures: [...pictures(p.image), ...children.flatMap((c) => pictures(c.image))], variants,
  };
}
function metas(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let n = 0;
  for (const [tag] of html.matchAll(/<meta\b[^<>]{1,4000}>/gi)) {
    if (++n > 500) break;
    const attr = (name: string) => { const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag); return m && (m[1] ?? m[2]); };
    const key = (attr("property") ?? attr("name"))?.toLowerCase(), value = attr("content");
    if (key && value) out.set(key, [...(out.get(key) ?? []), decode(value)]);
  }
  return out;
}
function fromOpenGraph(html: string): PageProduct | null {
  const m = metas(html), one = (...keys: string[]) => keys.map((k) => m.get(k)?.[0]).find(Boolean);
  const value = amount(one("product:price:amount", "og:price:amount")), currency = code(one("product:price:currency", "og:price:currency"));
  // A title alone could belong to any page.
  if (!/^product(\.|$)/i.test(one("og:type") ?? "") && value === undefined) return null;
  const title = plain(one("og:title"), 300);
  if (!title) return null;
  const stock = one("product:availability", "og:availability")?.toLowerCase().replace(/[\s_]/g, "");
  return {
    title, brand: plain(one("product:brand", "og:brand"), 120), description: plain(one("og:description"), 2000), productId: plain(one("product:retailer_item_id"), 100), color: plain(one("product:color"), 80), material: plain(one("product:material"), 200),
    price: value === undefined ? undefined : { amount: value, from: false, ...(currency ? { currency } : {}) },
    available: stock ? (/^(instock|instock.*|available.*)$/.test(stock) ? true : /^(oos|outofstock|soldout)$/.test(stock) ? false : undefined) : undefined,
    pictures: m.get("og:image:secure_url") ?? m.get("og:image") ?? [], variants: [],
  };
}
/** Null when the page states no product. */
export function readProduct(html: string): PageProduct | null {
  const a = fromJsonLd(html), b = fromOpenGraph(html);
  if (!a || !b) return a ?? b;
  return { ...a, brand: a.brand ?? b.brand, description: a.description ?? b.description, price: a.price ?? b.price, available: a.available ?? b.available, pictures: a.pictures.length ? a.pictures : b.pictures };
}
/** A page that asks for a login or a proof of being human instead of showing the product. */
export const isChallenge = (html: string) => /cf-chl-|challenge-platform|px-captcha|g-recaptcha|h-captcha|captcha-delivery|<title>[^<]{0,80}(access denied|just a moment|attention required|are you a (human|robot)|security check|verify)/i.test(html);
