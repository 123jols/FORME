"use client";
import { useState } from "react";
import { Icon } from "@/components/brand";
import { toast } from "@/components/shell/toast";
import { PieceLine, readPieces, type Piece } from "@/components/studio/OutfitPanel";
import { isStorage } from "@/lib/closet-space";
import { useArrangement, useClosetSpace, useGarments, useStudio } from "@/state";

export function HistoryButtons() {
  const { past, future, undo, redo } = useStudio();
  return (
    <span className="flex">
      <button type="button" data-testid="undo" aria-label="Undo" disabled={!past.length} onClick={undo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="undo" /></button>
      <button type="button" data-testid="redo" aria-label="Redo" disabled={!future.length} onClick={redo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="redo" /></button>
    </span>
  );
}
/** What is on the mannequin, and the way back into the drawer for each piece. */
export function Wearing() {
  const { byId } = useGarments();
  const { outfit, remove, toggleLock } = useStudio();
  const a = useArrangement(), { undress, setOpen } = useClosetSpace();
  const [row, setRow] = useState<string | null>(null);
  const pieces = readPieces(outfit.items, byId);
  const unitOf = (p: Piece) => a.units.find((u) => (p.item.closetItemId ? u.id === a.homeOf[p.item.closetItemId] : isStorage(u) && a.in[u.id]?.some((c) => c.slot === p.garment.slot)));
  if (!pieces.length) return <p className="text-small text-muted">The mannequin wears nothing. Drag a piece onto it.</p>;
  return (
    <ul className="grid gap-5">
      {pieces.map((p) => {
        const id = p.garment.id, own = p.item.closetItemId, unit = unitOf(p);
        return (
          <li key={id}>
            <button type="button" data-testid={`piece-${id}`} data-owned={own ?? ""} aria-expanded={row === id} onClick={() => setRow(row === id ? null : id)} className="flex w-full items-start justify-between gap-4 text-left underline-offset-4 hover:underline"><PieceLine {...p} /></button>
            {row === id && <div className="flex flex-wrap gap-x-5">
              <p className="w-full pt-1 text-small text-muted">{own ? `Yours, from ${unit?.name ?? "your wardrobe"}` : "From FORME, not in your wardrobe"}</p>
              <button type="button" className="btn" onClick={() => { if (!own || !undress(own)) remove(id); }}>{own ? "Return to storage" : "Take off"}</button>
              <button type="button" className="btn" onClick={() => { if (unit) setOpen(unit.id); else toast("You have nothing of this kind in your wardrobe yet."); }}>Change</button>
              <button type="button" className="btn" aria-pressed={!!p.item.locked} title="Locked pieces stay when a new outfit is put on" onClick={() => toggleLock(id)}>{p.item.locked ? "Locked" : "Lock"}</button>
            </div>}
          </li>
        );
      })}
    </ul>
  );
}
