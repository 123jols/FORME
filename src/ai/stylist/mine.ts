import type { ClosetItem, OutfitItem } from "@/contracts";
import { isOwned } from "@/lib/owned";

/** Whether an outfit item really belongs to the person. A closet link alone proves nothing: it may be something they only want. */
export function ownership(closet: ClosetItem[]): (i: Pick<OutfitItem, "closetItemId">) => boolean {
  const ids = new Set(closet.filter(isOwned).map((c) => c.id));
  return (i) => i.closetItemId !== undefined && ids.has(i.closetItemId);
}
