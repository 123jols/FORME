import type { Box } from "@/contracts";
import { bottom, hitsBox, inflate, right, segmentGap } from "./geometry";
import type { Figure, Side, Target } from "./figure";
import type { PosterStyle } from "./styles";
import type { Connector, Point } from "./types";

export const LINE_GAP = 10;
export interface Request { id: string; rect: Box; side: Side; targets: Target[] }
interface Candidate { points: Point[]; enters?: number; cost: number }

function chamfer(points: Point[], by: number): Point[] {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const la = Math.hypot(a.x - b.x, a.y - b.y), lc = Math.hypot(c.x - b.x, c.y - b.y);
    const k = Math.min(by, la / 2, lc / 2);
    out.push({ x: b.x + ((a.x - b.x) / la) * k, y: b.y + ((a.y - b.y) / la) * k }, { x: b.x + ((c.x - b.x) / lc) * k, y: b.y + ((c.y - b.y) / lc) * k });
  }
  return [...out, points[points.length - 1]];
}

function candidates(r: Request, figure: Figure, corner: PosterStyle["corner"]): Candidate[] {
  const out: Candidate[] = [];
  const x0 = r.side < 0 ? right(r.rect) + LINE_GAP : r.rect.x - LINE_GAP;
  const inward = -r.side;
  const y = (t: number) => r.rect.y + r.rect.height * t;
  for (const target of r.targets) {
    if (corner === "direct") {
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const from = { x: x0, y: y(t) };
        const goal = target.inside ?? { x: figure.centre, y: target.y };
        // Aim at the outline itself, so a slanted line still lands on the right height.
        const e = figure.edge(r.side, target.y - 4, target.y + 4) ?? goal.x;
        const hit = target.inside ? figure.meet(from, goal, LINE_GAP) : { x: e - inward * LINE_GAP, y: target.y };
        if (!hit || (hit.x - from.x) * inward < 12) continue;
        const slope = Math.abs(hit.y - from.y) / Math.abs(hit.x - from.x);
        out.push({ points: target.inside ? [from, hit, goal] : [from, hit], enters: target.inside ? 1 : undefined, cost: target.cost + slope * 60 + Math.abs(t - 0.5) * 40 });
      }
    }
    // Styles with slanted lines fall back to square ones only when nothing slanted is clear.
    const extra = corner === "direct" ? 1000 : 0;
    const e = figure.edge(r.side, target.y - 5, target.y + 5);
    if (e === null) continue;
    const end = { x: e - inward * LINE_GAP, y: target.y };
    const reach = (end.x - x0) * inward;
    if (reach < 12) continue;
    const finish = (points: Point[], base: number) => {
      const cost = base + extra;
      const p = corner === "chamfer" ? chamfer(points, 22) : points;
      out.push(target.inside ? { points: [...p, target.inside], enters: p.length - 1, cost } : { points: p, cost });
    };
    if (target.y > y(0.08) && target.y < y(0.92)) finish([{ x: x0, y: target.y }, end], target.cost);
    for (const t of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) {
      const from = y(t);
      if (Math.abs(from - target.y) < 14) continue;
      const lanes = Math.max(1, Math.floor(reach / LINE_GAP) - 1);
      for (let lane = 1; lane <= lanes; lane++) {
        const k = lane / (lanes + 1);
        const x = x0 + inward * reach * k;
        finish([{ x: x0, y: from }, { x, y: from }, { x, y: target.y }, end], target.cost + 45 + Math.abs(from - target.y) * 0.12 + Math.abs(t - 0.5) * 30 + Math.abs(k - 0.5) * 20);
      }
    }
    // Out from the garment, then straight down onto the shoulder.
    for (let k = 0.1; k < 0.95; k += 0.1) {
      const x = figure.far(r.side) + inward * figure.box.width * 0.42 * k;
      if ((x - x0) * inward < 20) continue;
      for (const t of [0.5, 0.65, 0.35, 0.8, 0.2]) {
        const hit = figure.meet({ x, y: y(t) }, { x, y: bottom(figure.box) }, LINE_GAP);
        const g = figure.shape.garments[r.id];
        if (!hit || !g || hit.y - y(t) < 24) continue;
        const v = (hit.y + LINE_GAP - figure.box.y) / figure.box.height, u = (x - figure.box.x) / figure.box.width;
        // Only when what lies under the tip is the top of this garment and nothing is worn over it.
        if (target.inside || Math.abs(v - g.box.y) > 0.08 || u < g.box.x || u > g.box.x + g.box.width) continue;
        finish([{ x: x0, y: y(t) }, { x, y: y(t) }, hit], 20 + Math.abs(t - 0.5) * 30 + Math.abs(k - 0.5) * 20);
      }
    }
  }
  return out.sort((a, b) => a.cost - b.cost);
}

const segments = (p: Point[]) => p.slice(1).map((b, i): [Point, Point] => [p[i], b]);

/** Finds a clear line for every request. `blocks` are all garments and labels; a request's own garment is skipped. */
export function route(requests: Request[], figure: Figure, blocks: { id: string; box: Box; own?: boolean }[], s: PosterStyle, bounds: Box) {
  const body = figure.body.map((b) => inflate(b, 4));
  const obstacles = blocks.map((b) => ({ ...b, box: inflate(b.box, 5) }));
  const options = new Map(requests.map((r) => [r.id, candidates(r, figure, s.corner).filter((c) => {
    const outer = c.enters === undefined ? c.points : c.points.slice(0, c.enters + 1);
    return c.points.every((p) => p.x > bounds.x && p.x < right(bounds) && p.y > bounds.y && p.y < bottom(bounds))
      && segments(outer).every(([a, b]) => !body.some((o) => hitsBox(a, b, o)))
      && segments(c.points).every(([a, b]) => !obstacles.some((o) => !(o.own && o.id === r.id) && hitsBox(a, b, o.box)));
  })]));
  const down = [...requests].sort((a, b) => a.rect.y - b.rect.y);
  const orders = [down, [...down].reverse(), [...down].sort((a, b) => options.get(a.id)!.length - options.get(b.id)!.length)];
  let best: { lines: Map<string, Connector>; missing: string[]; cost: number } | null = null;
  for (let turn = 0; turn < orders.length && turn < 16; turn++) {
    const order = orders[turn];
    const lines = new Map<string, Connector>();
    const used: [Point, Point][] = [];
    const missing: string[] = [];
    let cost = 0;
    for (const r of order) {
      const c = options.get(r.id)!.find((o) => segments(o.points).every(([a, b]) => used.every(([p, q]) => segmentGap(a, b, p, q) >= LINE_GAP - 1)));
      if (!c) { missing.push(r.id); cost += 5000; continue; }
      used.push(...segments(c.points));
      cost += c.cost;
      lines.set(r.id, { points: c.points, enters: c.enters, dot: s.dot || c.enters !== undefined });
    }
    if (!best || cost < best.cost) best = { lines, missing, cost };
    // Let whoever was left without room choose first next time.
    if (missing.length) orders.push([...order.filter((r) => missing.includes(r.id)), ...order.filter((r) => !missing.includes(r.id))]);
  }
  return best ?? { lines: new Map<string, Connector>(), missing: [], cost: 0 };
}
