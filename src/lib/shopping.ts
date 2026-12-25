/** Search links only. FORME has no product feed, so the UI must say "Search on", and never show a price or stock from these shops. */
import type { FabricId, FitId, GarmentDef, OutfitItem } from "@/contracts";
import { FABRICS } from "@/data/studio";
import { itemColor } from "./outfit";

export interface Shop { id: string; name: string; kind: "marketplace" | "brand" | "thrift" | "local"; url(q: string): string }
const e = encodeURIComponent;
export const SHOPS: Shop[] = [
  { id: "shopee", name: "Shopee", kind: "marketplace", url: (q) => `https://shopee.ph/search?keyword=${e(q)}` },
  { id: "lazada", name: "Lazada", kind: "marketplace", url: (q) => `https://www.lazada.com.ph/catalog/?q=${e(q)}` },
  { id: "zalora", name: "Zalora", kind: "marketplace", url: (q) => `https://www.zalora.com.ph/search?q=${e(q)}` },
  { id: "uniqlo", name: "Uniqlo", kind: "brand", url: (q) => `https://www.uniqlo.com/ph/en/search?q=${e(q)}` },
  { id: "hm", name: "H&M", kind: "brand", url: (q) => `https://www2.hm.com/en_ph/search-results.html?q=${e(q)}` },
  { id: "zara", name: "Zara", kind: "brand", url: (q) => `https://www.zara.com/ph/en/search?searchTerm=${e(q)}` },
  { id: "thrift", name: "Carousell, second-hand", kind: "thrift", url: (q) => `https://www.carousell.ph/search/${e(q)}` },
  { id: "ukay", name: "Ukay-ukay on Shopee", kind: "thrift", url: (q) => `https://shopee.ph/search?keyword=${e(`ukay ${q}`)}` },
  { id: "local", name: "Local brands, web search", kind: "local", url: (q) => `https://www.google.com/search?q=${e(`${q} local clothing brand Philippines`)}` },
];
const FIT_WORDS: Record<FitId, string> = { fitted: "slim fit", regular: "", relaxed: "relaxed", oversized: "oversized", extra: "oversized" };
/** e.g. "chocolate oversized leather jacket" */
export function searchTerms(o: { type: string; color?: string; fit?: FitId; fabric?: FabricId; accessory?: boolean }): string {
  const type = o.type.toLowerCase(), color = o.color && o.color !== "Custom" ? o.color.toLowerCase() : "";
  const fit = o.fit && !o.accessory && !/baggy|wide|loose|oversized|relaxed|slim/.test(type) ? FIT_WORDS[o.fit] : "";
  const fabric = o.fabric && ["leather", "suede", "denim", "linen", "knit", "wool", "nylon"].includes(o.fabric) ? FABRICS[o.fabric].toLowerCase() : "";
  const words: string[] = [];
  for (const part of [color, fit, fabric, type]) for (const w of part.split(/\s+/)) if (w && !words.includes(w) && !(part !== type && type.split(/\s+/).includes(w))) words.push(w);
  return words.join(" ");
}
export const itemSearch = (i: OutfitItem, g: GarmentDef) =>
  searchTerms({ type: g.type, color: itemColor(i, g).name, fit: i.fit, accessory: g.slot === "accessory" || g.slot === "shoes", ...(g.slot === "shoes" || g.slot === "accessory" ? {} : { fabric: i.fabric }) });
export const shopLinks = (query: string) => SHOPS.map((s) => ({ id: s.id, name: s.name, kind: s.kind, href: s.url(query) }));
