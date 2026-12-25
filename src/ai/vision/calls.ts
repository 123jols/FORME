/** What the page may ask the photo desk for. */
import type { FabricId, Slot } from "@/contracts";
import type { Desk } from "./desk";
import type { PrintFind } from "./print";
import type { Tags } from "./suggest";

export interface Reading { colors: string[]; colorName: string; hash: string; print: PrintFind; tags: Tags | null; slot?: Slot; fabric?: FabricId }
export type CallName = keyof Desk;
export type CallArgs<K extends CallName> = Parameters<Desk[K]>;
export type CallResult<K extends CallName> = Awaited<ReturnType<Desk[K]>>;
