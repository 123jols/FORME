/** Plain words for every state of a product. Nothing here promises what FORME does not know. */
import type { FieldSource, ImportState, ItemStatus, PricePoint, ProductField, ProductInfo } from "@/contracts";
import { formatPHP } from "@/lib/units";

export const SOURCE_WORDS: Record<FieldSource, string> = {
  shop: "From the shop", link: "From the link", screenshot: "From your screenshot", estimate: "Estimated from the picture", you: "Entered by you",
};
export const STATE_WORDS: Record<ImportState, string> = {
  queued: "Waiting", reading: "Reading the screenshot", identifying: "Looking for the garment", cutout: "Cutting it out", matching: "Finding the closest 3D shape",
  preview: "Preparing the preview", ready: "Ready to check", failed: "Did not work", cancelled: "Stopped",
};
export const isWorking = (s: ImportState) => s !== "ready" && s !== "failed" && s !== "cancelled";
export const STATUSES: { id: ItemStatus; name: string }[] = [
  { id: "want", name: "Want to buy" }, { id: "considering", name: "Considering" }, { id: "ordered", name: "Ordered" }, { id: "delivered", name: "Delivered" },
  { id: "owned", name: "Owned" }, { id: "returned", name: "Returned" }, { id: "unavailable", name: "No longer sold" }, { id: "archived", name: "Archived" },
];
/** Why a link brought no product. Each ends with what to do now. */
export const linkWords = (why: string, shop: string): string => ({
  "not-connected": `${shop} is not connected to FORME, so only the link was kept. A screenshot of the product page has everything else.`,
  gone: `${shop} says this product is no longer there. The link is kept, and a screenshot still works if you have one.`,
  none: `${shop} does not describe the product in a way FORME can read. The link is kept. Add a screenshot instead.`,
  refused: `${shop} did not let FORME open the page. The link is kept. Add a screenshot instead.`,
  robots: `${shop} asks programs not to read its pages, so FORME did not. The link is kept. Add a screenshot instead.`,
  unreachable: `${shop} did not answer. The link is kept. Try again later or add a screenshot.`,
}[why] ?? `The link to ${shop} is kept. Add a screenshot of the product page for the rest.`);

const day = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short" });
export const money = (amount: number, currency = "PHP") => (currency === "PHP" ? formatPHP(amount) : new Intl.NumberFormat("en-PH", { style: "currency", currency }).format(amount));
/** "From your screenshot, 25 Dec" */
export const seenWords = (p: Pick<PricePoint, "source" | "at">) => `${SOURCE_WORDS[p.source]}, ${day.format(new Date(p.at))}`;
/** Sources as short phrases for the details form. What the person typed needs no note. */
export const sourceNotes = (s: ProductInfo["sources"]): Partial<Record<ProductField, string>> =>
  Object.fromEntries(Object.entries(s).flatMap(([k, v]) => (v && v !== "you" ? [[k, SOURCE_WORDS[v]]] : [])));
/** "₱1,299.50" -> 1299.5. null: nothing usable was typed. */
export function readAmount(text: string): number | null {
  const n = Number(text.replace(/[^\d.]/g, ""));
  return /\d/.test(text) && Number.isFinite(n) && n < 1e8 ? n : null;
}
/** Only a web address may become a link. */
export const shopHref = (url: string | undefined): string | null => { try { const u = new URL(url ?? ""); return u.protocol === "https:" ? u.href : null; } catch { return null; } };
