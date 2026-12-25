import { describe, expect, it } from "vitest";
import type { Box, Slot } from "@/contracts";
import { hitsBox, overlaps, segmentGap } from "./geometry";
import { placeFigure } from "./figure";
import { solveLayout } from "./solve";
import { FORMATS, STYLES } from "./styles";
import { approximateMeasure, wrap } from "./text";
import type { FigureShape, PosterConfig, PosterFormatId, PosterLayout, PosterStyleId } from "./types";

/** Outline of a standing figure in a jacket, measured roughly from reference 1. */
const outline: [number, number, number][] = [[0, 0.42, 0.62], [0.05, 0.4, 0.66], [0.1, 0.44, 0.62], [0.13, 0.36, 0.7], [0.18, 0.13, 0.9], [0.25, 0.09, 0.96], [0.35, 0, 1], [0.5, 0.14, 0.97], [0.56, 0.22, 0.95], [0.6, 0.21, 0.86], [0.9, 0.2, 0.86], [0.96, 0.18, 0.86], [1, 0.18, 0.88]];
const profile = Array.from({ length: 160 }, (_, i): [number, number] => {
  const t = i / 159, k = outline.findIndex((r) => r[0] >= t), b = outline[Math.max(1, k)], a = outline[Math.max(1, k) - 1];
  const u = (t - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
});
const pieces: [string, string, Slot, number, [number, number], [number, number, number, number]][] = [
  ["jacket", "Oversized leather jacket", "outerwear", 1.12, [0.75, 0.32], [0, 0.13, 1, 0.38]],
  ["denim", "Wide-leg denim", "bottom", 0.55, [0.6, 0.7], [0.2, 0.47, 0.66, 0.46]],
  ["tee", "Heavyweight crewneck T-shirt", "top", 0.95, [0.48, 0.3], [0.3, 0.14, 0.36, 0.36]],
  ["shoes", "White retro sneakers", "shoes", 1.7, [0.75, 0.96], [0.18, 0.92, 0.7, 0.08]],
  ["watch", "Minimal wristwatch", "accessory", 0.45, [0.93, 0.5], [0.89, 0.48, 0.08, 0.04]],
  ["glasses", "Rectangular glasses", "accessory", 2.6, [0.52, 0.055], [0.4, 0.04, 0.26, 0.03]],
  ["belt", "Leather belt with square buckle", "accessory", 5, [0.5, 0.48], [0.25, 0.47, 0.55, 0.03]],
  ["chain", "Fine chain necklace", "accessory", 0.9, [0.5, 0.15], [0.42, 0.13, 0.18, 0.06]],
  ["bag", "Canvas shoulder bag", "accessory", 1.1, [0.05, 0.5], [0, 0.42, 0.2, 0.16]],
];
const shape = (flip = false): FigureShape => ({
  aspect: 0.335,
  profile: flip ? profile.map(([a, b]) => [1 - b, 1 - a]) : profile,
  garments: Object.fromEntries(pieces.map(([id, , , , a, b]) => [id, {
    anchor: { x: flip ? 1 - a[0] : a[0], y: a[1] }, visible: !(flip && ["glasses", "chain", "belt"].includes(id)),
    box: { x: flip ? 1 - b[0] - b[2] : b[0], y: b[1], width: b[2], height: b[3] },
  }])),
});
const aspects = Object.fromEntries(pieces.map((p) => [p[0], p[3]]));
function config(style: PosterStyleId, format: PosterFormatId, ids: number[]): PosterConfig {
  return {
    version: 1, style, format, number: "Look 001", title: "Brown Study", note: "", type: { family: null, scale: 1 },
    background: { color: null, transparent: false },
    show: { labels: true, colors: true, materials: true, brands: false, prices: false, lines: true, title: true, wordmark: true },
    items: ids.map((i) => ({ id: pieces[i][0], name: pieces[i][1], color: "Chocolate brown", material: "leather", slot: pieces[i][2], visible: true, dx: 0, dy: 0, scale: 1 })),
  };
}
const solve = (c: PosterConfig) => solveLayout({ config: c, figures: [shape(), shape(true)], aspects, measure: approximateMeasure });

/** Written separately from the solver, so it cannot agree with its own mistakes. */
function problems(l: PosterLayout): string[] {
  const out: string[] = [];
  const bodies = l.figures.map((b, i) => placeFigure(shape(i === 1), b).body).flat();
  const boxes: { id: string; kind: string; box: Box }[] = l.garments.flatMap((g) => [
    { id: g.id, kind: "piece", box: g.rect }, ...(g.label ? [{ id: g.id, kind: "label", box: g.label.rect }] : []), ...(g.key ? [{ id: g.id, kind: "key", box: g.key.rect }] : [])]);
  boxes.forEach((a, i) => {
    if (a.box.x < 0 || a.box.y < 0 || a.box.x + a.box.width > l.width || a.box.y + a.box.height > l.height) out.push(`${a.id} ${a.kind} leaves the page`);
    for (const b of boxes.slice(i + 1)) if (overlaps(a.box, b.box)) out.push(`${a.id} ${a.kind} on ${b.id} ${b.kind}`);
    if (bodies.some((b) => overlaps(a.box, b))) out.push(`${a.id} ${a.kind} on the figure`);
  });
  const lines = l.garments.flatMap((g) => (g.connector ? g.connector.points.slice(1).map((b, i) => ({ id: g.id, a: g.connector!.points[i], b, inside: g.connector!.enters !== undefined && i >= g.connector!.enters })) : []));
  lines.forEach((s, i) => {
    for (const b of boxes) if (hitsBox(s.a, s.b, b.box)) out.push(`line ${s.id} through ${b.id} ${b.kind}`);
    if (!s.inside && bodies.some((b) => hitsBox(s.a, s.b, b))) out.push(`line ${s.id} through the figure`);
    for (const t of lines.slice(i + 1)) if (t.id !== s.id && segmentGap(s.a, s.b, t.a, t.b) < 3) out.push(`line ${s.id} on line ${t.id}`);
  });
  for (const g of l.garments) if (!g.connector) out.push(`${g.id} has no line`);
  for (const t of l.titles) for (const b of boxes) if (overlaps(t.rect, b.box)) out.push(`title on ${b.id} ${b.kind}`);
  return out;
}

const sets = [2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => 8 - i)]);

