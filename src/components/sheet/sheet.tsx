"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createMomentum, type Momentum } from "@/motion/momentum";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";

export interface SheetProps {
  label: string;
  /** Visible content heights in px, lowest first. 0 leaves the handle and header. Leave out stops that are not allowed now. */ snaps: readonly number[];
  /** Index into snaps. */ index: number;
  /** A gesture chose this stop. Use it to reframe the stage. */ onSnap(index: number): void;
  /** Stays visible at every stop. */ header?: ReactNode; children: ReactNode;
  /** CSS length kept free below, e.g. the navigation bar. */ bottom?: string;
}

/** Bottom sheet that follows the finger. It is not modal: the mannequin above stays usable. */
export function Sheet({ label, snaps, index, onSnap, header, children, bottom = "var(--safe-bottom)" }: SheetProps) {
  const id = useId();
  const panel = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), handle = useRef<HTMLButtonElement>(null);
  const motion = useRef<Momentum | null>(null), raf = useRef(0), dragged = useRef(false);
  const top = Math.max(...snaps), rest = snaps[Math.min(index, snaps.length - 1)] ?? 0;
  const live = useRef({ snaps, top, rest, index, onSnap });
  useLayoutEffect(() => { live.current = { snaps, top, rest, index, onSnap }; });

  const physics = useCallback(() => (motion.current ??= createMomentum({
    value: live.current.rest, friction: 7, stiffness: 21, maxSpeed: 4000, restDistance: 0.3, restSpeed: 4,
    snaps: (v) => live.current.snaps.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)),
  })), []);
  const paint = useCallback(() => { if (panel.current) panel.current.style.transform = `translateY(${live.current.top - physics().value}px)`; }, [physics]);

  const run = useCallback(() => {
    cancelAnimationFrame(raf.current);
    let last = performance.now();
    const frame = (now: number) => {
      const m = physics();
      m.step(Math.max(0, now - last) / 1000); last = now;
      paint();
      if (!m.settled) raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [paint, physics]);

  const settle = useCallback((to: number) => {
    const m = physics();
    if (prefersReducedMotion()) m.set(to); else m.animateTo(to);
    run();
  }, [physics, run]);

  useLayoutEffect(paint, [paint, top]);
  useEffect(() => { if (Math.abs(physics().target - rest) > 0.5) settle(rest); }, [rest, top, physics, settle]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // What slides out of sight must not keep the focus.
  useEffect(() => { if (rest === 0 && body.current?.contains(document.activeElement)) handle.current?.focus(); }, [rest]);

  const gesture = useRef<{ y: number; value: number } | null>(null);
  const grab = useCallback((y: number, t: number) => {
    cancelAnimationFrame(raf.current);
    physics().grab(t); gesture.current = { y, value: physics().value };
  }, [physics]);
  const move = useCallback((y: number, t: number) => {
    const g = gesture.current, { snaps: s, top: max } = live.current;
    if (!g) return;
    physics().drag(Math.min(max, Math.max(Math.min(...s), g.value + g.y - y)), t);
    paint();
  }, [paint, physics]);
  const drop = useCallback((t: number) => {
    if (!gesture.current) return;
    gesture.current = null;
    const m = physics();
    m.release(t);
    const { snaps: s, index: was, onSnap: tell } = live.current, to = m.target;
    const next = s.reduce((a, b, i) => (Math.abs(b - to) < Math.abs(s[a] - to) ? i : a), 0);
    settle(s[next]);
    if (next !== was) tell(next);
  }, [physics, settle]);

  // Content scrolls by itself only when the sheet is at its highest stop; otherwise the same finger moves the sheet.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null, mode: "undecided" | "sheet" | "native" = "native";
    const onStart = (e: TouchEvent) => {
      if (mode === "sheet") return;
      const own = e.target instanceof Element && e.target.closest("input, textarea, select, [role=slider]");
      mode = e.touches.length === 1 && !own ? "undecided" : "native";
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onMove = (e: TouchEvent) => {
      if (!start || mode === "native") return;
      const { clientX, clientY } = e.touches[0];
      if (mode === "undecided") {
        const dx = clientX - start.x, dy = clientY - start.y;
        if (Math.hypot(dx, dy) < 6) return;
        const open = physics().value >= live.current.top - 1;
        mode = Math.abs(dx) > Math.abs(dy) || (open && (dy < 0 || el.scrollTop > 0)) ? "native" : "sheet";
        if (mode === "sheet") grab(clientY, e.timeStamp);
      }
      if (mode === "sheet") { if (e.cancelable) e.preventDefault(); move(clientY, e.timeStamp); }
    };
    const onEnd = (e: TouchEvent) => { if (e.touches.length) return; if (mode === "sheet") drop(e.timeStamp); mode = "native"; };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd); el.addEventListener("touchcancel", onEnd);
    return () => { el.removeEventListener("touchstart", onStart); el.removeEventListener("touchmove", onMove); el.removeEventListener("touchend", onEnd); el.removeEventListener("touchcancel", onEnd); };
  }, [drop, grab, move, physics]);

  const go = (i: number) => { const n = Math.min(snaps.length - 1, Math.max(0, i)); if (n !== index) onSnap(n); };
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-sheet overflow-hidden" style={{ bottom }}>
      <section ref={panel} aria-label={label} className="pointer-events-auto absolute inset-x-0 bottom-0 rounded-t-sheet bg-surface will-change-transform"
        onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented && index > 0) { e.preventDefault(); go(0); handle.current?.focus(); } }}>
        <button ref={handle} type="button" aria-expanded={rest > 0} aria-controls={id} aria-label={`${label}, ${rest > 0 ? "lower" : "raise"}`} className="grid h-6 w-full touch-none place-items-center"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragged.current = false; grab(e.clientY, e.timeStamp); }}
          onPointerMove={(e) => { if (gesture.current && Math.abs(e.clientY - gesture.current.y) > 4) dragged.current = true; if (dragged.current) move(e.clientY, e.timeStamp); }}
          onPointerUp={(e) => drop(e.timeStamp)} onPointerCancel={(e) => drop(e.timeStamp)}
          onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); go(index + 1); } else if (e.key === "ArrowDown") { e.preventDefault(); go(index - 1); } }}
          onClick={() => { if (!dragged.current) go(rest > 0 ? 0 : 1); dragged.current = false; }}>
          <span aria-hidden className="h-0.5 w-9 bg-line-strong" />
        </button>
        {header && <div className="overflow-x-auto px-4 [scrollbar-width:none]">{header}</div>}
        <div ref={body} id={id} inert={rest === 0} style={{ height: top }} className="overflow-y-auto overscroll-contain px-4">
          {children}
          {/* The part below the current stop is off screen, so the end of the content needs room to scroll up. */}
          <div aria-hidden style={{ height: top - rest }} />
        </div>
      </section>
    </div>
  );
}
