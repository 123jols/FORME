import type { Collection } from "@/contracts";

const AT = "2026-01-01T00:00:00.000Z";
const c = (id: string, name: string, looks: (number | string)[]): Collection => {
  const lookIds = looks.map((n) => (typeof n === "string" ? n : `starter-00${n}`));
  return { id: `forme-${id}`, name, lookIds, coverLookId: lookIds[0], createdAt: AT, updatedAt: AT };
};
/** FORME's own collections of starter looks. Read-only: copy one into the library to change it. */
export const STARTER_COLLECTIONS: Collection[] = [
  c("streetwear", "Japanese Streetwear", [2, 4, 6, "green-33"]), c("quiet", "Quiet Luxury", [5, 8, 1]),
  c("cebu", "Cebu Summer", [7, 5]), c("monochrome", "Monochrome", [3, 6]),
];
/** Name suggestions when making a new collection. */
export const COLLECTION_NAMES = [
  "Daily Rotation", "University", "Date Night", "Quiet Luxury", "Japanese Streetwear", "Cebu Summer", "Travel", "Monochrome", "Formal", "Wishlist",
];
