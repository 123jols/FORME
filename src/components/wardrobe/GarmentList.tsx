"use client";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { itemColor } from "@/lib/outfit";
import { useWardrobe } from "@/state";
import { GarmentThumb } from "./GarmentThumb";
import { useDragToWear } from "./use-drag-to-wear";

interface Props { rail: GarmentDef[]; worn: OutfitItem[]; onFocus(id: string): void; layout: "grid" | "strip" }

/** Every piece as a real button: the compact display, the phone's strip, and the way in without WebGL. */
export function GarmentList({ rail, worn, onFocus, layout }: Props) {
  const { focusId, tried, drag } = useWardrobe();
  const lift = useDragToWear();
  const strip = layout === "strip";
  return (
    <ul className={strip ? "flex snap-x gap-4 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none]" : "grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3"}>
      {rail.map((g) => {
        const wornItem = worn.find((i) => i.garmentId === g.id), item = tried[g.id] ?? wornItem;
        return (
          <li key={g.id} className={strip ? "shrink-0 snap-center" : undefined}>
            <button type="button" data-testid={`garment-${g.id}`} aria-pressed={!!wornItem} aria-current={focusId === g.id || undefined} onClick={() => onFocus(g.id)} {...lift(g.id)}
              className={`group grid w-full gap-2 text-left transition-opacity dur-control ${strip ? "touch-pan-x" : "touch-pan-y"} ${drag?.garmentId === g.id ? "opacity-25" : focusId && focusId !== g.id ? "opacity-60 hover:opacity-100" : ""}`}>
              <GarmentThumb garment={g} item={item} className={strip ? "h-24 w-20" : "h-48 w-full xl:h-60"} />
              <span className={strip ? "sr-only" : "garment-label"}>{g.name}<span className="block text-muted">{wornItem ? "Wearing" : item ? itemColor(item, g).name : null}</span></span>
              {strip && <span aria-hidden className="mx-auto h-px w-8 bg-ink opacity-0 group-aria-[current]:opacity-100" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
