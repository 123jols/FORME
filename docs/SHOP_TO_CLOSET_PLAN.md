# Shop to Closet: build plan
Brief: `docs/SPEC_SHOP_TO_CLOSET.md` (19 sections, 9 tests). It extends My Wardrobe and the scanner; nothing older is dropped. Order: the My Wardrobe slice (drawer, photo, wear, reload) comes first, because this uses the same store, furniture and scanner.

## Decisions
- **An imported product is a `ClosetItem`** with a `status` and a `product`. Same id for its life: drawer, rail, mannequin, saved looks and wear history all survive "Mark as owned". No second kind of thing to store or draw.
- **status**: owned, want, considering, ordered, delivered, returned, unavailable, archived. Missing means owned, so saved data stays valid. Imports start as `want`. Only the user changes it. "Delivered" asks "Move to owned?".
- **Owned only means owned.** One selector (`isOwned`) decides; stylist, "today", smart match, statistics, unlocks and budget all use it. Test each of them.
- **Bag and wishlist are views**, not copies: `inBag` on the item; wishlist = want or considering. Existing WishlistItems are migrated without loss.
- **Where data comes from is part of the data.** Every product field carries its source: `shop` (official feed or the shop's own page data), `link` (read from the address), `screenshot` (read by OCR), `estimate` (vision), `you`. The review screen shows it in plain words. Empty stays empty. A price always has a date and a source; history is appended, never rewritten.
- **Four labels, never mixed**: Original photo · Shown on a similar 3D shape · AI picture · Verified 3D garment. Without a try-on provider the third does not appear.
- **Links, honestly.** (1) Every link: recognise the shop, clean tracking parameters, keep it for ever, read ids and a name only if the address contains them. Short links are followed by redirect only, inside that shop's hosts. (2) Marketplaces (Shopee, Lazada, TikTok Shop, SHEIN): product data only through an official adapter with credentials. We do not fetch their pages. Without credentials the screen goes straight on to "Add a screenshot", with the link kept. (3) Other shops: one request for the one page the user pasted, only if robots.txt allows it, honest generic user agent, reading schema.org Product and Open Graph only. A refusal, login or challenge page ends it: no retry, no disguise. (4) No scraper services.
- **Screenshot is the main road for Shopee**, so it must be excellent: local OCR (tesseract.js or better, language data served by us), product picture found and cropped, crop adjustable, price and name read, several screenshots per product, several products per batch. The full screenshot and the raw text are dropped after confirmation; only the crop and confirmed fields are kept. Names, addresses, chat and order numbers are never stored.
- **Sizes**: pure functions in `src/lib/sizing.ts`. Flat width × 2 = circumference, and the user confirms which one the chart means. cm and inch. Explains in words ("Closer through the chest"), says "Not enough information" when so, never promises a fit.
- **Bulk import** uses the real states of section 15 and no percentages. Runs one at a time on the device, can be cancelled and retried, survives reload.
- **Share to FORME**: `share_target` in the manifest, POST with files, handled by the service worker so files stay on the device. Android puts the link inside `text`. Installed PWAs in browsers that support it only; elsewhere the paste field, screenshot and manual entry are offered with no dead button.
- **Look**: a white editorial sheet in the studio. One field, one line of text, thin icons, no product cards, no orange, no badges beyond a small bag mark on things not yet owned.
- Nothing is ever bought. "Open original shop" opens the kept link in a new tab. Fixtures with example prices live in tests only.

## Shops (research 25 Dec 2026; third-party sources unless noted, so confirm in the shop's own portal before connecting)
| Shop | Permitted data | State now |
|---|---|---|
| Shopee PH | Affiliate Open API; credentials come from the affiliate dashboard (affiliate.shopee.ph) after approval. PH endpoint and fields not confirmed | adapter, not connected |
| Lazada PH | affiliate programme; official product API terms not confirmed | adapter, not connected |
| TikTok Shop | Affiliate APIs exist (official blog); PH product search not confirmed | adapter, not connected |
| Zalora PH | affiliate product feed (Zalora's partner page), and feeds through Involve Asia | feed adapter, not connected |
| Adidas PH and others | possibly an Involve Asia feed | feed adapter, not connected |
| SHEIN | nothing official found | link and screenshot |
| Uniqlo, Zara, H&M, Nike, local and independent shops | page data if robots.txt allows | generic page reader, else screenshot |
An adapter is written against documentation its author has really read. If the documentation cannot be read, ship the interface and "Not connected", not guessed endpoints. Never mark one as working without a live call.

## Contracts (architect, right after the closet store)
`ItemStatus`; `ProductInfo { url, shopId, productId?, title?, brand?, seller?, currency, prices: PricePoint[], variants: ProductVariant[], variantId?, sizeChart?, images: BlobRef[], sources: Partial<Record<field, FieldSource>>, checkedAt? }`; `PricePoint { amount, at, source }`; `ProductVariant { id, name, hex?, image?, print?, price?, available? }`; `SizeChart { unit, measure: "flat" | "around", rows }`; `ImportJob { id, state, files, draft?, error? }`; ClosetItem gains `status`, `product`, `inBag`. Preferred storage per category is remembered in the layout. Store: `src/state/shop.ts` (import flow, bag, jobs) and pure logic in `src/lib/shop/`: compatibility (real distinct outfits with owned things, not a multiplied number), similar owned items, bag totals (owned 0, unknown shipping stays unknown), five Try Before Buying looks, budget.

## Who
| Agent | Part |
|---|---|
| 1 architect | contracts, `src/state/shop.ts`, `src/lib/shop/`, `src/lib/sizing.ts`, migration, isOwned everywhere, tests |
| 2 creative | designs and builds `src/components/shop/` and `src/app/shop`: Import Product sheet, review, crop and choose garment, variants, storage picker, bag, Try Before Buying, size assistant, bulk list |
| 3 frontend | "Import Product" entry points in studio, wardrobe, drawers, shelves, cabinet, tray; status mark and filters in My Wardrobe |
| 4, 4b, 5 | nothing new now: rail arrival with neighbours moving apart (4), miniature of the closet for the storage picker (4b), variant colour and print on the material (5) |
| 6 AI | `src/ai/shop/`: screenshot reading, product crop, field extraction, size chart reading, QR, bulk job runner |
| 7 backend | `src/server/shop/`: shop recognition, link cleaning, page reader, adapters, image fetch; tables of section 16 with row security; share target and service worker part |
| 8 motion | import sequence of section 07 as pure functions |
| 9 security | reviews the page reader and share target before they are called done: SSRF, size and time limits, robots, stored text from shops shown as plain text only, `https:` links only |
| 10 QA | the nine tests of section 18, desktop and phone, with self-made screenshot fixtures (no real shop's artwork) |
