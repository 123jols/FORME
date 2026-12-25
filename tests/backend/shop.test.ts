import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { Hop } from "@/server/security";
import { lookUpProduct } from "@/server/shop";
import { readLink } from "@/server/shop/links";
import { amount, plain, readProduct } from "@/server/shop/page";
import { fetchPicture, openPictureSrc, pictureSrc } from "@/server/shop/pictures";
import { parsePin } from "@/server/shop/pin";
import { lookUpPin } from "@/server/shop/pinterest";
import { allows, rulesFor } from "@/server/shop/robots";

const count = async () => {};
type Page = { status?: number; location?: string; type?: string; body?: string | Buffer };
/** A small internet. Every address that is asked for is written down; unknown ones do not exist. */
function web(pages: Record<string, Page>) {
  const asked: string[] = [];
  const hop: Hop = async (url) => {
    asked.push(url.href);
    const p = pages[url.href] ?? { status: 404, body: "" };
    return { status: p.status ?? 200, location: p.location, contentType: p.type ?? "text/html; charset=utf-8", bytes: Buffer.from(p.body ?? "") };
  };
  return { asked, hop, count };
}
const ld = (o: object) => `<html><script type="application/ld+json">${JSON.stringify(o)}</script></html>`;

describe("links", () => {
  it.each([
    ["Check out Boxy Tee on Shopee! https://shopee.ph/Boxy-Tee-Black-i.123.456?sp_atk=x&xptdk=y Buy now", "shopee", "https://shopee.ph/Boxy-Tee-Black-i.123.456", "123.456", "Boxy Tee Black"],
    ["https://shopee.ph/product/123/456?utm_source=a", "shopee", "https://shopee.ph/product/123/456", "123.456", undefined],
    ["https://www.lazada.com.ph/products/wide-jeans-i789-s1011.html?spm=a", "lazada", "https://www.lazada.com.ph/products/wide-jeans-i789-s1011.html", "789", "Wide jeans"],
    ["https://www.lazada.com.ph/products/pdp-i789-s1011.html", "lazada", "https://www.lazada.com.ph/products/pdp-i789-s1011.html", "789", undefined],
    ["https://shop.tiktok.com/view/product/1729384756123456789?share=1", "tiktok-shop", "https://shop.tiktok.com/view/product/1729384756123456789", "1729384756123456789", undefined],
    ["https://ph.shein.com/Solid-Tee-p-1234567.html?src_id=1", "shein", "https://ph.shein.com/Solid-Tee-p-1234567.html", "1234567", "Solid Tee"],
  ])("reads %s", (text, shop, url, productId, name) => {
    const l = readLink(text)!;
    expect([l.shop.id, l.url, l.productId, l.name]).toEqual([shop, url, productId, name]);
  });
  it("keeps what an unknown shop needs and drops tracking", () => {
    expect(readLink("http://www.store.ph/products/linen-shirt?variant=42&utm_medium=x&fbclid=y#reviews")).toEqual({
      url: "https://www.store.ph/products/linen-shirt?variant=42", shop: { id: "other", name: "store.ph", marketplace: false }, variantId: "42", name: "Linen shirt" });
  });
  it("does not mistake a lookalike for the shop", () => {
    for (const u of ["https://shopee.ph.evil.com/x-i.1.2", "https://notshopee.ph/x-i.1.2"]) expect(readLink(u)!.shop.id).toBe("other");
  });
  it.each(["", "black shirt", "javascript:alert(1)", "https://localhost/a", "https://user:pw@shop.ph/a", "https://shop.ph:8080/a", "https://10.0.0.1/a", "https://[::1]/"])("finds no address in %j", (t) => expect(readLink(t)).toBeNull());
});

describe("marketplaces", () => {
  it("never opens a product page, and follows a short link by redirects only", async () => {
    const w = web({ "https://s.shopee.ph/abc": { status: 301, location: "https://shopee.ph/Boxy-Tee-i.1.2?x=1" } });
    expect(await lookUpProduct("https://s.shopee.ph/abc", w)).toEqual({ result: "not-connected", link: { url: "https://shopee.ph/Boxy-Tee-i.1.2", shop: { id: "shopee", name: "Shopee", marketplace: true }, productId: "1.2", name: "Boxy Tee" } });
    expect(w.asked).toEqual(["https://s.shopee.ph/abc"]);
    const direct = web({});
    await lookUpProduct("https://www.lazada.com.ph/products/a-i1-s2.html", direct);
    expect(direct.asked).toEqual([]);
  });
  it("does not let a short link lead out of the shop, and keeps it", async () => {
    const w = web({ "https://s.shopee.ph/abc": { status: 302, location: "https://evil.com/" } });
    expect(await lookUpProduct("https://s.shopee.ph/abc", w)).toMatchObject({ result: "not-connected", link: { url: "https://s.shopee.ph/abc" } });
    expect(w.asked).toHaveLength(1);
  });
  it("does not open one that another shop redirects to", async () => {
    const w = web({ "https://store.ph/a": { status: 302, location: "https://shopee.ph/a-i.1.2" } });
    expect(await lookUpProduct("https://store.ph/a", w)).toMatchObject({ result: "no-data", why: "refused" });
    expect(w.asked.some((u) => u.includes("shopee"))).toBe(false);
  });
});

