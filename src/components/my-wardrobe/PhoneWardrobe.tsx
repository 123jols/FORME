"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { saveLook } from "@/components/studio/actions";
import { readPieces } from "@/components/studio/OutfitPanel";
import { useArrangement, useClosetSpace, useGarments, useStudio } from "@/state";
import { isStorage } from "@/lib/closet-space";
import { Words, type Panel } from "./MyWardrobe";
import { OwnedPiece } from "./OwnedPiece";
import { HistoryButtons } from "./Wearing";

interface Props {
  search: ReactNode; results: ReactNode; sheet: ReactNode; reminder: ReactNode; asList: boolean; toggleList: (() => void) | null;
  add(unitId?: string): void; overview(): void; surprise(): void; setPanel(p: Panel): void; onHeight(px: number): void;
}
/** Phone: mannequin or furniture above; below it the furniture's names in one row and what the open one holds in another. */
export function PhoneWardrobe({ search, results, sheet, reminder, asList, toggleList, add, overview, surprise, setPanel, onHeight }: Props) {
  const { units, in: inside } = useArrangement(), { openUnitId, setOpen, drag } = useClosetSpace();
  const { byId } = useGarments(), items = useStudio((s) => s.outfit.items), pieces = readPieces(items, byId);
  const unit = units.find((u) => u.id === openUnitId), held = unit ? inside[unit.id] ?? [] : [];
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!foot.current) return;
    const el = foot.current, tell = () => onHeight(Math.round(innerHeight - el.getBoundingClientRect().top)), ro = new ResizeObserver(tell);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight]);
  // The words fade out at the edge, so one sees that the row goes on.
  const row = "-mx-4 flex gap-6 overflow-x-auto overscroll-x-contain whitespace-nowrap pl-4 pr-14 [mask-image:linear-gradient(to_right,#000_calc(100%-56px),transparent)] [scrollbar-width:none]";
  return (
    <>
      <header className="fixed inset-x-0 top-0 z-panel grid px-4 pt-[var(--safe-top)]">
        <div className="flex h-14 items-center justify-between gap-3"><h1><button type="button" data-testid="wardrobe-overview" onClick={overview} className="min-h-hit text-lead">My Wardrobe</button></h1>
          <span className="flex items-center gap-4"><HistoryButtons /><button type="button" data-testid="save-outfit" className="btn" onClick={() => void saveLook()}>Save</button></span></div>
        <div className={row}><Words setPanel={setPanel} asList={asList} toggleList={toggleList} /><button type="button" className="btn" onClick={surprise}>Surprise me</button></div>
      </header>
      <div ref={foot} className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-panel bg-paper px-4 pb-1">
        <div className={`${row} items-center`}>
          {units.map((u) => <button key={u.id} type="button" data-testid={`unit-${u.id}`} data-kind={u.kind} data-unit={u.id} aria-expanded={u.id === openUnitId} onClick={() => setOpen(u.id === openUnitId ? null : u.id)} className={`btn min-w-11 shrink-0 !justify-start aria-expanded:text-ink aria-expanded:underline aria-expanded:underline-offset-8 ${drag?.over?.kind === "unit" && drag.over.unitId === u.id ? "bg-sunk text-ink" : openUnitId ? "text-muted" : ""}`}>{u.name}</button>)}
          <button type="button" data-testid="unit-add" className="btn shrink-0 text-muted" onClick={() => setPanel("unit")}>Add furniture</button>
        </div>
        {reminder}
        {sheet ? <div className="max-h-[46dvh] overflow-y-auto overscroll-contain pb-3 pt-1">{sheet}</div> : results ?? (unit ? (
          <div className="pt-1">
            {held.length ? <ul className={`${row} !gap-2`}>{held.map((c, i) => <OwnedPiece key={c.id} item={c} layout="strip" unitId={unit.id} at={isStorage(unit) ? i : undefined} />)}</ul>
              : <p className="grid h-20 content-center text-small text-muted">{unit.kind === "basket" ? "Nothing is being washed." : unit.kind === "favorites" ? "Mark a piece as a favorite and it shows here." : "Nothing in here yet."}</p>}
          </div>
        ) : (
          <ul aria-label="On the mannequin" className={`${row} text-small text-muted`}>
            {pieces.map((p) => <li key={p.garment.id} data-testid={`piece-${p.garment.id}`} data-owned={p.item.closetItemId ?? ""} className="flex min-h-9 items-center">{p.garment.name}</li>)}
          </ul>
        ))}
        {!sheet && <div className="flex items-end gap-4 pb-2 pt-1"><div className="min-w-0 flex-1">{search}</div><button type="button" data-testid="wardrobe-add" className="btn btn-solid" onClick={() => add(openUnitId ?? undefined)}>Add to wardrobe</button></div>}
      </div>
    </>
  );
}
