"use client";
import { useEffect, useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { useArrangement } from "@/state";

/** Adds a word where a piece can be added in the 3D furniture: over the empty hanger or the free place of the open unit. */
export function SceneButtons({ unitId, onAdd }: { unitId: string | null; onAdd(unitId: string): void }) {
  const el = useRef<HTMLButtonElement>(null), { units } = useArrangement(), unit = units.find((u) => u.id === unitId);
  useEffect(() => {
    if (!unitId) return;
    let frame = 0;
    const follow = () => {
      const b = stageControls()?.railBounds()[`add:${unitId}`];
      if (el.current) { el.current.style.visibility = b ? "visible" : "hidden"; if (b) el.current.style.transform = `translate(${b.x + b.width / 2}px, ${b.y + b.height / 2}px) translate(-50%, -50%)`; }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [unitId]);
  return unit ? <button ref={el} type="button" className="btn fixed left-0 top-0 z-chrome !min-h-9 bg-paper px-3" onClick={() => onAdd(unit.id)}>Add here</button> : null;
}
