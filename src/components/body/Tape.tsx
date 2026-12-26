"use client";
import { useEffect, useRef } from "react";
import { stageControls } from "@/components/shell/stage-view";
import type { BodyKey } from "@/contracts";

/** A thin tape on the skin where the measure is taken. The line comes from the mannequin itself. */
export function Tape({ measure, value }: { measure: BodyKey; value: string }) {
  const line = useRef<SVGPolylineElement>(null), text = useRef<SVGTextElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const points = stageControls()?.tapeLine(measure) ?? [], end = points.at(-1);
      line.current?.setAttribute("points", points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "));
      if (!text.current) return;
      text.current.style.display = end ? "" : "none";
      if (end) { text.current.setAttribute("x", String(Math.min(innerWidth - 64, end.x + 10))); text.current.setAttribute("y", String(end.y + 4)); }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [measure]);
  return (
    <svg aria-hidden className="pointer-events-none fixed inset-0 h-full w-full !pointer-events-none">
      <polyline ref={line} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <text ref={text} className="measure" fontSize={13} fill="var(--ink)" stroke="var(--ground)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{value}</text>
    </svg>
  );
}
