"use client";
import { useState } from "react";
import { canPrepare, wearPiece } from "@/components/closet/photo-wear";
import { toast } from "@/components/shell/toast";
import { PieceImage } from "@/components/ui/PieceImage";
import { duplicates } from "@/lib/closet-search";
import type { ClosetItem } from "@/contracts";
import { nowIso } from "@/lib/id";
import { useClosetSpace, useLibrary, type NewClosetItem } from "@/state";
import { StoragePicker } from "./StoragePicker";

/** The last question. One press on a place puts the piece there; with several pieces the next one follows. */
export function PutAway({ drafts, first, onDone }: { drafts: NewClosetItem[]; first?: string; onDone(unitId: string): void }) {
  const [n, setN] = useState(0), [favorite, setFavorite] = useState(false), [stored, setStored] = useState(0), [last, setLast] = useState("");
  const d = drafts[n];
  // Asked once per piece, against what was there before it.
  const [closet] = useState(() => useLibrary.getState().closet), [now] = useState(nowIso);
  const twin = duplicates({ worn: [], laundry: "clean", favorite: false, createdAt: now, ...d }, closet)[0]?.item;
  const next = (unitId: string, count: number, name?: string, saved?: ClosetItem) => {
    if (n + 1 < drafts.length) { setN(n + 1); setFavorite(false); return; }
    if (count) toast(count > 1 ? `${count} pieces are in your wardrobe` : name ? `${d.name} is in ${name}` : "One piece is in your wardrobe",
      saved && drafts.length === 1 && (saved.garmentId || canPrepare(saved)) ? { action: { label: "Wear it", run: () => { wearPiece(saved.id, { onWorn: () => { useClosetSpace.getState().focus(saved.id); useClosetSpace.getState().setView("mannequin"); } }); } } } : {});
    onDone(unitId);
  };
  const store = (id: string, name: string) => { const saved = useClosetSpace.getState().storeItem({ ...d, favorite }, id); setStored(stored + 1); setLast(id); next(id, stored + 1, name, saved); };
  return (
    <div className="grid gap-6">
      <div className="flex items-center gap-5"><PieceImage item={d} className="h-28 w-24 shrink-0" />
        <p className="grid"><span className="text-lead">{d.name}</span><span className="text-small text-muted">{drafts.length > 1 ? `Piece ${n + 1} of ${drafts.length}. ` : ""}Where does it go?</span></p></div>
      {twin && <p role="status" className="text-small text-ink-soft">This may already be in your wardrobe as {twin.name}. <button type="button" data-testid="add-skip" className="underline underline-offset-4" onClick={() => next(last, stored)}>Leave it out</button></p>}
      <button type="button" aria-pressed={favorite} className="btn justify-self-start text-muted aria-pressed:text-ink" onClick={() => setFavorite(!favorite)}>{favorite ? "Also a favorite" : "Mark as a favorite"}</button>
      <StoragePicker key={n} item={d} first={first} onChange={store} />
    </div>
  );
}
