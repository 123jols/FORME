"use client";
import { useEffect, useState } from "react";
import { createRail, type Rail } from "@/motion/wardrobe";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";
import { useRotation } from "@/state";

function createLine() {
  const rail = createRail({ count: 1, reduced: prefersReducedMotion });
  let raf = 0, last = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (dt > 0) rail.step(dt);
    useRotation.getState().setIndex(rail.settled ? rail.target : rail.value);
    raf = rail.settled ? 0 : requestAnimationFrame(frame);
  };
  return {
    rail, stop() { cancelAnimationFrame(raf); raf = 0; },
    act(f: (r: Rail) => void) { f(rail); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
  };
}
/** Drives the line-up: one rail for drag, wheel, keys and the progress line. The stage only reads `useRotation().index`. */
export function useLine(count: number) {
  const [line] = useState(createLine);
  useEffect(() => { line.rail.setCount(count); line.rail.set(useRotation.getState().index); }, [line, count]);
  useEffect(() => line.stop, [line]);
  return line.act;
}
