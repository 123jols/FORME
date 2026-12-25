/** The one place that decides whether a thing really belongs to the user. Everything "owned only" goes through here. */
import type { ClosetItem, ItemStatus } from "@/contracts";

type Has = Pick<ClosetItem, "status">;
/** Saved before there were statuses: the closet only held owned things then. */
export const statusOf = (c: Has): ItemStatus => c.status ?? "owned";
export const isOwned = (c: Has): boolean => statusOf(c) === "owned";
/** Owned and clean, so it may be offered in an outfit. */
export const isAvailable = (c: Has & Pick<ClosetItem, "laundry">): boolean => isOwned(c) && c.laundry === "clean";
export const isWish = (c: Has): boolean => statusOf(c) === "want" || statusOf(c) === "considering";
/** A test piece. It can do what an owned thing can, but it cost nothing and its wears are not real. */
export const isSample = (c: Pick<ClosetItem, "sample">): boolean => c.sample !== undefined;
/** Sent back or put aside: kept, with its looks and history, but shown nowhere unless asked for. */
export const isHidden = (c: Has): boolean => statusOf(c) === "returned" || statusOf(c) === "archived";
