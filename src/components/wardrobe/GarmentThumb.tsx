import Image from "next/image";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { itemColor, makeItem } from "@/lib/outfit";

/** A cut-out on bare ground. Without a picture yet, the name and the real color, never a placeholder drawing. */
export function GarmentThumb({ garment, item, className = "" }: { garment: GarmentDef; item?: OutfitItem; className?: string }) {
  if (garment.thumb) return <span className={`relative block ${className}`}><Image src={garment.thumb} alt="" fill draggable={false} sizes="(max-width: 767px) 40vw, 260px" className="object-contain" /></span>;
  return (
    <span className={`flex flex-col justify-end gap-2 ${className}`}>
      <span className="flex-1 border border-line" style={{ background: itemColor(item ?? makeItem(garment), garment).hex }} />
    </span>
  );
}
