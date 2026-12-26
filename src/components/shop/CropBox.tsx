"use client";
import { useRef } from "react";
import { moveCrop, resizeCrop, sameCrop, type CropRect, type Grip } from "./crop";

interface Props {
  url: string; box: CropRect; onChange(box: CropRect): void;
  /** Pictures or garments that were found. Pressing one selects it. */ suggestions?: readonly CropRect[];
  /** What is being cut out, for screen readers. */ label?: string;
  /** Limit the height here, e.g. max-h-[50dvh]. */ className?: string;
}
const GRIPS: { id: Grip; name: string; at: string; mark: string }[] = [
  { id: "nw", name: "Top left corner", at: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize", mark: "left-1/2 top-1/2 border-l-2 border-t-2" },
  { id: "ne", name: "Top right corner", at: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize", mark: "right-1/2 top-1/2 border-r-2 border-t-2" },
  { id: "sw", name: "Bottom left corner", at: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize", mark: "bottom-1/2 left-1/2 border-b-2 border-l-2" },
  { id: "se", name: "Bottom right corner", at: "bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize", mark: "bottom-1/2 right-1/2 border-b-2 border-r-2" },
];
const place = ([x, y, w, h]: CropRect) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

type HoldProps = { as?: "div" | "button"; grip: Grip | null; box: CropRect; area: React.RefObject<HTMLDivElement | null>; onChange(box: CropRect): void } & Omit<React.HTMLAttributes<HTMLElement>, "onChange">;
/** The frame itself, or one of its corners: something to drag or to move with the arrow keys. */
function Hold({ as: As = "div", grip, box, area, onChange, ...rest }: HoldProps) {
  const from = useRef<{ x: number; y: number; box: CropRect } | null>(null);
  const change = (start: CropRect, dx: number, dy: number) => onChange(grip ? resizeCrop(start, grip, dx, dy) : moveCrop(start, dx, dy)), end = () => { from.current = null; };
  return (
    <As {...rest} {...(As === "button" ? { type: "button" as const } : {})} onPointerUp={end} onPointerCancel={end}
      onPointerDown={(e: React.PointerEvent) => { if (e.button) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, box }; }}
      onPointerMove={(e: React.PointerEvent) => {
        e.stopPropagation();
        const f = from.current, r = area.current?.getBoundingClientRect();
        if (f && r) change(f.box, (e.clientX - f.x) / r.width, (e.clientY - f.y) / r.height);
      }}
      onKeyDown={(e: React.KeyboardEvent) => {
        const by = ARROWS[e.key], step = e.shiftKey ? 0.05 : 0.01;
        if (by) { e.preventDefault(); e.stopPropagation(); change(box, by[0] * step, by[1] * step); }
      }} />
  );
}

/** The one crop tool. Everything outside the frame fades towards white. Drag the frame or a corner; arrow keys do the same, Shift for bigger steps. */
export function CropBox({ url, box, onChange, suggestions = [], label = "garment", className = "max-h-[52dvh]" }: Props) {
  const area = useRef<HTMLDivElement>(null);
  return (
    <div ref={area} className={`relative w-fit select-none ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
      <img src={url} alt="Your picture" draggable={false} className="block max-h-[inherit] max-w-full" />
      {/* The veil is clipped to the picture; the handles are not. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden"><span className="absolute" style={{ ...place(box), boxShadow: "0 0 0 2000px rgb(255 255 255 / 0.78)" }} /></div>
      <Hold grip={null} box={box} area={area} onChange={onChange} role="group" aria-label={`Frame around the ${label}. Arrow keys move it.`} tabIndex={0} data-testid="crop-frame" className="absolute cursor-move touch-none outline-1 outline-[#151515] focus-visible:outline-2" style={place(box)} />
      {suggestions.map((s, i) => sameCrop(s, box) ? null : (
        <button key={i} type="button" data-testid={`crop-suggestion-${i + 1}`} aria-label={`Use picture ${i + 1}`} onClick={() => onChange(s)} className="absolute border border-dashed border-[#151515] hover:border-solid" style={place(s)} />
      ))}
      <div className="pointer-events-none absolute" style={place(box)}>
        {GRIPS.map((g) => (
          <Hold as="button" key={g.id} grip={g.id} box={box} area={area} onChange={onChange} aria-label={`${g.name}. Arrow keys resize.`} data-testid={`crop-${g.id}`} className={`pointer-events-auto absolute size-11 touch-none ${g.at}`}>
            <span aria-hidden className={`absolute size-4 border-[#151515] ${g.mark}`} />
          </Hold>
        ))}
      </div>
    </div>
  );
}
