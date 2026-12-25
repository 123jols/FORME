import type { ClosetItem, FabricId, FitId, Occasion, Slot } from "@/contracts";
import { sortItems } from "@/lib/closet-space";
import { colorFamily, type ColorFamily } from "@/lib/color";

export { colorFamily, type ColorFamily };
export interface Filters {
  slot?: Slot; color?: ColorFamily; fit?: FitId; fabric?: FabricId; season?: ClosetItem["season"][number]; occasion?: Occasion; brand?: string; favorite?: boolean;
}
export const COLOR_FAMILIES: { id: ColorFamily; name: string }[] = [
  { id: "light", name: "White and cream" }, { id: "dark", name: "Black and charcoal" }, { id: "neutral", name: "Grey and beige" },
  { id: "warm", name: "Brown, red, yellow" }, { id: "green", name: "Green" }, { id: "blue", name: "Blue" }, { id: "pink", name: "Pink and purple" },
];
export const applyFilters = (items: ClosetItem[], f: Filters): ClosetItem[] => items.filter((c) =>
  (!f.slot || c.slot === f.slot) && (!f.fit || c.fit === f.fit) && (!f.fabric || c.fabric === f.fabric) && (!f.season || c.season.includes(f.season)) &&
  (!f.occasion || c.occasions.includes(f.occasion)) && (!f.brand || c.brand === f.brand) && (!f.favorite || c.favorite) &&
  (!f.color || c.colors.some((x) => colorFamily(x) === f.color)));

/** Light things first, then around the color wheel, the way a tidy wardrobe hangs. */
export const byColor = (items: ClosetItem[]): ClosetItem[] => sortItems(items, "color");