describe.each(Object.keys(STYLES) as PosterStyleId[])("%s", (style) => {
  it.each((Object.keys(FORMATS) as PosterFormatId[]).filter((f) => f !== "story4k"))("keeps everything apart, 2 to 9 pieces, %s", (format) => {
    const bad = sets.flatMap((ids) => { const l = solve(config(style, format, ids)); return [...problems(l), ...l.conflicts.map((x) => `conflict ${x}`)].map((p) => `${ids.length}${ids[0] ? "r" : ""}: ${p}`); });
    expect(bad).toEqual([]);
  });
});

it("is deterministic and never changes the config", () => {
  const c = config("beige", "story", [0, 1, 2, 3, 4]);
  const before = structuredClone(c);
  expect(solve(c)).toEqual(solve(c));
  expect(c).toEqual(before);
});
it("follows a piece the user moved and routes its line again", () => {
  const c = config("beige", "story", [0, 1, 2, 3, 4]);
  const a = solve(c).garments.find((g) => g.id === "shoes")!;
  c.items[3].dy = -40;
  const b = solve(c).garments.find((g) => g.id === "shoes")!;
  expect(b.rect.y).toBeCloseTo(a.rect.y - 40);
  expect(b.connector).toBeDefined();
});
it("leaves out hidden pieces, and lines when they are switched off", () => {
  const c = config("catalog", "square", [0, 1, 2]);
  c.items[1].visible = false; c.show.lines = false;
  const l = solve(c);
  expect(l.garments.map((g) => g.id).sort()).toEqual(["jacket", "tee"]);
  expect(l.garments.every((g) => !g.connector)).toBe(true);
});
it("wraps without losing letters or leaving the column", () => {
  const style = { family: "sans" as const, size: 20, weight: 400 };
  const lines = wrap("Extraordinarily heavyweight sweatshirt", 90, style, approximateMeasure);
  expect(lines.every((l) => approximateMeasure(l, style) <= 90)).toBe(true);
  expect(lines.join(" ").replace(/- /g, "").replace(/\s/g, "")).toBe("Extraordinarilyheavyweightsweatshirt");
});
it("lays out 4K exactly like the story, only larger", () => {
  const a = solve(config("beige", "story", [0, 1, 2, 3, 4])), b = solve(config("beige", "story4k", [0, 1, 2, 3, 4]));
  expect(b).toEqual({ ...a, scale: 2 });
});
