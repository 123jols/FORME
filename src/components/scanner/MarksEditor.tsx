"use client";
import { useRef, useState } from "react";
import type { Marks, Point } from "@/ai/fit/template";
import { useUrl } from "./use-url";

const NAMES: Record<string, string> = {
  neckL: "Collar, left", neckC: "Collar, middle", neckR: "Collar, right", shoulderL: "Shoulder, left", shoulderR: "Shoulder, right", armpitL: "Armpit, left", armpitR: "Armpit, right", hemL: "Hem, left", hemC: "Hem, middle", hemR: "Hem, right",
  cuffTopL: "Left sleeve end, top", cuffUnderL: "Left sleeve end, below", cuffTopR: "Right sleeve end, top", cuffUnderR: "Right sleeve end, below",
};
/** The points where the photo is fixed to the 3D garment. Drag them, or use the arrow keys. */
export function MarksEditor({ photo, marks, onChange }: { photo: Blob; marks: Marks; onChange(m: Marks): void }) {
  const url = useUrl(photo), area = useRef<HTMLDivElement>(null), [held, setHeld] = useState<string | null>(null);
  const put = (name: string, [x, y]: Point) => onChange({ ...marks, [name]: [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] });
  const drag = (name: string, e: React.PointerEvent) => { const r = area.current?.getBoundingClientRect(); if (r) put(name, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); };
  return url ? (
    <div className="grid justify-items-center bg-surface">
      <div ref={area} className="relative touch-none select-none">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
        <img src={url} alt="Your photo with the points that hold it to the garment" draggable={false} className="max-h-[56dvh] max-w-full" />
        {Object.entries(marks).map(([name, [x, y]]) => (
          <button key={name} type="button" aria-label={`${NAMES[name] ?? name}, move with the arrow keys`} data-testid={`mark-${name}`} className="absolute grid size-11 -translate-1/2 cursor-grab place-items-center" style={{ left: `${x * 100}%`, top: `${y * 100}%`, zIndex: held === name ? 1 : 0 }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(name); }} onPointerMove={(e) => { if (held === name) drag(name, e); }} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}
            onKeyDown={(e) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Point>)[e.key]; if (d) { e.preventDefault(); const k = e.shiftKey ? 0.02 : 0.004; put(name, [x + d[0] * k, y + d[1] * k]); } }}>
            <span className={`size-3 rounded-full border-2 border-white bg-ink shadow-[0_0_0_1px_var(--ink)] ${held === name ? "scale-150" : ""}`} />
          </button>
        ))}
      </div>
      <p role="status" className="h-6 text-small text-muted">{held ? NAMES[held] : ""}</p>
    </div>
  ) : null;
}