describe("other shops", () => {
  const url = "https://store.ph/products/tee";
  const product = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": ["Product"], name: "Boxy &amp; <b>Tee</b>", brand: { name: "Store" }, sku: "T1", image: ["/a.jpg", "https://127.0.0.1/x.jpg"], offers: { "@type": "Offer", price: "1,299.00", priceCurrency: "php", availability: "https://schema.org/InStock" } }] };
  it("reads what the page states, says where it came from, and signs the pictures", async () => {
    const w = web({ [url]: { body: ld(product) } }), a = await lookUpProduct(`${url}?utm_source=x`, w);
    expect(w.asked).toEqual(["https://store.ph/robots.txt", url]);
    if (a.result !== "read") throw new Error(a.result);
    expect(a.product).toMatchObject({ title: "Boxy & Tee", brand: "Store", productId: "T1", price: { amount: 1299, currency: "PHP", from: false }, available: true });
    expect(a.sources).toMatchObject({ title: "page", price: "page", productId: "page", pictures: "page" });
    expect(a.sources).not.toHaveProperty("color");
    expect(a.product.pictures).toHaveLength(1);
    expect(openPictureSrc(new URL(a.product.pictures[0].src, "https://forme.test").searchParams)).toBe("https://store.ph/a.jpg");
  });
  it.each([
    ["robots.txt says no", { "https://store.ph/robots.txt": { body: "User-agent: *\nDisallow: /products/" }, [url]: { body: ld(product) } }, { result: "no-data", why: "robots" }],
    ["robots.txt cannot be read", { "https://store.ph/robots.txt": { status: 503 }, [url]: { body: ld(product) } }, { result: "no-data", why: "robots" }],
    ["the shop refuses", { [url]: { status: 403 } }, { result: "no-data", why: "refused" }],
    ["a login is asked for", { [url]: { status: 302, location: "/login?next=x" } }, { result: "no-data", why: "refused" }],
    ["a challenge is shown", { [url]: { body: "<title>Just a moment...</title>" } }, { result: "no-data", why: "refused" }],
    ["the page has no product", { [url]: { body: "<meta property='og:title' content='News'>" } }, { result: "no-data", why: "none" }],
    ["the product is gone", {}, { result: "gone" }],
    ["it is sent to an address inside", { [url]: { status: 302, location: "https://169.254.169.254/" } }, { result: "no-data" }],
  ] as [string, Record<string, Page>, object][])("stops when %s", async (_, pages, want) => {
    const w = web(pages), a = await lookUpProduct(url, w);
    expect(a).toMatchObject({ ...want, link: { url } });
    expect(w.asked.filter((u) => u === url).length).toBeLessThanOrEqual(1);
    expect(w.asked.some((u) => u.includes("169.254"))).toBe(false);
  });
  it("asks the robots.txt of the site it is redirected to", async () => {
    const w = web({ [url]: { status: 301, location: "https://www.store.com/tee" }, "https://www.store.com/robots.txt": { body: "User-agent: *\nDisallow: /" }, "https://www.store.com/tee": { body: ld(product) } });
    expect(await lookUpProduct(url, w)).toMatchObject({ why: "robots" });
    expect(w.asked).not.toContain("https://www.store.com/tee");
  });
  it("reads variants, and calls the lowest of several prices a starting price", () => {
    const v = (color: string, price: number) => ({ "@type": "Product", sku: color, color, size: "M", image: `https://c.ph/${color}.jpg`, offers: { price, priceCurrency: "PHP" } });
    expect(readProduct(ld({ "@type": "ProductGroup", name: "Tee", hasVariant: [v("Black", 500), v("White", 450)] }))).toMatchObject({ price: { amount: 450, currency: "PHP", from: true }, variants: [{ id: "Black", name: "Black, M", price: 500, picture: "https://c.ph/Black.jpg" }, { id: "White" }] });
  });
  it("takes Open Graph only when it speaks of a product", () => {
    expect(readProduct(`<meta property="og:type" content="product"><meta content="Tee &#39;24" property="og:title"><meta property="product:price:amount" content="450">`)).toMatchObject({ title: "Tee '24", price: { amount: 450 } });
    expect(readProduct(`<meta property="og:title" content="Blog">`)).toBeNull();
  });
  it("keeps shop text plain and doubtful prices out", () => {
    expect(plain("&lt;img src=x onerror=alert(1)&gt;Tee\u202e<script>", 100)).toBe("Tee <script>".replace(" <script>", ""));
    expect(["1299", "1,299.50", "1.299,00", "free", "-5", "0"].map(amount)).toEqual([1299, 1299.5, undefined, undefined, undefined, undefined]);
  });
});

