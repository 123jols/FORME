/**
 * Which shop a link belongs to, and what the address alone says about the product. Pure: no request, so it also runs in the browser.
 * Address shapes are those the shops use in the links they share.
 */
import type { ShopLink, ShopName } from "./types";

interface Read { productId?: string; variantId?: string; name?: string }
interface Shop extends ShopName {
  /** "shopee.*" stands for every country. */ domains: RegExp;
  /** Hosts that only redirect. */ short?: RegExp;
  /** Query fields that say which product or variant is meant. Everything else of a known shop's query is tracking. */ keep?: string[];
  read?(path: string, query: URLSearchParams): Read;
}
const SHOPEE = String.raw`shopee\.(ph|sg|vn|tw|cl|com|com\.(my|br|co|mx)|co\.(id|th))$`, LAZADA = String.raw`lazada\.(sg|vn|com|com\.(ph|my)|co\.(id|th))$`;
const id = (m: RegExpExecArray | null, n: number) => m?.[n] || undefined;
const SHOPS: Shop[] = [
  { id: "shopee", name: "Shopee", marketplace: true, domains: new RegExp(`(^|\\.)${SHOPEE}`), short: new RegExp(`^s\\.${SHOPEE}|^(ph\\.)?shp\\.ee$`),
    read(path) {
      const named = /^\/(?:(.+)-)?i\.(\d+)\.(\d+)$/.exec(path), plain = /^\/(?:product|opaanlp|universal-link\/product)\/(\d+)\/(\d+)/.exec(path);
      return named ? { name: named[1], productId: `${named[2]}.${named[3]}` } : plain ? { productId: `${plain[1]}.${plain[2]}` } : {};
    } },
  { id: "lazada", name: "Lazada", marketplace: true, domains: new RegExp(`(^|\\.)${LAZADA}`), short: new RegExp(`^[sc]\\.${LAZADA}`),
    read(path) {
      const m = /^\/products\/(?:pdp|(.+?))?-?i(\d+)(?:-s(\d+))?\.html$/.exec(path);
      return m ? { name: m[1], productId: m[2], variantId: m[3] } : {};
    } },
  { id: "tiktok-shop", name: "TikTok Shop", marketplace: true, domains: /(^|\.)tiktok\.com$/, short: /^(vt|vm)\.tiktok\.com$/,
    read(path) {
      const m = /^\/(?:[a-z]{2}\/)?(?:view\/product|pdp(?:\/([^/]+))?)\/(\d{8,25})$/.exec(path);
      return m ? { name: m[1], productId: m[2] } : {};
    } },
  { id: "shein", name: "SHEIN", marketplace: true, domains: /(^|\.)shein\.(com|co\.uk|com\.(mx|hk|vn))$/, short: /^(onelink|api-shein)\.shein\.com$/, keep: ["skucode"],
    read(path, q) { const m = /^\/(?:[a-z]{2}\/)?(.+)-p-(\d+)(?:-cat-\d+)?\.html$/.exec(path); return { name: id(m, 1), productId: id(m, 2), variantId: q.get("skucode") ?? undefined }; } },
  { id: "zalora", name: "ZALORA", marketplace: false, domains: /(^|\.)zalora\.(sg|com\.(ph|my|hk|tw)|co\.id)$/,
    read(path) { const m = /^\/(?:p\/)?(.+)-(\d{5,})(?:\.html)?$/.exec(path); return { name: id(m, 1), productId: id(m, 2) }; } },
  { id: "uniqlo", name: "UNIQLO", marketplace: false, domains: /(^|\.)uniqlo\.com$/, keep: ["colorDisplayCode", "sizeDisplayCode"], read: (path) => ({ productId: id(/\/products\/([A-Z]\d{6}(?:-\d{3})?)/.exec(path), 1) }) },
  { id: "zara", name: "ZARA", marketplace: false, domains: /(^|\.)zara\.com$/, keep: ["v1"], read(path) { const m = /\/([^/]+)-p(\d{6,})\.html$/.exec(path); return { name: id(m, 1), productId: id(m, 2) }; } },
  { id: "hm", name: "H&M", marketplace: false, domains: /(^|\.)hm\.com$/, read: (path) => ({ productId: id(/productpage\.(\d{7,})\.html$/.exec(path), 1) }) },
  { id: "nike", name: "Nike", marketplace: false, domains: /(^|\.)nike\.com$/, read(path) { const m = /\/t\/([^/]+?)(?:-[A-Za-z0-9]{6,10})?(?:\/([A-Z0-9]{6}-\d{3}))?$/.exec(path); return { name: id(m, 1), productId: id(m, 2) }; } },
  { id: "adidas", name: "adidas", marketplace: false, domains: /(^|\.)adidas\.(com|com\.ph|co\.[a-z]{2}|[a-z]{2})$/, read(path) { const m = /\/([^/]+)\/([A-Z0-9]{6})\.html$/.exec(path); return { name: id(m, 1), productId: id(m, 2) }; } },
];
/** Tracking and session fields that are never needed to find a product again. */
const TRACKING = /^(utm_.*|(gcl|fbcl|msclk|ttcl|dcl|yclid|gbra|wbra)(id|src)?|mc_[ce]id|_ga|_gl|_hs.*|hs.*|ref|ref_.*|referrer|affiliate.*|aff_.*|af_.*|irclickid|irgwc|share.*|spm|scm|si|igsh.*|sid|session.*|token|source|src|campaign.*|srsltid|_pos|_sid|_ss|_psq|pr_.*)$/i;

