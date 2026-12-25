"use client";
import { useState } from "react";
import type { PhotoPoints } from "./photo-wear";

const WORDS: Record<string, string> = { neckFront: "Middle of the neck", cuffLOuter: "Left cuff, outside", cuffLInner: "Left cuff, inside", cuffROuter: "Right cuff, outside", cuffRInner: "Right cuff, inside" };
/** "shoulderL" becomes "Left shoulder", left as one looks at the photo. */
function word(id: string): string {
  if (WORDS[id]) return WORDS[id];
  const side = /L$/.test(id) ? "Left " : /R$/.test(id) ? "Right " : "", text = `${side}${(side ? id.slice(0, -1) : id).replace(/([A-Z])/g, " $1").toLowerCase()}`;
  return text[0].toUpperCase() + text.slice(1);
}

/** The photo with its points. Each can be dragged, or moved with the arrow keys. */
export function PointEditor({ src, points, onDone, onCancel }: { src: string; points: PhotoPoints; onDone(p: PhotoPoints): void; onCancel(): void }) {
  const [at, setAt] = useState(points.at), [held, setHeld] = useState<string | null>(null), [last, setLast] = useState<string | null>(null);
  const put = (id: string, x: number, y: number) => setAt((a) => ({ ...a, [id]: [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] }));
  return (
    <div className="grid gap-4">
      <p className="text-small text-ink-soft">Drag each point to its place on your photo. {last ? <span className="text-ink">{word(last)}</span> : null}</p>
      <div data-testid="point-editor" className="relative touch-none select-none bg-[#e4e3df]">
        {/* eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser */}
        <img src={src} alt="Your photo" draggable={false} className="block h-auto w-full" />
        {Object.entries(at).map(([id, [x, y]]) => (
          <button key={id} type="button" data-testid={`point-${id}`} aria-label={`${word(id)}, move with the arrow keys`} className={`absolute grid size-9 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center ${last === id ? "z-chrome" : ""}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(id); setLast(id); }} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}
            onPointerMove={(e) => { if (held !== id) return; const r = e.currentTarget.parentElement?.getBoundingClientRect(); if (r) put(id, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }}
            onFocus={() => setLast(id)} onKeyDown={(e) => { const by = { ArrowLeft: [-0.005, 0], ArrowRight: [0.005, 0], ArrowUp: [0, -0.005], ArrowDown: [0, 0.005] }[e.key]; if (by) { e.preventDefault(); put(id, x + by[0], y + by[1]); } }}>
            <span aria-hidden className={`size-3 rounded-full border-2 border-white bg-[#151515] ${last === id ? "scale-150" : ""}`} />
          </button>
        ))}
      </div>
      <div className="flex gap-x-5"><button type="button" data-testid="points-done" className="btn btn-solid" onClick={() => onDone({ ...points, at })}>Make the shape again</button><button type="button" className="btn" onClick={onCancel}>Cancel</button></div>
    </div>
  );
}
