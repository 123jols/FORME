import type { Box, Slot } from "@/contracts";
import { placeFigure, type Figure, type Side } from "./figure";
import { bottom, clamp, inflate, overlaps, right } from "./geometry";
import { LINE_GAP, route } from "./route";
import { DESIGN_WIDTH as W, FORMATS, STYLES, type PosterStyle } from "./styles";
import { labelText, placeText, type LabelText } from "./text";
import { titles } from "./titles";
import type { FigureShape, PlacedGarment, PosterItem, PosterLayout, SolveInput } from "./types";

/** Height of an isolated piece against the figure. Close to life, with small pieces shown larger so they can be read. */
const NATURAL: Record<Slot, number> = { outerwear: 0.29, top: 0.26, bottom: 0.4, shoes: 0.15, accessory: 0.14 };
/** Clear air between pieces and figure, where the lines run. */
const CHANNEL = 44;
const MARGIN = 48;

export function solveLayout(input: SolveInput): PosterLayout {
  const { config: c, figures } = input;
  const s = STYLES[c.style];
  const f = FORMATS[c.format];
  const items = c.items.filter((i) => i.visible);
  const frame = titles(c, s, W, f.units, input.measure);
  const base = { width: W, height: f.units, scale: f.width / W, ...frame };
  if (!figures[0]) return { ...base, figures: [], garments: [], conflicts: items.map((i) => i.id) };

  // Prefer a large figure and generous garments, and give ground only as far as needed.
  let best: PosterLayout | null = null;
  for (const size of [1, 0.94, 0.88, 0.82, 0.75, 0.68]) {
    for (const bleed of s.compose === "both" ? [0.8, 0.4, 0] : [0]) {
      const part = s.compose === "cells" ? cells(input, s, items, f.units, size) : columns(input, s, items, f.units, size, bleed);
      const layout: PosterLayout = { ...base, ...part, rules: [...frame.rules, ...part.rules] };
      if (!layout.conflicts.length) return layout;
      if (!best || layout.conflicts.length < best.conflicts.length) best = layout;
    }
  }
  return best!;
}

type Part = Pick<PosterLayout, "figures" | "garments" | "rules" | "conflicts">;

function figureBox(shape: FigureShape, cx: number, maxWidth: number, top: number, end: number, size: number): Box {
  const height = Math.min(end - top, maxWidth / shape.aspect) * size;
  const width = height * shape.aspect;
  // A little below centre, as if standing.
  return { x: cx - width / 2, y: top + (end - top - height) * 0.58, width, height };
}

/** Splits pieces between two sides: even visual weight, wrists and pockets kept on their own side. */
function assign(items: PosterItem[], place: (id: string) => { x: number; y: number } | undefined, allowed: (id: string, side: Side) => boolean): Map<string, Side> {
  let best: { cost: number; sides: Side[] } = { cost: Infinity, sides: [] };
  const weight = items.map((i) => NATURAL[i.slot]);
  for (let mask = 0; mask < 1 << items.length; mask++) {
    const sides = items.map((_, i): Side => (mask & (1 << i) ? 1 : -1));
    const diff = sides.reduce((t, sd, i) => t + sd * weight[i], 0);
    const count = sides.reduce<number>((t, sd) => t + sd, 0);
    let cost = Math.abs(diff) * 2 + Math.max(0, Math.abs(count) - 1) * 0.6 + (sides[0] > 0 ? 0.05 : 0);
    items.forEach((it, i) => {
      const at = place(it.id);
      if (!allowed(it.id, sides[i])) cost += 10;
      if (at && Math.abs(at.x - 0.5) > 0.22) cost += Math.sign(at.x - 0.5) === sides[i] ? 0 : 0.7;
      // Outer layer and what is under it read better facing each other.
      for (let j = 0; j < i; j++) if (sides[i] === sides[j] && it.slot !== "accessory" && items[j].slot !== "accessory" && Math.abs((at?.y ?? 0) - (place(items[j].id)?.y ?? 1)) < 0.14) cost += 0.25;
    });
    if (cost < best.cost) best = { cost, sides };
  }
  return new Map(items.map((it, i) => [it.id, best.sides[i] ?? -1]));
}

/** Moves tops as little as possible so slots keep their order, their gaps and stay inside. */
function settle(want: number[], heights: number[], gap: number, top: number, end: number): number[] {
  const y = [...want];
  for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], i ? y[i - 1] + heights[i - 1] + gap : top);
  for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], (i < y.length - 1 ? y[i + 1] - gap : end) - heights[i]);
  return y;
}

