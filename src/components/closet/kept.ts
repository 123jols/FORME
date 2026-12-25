import type { ClosetItem } from "@/contracts";
import { isHidden, isOwned, isWish, statusOf } from "@/lib/owned";

/** Which of the kept things to show. Sent back and archived ones stay out of all of them. */
export type Kept = "all" | "owned" | "wishlist" | "ordered" | "recent" | "favorites";
export const KEPT: { id: Kept; name: string }[] = [
  { id: "all", name: "All" }, { id: "owned", name: "Owned" }, { id: "wishlist", name: "Wishlist" },
  { id: "ordered", name: "Ordered" }, { id: "recent", name: "Recently imported" }, { id: "favorites", name: "Favorites" },
];
export function keep(items: ClosetItem[], show: Kept): ClosetItem[] {
  const seen = items.filter((c) => !isHidden(c));
  if (show === "owned") return seen.filter(isOwned);
  if (show === "wishlist") return seen.filter(isWish);
  if (show === "ordered") return seen.filter((c) => statusOf(c) === "ordered" || statusOf(c) === "delivered");
  if (show === "favorites") return seen.filter((c) => c.favorite);
  if (show === "recent") return seen.filter((c) => c.product).sort((a, b) => (b.product?.importedAt ?? "").localeCompare(a.product?.importedAt ?? "")).slice(0, 24);
  return seen;
}
/** The word beside something that is not the person's own yet. */
export const statusWord = (c: ClosetItem): string | null => {
  const s = statusOf(c);
  return { owned: null, want: "Wanted", considering: "Considering", ordered: "Ordered", delivered: "Delivered", returned: "Returned", unavailable: "No longer sold", archived: "Archived" }[s];
};
