"use client";
import { useEffect, useRef, useState } from "react";
import { stageControls } from "@/components/shell/stage-view";
import type { BodyModel } from "@/contracts";
import { MODELS } from "@/data/body";

interface Place { floor: number; pxPerCm: number; middle: number }

/** The live mannequin in the middle, pictures of the other two a step behind it. */
export function ModelChoice({ model, onChoose, className = "" }: { model: BodyModel; onChoose(m: BodyModel): void; className?: string }) {
  const at = MODELS.findIndex((m) => m.id === model), n = MODELS.length;
  const [place, setPlace] = useState<Place | null>(null), from = useRef<{ x: number; last: number; turns: boolean } | null>(null);
  const go = (by: number) => onChoose(MODELS[(at + by + n) % n].id);

  useEffect(() => {
    const read = () => {
      const stage = stageControls(), box = stage?.screenBounds().mannequin;
      if (!stage || !box) return;
      const { floor, pxPerCm } = stage.projectHeight(), middle = box.x + box.width / 2;
      setPlace((p) => (p && Math.abs(p.floor - floor) + Math.abs(p.middle - middle) < 1 && Math.abs(p.pxPerCm - pxPerCm) < 0.01 ? p : { floor, pxPerCm, middle }));
    };
    const timer = setInterval(read, 250); read();
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={className}>
      {/* A drag on the mannequin turns it; beside it, it brings the next one. */}
      <div aria-hidden className="fixed inset-0 touch-pan-y"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, last: e.clientX, turns: !!place && Math.abs(e.clientX - place.middle) < place.pxPerCm * 28 }; }}
        onPointerMove={(e) => { const f = from.current; if (f?.turns) { stageControls()?.rotateBy((e.clientX - f.last) * 0.012, false); f.last = e.clientX; } }}
        onPointerCancel={() => { from.current = null; }}
        onPointerUp={(e) => { const f = from.current, d = f ? e.clientX - f.x : 0; from.current = null; if (f && !f.turns && Math.abs(d) > 40) go(d < 0 ? 1 : -1); }} />
      {place && [-1, 1].map((side) => {
        const m = MODELS[(at + side + n) % n], height = m.height * place.pxPerCm * 0.86;
        return (
          <button key={m.id} type="button" tabIndex={-1} aria-hidden onClick={() => onChoose(m.id)} className="fixed opacity-55 transition-opacity duration-300 hover:opacity-90"
            style={{ left: place.middle + side * Math.min(place.pxPerCm * 105, innerWidth * 0.36), top: place.floor - place.pxPerCm * 5 - height, height, transform: "translateX(-50%)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/assets/body/model-${m.id}.webp`} alt="" draggable={false} className="h-full w-auto max-w-none" />
          </button>
        );
      })}
      <div role="radiogroup" aria-label="Mannequin" className="relative flex justify-center gap-8"
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!by) return;
          e.preventDefault(); go(by);
          e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")[(at + by + n) % n].focus();
        }}>
        {MODELS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === model} tabIndex={m.id === model ? 0 : -1} data-testid={`model-${m.id}`} onClick={() => onChoose(m.id)}
          className={`btn ${m.id === model ? "underline" : "text-muted"}`}>{m.name}</button>)}
      </div>
    </div>
  );
}
