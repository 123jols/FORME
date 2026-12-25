"use client";
import { useRef, type PointerEvent } from "react";
import { stageControls, useStageView } from "@/components/shell/stage-view";
import { wearPiece } from "@/components/closet/photo-wear";
import { toast } from "@/components/shell/toast";
import type { ClosetTarget } from "@/contracts";
import { currentArrangement, useClosetSpace, useLibrary } from "@/state";

const LIFT = 10;
/** What lies under the pointer: something marked data-unit, the mannequin, or a piece of the 3D furniture. Up close, with the figure out of the picture, the open room stands for it. */
export function targetAt(x: number, y: number): ClosetTarget | null {
  const el = document.elementsFromPoint(x, y).find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.unit);
  if (el?.dataset.unit) return { kind: "unit", unitId: el.dataset.unit, ...(el.dataset.at ? { at: Number(el.dataset.at) } : {}) };
  const stage = stageControls(), room = useStageView.getState().clothes, b = stage?.screenBounds().mannequin;
  const seen = b && (!room || (b.x + b.width / 2 > room.x && b.x + b.width / 2 < room.x + room.width));
  if (seen && x > b.x - 24 && x < b.x + b.width + 24 && y > b.y && y < b.y + b.height) return { kind: "mannequin" };
  if (!stage || !room || x < room.x || x > room.x + room.width || y < room.y || y > room.y + room.height) return null;
  const open = useClosetSpace.getState().openUnitId, units = new Set(currentArrangement().units.map((u) => u.id));
  // Up close the other furniture lies behind the open one, so only the overview takes drops on it.
  const under = open ? undefined : Object.entries(stage.railBounds()).filter(([id, r]) => id !== open && units.has(id) && x > r.x && x < r.x + r.width && y > r.y && y < r.y + r.height).sort(([, p], [, q]) => p.width * p.height - q.width * q.height)[0];
  return under ? { kind: "unit", unitId: under[0] } : seen ? null : { kind: "mannequin" };
}
/** Lets go of the dragged piece and says what happened when that is not visible by itself. */
export function dropPiece() {
  const s = useClosetSpace.getState(), over = s.drag?.over, id = s.drag?.itemId ?? "", name = useLibrary.getState().closet.find((c) => c.id === s.drag?.itemId)?.name ?? "It", did = s.drop();
  if (did === "laundry") toast(`${name} is in the laundry basket`);
  else if (did === "favorite") toast(`${name} is a favorite`);
  else if (did === null && over?.kind === "mannequin" && !wearPiece(id)) toast(`${name} has no similar 3D shape yet, so it cannot be worn here.`);
}
/** Drag an owned piece onto the mannequin or into another drawer. In a list a vertical swipe still scrolls; in a strip a sideways one does. */
export function useClosetDrag(strip = false) {
  const start = useRef<{ id: string; x: number; y: number; live: boolean } | null>(null), suppress = useRef(false);
  return (id: string) => ({
    onPointerDown(e: PointerEvent) { if (e.button === 0) { start.current = { id, x: e.clientX, y: e.clientY, live: false }; suppress.current = false; } },
    onPointerMove(e: PointerEvent) {
      const s = start.current, store = useClosetSpace.getState();
      if (!s) return;
      const dx = Math.abs(e.clientX - s.x), dy = Math.abs(e.clientY - s.y);
      if (!s.live) {
        if (Math.max(dx, dy) < LIFT) return;
        if (e.pointerType === "touch" && (strip ? dx > dy : dy > dx)) { start.current = null; return; }
        s.live = true; suppress.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        store.startDrag(id, e.clientX, e.clientY);
      }
      store.moveDrag(e.clientX, e.clientY, targetAt(e.clientX, e.clientY));
    },
    onPointerUp() { if (start.current?.live) dropPiece(); start.current = null; },
    onPointerCancel() { if (start.current?.live) useClosetSpace.getState().cancelDrag(); start.current = null; },
    onClickCapture(e: { preventDefault(): void; stopPropagation(): void }) { if (suppress.current) { e.preventDefault(); e.stopPropagation(); suppress.current = false; } },
  });
}