const find = (host: string) => SHOPS.find((s) => s.domains.test(host) || s.short?.test(host));
export const isShortLink = (url: URL) => { const s = find(url.hostname); return !!s?.short?.test(url.hostname) || (s?.id === "tiktok-shop" && /^\/t\//.test(url.pathname)); };
export const isMarketplace = (host: string) => !!find(host)?.marketplace;
/** Hosts a short link of this shop may lead to. */
export const sameShop = (a: string, b: string) => { const s = find(a); return !!s && s === find(b); };

/** Words out of the readable part of an address. Null when it is only codes. */
function words(slug: string | undefined): string | undefined {
  if (!slug) return undefined;
  let text = slug;
  try { text = decodeURIComponent(slug); } catch { /* keep it as it is */ }
   
  text = text.replace(/[-_+/]+/g, " ").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
  return /\p{L}{2}/u.test(text) ? text[0].toUpperCase() + text.slice(1) : undefined;
}

/** The first web address in a text. Shopping apps put a sentence around the link. */
export function findAddress(text: string): URL | null {
  const s = text.slice(0, 8000), found = /https?:\/\/[^\s<>"'“”]+/i.exec(s)?.[0] ?? /(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"'“”]*)/i.exec(s)?.[1] ?? (/^\s*(?:[a-z0-9-]+\.)+[a-z]{2,}\s*$/i.test(s) ? s.trim() : null);
  if (!found || found.length > 3000) return null;
  let url: URL;
  try { url = new URL(/^https?:/i.test(found) ? found.replace(/[.,;:!?)\]]+$/, "") : `https://${found.replace(/[.,;:!?)\]]+$/, "")}`); } catch { return null; }
  if (url.username || url.password || url.port || !/^([a-z0-9_-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(url.hostname)) return null;
  url.protocol = "https:"; url.hash = "";
  return url;
}
export function describeLink(input: URL): ShopLink {
  const url = new URL(input), shop = find(url.hostname), short = isShortLink(url), path = url.pathname.replace(/\/+$/, "") || "/";
  for (const k of [...url.searchParams.keys()]) if (shop ? !shop.keep?.includes(k) : TRACKING.test(k)) url.searchParams.delete(k);
  const seen = short ? {} : shop?.read?.(path, url.searchParams) ?? {}, variantId = seen.variantId ?? url.searchParams.get("variant") ?? undefined;
  const name = words(shop ? seen.name : /\/products?\/([^/]+)$/.exec(path)?.[1]);
  return {
    url: url.href, shop: shop ? { id: shop.id, name: shop.name, marketplace: shop.marketplace } : { id: "other", name: url.hostname.replace(/^www\./, ""), marketplace: false },
    ...(seen.productId ? { productId: seen.productId } : {}), ...(variantId ? { variantId: variantId.slice(0, 60) } : {}), ...(name ? { name } : {}),
  };
}
/** Everything that can be said about a pasted text without asking anyone. Null when there is no web address in it. */
export function readLink(text: string): ShopLink | null { const url = findAddress(text); return url && describeLink(url); }
