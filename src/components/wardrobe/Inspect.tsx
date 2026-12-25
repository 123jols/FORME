"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/brand";
import { stageControls } from "@/components/shell/stage-view";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { useWardrobe } from "@/state";

const SIDES = [{ id: "front", name: "Front" }, { id: "side", name: "Side" }, { id: "back", name: "Back" }, { id: "detail", name: "Detail" }] as const;
type Side = (typeof SIDES)[number]["id"];

/** Only the piece, photographed by the studio itself from the real mesh, in the color and fit being tried on. */
export function Inspect({ garment, item }: { garment: GarmentDef; item: OutfitItem }) {
  const close = () => useWardrobe.getState().setInspecting(false);
  const [side, setSide] = useState<Side>("front");
  const [shot, setShot] = useState<{ key: string; url: string | null } | null>(null);
  const view = side === "detail" ? "front" : side, key = JSON.stringify([view, side === "detail", item]);
  useEffect(() => {
    let live = true, url: string | null = null;
    void (async () => {
      try {
        const stage = stageControls();
        if (!stage) throw new Error("no stage");
        await stage.ready();
        if (!live) return;
        const size = side === "detail" ? 2000 : 1100, blob = await stage.capture({ width: size, height: size, view, isolate: garment.id, transparent: true });
        if (!live) return;
        url = URL.createObjectURL(blob);
        setShot({ key, url });
      } catch { if (live) setShot({ key, url: null }); }
    })();
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [garment.id, side, view, key]);
  const now = shot?.key === key ? shot : null;
  return (
    <section aria-label={`${garment.name}, close up`} className="fixed inset-0 z-sheet flex flex-col bg-paper">
      <div className="flex h-[calc(56px+var(--safe-top))] shrink-0 items-center justify-between px-4 pt-[var(--safe-top)] md:px-gutter">
        <h2>{garment.name}</h2>
        <button type="button" autoFocus aria-label="Close" onClick={close} className="-mr-3 grid size-11 place-items-center"><Icon name="close" /></button>
      </div>
      <div aria-busy={!now} className={`grid min-h-0 flex-1 ${side === "detail" ? "overflow-auto overscroll-contain" : "place-items-center"}`} tabIndex={side === "detail" ? 0 : undefined} aria-label={side === "detail" ? "Close view, scroll to move around" : undefined}
        ref={(el) => { if (el && side === "detail") el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) * 0.35); }}>
        {now?.url && (
          // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
          <img src={now.url} alt={`${garment.name}, ${side}`} className={side === "detail" ? "size-[max(200vw,1600px)] max-w-none md:size-[max(120vw,1600px)]" : "max-h-full min-h-0 max-w-full object-contain"} />
        )}
        {now && !now.url && <p role="alert" className="text-ink-soft">This piece could not be shown. Close and try again.</p>}
      </div>
      <div role="group" aria-label="View" className="flex shrink-0 justify-center gap-8 pb-[calc(12px+var(--safe-bottom))]">
        {SIDES.map((s) => <button key={s.id} type="button" aria-pressed={side === s.id} onClick={() => setSide(s.id)} className="btn text-muted aria-pressed:text-ink">{s.name}</button>)}
      </div>
    </section>
  );
}
