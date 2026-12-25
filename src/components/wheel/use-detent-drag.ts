"use client";
import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from "react";
import { createMomentum, type Momentum } from "@/motion/momentum";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";
import { TICK_GAP } from "./drum";
import { snapToStep } from "./units";

interface Options {
  el: RefObject<HTMLElement | null>;
  value: number; min: number; max: number; step: number; vertical: boolean; disabled: boolean;
  /** Paint the drum at a position. Called outside React. */ draw(value: number): void;
  onChange(value: number): void; onCommit?(value: number): void;
}

/**
 * Turns pointer, wheel and key input into one gesture. onChange fires at every detent passed,
 * including while coasting; onCommit fires once, when the drum has come to rest.
 */
export function useDetentDrag(options: Options) {
  const o = useRef(options);
  const m = useRef<Momentum | null>(null);
  const raf = useRef(0);
  const last = useRef(0);
  const sent = useRef(options.value);
  /** True from first touch until commit. External values are ignored meanwhile. */
  const active = useRef(false);
  const held = useRef(false);
  const changed = useRef(false);
  useEffect(() => { o.current = options; });

  const emit = useCallback((v: number) => {
    const { step, min, max } = o.current;
    const snapped = snapToStep(v, step, min, max);
    if (snapped === sent.current) return;
    sent.current = snapped; changed.current = true;
    o.current.onChange(snapped);
  }, []);

  const commit = useCallback(() => {
    active.current = false;
    if (!changed.current) return;
    changed.current = false;
    o.current.onCommit?.(sent.current);
  }, []);

  const momentum = useCallback(() => {
    if (!m.current) {
      const s = o.current;
      m.current = createMomentum({
        value: s.value / s.step, friction: 3.4, stiffness: 20, maxSpeed: 420,
        min: Math.ceil(s.min / s.step - 1e-6), max: Math.floor(s.max / s.step + 1e-6),
        snaps: Math.round, restDistance: 0.01, restSpeed: 0.2,
      });
    }
    return m.current;
  }, []);

  const loop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    last.current = performance.now();
    const frame = (now: number) => {
      const p = momentum();
      p.step(Math.max(0, now - last.current) / 1000);
      last.current = now;
      o.current.draw(p.value * o.current.step);
      if (active.current) emit(p.value * o.current.step);
      if (p.settled) { if (active.current && !held.current) commit(); return; }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [commit, emit, momentum]);

  /** Limits or step changed (units switched): start again from the current value. */
  useEffect(() => {
    m.current = null;
    momentum();
    o.current.draw(o.current.value);
  }, [options.step, options.min, options.max, momentum]);

  /** Undo, reset or a preset moved the value from outside: roll there. */
  useEffect(() => {
    if (active.current) return;
    sent.current = options.value;
    const p = momentum(), to = options.value / o.current.step;
    if (Math.abs(p.value - to) < 1e-4) return;
    if (prefersReducedMotion()) { p.set(to); o.current.draw(options.value); return; }
    p.animateTo(to); loop();
  }, [options.value, momentum, loop]);

  useEffect(() => () => { cancelAnimationFrame(raf.current); commit(); }, [commit]);

  /** One key press, wheel notch or typed number. */
  const moveTo = useCallback((v: number, hold = false) => {
    if (o.current.disabled) return;
    const target = snapToStep(v, o.current.step, o.current.min, o.current.max);
    active.current = true; held.current = hold;
    const p = momentum();
    emit(target);
    if (prefersReducedMotion()) p.set(target / o.current.step); else p.animateTo(target / o.current.step);
    // While rolling there, intermediate detents are not news: the target was already sent.
    active.current = false;
    o.current.draw(p.value * o.current.step);
    loop();
    if (!hold) commit();
  }, [commit, emit, loop, momentum]);

  // Wheel needs a non-passive listener.
  const { el, disabled } = options;
  useEffect(() => {
    const node = el.current;
    if (!node || disabled) return;
    let idle = 0, rest = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      // Inside a scrolling panel, vertical scrolling stays with the panel unless the drum has focus.
      if (!sideways && document.activeElement !== node && scrollsVertically(node)) return;
      e.preventDefault();
      const delta = (sideways ? e.deltaX : -e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
      const p = momentum();
      if (!active.current) { active.current = true; rest = p.value; }
      held.current = true;
      cancelAnimationFrame(raf.current);
      // A mouse notch (100) moves two ticks; a trackpad moves continuously.
      rest = Math.min(o.current.max / o.current.step, Math.max(o.current.min / o.current.step, rest + delta / 50));
      p.set(rest);
      o.current.draw(p.value * o.current.step);
      emit(p.value * o.current.step);
      clearTimeout(idle);
      idle = window.setTimeout(() => { held.current = false; p.fling(0); loop(); }, 140);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => { node.removeEventListener("wheel", onWheel); clearTimeout(idle); };
  }, [el, disabled, emit, loop, momentum]);

  const drag = useRef<{ id: number; from: number; value: number } | null>(null);
  const along = (e: PointerEvent) => (options.vertical ? e.clientY : -e.clientX);

  return {
    moveTo,
    /** Key released or focus lost: a held arrow key is one undo step. */
    endHold: useCallback(() => { if (held.current) { held.current = false; commit(); } }, [commit]),
    current: useCallback(() => sent.current, []),
    pointer: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (options.disabled || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        cancelAnimationFrame(raf.current);
        const p = momentum();
        p.grab(e.timeStamp);
        active.current = true; held.current = true;
        drag.current = { id: e.pointerId, from: along(e), value: p.value };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        const p = momentum();
        p.drag(d.value + (along(e) - d.from) / TICK_GAP, e.timeStamp);
        o.current.draw(p.value * o.current.step);
        emit(p.value * o.current.step);
      },
      onPointerUp: finish, onPointerCancel: finish,
    },
  };

  function finish(e: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null; held.current = false;
    const p = momentum();
    if (prefersReducedMotion()) p.set(Math.round(p.value)); else p.release(e.timeStamp);
    loop();
  }
}

function scrollsVertically(node: HTMLElement): boolean {
  for (let n = node.parentElement; n && n !== document.body; n = n.parentElement) {
    if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return true;
  }
  return document.documentElement.scrollHeight > window.innerHeight + 1;
}