describe("robots.txt", () => {
  const u = (p: string) => new URL(`https://a.ph${p}`);
  it("takes the longest rule, knows * and $, and prefers a group for our name", () => {
    const r = rulesFor("User-agent: x\nUser-agent: *\nDisallow: /a\nAllow: /a/b # yes\nDisallow: /*.json$\n\nUser-agent: other\nDisallow: /");
    expect(["/a/c", "/a/b/c", "/x.json", "/x.jsonp", "/"].map((p) => allows(r, u(p)))).toEqual([false, true, false, true, true]);
    expect(allows(rulesFor("User-agent: *\nAllow: /\nUser-agent: link-preview\nDisallow: /"), u("/z"))).toBe(false);
    expect(allows(rulesFor("User-agent: *\nDisallow:"), u("/z"))).toBe(true);
  });
  it("is not slowed down by a hostile pattern", () => {
    const start = performance.now();
    allows(rulesFor(`User-agent: *\nDisallow: /${"*a".repeat(5000)}$`), u(`/${"a".repeat(2000)}b`));
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe("pictures", () => {
  it("opens only what this server signed, for an hour", async () => {
    const src = pictureSrc("http://cdn.store.ph/a.jpg", "https://store.ph/")!, q = new URL(src, "https://forme.test").searchParams;
    expect(openPictureSrc(q)).toBe("https://cdn.store.ph/a.jpg");
    expect(() => openPictureSrc(q, Date.now() + 3601_000)).toThrow(/expired/);
    q.set("u", "https://cdn.store.ph/b.jpg");
    expect(() => openPictureSrc(q)).toThrow(/expired/);
    expect([pictureSrc("https://localhost/a.jpg", "https://a.ph"), pictureSrc("data:image/png;base64,x", "https://a.ph")]).toEqual([null, null]);
  });
  it("draws the picture again and refuses anything else", async () => {
    const body = await sharp({ create: { width: 40, height: 60, channels: 3, background: "#333" } }).jpeg().toBuffer();
    expect(await fetchPicture("https://c.ph/a.jpg", web({ "https://c.ph/a.jpg": { body } }))).toMatchObject({ mime: "image/webp", width: 40 });
    await expect(fetchPicture("https://c.ph/a.jpg", web({ "https://c.ph/a.jpg": { body: "<svg/>" } }))).rejects.toMatchObject({ status: 415 });
  });
});

describe("pins", () => {
  const info = { title: " ", author_name: "Someone", author_url: "https://www.pinterest.com/someone/", thumbnail_url: "https://i.pinimg.com/236x/a.jpg", thumbnail_width: 236, thumbnail_height: 419 };
  const api = (id: string) => `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(`https://www.pinterest.com/pin/${id}/`)}`;
  it("knows country hosts and short links", () => {
    for (const u of ["https://ph.pinterest.com/pin/1115626138948595787/", "pinterest.com/pin/brown-fit--1115626138948595787", "https://www.pinterest.co.uk/pin/1115626138948595787/?utm=1"]) expect(parsePin(u), u).toEqual({ kind: "pin", id: "1115626138948595787" });
    expect(parsePin("https://pin.it/4abCDef")).toEqual({ kind: "short", url: "https://pin.it/4abCDef" });
    for (const u of ["https://pinterest.com.evil.com/pin/1115626138948595787/", "https://ph.pinterest.com/someone/board/"]) expect(parsePin(u), u).toBeNull();
  });
  it("gives creator, link and preview, and leaves an empty title empty", async () => {
    const w = web({ "https://pin.it/4abCDef": { status: 308, location: "https://api.pinterest.com/url_shortener/4abCDef/redirect/" }, "https://api.pinterest.com/url_shortener/4abCDef/redirect/": { status: 302, location: "https://www.pinterest.com/pin/1115626138948595787/sent/?x=1" }, [api("1115626138948595787")]: { type: "application/json", body: JSON.stringify(info) } });
    expect(await lookUpPin("https://pin.it/4abCDef", w)).toMatchObject({ id: "1115626138948595787", url: "https://www.pinterest.com/pin/1115626138948595787/", title: null, creator: "Someone", creatorUrl: info.author_url, picture: { width: 236, height: 419, src: expect.stringMatching(/^\/api\/shop\/image\?/) } });
    expect(w.asked.some((u) => u.includes("/sent/"))).toBe(false);
  });
  it("says so when the pin is not public", async () => {
    await expect(lookUpPin("https://ph.pinterest.com/pin/1115626138948595787/", web({}))).rejects.toMatchObject({ code: "not_public" });
  });
});

describe("a hostile shop", () => {
  const quick = (what: () => unknown, ms = 400) => { const start = performance.now(); what(); expect(performance.now() - start).toBeLessThan(ms); };
  const u = new URL(`https://a.ph/${"a".repeat(2900)}`);
  it.each([
    ["spaces inside a rule", `User-agent: *\nDisallow: x${" ".repeat(400_000)}y`],
    ["short lines of spaces", `User-agent: *\n${`Disallow: x${" ".repeat(4000)}y\n`.repeat(120)}`],
    ["many names and many rules", `${Array.from({ length: 6400 }, (_, i) => `User-agent: n${i}\n`).join("")}User-agent: *\n${"Disallow: /b\n".repeat(20_000)}`],
    ["rules that almost match", `User-agent: *\n${`Disallow: /*${"a".repeat(100)}b\n`.repeat(4300)}`],
  ])("robots.txt: %s", (_, text) => quick(() => allows(rulesFor(text), u), 1500));
  it.each([
    ["blocks that never close", '<script type="application/ld+json">'.repeat(110_000)],
    ["meta tags that never close", "<meta ".repeat(650_000)],
    ["very many meta tags", '<meta property="og:image" content="a">'.repeat(100_000)],
    ["a tag full of spaces", `<script ${" ".repeat(4_000_000)}`],
    ["ends full of spaces", `<script type="application/ld+json">${`</script${" ".repeat(1000)}x`.repeat(3900)}`],
  ])("page: %s", (_, html) => quick(() => readProduct(html), 1500));
  it("nests offers without end", () => {
    const deep = `${'{"offers":'.repeat(20_000)}{"price":5}${"}".repeat(20_000)}`;
    expect(readProduct(`<script type="application/ld+json">{"@type":"Product","name":"Tee","offers":${deep}}</script>`)).toMatchObject({ title: "Tee", price: undefined });
  });
  it("is not taken for Shopee or Lazada, and the .com hosts are", () => {
    for (const h of ["s.shopee.evil.com", "c.lazada.evil.com", "s.lazada.ph.evil.com"]) expect(readLink(`https://${h}/abc`)!.shop.id, h).toBe("other");
    for (const h of ["s.shopee.com.my", "shopee.com", "s.lazada.com.ph", "www.lazada.com", "shp.ee", "ph.shp.ee"]) expect(readLink(`https://${h}/abc`)!.shop.marketplace, h).toBe(true);
  });
  const counted = () => { const hosts: string[] = []; return { hosts, count: async (h: string) => { hosts.push(h); } }; };
  it("cannot send the picture reader round uncounted, nor to a marketplace", async () => {
    const c = counted(), w = web({ "https://c.ph/a.jpg": { status: 302, location: "https://d.ph/a.jpg" }, "https://d.ph/a.jpg": { status: 302, location: "https://shopee.ph/a.jpg" } });
    await expect(fetchPicture("https://c.ph/a.jpg", { hop: w.hop, count: c.count })).rejects.toMatchObject({ code: "blocked_url" });
    expect(c.hosts).toEqual(["c.ph", "d.ph"]);
    expect(w.asked).toHaveLength(2);
  });
  it("cannot send robots.txt round uncounted, nor to a marketplace", async () => {
    const c = counted(), w = web({ "https://store.ph/robots.txt": { status: 302, location: "https://b.ph/robots.txt" }, "https://b.ph/robots.txt": { status: 302, location: "https://www.lazada.com.ph/robots.txt" } });
    expect(await lookUpProduct("https://store.ph/a", { hop: w.hop, count: c.count })).toMatchObject({ why: "robots" });
    expect(c.hosts).toEqual(["store.ph", "b.ph"]);
    expect(w.asked).toEqual(["https://store.ph/robots.txt", "https://b.ph/robots.txt"]);
  });
  it("gets one deadline for everything", async () => {
    const signals: AbortSignal[] = [], stop = new AbortController();
    const hop: Hop = async (_, o) => { signals.push(o.signal); stop.abort(); return { status: 404, contentType: "", bytes: Buffer.alloc(0) }; };
    await lookUpProduct("https://store.ph/a", { hop, count, signal: stop.signal });
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
});
