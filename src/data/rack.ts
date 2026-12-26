/** The choices under "What do you want to wear today?", in the order of the list, with their words for an empty rack. */
import type { ClothesCategory, RackCategory } from "@/contracts";

export interface RackCategoryInfo { id: RackCategory; name: string; /** Shown when nothing hangs there. */ empty: string; /** The one action. null: adding clothes does not help here. */ add: string | null }
export const RACK_CATEGORIES: RackCategoryInfo[] = [
  { id: "all", name: "All Clothes", empty: "No clothes yet.", add: "Add Your First Piece" },
  { id: "shirts", name: "Shirts", empty: "No shirts yet.", add: "Add Your First Shirt" },
  { id: "pants", name: "Pants", empty: "No pants yet.", add: "Add Your First Pair" },
  { id: "hoodies", name: "Hoodies", empty: "No hoodies yet.", add: "Add Your First Hoodie" },
  { id: "jackets", name: "Jackets", empty: "No jackets yet.", add: "Add Your First Jacket" },
  { id: "shorts", name: "Shorts", empty: "No shorts yet.", add: "Add Your First Pair" },
  { id: "dresses", name: "Dresses", empty: "No dresses yet.", add: "Add Your First Dress" },
  { id: "shoes", name: "Shoes", empty: "No shoes yet.", add: "Add Your First Shoes" },
  { id: "accessories", name: "Accessories", empty: "No accessories yet.", add: "Add Your First Accessory" },
  { id: "outfits", name: "Full Outfits", empty: "No saved outfits yet.", add: null },
  { id: "favorites", name: "Favorites", empty: "No favorites yet.", add: null },
];
/** The list on the rack. The others are reached from saved looks and old links; dresses only when there are any. */
export const RACK_MENU: RackCategory[] = ["shirts", "pants", "hoodies", "jackets", "shorts", "dresses", "shoes", "accessories", "favorites"];
/** What a piece can be corrected to. */
export const CLOTHES_CATEGORIES = RACK_CATEGORIES.filter((c): c is RackCategoryInfo & { id: ClothesCategory } => c.id !== "all" && c.id !== "outfits" && c.id !== "favorites");
