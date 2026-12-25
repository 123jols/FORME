"use client";
import { PieceImage } from "@/components/ui/PieceImage";
import type { ClosetItem } from "@/contracts";
import { LAUNDRY_STATES } from "@/data/closet-space";
import { costPerWear } from "@/lib/budget";
import { formatPHP } from "@/lib/units";
import { byColor } from "./filter";
import { statusWord } from "./kept";

interface Props { items: ClosetItem[]; onOpen(id: string): void }
const state = (c: ClosetItem) => statusWord(c) ?? (c.laundry === "clean" ? null : LAUNDRY_STATES.find((s) => s.id === c.laundry)?.name ?? null);

/** Uneven sizes on bare ground, like a page of a catalogue: every fifth piece takes the room of four. */
export function EditorialView({ items, onOpen }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4 md:gap-x-8 md:gap-y-14">
      {items.map((c, i) => {
        const big = i % 5 === 0;
        return (
          <li key={c.id} className={big ? "col-span-2 row-span-2" : undefined}>
            <button type="button" data-testid={`closet-item-${c.id}`} onClick={() => onOpen(c.id)} className="grid w-full gap-3 text-left">
              <PieceImage item={c} className={`w-full ${big ? "h-[26rem] md:h-[34rem]" : "h-44 md:h-52"}`} />
              <span className="garment-label">{c.name}<span className="block text-muted">{[c.brand, state(c)].filter(Boolean).join(", ")}</span></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Hangs from one steel bar. Scrolls sideways; shoes and accessories sit on the floor below. */
export function RackView({ items, onOpen }: Props) {
  const hangs = items.filter((c) => c.slot !== "shoes" && c.slot !== "accessory"), rests = items.filter((c) => c.slot === "shoes" || c.slot === "accessory");
  const row = (list: ClosetItem[], hanging: boolean) => list.length > 0 && (
    <ul className={`flex overflow-x-auto overscroll-x-contain px-gutter ${hanging ? "border-t-2 border-line-strong" : "items-end rule-b"}`}>
      {list.map((c) => (
        <li key={c.id} className={hanging ? "-mr-12 shrink-0 transition-[margin] dur-control last:mr-0 focus-within:mr-0 hover:mr-0 md:-mr-20" : "mr-8 shrink-0"}>
          <button type="button" data-testid={`closet-item-${c.id}`} onClick={() => onOpen(c.id)} className="grid justify-items-center gap-2 pb-3">
            {hanging && <span aria-hidden className="h-5 w-px bg-line-strong" />}
            <PieceImage item={c} className={hanging ? "h-72 w-44 md:h-96 md:w-64" : "h-24 w-32"} />
            <span className="garment-label max-w-32 text-center">{c.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  return <div className="-mx-gutter grid gap-8">{row(hangs, true)}{row(rests, false)}</div>;
}

export function ListView({ items, onOpen }: Props) {
  return (
    <ul className="rule-t">
      {items.map((c) => {
        const cost = costPerWear(c);
        return (
          <li key={c.id} className="rule-b">
            <button type="button" data-testid={`closet-item-${c.id}`} onClick={() => onOpen(c.id)} className="grid min-h-14 w-full grid-cols-[40px_1fr_auto] items-center gap-4 text-left text-small md:grid-cols-[40px_2fr_1fr_1fr_1fr]">
              <PieceImage item={c} className="h-11 w-10" />
              <span>{c.name}</span>
              <span className="hidden text-muted md:block">{c.brand}</span>
              <span className="hidden text-muted md:block">{state(c) ?? "Clean"}</span>
              <span className="measure text-right">{c.worn.length} worn<span className="block text-muted">{cost !== null && `${formatPHP(cost)} each`}</span></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** One continuous band from white to black. */
export function ColorView({ items, onOpen }: Props) {
  return (
    <ul className="flex h-[60vh] min-h-96 overflow-x-auto">
      {byColor(items).map((c) => (
        <li key={c.id} className="min-w-14 flex-1">
          <button type="button" data-testid={`closet-item-${c.id}`} onClick={() => onOpen(c.id)} className="flex size-full flex-col gap-3 text-left -outline-offset-4">
            <span className="flex w-full flex-1 flex-col">
              {(c.colors.length ? c.colors : ["var(--sunk)"]).map((x, i) => <span key={i} style={{ background: x }} className={i === 0 ? "flex-[3]" : "flex-1"} />)}
            </span>
            <span className="line-clamp-2 h-8 pr-2 text-label">{c.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
