/** The choices under "What do you want to wear today?", in the order of the list, with their words for an empty rack. */
import type { ClothesCategory, RackCategory } from "@/contracts";

export interface RackCategoryInfo { id: RackCategory; name: string; /** Shown when nothing hangs there. */ empty: string; /** The one action. null: adding clothes does not help here. */ add: string | null }
export const RACK_CATEGORIES: RackCategoryInfo[] = [
  { id: "all", name: "All Clothes", empty: "No clothes yet.", add: "Add Your First Piece" },
  { id: "shirts", name: "Shirts", empty: "No shirts yet.", add: "Add Your First Shirt" },
  { id: "blouses", name: "Blouses", empty: "No blouses yet.", add: "Add Your First Blouse" },
  { id: "pants", name: "Pants", empty: "No pants yet.", add: "Add Your First Pair" },
  { id: "jeans", name: "Jeans", empty: "No jeans yet.", add: "Add Your First Pair" },
  { id: "hoodies", name: "Hoodies", empty: "No hoodies yet.", add: "Add Your First Hoodie" },
  { id: "jackets", name: "Jackets", empty: "No jackets yet.", add: "Add Your First Jacket" },
  { id: "shorts", name: "Shorts", empty: "No shorts yet.", add: "Add Your First Pair" },
  { id: "skirts", name: "Skirts", empty: "No skirts yet.", add: "Add Your First Skirt" },
  { id: "dresses", name: "Dresses", empty: "No dresses yet.", add: "Add Your First Dress" },
  { id: "shoes", name: "Shoes", empty: "No shoes yet.", add: "Add Your First Shoes" },
  { id: "bags", name: "Bags", empty: "No bags yet.", add: "Add Your First Bag" },
  { id: "accessories", name: "Accessories", empty: "No accessories yet.", add: "Add Your First Accessory" },
  { id: "outfits", name: "Full Outfits", empty: "No saved outfits yet.", add: null },
  { id: "favorites", name: "Favorites", empty: "No favorites yet.", add: null },
];
/** Always in the list on the rack. Which others join them is decided by rackMenu in lib/rack.ts. */
export const MAIN_CATEGORIES: RackCategory[] = ["shirts", "pants", "hoodies", "jackets", "shorts", "shoes", "accessories", "favorites"];
/** What a piece can be corrected to. */
export const CLOTHES_CATEGORIES = RACK_CATEGORIES.filter((c): c is RackCategoryInfo & { id: ClothesCategory } => c.id !== "all" && c.id !== "outfits" && c.id !== "favorites");
