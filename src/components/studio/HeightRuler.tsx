"use client";
import { useEffect, useRef, useState } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { feetInches, CM_PER_IN, type UnitSystem } from "@/components/wheel/units";
import { RANGES } from "@/data/body";

interface Scale { floor: number; pxPerCm: number; x: number }
interface Props { height: number; range?: { min: number; max: number }; units: UnitSystem; onChange(cm: number): void; onDragStart(): void; onDragEnd(): void }

/** Stands beside the mannequin on the same floor and in the same scale, and follows the camera. */
export function HeightRuler({ height, range = RANGES.height, units, onChange, onDragStart, onDragEnd }: Props) {
  const [scale, setScale] = useState<Scale | null>(null);
  const drag = useRef<{ y: number; height: number; pxPerCm: number } | null>(null);

  useEffect(() => {
    // The width of the figure is slow to read, so it is asked for only now and then. The height is cheap.
    let frame = 0, side = 0, readAt = -1e9;
    const read = () => {
      frame = requestAnimationFrame(read);
      const stage = stageControls();
      if (!stage) return;
      if (performance.now() - readAt > 400) { const box = stage.screenBounds().mannequin; if (!box) return; readAt = performance.now(); side = box.x + box.width; }
      const { floor, pxPerCm } = stage.projectHeight();
      if (!Number.isFinite(pxPerCm) || pxPerCm <= 0) return;
      const x = Math.min(innerWidth - 84, side + 28);
      setScale((s) => (s && Math.abs(s.floor - floor) < 0.5 && Math.abs(s.pxPerCm - pxPerCm) < 0.002 && Math.abs(s.x - x) < 0.5 ? s : { floor, pxPerCm, x }));
    };
    read();
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!scale) return null;
  const { min, max } = range;
  const imperial = units === "imperial";
  const say = imperial ? (({ feet, inches }) => `${feet}′${inches}″`)(feetInches(height / CM_PER_IN)) : `${Math.round(height)} cm`;
  const ticks = Array.from({ length: Math.floor((height + 8) / 5) + 1 }, (_, i) => i * 5);
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  return (
    <div className="pointer-events-none fixed left-0 top-0 z-chrome" style={{ transform: `translate(${scale.x}px, ${scale.floor}px)` }}>
      {ticks.map((cm) => (
        <span key={cm} aria-hidden className="absolute left-0 flex items-center gap-2" style={{ transform: `translateY(${-cm * scale.pxPerCm}px) translateY(-50%)` }}>
          <span className={`h-px bg-line-strong ${cm % 50 === 0 ? "w-4" : cm % 10 === 0 ? "w-2.5" : "w-1.5"}`} />
          {cm % 50 === 0 && !imperial && Math.abs(cm - height) > 6 && <span className="measure text-label text-muted">{cm}</span>}
        </span>
      ))}
      <div role="slider" tabIndex={0} aria-label="Height, on the ruler" aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(height)} aria-valuetext={say}
        className="pointer-events-auto absolute left-0 flex h-11 w-20 cursor-ns-resize touch-none items-center gap-2" style={{ transform: `translateY(${-height * scale.pxPerCm}px) translateY(-50%)` }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, height, pxPerCm: scale.pxPerCm }; onDragStart(); }}
        // The scale is held from the start of the drag, because the camera reframes as the body grows.
        onPointerMove={(e) => { const d = drag.current; if (d) set(d.height + (d.y - e.clientY) / d.pxPerCm); }}
        onPointerUp={() => { drag.current = null; onDragEnd(); }} onPointerCancel={() => { drag.current = null; onDragEnd(); }}
        onKeyDown={(e) => {
          const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (by) { e.preventDefault(); set(height + by); }
        }}>
        <span className="h-0.5 w-6 shrink-0 bg-accent" /><span className="measure text-small">{say}</span>
      </div>
    </div>
  );
}
