"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { saveFitUrl } from "@/components/my-wardrobe/SaveRoute";
import { useStageOverrides, type StageOverrides } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { download } from "@/components/studio/actions";
import { LookCaption } from "@/components/studio/LookCaption";
import { PieceLine, readPieces } from "@/components/studio/OutfitPanel";
import { usePhone } from "@/components/ui/use-phone";
import { beat } from "@/motion/wardrobe";
import { useGarments, useRotation, useRotationLooks, useStudio } from "@/state";
import { ProgressLine } from "./ProgressLine";
import { closeRotation } from "./route";
import { useLine } from "./use-line";

/** Complete outfits in a row. Drag, swipe, scroll or use the arrows; the information follows the figure in front. */
export function Rotation() {
  const phone = usePhone();
  const looks = useRotationLooks();
  const { index, edit } = useRotation();
  const body = useStudio((s) => s.body);
  const { byId, garments, status } = useGarments();
  const [page, setPage] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const act = useLine(looks.length);
  const root = useRef<HTMLDivElement>(null), from = useRef<{ x: number; moved: boolean } | null>(null);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

  const at = Math.min(looks.length - 1, Math.max(0, Math.round(index))), look = looks[at];
  // The stage follows useRotation().index by itself, so the figures must not depend on it.
  useStageOverrides(useMemo<StageOverrides>(() => ({
    scene: null, insets: phone ? { top: 64, right: 0, bottom: 170, left: 0 } : { top: 110, right: 312, bottom: 44, left: 0 },
    ...(looks.length ? { layout: "lineup" as const, figures: looks.map((l) => ({ id: l.id, items: l.items, pose: l.pose, measurements: body.measurements, model: body.model, finish: body.finish })) } : {}),
  }), [phone, looks, body]));

  if (!look) return (
    <div className="fixed inset-0 z-chrome grid place-content-center justify-items-center gap-3 bg-paper"><p className="text-ink-soft">There are no looks here.</p><button type="button" className="btn" onClick={closeRotation}>Back to studio</button></div>
  );
  const shown = 1 - beat(Math.abs(index - at), 0.12, 0.42);
  const pieces = status === "ready" ? readPieces(look.items, byId) : [];
  const step = (by: number) => act((r) => r.nudge(by));
  const spacing = () => Math.max(120, innerWidth * (phone ? 0.55 : 0.22));
  const start = () => { if (edit()) closeRotation(); };
  const pdf = async () => {
    const abort = stop.current = new AbortController();
    setPage(0);
    try { const { lookbookPdf } = await import("./pdf"); download(await lookbookPdf(looks, garments, abort.signal, setPage), "forme-lookbook.pdf"); }
    catch (e) { if (!abort.signal.aborted) { console.error(e); toast("The PDF could not be made. Try again.", { tone: "error" }); } } finally { setPage(null); }
  };
  const arrows = (
    <div className="flex">
      <button type="button" data-testid="rotation-prev" aria-label="Previous look" disabled={at === 0} onClick={() => step(-1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="back" /></button>
      <button type="button" data-testid="rotation-next" aria-label="Next look" disabled={at === looks.length - 1} onClick={() => step(1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="back" className="rotate-180" /></button>
    </div>
  );
  const line = <ProgressLine numbers={looks.map((l) => l.number)} index={index} name={look.name} onStep={step} onGo={(i) => act((r) => r.goTo(i))} onScrub={(i) => act((r) => r.set(i))} />;
  const editButton = <button type="button" data-testid="rotation-edit" className="btn btn-solid w-full md:w-auto" onClick={start}>Edit this look</button>;

  return (
    <div ref={root} role="region" aria-label="Looks" tabIndex={-1} className="pointer-events-none outline-none [&>*]:pointer-events-auto"
      onKeyDown={(e) => { if (e.key === "Escape") closeRotation(); else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); else return; e.preventDefault(); }}>
      <div data-testid="rotation-stage" aria-hidden className="fixed inset-0 z-chrome cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, moved: false }; const t = e.timeStamp; act((r) => r.grab(t)); }}
        onPointerMove={(e) => { const f = from.current; if (!f) return; const by = (f.x - e.clientX) / spacing(), t = e.timeStamp; if (Math.abs(e.clientX - f.x) > 7) f.moved = true; if (f.moved) act((r) => r.drag(by, t)); }}
        onPointerUp={(e) => {
          const f = from.current, t = e.timeStamp, side = e.clientX / innerWidth;
          from.current = null;
          if (!f) return;
          act((r) => r.release(t));
          if (!f.moved && side < 0.3) step(-1); else if (!f.moved && side > 0.7) step(1);
        }}
        onPointerCancel={(e) => { from.current = null; const t = e.timeStamp; act((r) => r.release(t)); }}
        onWheel={(e) => { const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 400; act((r) => r.wheel(by)); }} />
      <header className="!pointer-events-none fixed inset-x-0 top-0 z-panel flex h-[calc(56px+var(--safe-top))] items-center justify-between px-4 pt-[var(--safe-top)] md:h-bar md:px-gutter [&>button]:pointer-events-auto">
        <Wordmark height={phone ? 14 : 17} title="FORME" />
        <button type="button" className="btn" onClick={closeRotation}>Back to studio</button>
      </header>
      <div data-testid="rotation-look" data-look={look.number} aria-live="polite" className="!pointer-events-none fixed left-4 top-[calc(56px+var(--safe-top))] z-panel md:left-gutter md:top-[104px]" style={{ opacity: shown }}><LookCaption number={look.number} name={look.name} /></div>
      {phone ? (
        <div className="fixed inset-x-0 bottom-0 z-panel grid px-4 pb-[calc(12px+var(--safe-bottom))]">
          <div className="flex items-start gap-3"><div className="min-w-0 flex-1">{line}</div>{arrows}</div>
          <p className="truncate pb-3 text-small text-muted" style={{ opacity: shown }}>{pieces.map((p) => p.garment.name).join(", ")}</p>
          {editButton}<Link href={saveFitUrl(look.id)} className="btn">Save fit to my wardrobe</Link>
        </div>
      ) : (
        <>
          <aside aria-label="Outfit" className="fixed bottom-[104px] right-gutter top-[104px] z-panel flex w-[280px] flex-col justify-between gap-6 border-l border-line pl-7">
            <div className="grid min-h-0 content-start gap-6 overflow-y-auto" style={{ opacity: shown }}>
              {look.note && <p className="text-ink-soft">{look.note}</p>}
              <ul className="grid gap-6">{pieces.map((p) => <li key={p.garment.id} className="flex items-start justify-between gap-4"><PieceLine {...p} /></li>)}</ul>
              <Link href={saveFitUrl(look.id)} className="btn justify-self-start">Save fit to my wardrobe</Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-5">{editButton}{page === null ? <button type="button" data-testid="rotation-pdf" className="btn" disabled={status !== "ready"} onClick={() => void pdf()}>Save as PDF</button> : <button type="button" className="btn" onClick={() => stop.current?.abort()}>Stop, {page} of {looks.length}</button>}</div>
          </aside>
          <div className="fixed bottom-4 left-gutter z-panel flex items-end gap-6">{line}{arrows}</div>
        </>
      )}
    </div>
  );
}
