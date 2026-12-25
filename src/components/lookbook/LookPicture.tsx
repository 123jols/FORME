"use client";
import Image from "next/image";
import type { Outfit, SavedLook } from "@/contracts";
import { SLOTS } from "@/data/studio";
import { itemColor } from "@/lib/outfit";
import { useBlobUrl, useGarments } from "@/state";
import { STARTER_IMAGES } from "./starter-images";

const SHARE = { outerwear: 4, top: 3, bottom: 5, shoes: 1, accessory: 0 } as const;

/** The studio's picture of a look. Without one, its real colors from shoulders to shoes, never a stand-in photo. */
export function LookPicture({ look, className = "", sizes = "(max-width: 767px) 60vw, 360px" }: { look: Outfit | SavedLook; className?: string; sizes?: string }) {
  const url = useBlobUrl("thumb" in look ? look.thumb : undefined);
  const { byId } = useGarments();
  const starter = STARTER_IMAGES[look.id];
  if (url) return (
    // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
    <img src={url} alt="" draggable={false} className={`block object-cover ${className}`} />
  );
  if (starter) return <span className={`relative block ${className}`}><Image src={starter} alt="" fill sizes={sizes} className="object-cover" /></span>;
  const bands = SLOTS.flatMap((s) => look.items.flatMap((i) => { const g = byId[i.garmentId]; return g?.slot === s.id && SHARE[s.id] ? [{ id: i.garmentId, hex: itemColor(i, g).hex, share: SHARE[s.id] }] : []; }));
  return <span aria-hidden className={`flex items-stretch justify-center py-[8%] ${className}`}><span className="flex w-1/4 max-w-14 flex-col">{bands.map((b) => <span key={b.id} style={{ background: b.hex, flexGrow: b.share }} />)}</span></span>;
}
