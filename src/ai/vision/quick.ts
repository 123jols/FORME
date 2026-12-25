"use client";
/** Add Clothes without questions: one photo in, a finished closet item out. Everything it sets can be changed later. */
import type { NewClosetItem } from "@/state";
import { putBlob } from "@/state/blobs";
import { similarShape } from "@/components/scanner/similar";
import type { GarmentDef } from "@/contracts";
import { ProviderError, type RunOptions } from "../providers/types";
import { findGarments } from "../vocab";
import type { View } from "./desk";
import { takePhoto } from "./intake";
import type { Problem } from "./quality";
import { mayRecognise } from "./recognise";
import { openVision, type VisionSession } from "./session";
import type { Kind } from "./traits";

export type QuickStage = "opening" | "cutting" | "recognising";
export interface QuickScan {
  item: NewClosetItem;
  /** false: ask for the category, one tap. `kinds` are the best guesses, best first, possibly none. */ sure: boolean; kinds: Kind[];
  /** false: the background could not be removed. The photo is kept as it is, and cannot be worn. */ cutout: boolean;
  /** worth a quiet line, never a stop */ problems: Problem[];
  /** 16 hex digits; compare with sameLook from ./hash to notice a repeated upload */ hash: string;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The fields that follow from a kind of garment. Use it again when the person corrects the kind. */
export function asKind(kind: Kind, colorName: string): Pick<NewClosetItem, "type" | "category" | "slot" | "name"> {
  return { type: kind.type, category: kind.category, slot: findGarments(kind.type)[0]?.slot ?? "top", name: cap(`${colorName} ${kind.type}`.trim()) };
}
let count = 0;
export async function quickScan(file: File, o: RunOptions & { garments?: GarmentDef[]; vision?: VisionSession; onStep?(s: QuickStage): void; /** The photo without its background, before anything is known about it. */ onCut?(cutout: Blob): void } = {}): Promise<QuickScan> {
  const vision = o.vision ?? openVision(), id = `quick-${++count}`, run = { signal: o.signal, onDownload: o.onDownload };
  try {
    o.onStep?.("opening");
    const photo = await takePhoto(file), view: View = { file: photo, turns: 0, box: [0, 0, 1, 1] }, first = await vision.call("open", [id, view], run);
    o.onStep?.("cutting");
    const cut = await vision.call("cut", [id, view], run);
    if (cut.found && !o.signal?.aborted) o.onCut?.(cut.cutout);
    o.onStep?.("recognising");
    const plain = () => vision.call("read", [id, view, false], { signal: o.signal });
    // Without the model there are still colours and an outline, and the person picks the kind.
    const r = mayRecognise() ? await vision.call("read", [id, view, true], run).catch((e: unknown) => { if (e instanceof ProviderError) return plain(); throw e; }) : await plain();
    const kinds = r.tags ? [...(r.tags.kind ? [r.tags.kind] : []), ...r.tags.others] : [], main = r.tags?.kind ? asKind(r.tags.kind, r.colorName) : { type: "", category: undefined, slot: "top" as const, name: cap(`${r.colorName} piece`.trim()) };
    o.signal?.throwIfAborted();
    const item: NewClosetItem = {
      ...main, colors: r.colors, season: [], occasions: [], imageHash: r.hash, image: await putBlob(cut.found ? cut.cutout : first.photo), original: await putBlob(photo),
      ...(r.fabric ? { fabric: r.fabric } : {}), ...(r.tags?.pattern ? { pattern: r.tags.pattern } : {}), ...(r.tags?.neckline ? { neckline: r.tags.neckline } : {}), ...(r.tags?.sleeve ? { sleeve: r.tags.sleeve } : {}),
    };
    // Shoes and accessories cannot be made from one photo, so the nearest 3D shape stands in, and the screen says so.
    const near = item.slot === "shoes" || item.slot === "accessory" ? similarShape(item, o.garments ?? []) : undefined;
    return { item: near ? { ...item, garmentId: near } : item, sure: !!r.tags?.sure, kinds, cutout: cut.found, problems: [...first.problems, ...(cut.cutOff ? (["cut-off"] as const) : [])], hash: r.hash };
  } finally { if (!o.vision) vision.close(); }
}
