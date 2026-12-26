"use client";
import { useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { garmentAt } from "@/components/studio/Marker";

/** Lies over the mannequin on a page that scrolls: sideways turns it, up and down moves the page, a tap picks what it wears. */
export function HeroPad({ onPiece }: { onPiece(garmentId: string): void }) {
  const from = useRef<{ x: number; y: number; yaw: number; moved: boolean } | null>(null);
  return (
    <div aria-hidden className="pointer-events-auto absolute inset-0 cursor-grab touch-pan-y select-none"
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, yaw: stageControls()?.yaw() ?? 0, moved: false }; }}
      onPointerMove={(e) => { const f = from.current; if (!f) return; const by = e.clientX - f.x; if (!f.moved && Math.abs(by) < 7) return; f.moved = true; stageControls()?.setYaw(f.yaw + by * (Math.PI / 300), false); }}
      onPointerUp={(e) => { const f = from.current; from.current = null; if (!f || f.moved || Math.abs(e.clientY - f.y) > 7) return; const id = garmentAt(stageControls()?.screenBounds() ?? {}, e.clientX, e.clientY); if (id) onPiece(id); }}
      onPointerCancel={() => { from.current = null; }} />
  );
}
