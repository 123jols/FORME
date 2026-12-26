"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { prefersReducedMotion, useReducedMotion } from "../use-reduced-motion";
import { bindRunway, type GestureOptions } from "./gestures";
import type { RunwayLayout } from "./place";
import { createRunway, type Runway, type RunwayOptions, type RunwayState } from "./runway";

/** Lets go of the browser, not of the runway: React may unmount and mount the same component again. */
function useBrowser(runway: Runway) {
  const reduced = useReducedMotion();
  useEffect(() => { runway.refresh(); }, [runway, reduced]);
  useEffect(() => {
    const show = () => runway.setVisible(document.visibilityState === "visible");
    show();
    document.addEventListener("visibilitychange", show);
    return () => { document.removeEventListener("visibilitychange", show); runway.setVisible(false); };
  }, [runway]);
}

/**
 * One runway for as long as the component lives. Renders only when the front look, the chosen look, resting or idle changes.
 * Pass `layout` as a constant or memo; its number of places stays what it was at first.
 */
export function useRunway(o: Omit<RunwayOptions, "reduced" | "clock" | "timers">): RunwayState & { runway: Runway } {
  const [runway] = useState(() => createRunway({ ...o, reduced: prefersReducedMotion }));
  const layout: RunwayLayout = o.layout;
  useEffect(() => { if (runway.layout() !== layout) runway.setLayout(layout); }, [runway, layout]);
  useBrowser(runway);
  const state = useSyncExternalStore(runway.subscribe, runway.state, runway.state);
  return { ...state, runway };
}

/** `ref` for the element that takes drags, presses and arrow keys (give it tabIndex 0 and a label). `gestures` must be stable. */
export function useRunwayGestures(runway: Runway, gestures?: GestureOptions) {
  return useCallback((el: HTMLElement | null) => (el ? bindRunway(el, runway, gestures) : undefined), [runway, gestures]);
}
