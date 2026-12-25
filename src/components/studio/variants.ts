/** The second look of a comparison, made from the first one by plain rules. Null when the clothes at hand do not allow it. */
import type { ClosetItem, GarmentDef, Outfit, OutfitItem } from "@/contracts";
import { preferOwned } from "@/lib/budget";
import { itemColor, itemsKey, makeItem, patchItem, sortLayers, wear, type GarmentIndex } from "@/lib/outfit";
import { choices, completeLook } from "@/lib/smart";

export type CompareMode = "looks" | "edited" | "fit" | "color" | "back" | "night" | "owned" | "budget";
export const COMPARE_MODES: { id: CompareMode; name: string; names: [string, string] }[] = [
  { id: "looks", name: "Two looks", names: ["", ""] }, { id: "edited", name: "Before and after", names: ["Before", "Now"] },
  { id: "fit", name: "Regular and oversized", names: ["Regular", "Oversized"] }, { id: "color", name: "Colors", names: ["Now", "Other colors"] },
  { id: "back", name: "Front and back", names: ["Front", "Back"] }, { id: "night", name: "Day and night", names: ["Day", "Night"] },
  { id: "owned", name: "New and owned", names: ["To buy", "From your closet"] }, { id: "budget", name: "Budget and premium", names: ["Lower cost", "Higher cost"] },
];
interface Around { byId: GarmentIndex; garments: GarmentDef[]; closet: ClosetItem[] }
export type Pair = [Outfit, Outfit];

const withFit = (o: Outfit, fit: OutfitItem["fit"], byId: GarmentIndex): Outfit => ({ ...o, items: o.items.map((i) => (byId[i.garmentId]?.fits.includes(fit) ? { ...i, fit } : i)) });
/** Every place on the body filled with the cheapest or dearest kind of garment, by the catalogue's estimates. */
function byCost(o: Outfit, dear: boolean, { byId, garments }: Around): Outfit {
  let items = o.items;
  for (const i of o.items) {
    const g = byId[i.garmentId];
    if (!g || i.locked) continue;
    const rank = (x: GarmentDef) => (x.estimatePHP[0] + x.estimatePHP[1]) * (dear ? -1 : 1);
    const best = garments.filter((x) => x.glb !== null && x.slot === g.slot && x.zone === g.zone).sort((a, b) => rank(a) - rank(b))[0];
    if (best && best.id !== g.id) items = wear(items, best, byId, makeItem(best));
  }
  return { ...o, items: sortLayers(items, byId) };
}

export function pairFor(mode: Exclude<CompareMode, "looks">, now: Outfit, before: Outfit | null, a: Around): Pair | null {
  const { byId } = a, differ = (p: Pair): Pair | null => (itemsKey(p[0].items) === itemsKey(p[1].items) ? null : p);
  switch (mode) {
    case "edited": return before && differ([before, now]);
    case "fit": return differ([withFit(now, "regular", byId), withFit(now, "oversized", byId)]);
    case "back": return [now, now];
    case "color": return differ([now, now.items.reduce<Outfit>((o, i) => {
      const g = byId[i.garmentId], shown = g && itemColor(i, g).hex.toLowerCase(), other = !i.locked && g?.slot !== "shoes" && g?.slot !== "accessory" && g?.colors.find((c) => c.hex.toLowerCase() !== shown);
      return g && other ? { ...o, items: patchItem(o.items, i.garmentId, { colorId: other.id, hex: undefined }, g) } : o;
    }, now)]);
    case "night": {
      const anchor = now.items.find((i) => byId[i.garmentId]?.slot === "bottom") ?? now.items.find((i) => byId[i.garmentId]?.slot === "top");
      const best = anchor && completeLook(now.items, anchor, choices(a.garments, a.closet), byId, { count: 1, conditions: { feels: 26, humidity: 70, rain: 0, night: true, occasion: "night" } })[0];
      return best ? [now, { ...now, items: best.items }] : null;
    }
    case "owned": return differ([{ ...now, items: now.items.map((i) => (i.closetItemId && byId[i.garmentId] ? makeItem(byId[i.garmentId], { fit: i.fit }) : i)) }, preferOwned(now, a.closet)]);
    case "budget": return differ([byCost(now, false, a), byCost(now, true, a)]);
  }
}

/** The other look with the most finished pieces, for a first comparison. Empty when none can be worn. */
export function suggest(looks: Outfit[], now: Outfit, byId: GarmentIndex): string[] {
  const share = (o: Outfit) => o.items.filter((i) => byId[i.garmentId]?.glb).length / Math.max(1, o.items.length);
  const best = looks.filter((l) => l.id !== now.id && itemsKey(l.items) !== itemsKey(now.items) && share(l) > 0).sort((a, b) => share(b) - share(a))[0];
  return best ? [best.id] : [];
}
