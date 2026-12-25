"use client";
import { useEffect, useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import type { RackPiece } from "@/contracts";
import { useRackStore } from "@/state";

/** The drawn rack for keyboards and screen readers: one button per piece, lying over it. The pointer goes through to the scene. */
export function RackButtons({ pieces, current, onPick }: { pieces: RackPiece[]; current: string | null; onPick(id: string): void }) {
  const root = useRef<HTMLUListElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      const bounds = stageControls()?.railBounds() ?? {};
      for (const el of root.current?.children ?? []) if (el instanceof HTMLElement) {
        const b = bounds[el.dataset.id ?? ""], to = b ? `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px)` : "";
        if (!b || el.style.transform === to) continue;
        Object.assign(el.style, { transform: to, width: `${Math.round(b.width)}px`, height: `${Math.round(b.height)}px` });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, []);
  // Arrows browse: they bring a piece forward. Enter tries it on.
  const browse = (e: React.KeyboardEvent) => {
    const all = [...(root.current?.querySelectorAll("button") ?? [])], at = all.findIndex((b) => b === document.activeElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined || at < 0) return;
    e.preventDefault();
    if (all[to]) { all[to].focus({ preventScroll: true }); useRackStore.getState().setIndex(to); }
  };
  return (
    <ul ref={root} onKeyDown={browse} aria-label="Clothes on the rack. Arrow keys browse, Enter tries on." className="pointer-events-none fixed inset-0 overflow-hidden">
      {pieces.map((p) => <li key={p.id} data-id={p.id} className="absolute left-0 top-0"><button type="button" data-testid={`rack-piece-${p.id}`} data-name={p.name} aria-label={p.name} aria-pressed={p.id === current} className="size-full" onClick={() => onPick(p.id)} /></li>)}
    </ul>
  );
}
