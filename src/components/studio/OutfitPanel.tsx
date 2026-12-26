"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { Icon } from "@/components/brand";
import { saveFitUrl } from "@/components/my-wardrobe/SaveRoute";
import { Dialog } from "@/components/ui/Dialog";
import { Caption } from "@/components/wardrobe/Caption";
import type { GarmentDef, OutfitItem, Slot } from "@/contracts";
import { FITS, SLOTS } from "@/data/studio";
import { itemColor, layerNeighbour } from "@/lib/outfit";
import { useGarments, useStudio, wearable } from "@/state";
import { Ideas } from "./Ideas";
import { aimRack } from "./to-rack";

export interface Piece { item: OutfitItem; garment: GarmentDef }
/** Outer pieces first, the way one reads an outfit. Only what the mannequin really wears. */
export function readPieces(items: OutfitItem[], byId: Record<string, GarmentDef>): Piece[] {
  return SLOTS.flatMap((s) => items.flatMap((item) => { const garment = byId[item.garmentId]; return garment?.slot === s.id && wearable(garment) ? [{ item, garment }] : []; }));
}

export function PieceLine({ item, garment }: Piece) {
  const color = itemColor(item, garment), fit = garment.fits.length > 1 ? FITS.find((f) => f.id === item.fit)?.name.toLowerCase() : undefined;
  return (
    <>
      <span className="grid"><span>{garment.name}</span><span className="text-small text-muted">{[color.name, fit, item.locked && "locked"].filter(Boolean).join(", ")}</span></span>
      <span aria-hidden style={{ background: color.hex }} className="size-5 shrink-0 border border-line-strong/50" />
    </>
  );
}

/** What is worn, and the editor for one piece in the same place. */
export function OutfitPanel({ onPoint }: { onPoint?(id: string | null): void }) {
  const { byId, status, reload } = useGarments();
  const { outfit, selected, select, patchItem, toggleLock, remove, moveLayer } = useStudio();
  const router = useRouter(), toRack = (at: { garmentId: string } | { slot: Slot }) => { aimRack(at); router.push("/wardrobe"); };
  const [ideas, setIdeas] = useState(false);
  useLayoutEffect(() => () => setIdeas(false), []);
  if (status === "error") return <div role="alert" className="text-small text-ink-soft"><p>The clothes could not be loaded.</p><button type="button" className="btn underline" onClick={() => void reload()}>Try again</button></div>;
  if (status !== "ready") return null;
  const pieces = readPieces(outfit.items, byId), open = pieces.find((p) => p.garment.id === selected);
  if (open) return (
    <div className="grid justify-items-start">
      <button type="button" className="btn -ml-1.5" onClick={() => select(null)}><Icon name="back" />Whole outfit</button>
      <Caption key={open.garment.id} garment={open.garment} item={open.item} onChange={(p) => patchItem(open.garment.id, p)} />
      <div className="flex flex-wrap gap-x-5 pt-2">
        <button type="button" className="btn" onClick={() => toRack({ garmentId: open.garment.id })}>Swap</button>
        <button type="button" className="btn" aria-pressed={!!open.item.locked} title="Locked pieces stay when a new outfit is put on" onClick={() => toggleLock(open.garment.id)}>{open.item.locked ? "Locked" : "Lock"}</button>
        {([[1, "Wear over"], [-1, "Wear under"]] as const).map(([step, name]) => { const other = layerNeighbour(outfit.items, open.garment.id, step, byId); return other && <button key={step} type="button" className="btn" onClick={() => moveLayer(open.garment.id, step)}>{name} the {byId[other.garmentId]?.name.toLowerCase()}</button>; })}
        <button type="button" data-testid="piece-ideas" className="btn" onClick={() => setIdeas(true)}>Ideas</button>
        <button type="button" className="btn" onClick={() => { remove(open.garment.id); select(null); }}>Take off</button>
      </div>
      <Dialog open={ideas} onClose={() => setIdeas(false)} title={`Around the ${open.garment.name.toLowerCase()}`}><Ideas garment={open.garment} item={open.item} onDone={() => { setIdeas(false); select(null); }} /></Dialog>
    </div>
  );
  const empty = SLOTS.filter((s) => !pieces.some((p) => p.garment.slot === s.id)), missing = outfit.items.length - pieces.length;
  return (
    <div className="grid gap-6">
      <p data-testid="look-count" className="text-small text-muted">{pieces.length} {pieces.length === 1 ? "piece" : "pieces"}</p>
      {pieces.length > 0 && <ul className="grid gap-6">
        {pieces.map((p) => <li key={p.garment.id}><button type="button" data-testid={`piece-${p.garment.id}`} data-owned={p.item.closetItemId ?? ""} className="flex w-full items-start justify-between gap-4 text-left underline-offset-4 hover:underline" onPointerEnter={() => onPoint?.(p.garment.id)} onPointerLeave={() => onPoint?.(null)} onFocus={() => onPoint?.(p.garment.id)} onBlur={() => onPoint?.(null)} onClick={() => { onPoint?.(null); select(p.garment.id); }}><PieceLine {...p} /></button></li>)}
      </ul>}
      {empty.length > 0 && <div className="grid justify-items-start">{empty.map((s) => <button key={s.id} type="button" className="btn text-muted" onClick={() => toRack({ slot: s.id })}>Add {s.name.toLowerCase()}</button>)}</div>}
      {missing > 0 && <p className="text-small text-muted">{missing} {missing === 1 ? "piece of this look is" : "pieces of this look are"} still being made.</p>}
      <div className="grid justify-items-start">
        <Link href="/wardrobe" className="btn">Browse my clothes</Link>
        {pieces.length > 0 && <Link href={saveFitUrl()} data-testid="save-fit-open" className="btn">Save fit to my wardrobe</Link>}
      </div>
    </div>
  );
}
