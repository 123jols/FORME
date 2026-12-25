"use client";
import { useEffect, useState } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { useBlobUrl, useClosetSpace, useGarments, useWardrobe } from "@/state";
import { PieceImage, useBackdrop } from "@/components/ui/PieceImage";
import type { ClosetItem, OutfitItem } from "@/contracts";
import { ITEM_VIEWS } from "@/data/closet-space";
import { ownedItem } from "@/lib/closet-space";

/** The ways to look at one piece. With `scene` the furniture draws them and only the words are here; otherwise the picture is drawn above the words. */
export function ItemViews({ item, scene }: { item: ClosetItem; scene: boolean }) {
  const { view, side, setView, setSide } = useClosetSpace();
  const { byId } = useGarments(), background = useBackdrop(item.colors);
  const shape = ownedItem(item, byId), photo = useBlobUrl(side === "back" ? item.photos?.back ?? item.image : item.image);
  const views = ITEM_VIEWS.filter((v) => v.id === "flat" || (shape && (scene || v.id !== "hanging")));
  const turns = view === "mannequin" ? false : view === "flat" ? !!item.photos?.back : true;
  return (
    <div className="grid gap-1">
      {(!scene || (view === "flat" && item.image)) && <div className="grid h-64 place-items-center">
        {view === "ghost" && shape ? <Ghost item={shape} name={item.name} side={side} />
          : photo && item.image
            // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
            ? <img data-testid="item-photo" style={{ background }} src={photo} alt={`Your photo of ${item.name}`} className="size-full min-h-0 object-contain" />
            : <PieceImage item={item} className="size-full min-h-0" />}
      </div>}
      {views.length > 1 && <div role="group" aria-label="Show as" className="flex flex-wrap gap-x-5">
        {views.map((v) => <button key={v.id} type="button" data-testid={`view-${v.id}`} aria-pressed={view === v.id} onClick={() => setView(v.id)} className="btn text-muted aria-pressed:text-ink">{v.name}</button>)}
        {turns && <button type="button" data-testid="view-side" className="btn" onClick={() => setSide(side === "front" ? "back" : "front")}>{side === "front" ? "See the back" : "See the front"}</button>}
      </div>}
    </div>
  );
}

/** Worn by nobody: the studio photographs only the garment, from the real mesh on this body. */
function Ghost({ item, name, side }: { item: OutfitItem; name: string; side: "front" | "back" }) {
  const key = JSON.stringify([item, side]);
  const [shot, setShot] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    let live = true, url: string | null = null;
    const [wanted] = JSON.parse(key) as [OutfitItem, string];
    // It has to be on the figure to be photographed, so it is previewed there meanwhile.
    useWardrobe.getState().setPreview(wanted);
    void (async () => {
      try {
        const stage = stageControls();
        if (!stage) throw new Error("no stage");
        await new Promise((r) => setTimeout(r, 60)); // React hands the preview to the stage first
        await stage.ready();
        if (!live) return;
        const blob = await stage.capture({ width: 1000, height: 1000, view: side, isolate: wanted.garmentId, transparent: true });
        if (live) { url = URL.createObjectURL(blob); setShot({ key, url }); }
      } catch { if (live) setShot({ key, url: null }); }
    })();
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [key, side]);
  const now = shot?.key === key ? shot : null;
  if (!now) return <p role="status" className="text-small text-muted">Photographing it</p>;
  // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
  return now.url ? <img src={now.url} alt={`${name}, ${side}, on an invisible mannequin`} className="size-full min-h-0 object-contain" /> : <p role="alert" className="text-small text-ink-soft">This view could not be made. Your photo is under Flat lay.</p>;
}
