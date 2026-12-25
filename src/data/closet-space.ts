/** Furniture, labels and starting layout of My Wardrobe. */
import type { ClosetFinish, ClosetSort, ItemView, LaundryState, StorageKind, StorageUnit, WardrobeLayout } from "@/contracts";

interface Named<T> { id: T; name: string }
export const FINISHES_CLOSET: Named<ClosetFinish>[] = [
  { id: "white", name: "Matte white" }, { id: "oak", name: "Natural oak" }, { id: "walnut", name: "Dark walnut" },
  { id: "aluminium", name: "Brushed aluminium" }, { id: "graphite", name: "Dark graphite" },
];
export const STORAGE_KINDS: (Named<StorageKind> & { capacity: number; /** phrase for STEP 5 of the scanner */ action: string })[] = [
  { id: "rail", name: "Rail", capacity: 24, action: "Hang on rack" }, { id: "drawer", name: "Drawer", capacity: 24, action: "Fold into drawer" },
  { id: "shelf", name: "Shelf", capacity: 24, action: "Place on shelf" }, { id: "cabinet", name: "Shoe cabinet", capacity: 12, action: "Store in cabinet" },
  { id: "tray", name: "Accessory tray", capacity: 18, action: "Lay in tray" }, { id: "bag", name: "Bag shelf", capacity: 6, action: "Place on bag shelf" },
  { id: "basket", name: "Laundry basket", capacity: 20, action: "Add to laundry" }, { id: "favorites", name: "Favorites", capacity: 24, action: "Add to favorites" },
];
export const LAUNDRY_STATES: Named<LaundryState>[] = [
  { id: "clean", name: "Clean" }, { id: "worn", name: "Worn" }, { id: "laundry", name: "In laundry" },
  { id: "washing", name: "Washing" }, { id: "drying", name: "Drying" }, { id: "ready", name: "Ready to store" },
];
export const CLOSET_SORTS: Named<ClosetSort>[] = [
  { id: "manual", name: "My order" }, { id: "color", name: "Color" }, { id: "category", name: "Category" }, { id: "added", name: "Date added" },
  { id: "most-worn", name: "Most worn" }, { id: "least-worn", name: "Least worn" }, { id: "favorite", name: "Favorites" }, { id: "brand", name: "Brand" }, { id: "occasion", name: "Occasion" },
];
export const ITEM_VIEWS: Named<ItemView>[] = [
  { id: "flat", name: "Flat lay" }, { id: "hanging", name: "Hanging" }, { id: "ghost", name: "Ghost mannequin" }, { id: "mannequin", name: "My mannequin" },
];

const START: [string, StorageKind, string][] = [
  ["rail-1", "rail", "Rail"], ["drawer-1", "drawer", "Everyday T-Shirts"], ["drawer-2", "drawer", "Shirts"], ["drawer-3", "drawer", "Shorts"],
  ["drawer-4", "drawer", "Jeans and Trousers"], ["drawer-5", "drawer", "Sportswear"], ["drawer-6", "drawer", "Personal Essentials"],
  ["shelf-1", "shelf", "Knitwear and Hoodies"], ["shelf-2", "shelf", "Shelf"], ["cabinet-1", "cabinet", "Shoes"], ["tray-1", "tray", "Accessories"],
  ["bag-1", "bag", "Bags"], ["basket-1", "basket", "Laundry"], ["favorites-1", "favorites", "Favorites"],
];
export const capacityOf = (k: StorageKind) => STORAGE_KINDS.find((x) => x.id === k)?.capacity ?? 24;
/** Fixed ids: two devices that start from this layout mean the same drawer. The epoch lets any real arrangement win. */
export const DEFAULT_LAYOUT: WardrobeLayout = {
  finish: "white", remindAfterDays: null, updatedAt: "1970-01-01T00:00:00.000Z",
  units: START.map(([id, kind, name], order): StorageUnit => ({ id, kind, name, order, capacity: capacityOf(kind) })),
};
