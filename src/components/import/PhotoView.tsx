"use client";
import type { DetectedGarment } from "@/contracts";

/** The photo, with an outline around the piece being looked at. */
export function PhotoView({ url, garment, className = "" }: { url: string; garment?: DetectedGarment; className?: string }) {
  const b = garment?.box;
  return (
    <div className={`relative w-fit ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
      <img src={url} alt="The outfit you brought" className="max-h-[46dvh] max-w-full md:max-h-[calc(100dvh-240px)]" />
      {b && <span aria-hidden className="pointer-events-none absolute border border-white outline-1 outline-black" style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }} />}
    </div>
  );
}
