import type { Box } from "@/contracts";
import { bottom, clamp, right } from "./geometry";
import type { FigureShape, Point } from "./types";

export type Side = -1 | 1;
export interface Target { y: number; /** 0..n, lower is a better place to point at */ cost: number; /** Set when the line has to reach a piece worn inside another. */ inside?: Point }

/** A figure placed on the poster, with questions the layout asks about its outline. */
export function placeFigure(shape: FigureShape, box: Box) {
  const rows = shape.profile.length;
  const px = (x: number) => box.x + x * box.width;
  const py = (y: number) => box.y + y * box.height;
  const row = (y: number) => clamp(Math.floor(((y - box.y) / box.height) * rows), 0, rows - 1);
  const occupied = (r: [number, number]) => r[1] > r[0];

  /** Outermost x of the figure between two heights, or null when nothing is there. */
  function edge(side: Side, y0: number, y1: number): number | null {
    if (y1 < box.y || y0 > bottom(box)) return null;
    let best: number | null = null;
    for (let i = row(y0); i <= row(y1); i++) {
      const r = shape.profile[i];
      if (!occupied(r)) continue;
      const x = px(side < 0 ? r[0] : r[1]);
      best = best === null ? x : side < 0 ? Math.min(best, x) : Math.max(best, x);
    }
    return best;
  }

  /** The outline as a stack of boxes, for collision tests. */
  const slices = Math.min(100, rows);
  const body: Box[] = [];
  for (let i = 0; i < slices; i++) {
    const part = shape.profile.slice(Math.floor((i * rows) / slices), Math.floor(((i + 1) * rows) / slices)).filter(occupied);
    if (!part.length) continue;
    const l = px(Math.min(...part.map((r) => r[0]))), r = px(Math.max(...part.map((r) => r[1])));
    body.push({ x: l, y: py(i / slices), width: r - l, height: box.height / slices });
  }

  /** Heights at which a line from this side can point at the garment, best first. */
  function targets(id: string, side: Side): Target[] {
    const g = shape.garments[id];
    if (!g) return [{ y: py(0.5), cost: 0 }];
    const own = px(side < 0 ? g.box.x : g.box.x + g.box.width);
    const out: Target[] = [];
    const at = (y: number) => {
      const e = edge(side, py(y) - 3, py(y) + 3);
      if (e === null) return;
      const away = Math.abs(y - g.anchor.y) * 260;
      const buried = Math.abs(e - own) > box.width * 0.08;
      if (!buried) out.push({ y: py(y), cost: away });
      else if (g.visible) out.push({ y: py(y), cost: away * 3 + 90, inside: { x: side < 0 ? Math.min(px(g.anchor.x), own + g.box.width * box.width * 0.3) : Math.max(px(g.anchor.x), own - g.box.width * box.width * 0.3), y: py(y) } });
      else out.push({ y: py(y), cost: away + 200 });
    };
    at(clamp(g.anchor.y, 0.01, 0.99));
    // Belts and watches are thin, so lines may land just beside them rather than on top of each other.
    const pad = Math.max(0, (44 / box.height - g.box.height) / 2);
    for (let i = 1; i < 16; i++) at(clamp(g.box.y - pad + ((g.box.height + 2 * pad) * i) / 16, 0.01, 0.99));
    return out.length ? out.sort((a, b) => a.cost - b.cost) : [{ y: py(clamp(g.anchor.y, 0, 1)), cost: 300 }];
  }

  /** One height per garment, far enough apart that no two lines ever meet. Thin pieces choose first. */
  function share(ids: string[], side: Side, spacing = 13): Map<string, Target[]> {
    const all = new Map(ids.map((id) => [id, targets(id, side)]));
    const taken: number[] = [];
    const out = new Map<string, Target[]>();
    for (const id of [...ids].sort((a, b) => (shape.garments[a]?.box.height ?? 1) - (shape.garments[b]?.box.height ?? 1))) {
      const list = all.get(id)!;
      const pick = list.find((t) => taken.every((y) => Math.abs(y - t.y) >= spacing)) ?? list[0];
      taken.push(pick.y);
      const rest = list.filter((t) => t !== pick && Math.abs(t.y - pick.y) > 12).slice(0, 4);
      out.set(id, [pick, ...rest.map((t) => ({ ...t, cost: t.cost + 60 }))]);
    }
    return out;
  }

  /** Where a straight line first comes within `gap` of the outline. Null if it never does. */
  function meet(from: Point, to: Point, gap: number): Point | null {
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    for (let d = 0; d <= len; d += 2) {
      const p = { x: from.x + ((to.x - from.x) * d) / len, y: from.y + ((to.y - from.y) * d) / len };
      const l = edge(-1, p.y - gap, p.y + gap), r = edge(1, p.y - gap, p.y + gap);
      if (l !== null && r !== null && p.x > l - gap && p.x < r + gap) return p;
    }
    return null;
  }

  return { shape, box, edge, body, targets, share, meet, centre: box.x + box.width / 2, far: (s: Side) => (s < 0 ? box.x : right(box)) };
}
export type Figure = ReturnType<typeof placeFigure>;
