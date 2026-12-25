"use client";
import { useEffect, useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import type { GarmentDef } from "@/contracts";

/** The drawn rail for keyboards and screen readers: one button per piece, lying over it. The pointer goes through to the scene. */
export function RailButtons({ rail, current, onFocus }: { rail: GarmentDef[]; current?: string; onFocus(id: string): void }) {
  const root = useRef<HTMLUListElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      const bounds = stageControls()?.railBounds() ?? {};
      for (const el of root.current?.children ?? []) {
        const b = el instanceof HTMLElement ? bounds[el.dataset.id ?? ""] : undefined;
        if (el instanceof HTMLElement && b) Object.assign(el.style, { transform: `translate(${b.x}px, ${b.y}px)`, width: `${b.width}px`, height: `${b.height}px` });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <ul ref={root} aria-label="Clothes on the rail" className="!pointer-events-none fixed inset-0 z-chrome overflow-hidden">
      {rail.map((g) => <li key={g.id} data-id={g.id} className="absolute left-0 top-0"><button type="button" data-testid={`garment-${g.id}`} aria-label={g.name} aria-pressed={g.id === current} className="size-full" onClick={() => onFocus(g.id)} /></li>)}
    </ul>
  );
}