function columns(input: SolveInput, s: PosterStyle, items: PosterItem[], H: number, size: number, bleed: number): Part {
  const { config: c, figures, aspects, measure } = input;
  const cx = s.cx * W;
  const room = s.compose === "both" ? (s.title === "masthead" ? 520 : 470) : Math.min(456, 2 * (Math.min(cx, W - cx) - 28));
  const channel = CHANNEL * (s.compose === "both" ? 1 : 1.6) + (1 - size) * 120;
  const end = H - s.bottom;
  const box = figureBox(figures[0], cx, room, s.title === "masthead" ? s.top - 84 : s.top, end, size);
  // On the magazine cover the head always stands in front of the name.
  const figure = placeFigure(figures[0], s.title === "masthead" ? { ...box, y: s.top - 84 } : box);
  const sides: Side[] = s.compose === "both" ? [-1, 1] : [s.compose === "left" ? -1 : 1];
  const split = sides.length === 2 ? assign(items, (id) => figures[0].garments[id]?.anchor, () => true) : new Map(items.map((i) => [i.id, sides[0]]));
  const placed: PlacedGarment[] = [];
  const rules: Part["rules"] = [];
  const conflicts = new Set<string>();

  for (const side of sides) {
    const mine = items.filter((i) => split.get(i.id) === side);
    if (!mine.length) continue;
    const heightsAt = figure.share(mine.map((i) => i.id), side);
    const own = mine.map((item) => ({ item, y: heightsAt.get(item.id)![0].y })).sort((a, b) => a.y - b.y);
    const outer = side < 0 ? s.left : W - Math.max(MARGIN, s.compose === "both" ? s.left : 56);
    const inner = figure.far(side) + side * channel;
    const width = Math.abs(inner - outer);
    const n = own.length;
    const zone = end - s.top;
    const gap = clamp(zone * 0.03, 16, 44);
    const natural = own.map(({ item }) => Math.min(NATURAL[item.slot] * figure.box.height * (s.compose === "both" ? 1 : 1.15), width / (aspects[item.id] ?? 1)));
    const total = (v: number[]) => v.reduce((a, b) => a + b, 0);

    let beside = s.label.mode === "beside";
    let labels = own.map(({ item }): LabelText => labelText(item, null, s, c, width, measure));
    let fit = Math.min(1, (zone - gap * (n - 1) - total(labels.map((l) => l.height + 12))) / total(natural));
    if (!beside && Math.min(...natural.map((h) => h * fit)) < Math.min(72, ...natural)) beside = true;
    const textWidth = beside ? Math.min(width * 0.54, 300) : width;
    const pieceWidth = beside ? width - textWidth - 16 : width;
    if (beside) {
      for (const shrink of [1, 0.88, 0.78]) {
        labels = own.map(({ item }) => labelText(item, null, s, c, textWidth, measure, shrink));
        if (total(labels.map((l) => l.height)) + gap * (n - 1) <= zone) break;
      }
      const even = (zone - gap * (n - 1)) / n;
      fit = Math.min(1, even / Math.max(...natural));
    }
    const pieceH = own.map(({ item }, i) => {
      const h = beside ? Math.min(natural[i], Math.max(natural[i] * fit, Math.min(natural[i], (zone - gap * (n - 1)) / n))) : natural[i] * fit;
      return Math.max(24, Math.min(h, pieceWidth / (aspects[item.id] ?? 1)));
    });
    let heights = own.map((_, i) => (beside ? Math.max(pieceH[i], labels[i].height) : pieceH[i] + 12 + labels[i].height));
    if (s.ruled) heights = own.map(() => (zone - gap * (n - 1)) / n);
    const spare = zone - total(heights) - gap * (n - 1);
    if (spare < -1) own.forEach((o) => conflicts.add(o.item.id));
    let run = s.top;
    const spread = Math.min(spare / Math.max(1, n), 150);
    const start = (spare - spread * (n - 1)) / 2;
    const want = own.map(({ y }, i) => {
      const even = run + Math.max(0, start) + i * (spread + gap);
      run += heights[i];
      return s.rhythm === "loose" ? even * 0.45 + (y - pieceH[i] / 2) * 0.55 : even;
    });
    const tops = settle(want, heights, gap, s.top, end);

    own.forEach(({ item }, i) => {
      const aspect = aspects[item.id] ?? 1;
      const y = tops[i];
      // Beside the head and the legs there is more air than beside the arms.
      const local = figure.edge(side, y - 12, y + heights[i] + 12);
      const localWidth = local === null ? width : width + Math.max(0, Math.abs(local + side * channel - outer) - width) * bleed;
      let h = pieceH[i], w = h * aspect;
      if (!beside && localWidth > width) { w = Math.min(localWidth, w * 1.3); h = Math.min(w / aspect, pieceH[i]); w = h * aspect; }
      const slot = beside ? Math.max(pieceH[i], labels[i].height) : heights[i];
      const y0 = y + (s.ruled ? (heights[i] - slot) / 2 : 0);
      let x: number;
      if (beside) x = s.compose === "right" ? outer - width + (pieceWidth - w) / 2 : side < 0 ? inner - w : inner;
      else if (s.label.align === "center") x = (side < 0 ? outer : outer - width) + (width - w) / 2;
      else if (s.compose !== "both") { const slack = Math.max(0, width - w); x = side < 0 ? outer + slack * (s.rhythm === "loose" ? [0.1, 0.75, 0.4][i % 3] : 0.5) : outer - width + slack * 0.5; }
      else x = side < 0 ? outer : outer - w;
      const rect = moved({ x, y: y0 + (beside ? (slot - h) / 2 : 0), width: w, height: h }, item, H);
      const dx = rect.x - x, dy = rect.y - (y0 + (beside ? (slot - h) / 2 : 0));
      const t = labels[i];
      let label;
      if (t.lines.length) {
        if (beside) {
          const lx = side < 0 && s.compose !== "right" ? inner - pieceWidth - 16 - textWidth : outer - textWidth;
          label = placeText(t, lx + dx, y0 + (slot - t.height) / 2 + dy, textWidth, "left");
        } else {
          const top = bottom(rect) + 12;
          if (s.label.align === "center") label = placeText(t, clamp(rect.x + rect.width / 2 - width / 2, 8, W - width - 8), top, width, "center");
          else if (s.compose === "both") label = placeText(t, clamp(side < 0 ? rect.x : right(rect) - width, 8, W - width - 8), top, width, side < 0 ? "left" : "right");
          else label = placeText(t, clamp(Math.min(rect.x, outer - (side < 0 ? 0 : t.width)), 8, W - t.width - 8), top, width, "left");
        }
        label = keepInside(label, H);
      }
      placed.push({ id: item.id, rect, label });
      if (s.ruled && i) rules.push({ a: { x: Math.min(outer, inner), y: y - gap / 2 }, b: { x: Math.max(outer, inner), y: y - gap / 2 } });
    });
  }

  if (c.show.lines) {
    const blocks = placed.flatMap((p) => [{ id: p.id, box: p.rect, own: true }, ...(p.label ? [{ id: p.id, box: p.label.rect }] : [])]);
    // A piece the user carried across the figure is reached from its new side.
    const sideOf = (p: PlacedGarment): Side => (p.rect.x + p.rect.width / 2 < figure.centre ? -1 : 1);
    const heights = new Map(([-1, 1] as Side[]).flatMap((sd) => [...figure.share(placed.filter((p) => sideOf(p) === sd).map((p) => p.id), sd)]));
    const found = route(placed.map((p) => ({ id: p.id, rect: p.rect, side: sideOf(p), targets: heights.get(p.id)! })), figure, blocks, s, { x: 4, y: 4, width: W - 8, height: H - 8 });
    for (const p of placed) p.connector = s.dot ? touch(found.lines.get(p.id)) : found.lines.get(p.id);
    found.missing.forEach((id) => conflicts.add(id));
  }
  collisions(placed, [figure]).forEach((id) => conflicts.add(id));
  return { figures: [figure.box], garments: placed, rules, conflicts: [...conflicts] };
}

