"use client";
import { useMemo } from "react";
import type { ClosetItem, StorageUnit } from "@/contracts";
import { useArrangement } from "@/state";
import { planCloset, UNIT, type Cell } from "@/three/closet/layout";

/** Front view of the person's own furniture, from the same plan as the 3D closet. A picture for the pointer; the list beside it says the same in words. */
export function MiniCloset({ value, color, onPick }: { value: string | null; /** color of the new piece */ color?: string; onPick(unitId: string): void }) {
  const a = useArrangement(), plan = useMemo(() => planCloset(a.units), [a.units]);
  return (
    <svg aria-hidden data-testid="mini-closet" viewBox={`${plan.left - 0.02} -0.02 ${plan.width + 0.04} ${UNIT.height + 0.04}`} className="block max-h-64 w-full">
      <rect x={plan.left} y={0} width={plan.width} height={UNIT.height} fill="var(--raised)" stroke="var(--line-strong)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {[...plan.cells.values()].map((c) => {
        const u = a.units.find((x) => x.id === c.id);
        if (!u) return null;
        const usable = u.kind !== "basket" && u.kind !== "favorites", on = value === c.id, y = UNIT.height - c.y - c.h;
        return (
          <g key={c.id} data-unit={c.id} onClick={usable ? () => onPick(c.id) : undefined} className={usable ? "group cursor-pointer" : ""} opacity={usable ? 1 : 0.45}>
            <rect x={c.x} y={y} width={c.w} height={c.h} fill={on ? "var(--sunk)" : "transparent"} pointerEvents="all" stroke={on ? "var(--ink)" : "var(--line-strong)"} strokeWidth={on ? 1.75 : 0.6} vectorEffect="non-scaling-stroke" className={usable ? "group-hover:stroke-ink" : ""} />
            <Contents unit={u} cell={c} y={y} items={a.in[c.id] ?? []} coming={on ? color : undefined} />
          </g>
        );
      })}
    </svg>
  );
}

/** Real things in their real colors, drawn as simply as possible. */
function Contents({ unit, cell: c, y, items, coming }: { unit: StorageUnit; cell: Cell; y: number; items: ClosetItem[]; coming?: string }) {
  const colors = [...items.map((i) => i.colors[0] ?? "#c5c5c5"), ...(coming ? [coming] : [])], n = Math.max(1, colors.length);
  const mark = (x: number, top: number, w: number, h: number, i: number) => <rect key={i} x={x} y={top} width={w} height={h} fill={colors[i]} stroke="var(--line-strong)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />;
  const line = (x1: number, x2: number, at: number) => <line x1={x1} x2={x2} y1={at} y2={at} stroke="var(--line-strong)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />;
  if (unit.kind === "rail") {
    const step = Math.min(0.075, (c.w - 0.12) / n), bar = y + 0.09;
    return <>{line(c.x, c.x + c.w, bar)}{colors.map((_, i) => mark(c.x + 0.06 + i * step, bar + 0.05, Math.min(0.05, step * 0.75), Math.min(0.72, c.h - 0.3), i))}</>;
  }
  if (unit.kind === "drawer") {
    // A closed front with its handle; what lies inside is a thin row of colors above it.
    const step = Math.min(0.06, (c.w - 0.1) / n);
    return <>{line(c.x + c.w / 2 - 0.07, c.x + c.w / 2 + 0.07, y + c.h * 0.62)}{colors.map((_, i) => mark(c.x + 0.05 + i * step, y + c.h * 0.2, step * 0.8, 0.025, i))}</>;
  }
  if (unit.kind === "shelf") {
    const thick = Math.min(0.045, (c.h - 0.04) / Math.ceil(n / 2));
    return <>{colors.map((_, i) => mark(c.x + 0.05 + (i % 2) * (c.w / 2), y + c.h - thick * (Math.floor(i / 2) + 1), c.w / 2 - 0.09, thick * 0.85, i))}</>;
  }
  const columns = unit.kind === "tray" ? 6 : 3, rows = Math.ceil(n / columns), cell = (c.w - 0.06) / columns;
  const high = Math.min({ cabinet: 0.09, bag: 0.22, tray: 0.035 }[unit.kind as string] ?? 0.05, (c.h / rows) * 0.6);
  return <>{colors.map((_, i) => mark(c.x + 0.05 + (i % columns) * cell, y + c.h - (c.h / rows) * Math.floor(i / columns) - high, cell - 0.04, high, i))}</>;
}
