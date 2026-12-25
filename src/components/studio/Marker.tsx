"use client";
import { useEffect, useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import type { StageRect } from "@/three/types";

/** The garment under a point: where several overlap, the smallest, because it lies in front. */
export function garmentAt(bounds: Record<string, StageRect>, x: number, y: number): string | null {
  let best: string | null = null, area = Infinity;
  for (const [id, b] of Object.entries(bounds)) {
    if (id === "mannequin" || x < b.x || y < b.y || x > b.x + b.width || y > b.y + b.height) continue;
    if (b.width * b.height < area) { area = b.width * b.height; best = id; }
  }
  return best;
}

/** Reports the garment under a mouse resting on the mannequin. Touch has no hover, and a drag is a rotation. */
export function useStageHover(onHover: (id: string | null) => void) {
  useEffect(() => {
    let last: string | null = null;
    const move = (e: PointerEvent) => {
      const over = e.pointerType === "mouse" && !e.buttons && e.target instanceof Element && !!e.target.closest("[data-testid=stage]");
      const id = over ? garmentAt(stageControls()?.screenBounds() ?? {}, e.clientX, e.clientY) : null;
      if (id !== last) { last = id; onHover(id); }
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [onHover]);
}

/** One dot with the name beside it, following the garment while the figure turns. */
export function Marker({ id, name }: { id: string; name: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      const b = stageControls()?.screenBounds()[id], el = root.current;
      if (el) { el.style.visibility = b ? "visible" : "hidden"; if (b) el.style.transform = `translate(${b.x + b.width / 2}px, ${b.y + b.height * 0.42}px)`; }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return <div ref={root} aria-hidden data-testid="garment-marker" className="!pointer-events-none fixed left-0 top-0 z-chrome" style={{ visibility: "hidden" }}><span className="absolute -left-[4.5px] -top-[4.5px] size-[9px] rounded-full bg-ink outline outline-1 outline-white" /><span className="absolute -top-2.5 left-3 whitespace-nowrap bg-paper px-1 text-small">{name}</span></div>;
}
