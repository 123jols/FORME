"use client";
import { useRef, useState, type ReactNode } from "react";
import { cleanImage, IMAGE_TYPES } from "@/components/ui/image";
import { toast } from "@/components/shell/toast";
import type { ClosetItem } from "@/contracts";
import { ownedItem } from "@/lib/closet-space";
import { isOwned } from "@/lib/owned";
import { putBlob, shapeOf, useBlobUrl, useClosetSpace, useGarments, useRackStore, useWearing } from "@/state";
import { canPrepare, nounOf, savedPoints, stopPreparing, usePreparing, wearPiece } from "./photo-wear";
import { PointEditor } from "./PointEditor";

const STUCK = {
  "no-cutout": "The background of the photo could not be removed, so the shape is not clear. Edit the piece and choose a photo on a plain wall or floor.",
  "no-shape": "FORME cannot make a shape from this photo yet. The piece stays saved.",
  unsure: "The shape is not clear enough. Show us where the shoulders, sleeves and hem are.",
  broken: "The shape could not be made. Try once more.",
} as const;

/** What wearing means where this stands. On the rack it is a preview first. */
export interface Dressing { wearing: boolean; put(id: string): boolean; takeOff(id: string): void }
/** Wear, take off, or the plain reason why not, always in the same place. */
export function WearAction({ item, onWorn, aside, dressing }: { item: ClosetItem; dressing?: Dressing; onWorn?(): void; /** Other actions in the same line. */ aside?: ReactNode }) {
  const { byId } = useGarments(), inOutfit = useWearing().has(item.id), undress = useClosetSpace((s) => s.undress), patch = useRackStore((s) => s.patch);
  const wearing = dressing?.wearing ?? inOutfit, put = dressing?.put;
  const state = usePreparing((s) => s.items[item.id]), points = usePreparing((s) => s.points[item.id]) ?? savedPoints(item);
  const src = useBlobUrl(item.image), back = useRef<HTMLInputElement>(null), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false);
  const wears = ownedItem(item, byId), shaped = !!wears && !!shapeOf(item, byId)?.photo, alike = shaped ? null : wears, noun = nounOf(item), can = shaped || !!alike || canPrepare(item);

  const addBack = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { blob } = await cleanImage(file), { removeBackground } = await import("@/ai/vision/pixels");
      const ref = await putBlob(await removeBackground(blob) ?? blob);
      patch(item.id, { photos: { ...item.photos, back: ref } });
      wearPiece(item.id, { again: true, points, put, onWorn });
    } catch (e) { toast(e instanceof Error ? e.message : "That picture could not be read.", { tone: "error" }); }
    setBusy(false);
  };
  if (editing && src && points) return <PointEditor src={src} points={points} onCancel={() => setEditing(false)} onDone={(p) => { setEditing(false); wearPiece(item.id, { again: true, points: p, put, onWorn }); }} />;
  return (
    <div className="grid justify-items-start gap-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{state?.step === "working" ? <><p role="status" data-testid="wear-preparing" className="flex min-h-hit items-center">Preparing your {noun}</p><button type="button" className="btn text-muted" onClick={() => stopPreparing(item.id)}>Stop</button></>
        : wearing ? <button type="button" data-testid="item-undress" className="btn btn-solid" onClick={() => (dressing?.takeOff ?? undress)(item.id)}>{dressing ? "Take off" : "Take off and return"}</button>
        : can ? <button type="button" data-testid="item-wear" className="btn btn-solid" onClick={() => wearPiece(item.id, { put, onWorn })}>{isOwned(item) ? "Wear this" : "Try it on"}</button>
        : <p data-testid="item-no-shape">FORME has no 3D {noun} yet, so it cannot go on the mannequin. Your {noun} is saved.</p>}
        {aside}</div>
      {state?.step === "stuck" && <p role="alert" className="text-small text-ink-soft">{STUCK[state.why]}</p>}
      {shaped ? <p className="text-small text-muted">Made from your photo. {item.photos?.back ? "The sides are estimated." : "The back and sides are estimated."}</p>
        : alike && <p className="text-small text-muted">Shown on a similar 3D shape, {byId[alike.garmentId].name.toLowerCase()}, in your color. Not an exact copy.</p>}
      {alike && canPrepare(item) && !state && <button type="button" data-testid="wear-photo" className="btn" onClick={() => wearPiece(item.id, { again: true, put, onWorn })}>Use the shape from my photo</button>}
      {item.image && (shaped || state?.step === "stuck") && <div className="flex flex-wrap gap-x-5">
        {points && src && <button type="button" data-testid="wear-points" className="btn" onClick={() => setEditing(true)}>Correct the shape</button>}
        <button type="button" data-testid="wear-back" className="btn" disabled={busy} onClick={() => back.current?.click()}>{busy ? "Reading the photo" : item.photos?.back ? "Change the back photo" : "Add a back photo"}</button>
        <input ref={back} type="file" accept={IMAGE_TYPES} aria-label="Photo of the back" tabIndex={-1} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void addBack(f); }} />
      </div>}
    </div>
  );
}
