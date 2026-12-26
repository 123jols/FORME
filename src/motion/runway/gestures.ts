import { pixelsPerPlace } from "./place";
import type { Runway } from "./runway";

export interface GestureOptions {
  /** A press that did not become a drag, px from the element's top left. Return the look that was hit, or null. */ hit?: (x: number, y: number, e: PointerEvent) => number | null;
  /** The front look itself was pressed. */ onFront?: (index: number) => void;
}
/** Before this the finger may still be scrolling the page or just pressing. */
const SLOP = 6;

/** Drag, press and arrow keys on one element. The browser keeps vertical scrolling (touch-action: pan-y). Returns the undo. */
export function bindRunway(el: HTMLElement, runway: Runway, o: GestureOptions = {}): () => void {
  let id: number | null = null, x0 = 0, y0 = 0, scale = 1, dragging = false, swallow = false;
  const before = el.style.touchAction;
  el.style.touchAction = "pan-y";

  const down = (e: PointerEvent) => {
    swallow = false;
    if (id !== null || !e.isPrimary || e.button !== 0) return;
    if ((e.target as Element).closest?.("button, a, input, select, textarea")) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dragging = false;
    scale = Math.max(1, pixelsPerPlace(runway.layout()));
    // A finger on a turning runway stops it under the finger.
    runway.grab(e.timeStamp);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0;
    if (!dragging) {
      if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(e.clientY - y0)) return;
      dragging = swallow = true;
      x0 = e.clientX; // From here, so passing the slop is no jump.
      el.setPointerCapture?.(e.pointerId);
      return;
    }
    runway.drag(-dx / scale, e.timeStamp);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    setTimeout(() => { swallow = false; }, 0); // The click of this drag comes before that.
    runway.release(e.timeStamp);
    if (dragging || e.type !== "pointerup" || Math.hypot(e.clientX - x0, e.clientY - y0) > SLOP * 1.5) return;
    const box = el.getBoundingClientRect();
    const index = o.hit?.(e.clientX - box.left, e.clientY - box.top, e) ?? null;
    if (index === null) return;
    if (runway.state().chosen === index && runway.state().front === index) o.onFront?.(index); else runway.go(index);
  };
  const click = (e: MouseEvent) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } };
  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as Element).closest?.("input, select, textarea, [role=slider]")) return;
    if (e.key === "ArrowRight") runway.next();
    else if (e.key === "ArrowLeft") runway.previous();
    else if (e.key === "Home") runway.go(0);
    else if (e.key === "End") runway.go(runway.layout().count - 1);
    else return;
    e.preventDefault();
  };

  el.addEventListener("pointerdown", down);
  // On window: before the capture starts the finger may already have left the element.
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  el.addEventListener("click", click, true);
  el.addEventListener("keydown", key);
  return () => {
    if (id !== null) runway.release(performance.now());
    el.style.touchAction = before;
    el.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    el.removeEventListener("click", click, true);
    el.removeEventListener("keydown", key);
  };
}