/** Pieces in a grid, numbered, with the same numbers standing beside the figure. */
function cells(input: SolveInput, s: PosterStyle, items: PosterItem[], H: number, size: number): Part {
  const { config: c, figures: shapes, aspects, measure } = input;
  const top = s.top, end = H - s.bottom, n = Math.max(1, items.length);
  const two = s.figures === 2 && shapes.length > 1;
  const under = two && H / W > 1.15;
  let figures: Figure[];
  let area: Box;
  if (under) {
    const split = top + (end - top) * (n > 6 ? 0.66 : 0.72) * size;
    const width = (W - 2 * 56 - 2 * 60 - 110) / 2;
    figures = shapes.slice(0, 2).map((sh, i) => placeFigure(sh, figureBox(sh, W / 2 + (i ? 1 : -1) * (width / 2 + 55), width, top, split, 1)));
    area = { x: 56, y: split + 44, width: W - 112, height: end - split - 44 };
  } else if (two) {
    const width = 236 * size;
    figures = shapes.slice(0, 2).map((sh, i) => placeFigure(sh, figureBox(sh, 56 + 52 + width / 2 + i * (width + 96), width, top, end, 1)));
    const x = right(figures[1].box) + 52 + 40;
    area = { x, y: top, width: W - 56 - x, height: end - top };
  } else {
    const width = 372 * size;
    figures = [placeFigure(shapes[0], figureBox(shapes[0], 56 + 46 + width / 2, width, top, end, 1))];
    const x = Math.max(...figures.map((f) => right(f.box))) + 46 + 44;
    area = { x, y: top, width: W - 56 - x, height: end - top };
  }

  const pad = s.ruled ? 14 : 10;
  const make = (cols: number, shrink: number) => {
    const rows = Math.ceil(n / cols), cw = area.width / cols, ch = Math.min(area.height / rows, 430);
    const text = items.map((it, i) => labelText(it, i + 1, s, c, cw - 2 * pad, measure, shrink));
    const lh = Math.max(0, ...text.map((t) => t.height));
    const h = ch - 2 * pad - lh - 10, w = cw - 2 * pad;
    return { cols, rows, cw, ch, text, lh, w, h, score: Math.min(h, w * 1.15) - (rows * cols - n) * 14 };
  };
  const options = [1, 0.88, 0.78].flatMap((k) => Array.from({ length: n }, (_, i) => make(i + 1, k)));
  const good = options.find((o) => o.h >= 110 && o.score === Math.max(...options.map((x) => x.score)));
  const g = good ?? options.reduce((a, b) => (b.score > a.score ? b : a));
  const conflicts = new Set<string>(g.h < 34 ? items.map((i) => i.id) : []);
  const y0 = area.y + (under ? 0 : (area.height - g.ch * g.rows) / 2);
  const placed: PlacedGarment[] = items.map((item, i) => {
    const cell = { x: area.x + (i % g.cols) * g.cw, y: y0 + Math.floor(i / g.cols) * g.ch };
    const share = item.slot === "accessory" ? 0.72 : item.slot === "shoes" ? 0.9 : 1;
    const aspect = aspects[item.id] ?? 1;
    const h = Math.max(20, Math.min(g.h, g.w / aspect) * share), w = h * aspect;
    const rest = { x: cell.x + pad + (s.ruled ? (g.w - w) / 2 : 0), y: cell.y + pad + (g.h - h) * (s.ruled ? 0.5 : 1), width: w, height: h };
    const rect = moved(rest, item, H);
    const label = g.text[i].lines.length ? keepInside(placeText(g.text[i], cell.x + pad + rect.x - rest.x, cell.y + pad + g.h + 10 + rect.y - rest.y, g.w, "left"), H) : undefined;
    return { id: item.id, rect, label };
  });
  const rules: Part["rules"] = [];
  if (s.ruled) {
    const foot = y0 + g.ch * g.rows;
    for (let r = 0; r <= g.rows; r++) rules.push({ a: { x: area.x, y: y0 + r * g.ch }, b: { x: right(area), y: y0 + r * g.ch } });
    for (let k = 1; k < g.cols; k++) rules.push({ a: { x: area.x + k * g.cw, y: y0 }, b: { x: area.x + k * g.cw, y: foot } });
  }

  const seen = (id: string, side: Side) => { const sh = shapes[two && side > 0 ? 1 : 0].garments[id]; return !two || side < 0 || (sh?.visible ?? false); };
  const split = assign(items, (id) => (two ? undefined : shapes[0].garments[id]?.anchor), seen);
  // With two figures a wrist or pocket may face the middle, so its number stands between them.
  const spots = placed.map((p) => {
    const outer = split.get(p.id) ?? -1, index = two && outer > 0 ? 1 : 0;
    const x = shapes[index].garments[p.id]?.anchor.x ?? 0.5;
    const side: Side = two && Math.abs(x - 0.5) > 0.2 ? (x > 0.5 ? 1 : -1) : outer;
    return { p, index, side };
  });
  for (const [index, side] of (two ? [[0, -1], [0, 1], [1, -1], [1, 1]] : [[0, -1], [0, 1]]) as [number, Side][]) {
    const figure = figures[index];
    const inner = two && (index === 0) === (side > 0);
    const own = spots.filter((o) => o.index === index && o.side === side).map(({ p }) => ({ p, target: figure.targets(p.id, side)[0] })).sort((a, b) => a.target.y - b.target.y);
    const height = 24, tops = settle(own.map((o) => o.target.y - height / 2), own.map(() => height), 6, figure.box.y, bottom(figure.box));
    own.forEach(({ p, target }, i) => {
      const y = tops[i] + height / 2;
      const e = figure.edge(side, tops[i] - 14, tops[i] + height + 14) ?? figure.far(side);
      const style = { family: c.type.family === "mono" ? "mono" as const : s.label.family, size: 18, weight: 500 };
      const text = String(items.findIndex((it) => it.id === p.id) + 1);
      const w = measure(text, style);
      const lead = inner ? 22 : 34;
      const x = side < 0 ? e - lead - w : e + lead;
      p.key = { rect: { x, y: tops[i], width: w, height }, align: "left", lines: [{ text, x, y: y + 6, style, tone: "ink" }] };
      if (!c.show.lines) return;
      const from = { x: side < 0 ? x + w + 6 : x - 6, y };
      const near = figure.edge(side, y - 14, y + 14) ?? e;
      const points = [from, { x: near + side * 8, y }];
      p.connector = target.inside && within(figure, p.id, y) ? { points: [...points, { x: target.inside.x, y }], enters: 1, dot: true } : { points, dot: false };
    });
  }
  collisions(placed, figures).forEach((id) => conflicts.add(id));
  return { figures: figures.map((f) => f.box), garments: placed, rules, conflicts: [...conflicts] };
}

