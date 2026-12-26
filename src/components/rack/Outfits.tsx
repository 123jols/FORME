"use client";
import { useEffect, useMemo, useRef } from "react";
import type { StageOverrides } from "@/components/shell/stage-view";
import { useLine } from "@/components/rotation/use-line";
import { useRotation, useRotationLooks, useStudio } from "@/state";

/** Look Rotation as a category of the rack: the same place, the same swipe. */
export function useOutfits(on: boolean) {
  const looks = useRotationLooks(), body = useStudio((s) => s.body);
  useEffect(() => {
    if (!on) return;
    // A link may have opened a collection already.
    if (!useRotation.getState().open) useRotation.getState().openAt();
    return () => useRotation.getState().close();
  }, [on]);
  const extra = useMemo<StageOverrides | undefined>(() => (on && looks.length ? {
    scene: null, layout: "lineup", figures: looks.map((l) => ({ id: l.id, items: l.items, pose: l.pose, measurements: body.measurements, model: body.model, finish: body.finish })),
  } : undefined), [on, looks, body]);
  return { looks, extra };
}

export function OutfitLine({ count }: { count: number }) {
  const act = useLine(count), from = useRef<{ x: number; moved: boolean } | null>(null);
  const spacing = () => Math.max(120, innerWidth * (innerWidth < 768 ? 0.55 : 0.22));
  return (
    <div data-testid="rack-outfits" role="group" aria-label="Outfits, swipe or use the arrow keys" tabIndex={0} className="fixed inset-0 cursor-grab touch-none select-none outline-none active:cursor-grabbing"
      onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (by) { e.preventDefault(); act((r) => r.nudge(by)); } }}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, moved: false }; const t = e.timeStamp; act((r) => r.grab(t)); }}
      onPointerMove={(e) => { const f = from.current; if (!f) return; const by = (f.x - e.clientX) / spacing(), t = e.timeStamp; if (Math.abs(e.clientX - f.x) > 7) f.moved = true; if (f.moved) act((r) => r.drag(by, t)); }}
      onPointerUp={(e) => { const f = from.current, t = e.timeStamp, side = e.clientX / innerWidth; from.current = null; if (!f) return; act((r) => r.release(t)); if (!f.moved && side < 0.35) act((r) => r.nudge(-1)); else if (!f.moved && side > 0.65) act((r) => r.nudge(1)); }}
      onPointerCancel={(e) => { from.current = null; const t = e.timeStamp; act((r) => r.release(t)); }}
      onWheel={(e) => { const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 400; act((r) => r.wheel(by)); }} />
  );
}
