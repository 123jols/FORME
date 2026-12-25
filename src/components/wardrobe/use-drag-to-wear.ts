"use client";
import { useRef, type PointerEvent } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { useGarments, useWardrobe } from "@/state";

const LIFT = 10;
/** Drag a piece from a DOM list onto the mannequin. Sideways or outward lifts it; a vertical swipe still scrolls the list. */
export function useDragToWear() {
  const { byId } = useGarments();
  const start = useRef<{ id: string; x: number; y: number; live: boolean } | null>(null);
  const suppress = useRef(false);
  const overBody = (x: number, y: number) => {
    const b = stageControls()?.screenBounds().mannequin;
    return !!b && x > b.x - 24 && x < b.x + b.width + 24 && y > b.y && y < b.y + b.height;
  };
  return (id: string) => ({
    onPointerDown(e: PointerEvent) { if (e.button === 0) { start.current = { id, x: e.clientX, y: e.clientY, live: false }; suppress.current = false; } },
    onPointerMove(e: PointerEvent) {
      const s = start.current, w = useWardrobe.getState();
      if (!s) return;
      const dx = Math.abs(e.clientX - s.x), dy = Math.abs(e.clientY - s.y);
      if (!s.live) {
        if (Math.max(dx, dy) < LIFT) return;
        if (e.pointerType === "touch" && dy > dx) { start.current = null; return; }
        s.live = true; suppress.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        w.startDrag(id, e.clientX, e.clientY);
      }
      w.moveDrag(e.clientX, e.clientY, overBody(e.clientX, e.clientY) ? byId[id]?.slot ?? null : null);
    },
    onPointerUp() { if (start.current?.live) useWardrobe.getState().drop(); start.current = null; },
    onPointerCancel() { if (start.current?.live) useWardrobe.getState().cancelDrag(); start.current = null; },
    onClickCapture(e: { preventDefault(): void; stopPropagation(): void }) { if (suppress.current) { e.preventDefault(); e.stopPropagation(); suppress.current = false; } },
  });
}