const within = (f: Figure, id: string, y: number) => {
  const b = f.shape.garments[id].box, v = (y - f.box.y) / f.box.height;
  return v > b.y && v < b.y + b.height;
};

/** Styles that end in a dot put it on the cloth, not beside it. */
function touch(k: PlacedGarment["connector"]): PlacedGarment["connector"] {
  if (!k || k.enters !== undefined) return k;
  const [a, b] = k.points.slice(-2), d = Math.hypot(b.x - a.x, b.y - a.y), by = LINE_GAP + 8;
  return { points: [...k.points, { x: b.x + ((b.x - a.x) / d) * by, y: b.y + ((b.y - a.y) / d) * by }], enters: k.points.length - 1, dot: true };
}

function moved(r: Box, item: PosterItem, H: number): Box {
  const k = clamp(item.scale, 0.4, 2.5);
  const width = Math.min(r.width * k, W - 32), height = r.height * (width / r.width);
  return {
    x: clamp(r.x + (r.width - width) / 2 + item.dx, 16, Math.max(16, W - 16 - width)),
    y: clamp(r.y + (r.height - height) / 2 + item.dy, 16, Math.max(16, H - 16 - height)), width, height,
  };
}
function keepInside<T extends { rect: Box; lines: { y: number }[] }>(t: T, H: number): T {
  const up = Math.max(0, bottom(t.rect) - (H - 12));
  return up ? { ...t, rect: { ...t.rect, y: t.rect.y - up }, lines: t.lines.map((l) => ({ ...l, y: l.y - up })) } : t;
}

/** Ids of pieces whose image or text touches another piece or a figure. */
export function collisions(placed: PlacedGarment[], figures: Pick<Figure, "body">[]): string[] {
  const bad = new Set<string>();
  const parts = placed.flatMap((p) => [p.rect, p.label?.rect, p.key?.rect].filter((r): r is Box => !!r).map((box) => ({ id: p.id, box })));
  parts.forEach((a, i) => {
    for (const b of parts.slice(i + 1)) if (overlaps(a.box, b.box)) { bad.add(a.id); bad.add(b.id); }
    if (figures.some((f) => f.body.some((b) => overlaps(a.box, inflate(b, LINE_GAP / 5))))) bad.add(a.id);
  });
  return [...bad];
}
