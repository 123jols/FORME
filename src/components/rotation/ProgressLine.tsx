"use client";
import { lookNumber } from "@/lib/outfit";

interface Props { numbers: number[]; index: number; name: string; onScrub(to: number): void; onStep(by: number): void; onGo(to: number): void }
/** Thin line with look numbers. Drag along it, or use the arrow keys. */
export function ProgressLine({ numbers, index, name, onScrub, onStep, onGo }: Props) {
  const n = numbers.length, end = Math.max(1, n - 1), at = Math.min(n - 1, Math.max(0, Math.round(index)));
  const every = Math.ceil(n / 6), part = Math.max(100 / n, 8), place = (i: number) => (i / end) * (100 - part);
  const from = (e: React.PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - b.x) / b.width)) * (n - 1); };
  return (
    <div className="w-full md:w-60">
      <p className="flex gap-3 text-small"><span className="measure">{lookNumber(numbers[at])}</span><span className="truncate">{name}</span></p>
      <div role="slider" tabIndex={0} aria-label="Looks" aria-valuemin={1} aria-valuemax={n} aria-valuenow={at + 1} aria-valuetext={`Look ${lookNumber(numbers[at])}, ${name}, ${at + 1} of ${n}`} className="relative h-11 cursor-pointer touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onScrub(from(e)); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onScrub(from(e)); }}
        onPointerUp={(e) => onGo(Math.round(from(e)))}
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], to = { Home: 0, End: n - 1 }[e.key];
          if (by) onStep(by); else if (to !== undefined) onGo(to); else return;
          e.preventDefault(); e.stopPropagation();
        }}>
        <span className="absolute inset-x-0 top-3 h-px bg-line" />
        <span className="absolute top-[11.5px] h-0.5 bg-ink" style={{ left: `${place(Math.min(n - 1, Math.max(0, index)))}%`, width: `${part}%` }} />
        {numbers.map((x, i) => (i === n - 1 || (i % every === 0 && n - 1 - i >= every)) && Math.abs(i - at) > every / 2 && (
          <span key={i} aria-hidden className="measure absolute top-5 -translate-x-1/2 text-label text-muted" style={{ left: `${part / 2 + place(i)}%` }}>{lookNumber(x)}</span>
        ))}
      </div>
    </div>
  );
}
