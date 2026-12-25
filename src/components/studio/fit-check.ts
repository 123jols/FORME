"use client";
import { useEffect, useRef, type RefObject } from "react";
import { create } from "zustand";
import { stageControls } from "@/components/shell/stage-view";
import { createFitCheck, type FitCheck } from "@/motion/fit-check";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";

/** off: the studio. turning: the interface has stepped back. summary: what there is to say about the outfit. */
export const useFitCheck = create<{ phase: "off" | "turning" | "summary"; /** Height of the summary on a phone. */ foot: number }>(() => ({ phase: "off", foot: 320 }));
export const startFitCheck = () => { stageControls()?.setView("front", false); useFitCheck.setState({ phase: "turning" }); };
export const endFitCheck = () => useFitCheck.setState({ phase: "off" });

/** Runs the turn while its screen is mounted. The first touch, wheel or key gives the mannequin to the person and brings the summary. */
export function useTurn(summary: RefObject<HTMLElement | null>, veil: RefObject<HTMLElement | null>) {
  const check = useRef<FitCheck | null>(null);
  useEffect(() => {
    const c = check.current = createFitCheck(prefersReducedMotion), stage = stageControls();
    let raf = 0, last = performance.now(), view: string | null = null;
    const take = () => c.takeOver();
    const inputs = ["pointerdown", "wheel", "keydown"] as const;
    for (const i of inputs) addEventListener(i, take, { capture: true, passive: true });
    c.start();
    const frame = (now: number) => {
      c.step(Math.min(0.1, (now - last) / 1000)); last = now;
      const p = c.pose;
      if (c.state === "turning" && !p.view) stage?.setYaw(p.yaw, false);
      if (p.view && p.view !== view && c.state !== "taken") stage?.setView(view = p.view, false);
      if (veil.current) veil.current.style.opacity = String(1 - p.veil);
      if (summary.current) summary.current.style.opacity = String(p.summary);
      if (p.summary > 0 && useFitCheck.getState().phase === "turning") useFitCheck.setState({ phase: "summary" });
      if (c.state === "turning" || p.summary < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); for (const i of inputs) removeEventListener(i, take, true); };
  }, [summary, veil]);
}
