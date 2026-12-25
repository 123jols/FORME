"use client";
import { Icon } from "@/components/brand";
import { statusWord } from "@/components/closet/kept";
import { PieceImage } from "@/components/ui/PieceImage";
import type { ClosetItem } from "@/contracts";
import { LAUNDRY_STATES } from "@/data/closet-space";
import { useArrangement, useClosetSpace, useWearing } from "@/state";
import { useClosetDrag } from "./use-closet-drag";

/** picture: large on bare ground. line: a small one beside its name. strip: for the phone, in a row that scrolls sideways. */
export type PieceLayout = "picture" | "line" | "strip";
interface Props { item: ClosetItem; layout: PieceLayout; /** Unit and position, so that others can be dropped before it. */ unitId?: string; at?: number; /** Say where it lies. */ whereabouts?: boolean; big?: boolean }

export function OwnedPiece({ item: c, layout, unitId, at, whereabouts, big }: Props) {
  const { focus, drag, focusItemId } = useClosetSpace();
  const a = useArrangement(), wearing = useWearing().has(c.id), lift = useClosetDrag(layout === "strip");
  const over = drag?.over?.kind === "unit" && drag.over.unitId === unitId && drag.over.at === at && drag.itemId !== c.id;
  const want = statusWord(c);
  const note = [want, wearing && "Wearing", c.laundry !== "clean" && LAUNDRY_STATES.find((s) => s.id === c.laundry)?.name, whereabouts && a.units.find((u) => u.id === a.unitOf[c.id])?.name].filter(Boolean).join(", ");
  const image = { picture: `w-full ${big ? "h-72" : "h-48"}`, line: "h-14 w-12 shrink-0", strip: "mx-auto h-24 w-20" }[layout];
  return (
    <li data-unit={unitId} data-at={at} className={`${over ? "border-ink" : "border-transparent"} ${layout === "strip" ? "w-24 shrink-0 snap-start border-l" : layout === "line" ? "border-t" : `border-l ${big ? "col-span-2" : ""}`}`}>
      <button type="button" data-testid={`owned-${c.id}`} data-laundry={c.laundry} data-status={c.status ?? "owned"} aria-current={focusItemId === c.id || undefined} onClick={() => focus(focusItemId === c.id ? null : c.id)} {...lift(c.id)}
        className={`group w-full text-left transition-opacity dur-control ${layout === "strip" ? "grid touch-pan-x gap-1" : layout === "line" ? "flex min-h-16 touch-pan-y items-center gap-3" : "grid touch-pan-y gap-3"} ${drag?.itemId === c.id ? "opacity-25" : ""}`}>
        <span className={`pointer-events-none relative block ${layout === "line" ? "shrink-0" : ""}`}><PieceImage item={c} className={image} />{want && <Icon name="bag" size={14} className="absolute right-0 top-0" />}</span>
        <span className="grid min-w-0 text-small"><span className={`${layout === "strip" ? "line-clamp-2 whitespace-normal" : "truncate"} decoration-1 underline-offset-4 group-hover:underline group-aria-[current]:underline`}>{c.name}</span>{(note || layout !== "line") && <span className="h-[1.125rem] truncate text-muted">{note}</span>}</span>
      </button>
    </li>
  );
}
