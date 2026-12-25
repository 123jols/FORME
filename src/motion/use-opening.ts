"use client";
import { useSyncExternalStore } from "react";
import { openingLength, openingMs, openingPose, type OpeningPose } from "./opening";
import { prefersReducedMotion } from "./use-reduced-motion";

const KEY = "forme-opened";
let state: "waiting" | "playing" | "controls" | "done" = "waiting";
const listeners = new Set<() => void>();
const move = (s: typeof state) => { state = s; listeners.forEach((f) => f()); };
const seen = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return true; } };

/**
 * Plays the opening once per browser session, after the first dressed frame. `apply` gets every pose and finally null.
 * Any key, press, wheel or touch ends it at once, and that input still does its work. Returns a stop function.
 */
export function playOpening(apply: (pose: OpeningPose | null) => void): () => void {
  if (state !== "waiting") return () => undefined;
  if (seen()) { move("done"); return () => undefined; }
  const reduced = prefersReducedMotion(), end = reduced ? 220 : openingLength, inputs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  let raf = 0, t = 0, last = performance.now();
  const stop = () => {
    if (state === "done") return;
    cancelAnimationFrame(raf);
    for (const i of inputs) removeEventListener(i, stop, true);
    try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode: it may play again */ }
    apply(null); move("done");
  };
  const frame = (now: number) => {
    // The first frames of a page are often late; a late frame slows the opening instead of cutting it.
    t += Math.min(50, Math.max(0, now - last)); last = now;
    if (t >= end) { stop(); return; }
    if (state === "playing" && (reduced || t >= openingMs.controlsAt)) move("controls");
    apply(openingPose(t, reduced)); raf = requestAnimationFrame(frame);
  };
  for (const i of inputs) addEventListener(i, stop, { capture: true, passive: true });
  apply(openingPose(0, reduced)); move("playing"); raf = requestAnimationFrame(frame);
  return stop;
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** For the controls: false while the opening keeps them back. They fade in over openingMs.controls when it turns true. */
export const useOpened = () => useSyncExternalStore(subscribe, () => state !== "playing", () => true);
