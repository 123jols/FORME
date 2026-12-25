/**
 * From a pasted link to product data, without pretending to be a person. Marketplace pages are never opened. Any other shop gets one request for
 * the one page, if its robots.txt allows that, and a refusal is final.
 */
import { HttpError, safeHop, type Hop } from "../security";
import { adapterFor } from "./adapters";
import { countSite, deadline, follow, type Count } from "./follow";
import { describeLink, findAddress, isMarketplace, isShortLink, sameShop } from "./links";
import { isChallenge, readProduct, type PageProduct } from "./page";
import { pictureSrc } from "./pictures";
import { allows, rulesFor } from "./robots";
import type { ProductField, ShopLink, ShopLinkAnswer, ShopSource } from "./types";

export interface Tools { signal?: AbortSignal; hop?: Hop; count?: Count }
const REDIRECTS = 4, DEADLINE_MS = 20_000, PAGE_BYTES = 4 * 1024 * 1024;
type Why = Extract<ShopLinkAnswer, { result: "no-data" }>["why"];

/** Follows a short link by its redirects only and stops at the first address that is not a short link, without opening it. */
async function expand(url: URL, t: Required<Pick<Tools, "count">> & Tools): Promise<URL> {
  let at = url;
  for (let i = 0; i < REDIRECTS && isShortLink(at); i++) {
    await t.count(at.hostname);
    const r = await safeHop(at, { hosts: [at.hostname], maxBytes: 256 * 1024, timeoutMs: 6000, signal: t.signal }, t.hop).catch((e: unknown) => { if (e instanceof HttpError && e.status === 429) throw e; return null; });
    const next = r?.location ? findAddress(new URL(r.location, at).href) : null;
    if (!next || !sameShop(at.hostname, next.hostname)) break;
    at = next;
  }
  return at;
}
async function robotsAllow(url: URL, t: Required<Pick<Tools, "count">> & Tools): Promise<boolean> {
  try {
    const r = await follow(new URL("/robots.txt", url), { count: t.count, counted: url.hostname, redirects: 3, maxBytes: 512 * 1024, timeoutMs: 5000, accept: "text/plain", signal: t.signal, hop: t.hop });
    if (r.status === 200) return allows(rulesFor(r.bytes.toString("utf8")), url);
    // No rules at all is a yes. A refusal or a broken server is a no.
    return r.status >= 400 && r.status < 500 && ![401, 403, 429].includes(r.status);
  } catch (e) { if (e instanceof HttpError && e.status === 429) throw e; return false; }
}
async function readPage(start: URL, t: Required<Pick<Tools, "count">> & Tools): Promise<{ product: PageProduct; page: URL } | "gone" | Why> {
  let url = start;
  for (let i = 0; i <= REDIRECTS; i++) {
    if (isMarketplace(url.hostname)) return "refused";
    await t.count(url.hostname);
    if (!(await robotsAllow(url, t))) return "robots";
    let r;
    try { r = await safeHop(url, { hosts: "any-public", maxBytes: PAGE_BYTES, timeoutMs: 10_000, accept: "text/html,application/xhtml+xml", signal: t.signal }, t.hop); } catch (e) {
      if (e instanceof HttpError && e.code === "too_large") return "none";
      return "unreachable";
    }
    if (r.status === 404 || r.status === 410) return "gone";
    if (r.status >= 300 && r.status < 400 && r.location) {
      const next = URL.parse(r.location, url);
      if (!next) return "unreachable";
      // A login page or the front page instead of the product.
      if (/\/(login|signin|sign-in|account|captcha|challenge)(\/|$|\?)/i.test(next.pathname)) return "refused";
      url = next;
      continue;
    }
    if (r.status !== 200) return "refused";
    if (!/^(text\/html|application\/xhtml\+xml)\b/i.test(r.contentType)) return "none";
    const html = r.bytes.toString("utf8"), product = readProduct(html);
    return product ? { product, page: r.url } : isChallenge(html) ? "refused" : "none";
  }
  return "unreachable";
}

function answer(link: ShopLink, p: PageProduct, page: string | URL): ShopLinkAnswer {
  const src = (address: string | undefined) => (address ? pictureSrc(address, page) : null), seen = new Set<string>();
  const pictures = p.pictures.flatMap((a) => { if (seen.has(a) || seen.size >= 10) return []; seen.add(a); const s = src(a); return s ? [{ src: s }] : []; });
  const variants = p.variants.map(({ picture, ...v }) => { const s = src(picture); return { ...v, ...(s ? { picture: { src: s } } : {}) }; });
  const product = { ...p, pictures, variants }, sources: Partial<Record<ProductField, ShopSource>> = {};
  for (const [k, v] of Object.entries(product)) if (v !== undefined && !(Array.isArray(v) && !v.length)) sources[k as ProductField] = "page";
  if (!product.productId && link.productId) { product.productId = link.productId; sources.productId = "link"; }
  return { result: "read", link, product, sources, readAt: new Date().toISOString() };
}

export async function lookUpProduct(text: string, tools: Tools = {}): Promise<ShopLinkAnswer> {
  const t = { ...tools, count: tools.count ?? countSite, signal: deadline(DEADLINE_MS, tools.signal) }, pasted = findAddress(text);
  if (!pasted) return { result: "not-a-link" };
  const address = await expand(pasted, t), link = describeLink(address), adapter = adapterFor(link.shop.id);
  if (adapter) {
    try { const p = await adapter.lookUp(link, t.signal); return p ? answer(link, p, link.url) : { result: "gone", link }; } catch { return { result: "no-data", link, why: "unreachable" }; }
  }
  if (link.shop.marketplace || isShortLink(address)) return { result: "not-connected", link };
  const found = await readPage(new URL(link.url), t);
  if (found === "gone") return { result: "gone", link };
  return typeof found === "string" ? { result: "no-data", link, why: found } : answer(link, found.product, found.page);
}
