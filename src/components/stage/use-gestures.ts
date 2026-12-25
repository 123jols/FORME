import { useEffect, type RefObject } from "react";
import type { StageEngine } from "@/three/stage/engine";

const TAP_MS = 260, TAP_PX = 7;

/** Drag turns, two fingers or the wheel zoom, a drag while zoomed also pans, tap selects, double tap restores. */
export function useGestures(box: RefObject<HTMLDivElement | null>, engine: StageEngine | null, onTap: (x: number, y: number) => void) {
  useEffect(() => {
    const el = box.current;
    if (!el || !engine) return;
    const down = new Map<number, { x: number; y: number }>();
    let from = { x: 0, y: 0, yaw: 0, t: 0 }, tap = false, lastTap = 0, gap = 0, midY = 0;
    const perPx = () => Math.PI / Math.min(560, Math.max(300, el.clientWidth * 0.8));
    const grab = (x: number, y: number, t: number) => { from = { x, y, yaw: engine.yaw.value, t }; engine.yaw.grab(t); };
    const pair = () => { const [a, b] = [...down.values()]; return { gap: Math.hypot(a.x - b.x, a.y - b.y), y: (a.y + b.y) / 2 }; };

    // Pointers over the wardrobe's clothes belong to the clothes.
    let holding: number | null = null;
    const spot = (e: MouseEvent): [number, number] => { const b = el.getBoundingClientRect(); return [e.clientX - b.x, e.clientY - b.y]; };
    const start = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (holding !== null) return;
      if (engine.roomHits(...spot(e), e.timeStamp)) {
        try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
        holding = e.pointerId; engine.held = true; engine.roomDown(...spot(e), e.timeStamp);
        return;
      }
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      engine.held = true;
      if (down.size === 1) { tap = true; grab(e.clientX, e.clientY, e.timeStamp); }
      else if (down.size === 2) { tap = false; const p = pair(); gap = p.gap; midY = p.y; engine.yaw.release(e.timeStamp); engine.refresh(); }
    };
    const move = (e: PointerEvent) => {
      if (holding === e.pointerId) { engine.roomMove(...spot(e), e.timeStamp); return; }
      if (e.pointerType === "mouse" && !down.size && engine.inRoom(...spot(e))) engine.roomHover(...spot(e), e.timeStamp);
      const p = down.get(e.pointerId);
      if (!p) return;
      const dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (down.size === 2) {
        const q = pair();
        engine.zoomBy(q.gap / Math.max(1, gap)); engine.panBy(q.y - midY); gap = q.gap; midY = q.y;
        return;
      }
      if (down.size !== 1) return;
      if (tap && Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_PX) { tap = false; from.x = e.clientX; }
      if (tap) return;
      engine.yaw.drag(from.yaw + (e.clientX - from.x) * perPx(), e.timeStamp);
      engine.onYaw?.(engine.yaw.value);
      if (engine.zoomed) engine.panBy(dy);
      engine.refresh();
    };
    const end = (e: PointerEvent) => {
      if (holding === e.pointerId) { holding = null; engine.held = false; engine.roomUp(...spot(e), e.timeStamp, e.type === "pointercancel"); return; }
      if (!down.delete(e.pointerId)) return;
      if (down.size === 1) { const [p] = down.values(); grab(p.x, p.y, e.timeStamp); return; }
      if (down.size) return;
      engine.held = false;
      if (!engine.yaw.settled) engine.yaw.release(e.timeStamp);
      engine.refresh();
      if (!tap || e.type === "pointercancel" || e.timeStamp - from.t > TAP_MS * 2) return;
      if (e.timeStamp - lastTap < TAP_MS) { lastTap = 0; engine.resetFraming(); return; }
      lastTap = e.timeStamp;
      const b = el.getBoundingClientRect();
      onTap((e.clientX - b.x) / b.width, (e.clientY - b.y) / b.height);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault();
      if (engine.inRoom(...spot(e))) { engine.roomWheel((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 260); return; }
      engine.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014))); };
    const key = (e: KeyboardEvent) => {
      const act: Record<string, () => void> = {
        ArrowLeft: () => engine.turnTo(engine.yaw.target - Math.PI / 12), ArrowRight: () => engine.turnTo(engine.yaw.target + Math.PI / 12),
        "+": () => engine.zoomBy(1.2), "=": () => engine.zoomBy(1.2), "-": () => engine.zoomBy(1 / 1.2),
        "0": () => engine.resetFraming(), Home: () => engine.turnTo(0),
      };
      if (!act[e.key] || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); act[e.key]();
    };
    const stop = new AbortController(), on = { signal: stop.signal };
    el.addEventListener("pointerdown", start, on); el.addEventListener("pointermove", move, on);
    el.addEventListener("pointerup", end, on); el.addEventListener("pointercancel", end, on);
    el.addEventListener("wheel", wheel, { ...on, passive: false }); el.addEventListener("keydown", key, on);
    return () => stop.abort();
  }, [box, engine, onTap]);
}
