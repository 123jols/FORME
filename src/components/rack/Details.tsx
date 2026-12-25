"use client";
import { useState } from "react";
import { ClosetForm } from "@/components/closet/ClosetForm";
import { stopPreparing } from "@/components/closet/photo-wear";
import { WearAction } from "@/components/closet/WearAction";
import { toast } from "@/components/shell/toast";
import { PieceImage } from "@/components/ui/PieceImage";
import { Pick } from "@/components/ui/Pick";
import { CLOTHES_CATEGORIES } from "@/data/rack";
import type { RackPiece } from "@/contracts";
import { localDay } from "@/lib/id";
import { useClosetSpace, useLibrary, useRackStore, useRackWorn } from "@/state";

/** One piece up close: its photo, its shape, and what can be put right. Never asked for, only there when wanted. */
export function Details({ piece, onClose }: { piece: RackPiece; onClose(): void }) {
  const [editing, setEditing] = useState(false), wearing = useRackWorn().has(piece.id);
  const { select, takeOff, setPieceCategory, patch, saveTry, discardTry } = useRackStore.getState(), { removeClosetItem, logWear } = useLibrary.getState();
  const c = piece.thing;
  if (!c) return <p className="text-ink-soft">One of FORME&apos;s sample clothes. It is not in your wardrobe.</p>;
  if (editing) return <ClosetForm item={c} onDone={() => setEditing(false)} />;
  const say = (text: string, run: () => void) => toast(text, { action: { label: "Undo", run } });
  const wash = c.laundry !== "clean", last = c.worn.at(-1);
  return (
    <div className="grid gap-5">
      {c.image && <PieceImage item={c} className="h-[38dvh] w-full" />}
      <WearAction item={c} dressing={{ wearing, put: select, takeOff }} />
      <div className="grid justify-items-start rule-t pt-3">
        <Pick label="Category" options={CLOTHES_CATEGORIES} value={piece.category} onChange={(to) => { stopPreparing(c.id); setPieceCategory(c.id, to); }} />
        {piece.unsaved ? <>
          <button type="button" data-testid="piece-save" className="btn" onClick={() => { saveTry(c.id); toast(`${c.name} is on your rack`); }}>Save to Rack</button>
          <button type="button" className="btn text-muted" onClick={() => { discardTry(c.id); onClose(); }}>Do not keep it</button>
        </> : <>
          {piece.wanted ? <button type="button" data-testid="item-own" className="btn" onClick={() => { const was = c.status; patch(c.id, { status: "owned" }); say(`${c.name} is yours`, () => patch(c.id, { status: was })); }}>I own this now</button> : <>
            <button type="button" data-testid="piece-wash" aria-pressed={wash} className="btn" onClick={() => { const { setLaundry, returnHome } = useClosetSpace.getState(); say(wash ? `${c.name} is clean` : `${c.name} is in the wash`, wash ? returnHome(c.id) : setLaundry(c.id, "laundry")); }}>{wash ? "In the wash. Mark clean" : "Put in the wash"}</button>
            <button type="button" className="btn" disabled={last === localDay()} onClick={() => { logWear({ closetItemIds: [c.id] }); toast("Marked as worn today"); }}>{last === localDay() ? "Worn today" : "I wore it today"}</button>
          </>}
          <button type="button" data-testid="item-edit" className="btn" onClick={() => setEditing(true)}>Edit details</button>
          <button type="button" data-testid="piece-remove" className="btn text-muted" onClick={() => { takeOff(c.id); const undo = removeClosetItem(c.id); onClose(); say(`${c.name} removed`, undo); }}>Remove</button>
        </>}
      </div>
    </div>
  );
}
