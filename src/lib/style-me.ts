/** STYLE ME: Casual, Smart Casual and Streetwear from the user's own clean clothes. Local rules, no AI. */
import type { ClosetItem, OutfitItem } from "@/contracts";
import { familiesOf, type Family } from "@/ai/vocab";
import { isHidden, isOwned } from "./owned";
import type { GarmentIndex } from "./outfit";
import { wearToday, type Mood, type TodayAnswer, type TodayLook, type TodayOptions } from "./today";

export type StyleId = "casual" | "smart" | "streetwear";
const STREET: Family[] = ["hoodie", "sweatshirt", "cargo", "sneakers", "jeans", "bomber", "joggers", "tee"];
const isStreet = (c: ClosetItem) => c.fit === "oversized" || c.fit === "extra" || familiesOf(`${c.type} ${c.category ?? ""}`).some((f) => STREET.includes(f));
export const STYLES: Mood<StyleId>[] = [
  { id: "casual", name: "Casual", score: (x) => -Math.abs(x.formal - 0.9) * 0.14 },
  { id: "smart", name: "Smart Casual", score: (x) => -Math.abs(x.formal - 2.4) * 0.2 },
  { id: "streetwear", name: "Streetwear", score: (x) => (x.things.filter(isStreet).length / x.things.length) * 0.3 - Math.max(0, x.formal - 1.5) * 0.1 },
];
export interface StyleMeLook extends TodayLook<StyleId> { /** Closet ids in it that are not owned yet. Mark them. */ wanted: string[] }
export interface StyleMeAnswer extends Omit<TodayAnswer<StyleId>, "looks"> { looks: StyleMeLook[] }
/** `keep`: closet ids that must be in every look. Something not owned yet is only used when it is kept. */
export function styleMe(closet: ClosetItem[], byId: GarmentIndex, o: Omit<TodayOptions, "anchorIds" | "allowIds"> & { keep?: string[]; current?: OutfitItem[] } = {}): StyleMeAnswer {
  const keep = [...new Set([...(o.keep ?? []), ...(o.current ?? []).flatMap((i) => (i.locked && i.closetItemId ? [i.closetItemId] : []))])].filter((id) => closet.some((c) => c.id === id && !isHidden(c)));
  const r = wearToday(closet, byId, { ...o, anchorIds: keep, allowIds: keep }, STYLES), wanted = new Set(closet.filter((c) => !isOwned(c)).map((c) => c.id));
  return { ...r, looks: r.looks.map((l) => ({ ...l, wanted: l.itemIds.filter((id) => wanted.has(id)) })) };
}
