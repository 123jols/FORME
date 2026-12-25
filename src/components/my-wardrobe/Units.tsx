"use client";
import { PieceImage } from "@/components/ui/PieceImage";
import { Pick } from "@/components/ui/Pick";
import type { StorageUnit } from "@/contracts";
import { CLOSET_SORTS } from "@/data/closet-space";
import { isStorage } from "@/lib/closet-space";
import { useArrangement, useClosetSpace } from "@/state";
import { OwnedPiece } from "./OwnedPiece";

const nothing = (u: StorageUnit) => (u.kind === "basket" ? "Nothing is being washed." : u.kind === "favorites" ? "Mark a piece as a favorite and it shows here." : "Nothing in here yet.");

/** The furniture from top to bottom. One drawer is open at a time and shows what lies in it. `pictures` is the wide version, for use without the 3D furniture. */
export function Units({ pictures, onAdd }: { pictures: boolean; onAdd(unitId: string): void }) {
  const { units, in: inside } = useArrangement();
  const { setOpen, setSort, openUnitId, drag } = useClosetSpace();
  return (
    <ul className={pictures ? "rule-t" : ""}>
      {units.map((u) => {
        const items = inside[u.id] ?? [], open = u.id === openUnitId, over = drag?.over?.kind === "unit" && drag.over.unitId === u.id && drag.over.at === undefined;
        return (
          <li key={u.id} className={pictures ? "rule-b" : ""}>
            <button type="button" data-testid={`unit-${u.id}`} data-kind={u.kind} data-unit={u.id} aria-expanded={open} onClick={() => setOpen(open ? null : u.id)}
              className={`group flex w-full items-center justify-between gap-4 text-left transition-colors dur-control ${pictures ? "min-h-[68px]" : "min-h-10 text-small"} ${over ? "bg-sunk" : ""} ${openUnitId && !open ? "text-muted" : ""}`}>
              <span className="min-w-0 truncate decoration-1 underline-offset-4 group-hover:underline group-aria-expanded:underline">{u.name}</span>
              {pictures && !open && items.length > 0 ? <span aria-hidden className="flex shrink-0 items-center">{items.slice(0, 5).map((c) => <PieceImage key={c.id} item={c} className="-ml-3 size-14 first:ml-0" />)}</span>
                : <span className="measure text-label text-muted" aria-label={`${items.length} pieces`}>{items.length || ""}</span>}
            </button>
            {open && (
              <div className={pictures ? "pb-8" : "pb-4"}>
                {items.length > 0 ? <ul className={pictures ? "grid grid-cols-2 gap-x-6 gap-y-8 pt-3 xl:grid-cols-3" : ""}>
                  {items.map((c, i) => <OwnedPiece key={c.id} item={c} layout={pictures ? "picture" : "line"} unitId={u.id} at={u.kind === "basket" || u.kind === "favorites" ? undefined : i} whereabouts={u.kind === "favorites"} big={pictures && items.length > 3 && i % 5 === 0} />)}
                </ul> : <p className="max-w-xs py-2 text-small text-muted">{nothing(u)}</p>}
                <div className="flex flex-wrap items-center gap-x-5">
                  {isStorage(u) && <button type="button" data-testid="unit-add-item" className="btn" onClick={() => onAdd(u.id)}>Add to {u.name}</button>}
                  {items.length > 1 && <Pick label="Order" options={CLOSET_SORTS} value={u.sort ?? "manual"} onChange={(s) => setSort(u.id, s)} />}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
