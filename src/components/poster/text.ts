import type { Box } from "@/contracts";
import type { PosterStyle } from "./styles";
import type { Measure, PosterConfig, PosterItem, TextBlock, TextLine, TextStyle, Tone } from "./types";

export const formatPrice = (p: NonNullable<PosterItem["price"]>) =>
  `${p.estimate ? "about " : ""}PHP ${Math.round(p.php).toLocaleString("en-US")}`;

/** Greedy wrap. A single word wider than the column is broken, so nothing ever leaves its box. */
export function wrap(text: string, width: number, style: TextStyle, measure: Measure): string[] {
  const out: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next, style) <= width) { line = next; continue; }
    if (line) out.push(line);
    while (word.length > 1 && measure(word, style) > width) {
      let n = word.length - 1;
      while (n > 1 && measure(`${word.slice(0, n)}-`, style) > width) n--;
      out.push(`${word.slice(0, n)}-`);
      word = word.slice(n);
    }
    line = word;
  }
  if (line) out.push(line);
  return out;
}

export interface LabelText { lines: { text: string; style: TextStyle; tone: Tone; leading: number }[]; height: number; width: number }

export function labelText(item: PosterItem, n: number | null, s: PosterStyle, c: PosterConfig, width: number, measure: Measure, shrink = 1): LabelText {
  const family = c.type.family ?? s.label.family;
  const size = Math.max(14, s.label.size * c.type.scale * shrink);
  const main: TextStyle = { family, size, weight: family === "mono" ? 400 : 500, italic: s.label.italic && family === "display", tracking: s.label.caps ? 0.03 : 0 };
  // Bodoni's hairlines vanish when small, so details under a serif name are set in the sans.
  const small: TextStyle = { family: family === "display" ? "sans" : family, size: family === "display" ? Math.max(14, size * 0.68) : Math.max(14, size * 0.92), weight: 400, tracking: main.tracking };
  const caps = (t: string) => (s.label.caps ? t.toUpperCase() : t);
  const lines: LabelText["lines"] = [];
  const add = (text: string, style: TextStyle, tone: Tone) => {
    for (const t of wrap(text, width, style, measure)) lines.push({ text: t, style, tone, leading: style.size * 1.28 });
  };
  if (c.show.labels) add(caps(n === null ? item.name : `${n}  ${item.name}`), main, "ink");
  else if (n !== null) add(String(n), main, "ink");
  if (c.show.brands && item.brand) add(caps(item.brand), small, "soft");
  const detail = [c.show.colors && item.color, c.show.materials && item.material].filter(Boolean).join(", ");
  if (detail) add(caps(detail), small, "soft");
  if (c.show.prices && item.price) add(formatPrice(item.price), small, "soft");
  return { lines, height: lines.reduce((h, l) => h + l.leading, 0), width: Math.max(0, ...lines.map((l) => measure(l.text, l.style))) };
}

export function placeText(t: LabelText, x: number, y: number, width: number, align: TextBlock["align"]): TextBlock {
  const ax = align === "left" ? x : align === "right" ? x + width : x + width / 2;
  const left = align === "left" ? x : align === "right" ? x + width - t.width : x + (width - t.width) / 2;
  let top = y;
  const lines: TextLine[] = t.lines.map((l) => {
    const line = { text: l.text, x: ax, y: top + l.leading * 0.8, style: l.style, tone: l.tone };
    top += l.leading;
    return line;
  });
  return { rect: { x: left, y, width: t.width, height: t.height }, align, lines };
}

/** One line that shrinks to fit. `y` is the top of the box. */
export function headline(text: string, box: Box, style: TextStyle, tone: Tone, align: TextBlock["align"], measure: Measure): TextBlock {
  const w = measure(text, style);
  const size = w > box.width ? (style.size * box.width) / w : style.size;
  const s = { ...style, size };
  return placeText({ lines: [{ text, style: s, tone, leading: size * 1.2 }], height: size * 1.2, width: Math.min(w, box.width) }, box.x, box.y, box.width, align);
}

/** Good enough without a browser: tests and first paint before fonts load. */
export const approximateMeasure: Measure = (text, s) => {
  const em = s.family === "mono" ? 0.6 : s.family === "display" ? 0.5 : 0.54;
  let w = 0;
  for (const ch of text) w += s.family === "mono" ? em : /[A-ZMW]/.test(ch) ? em * 1.28 : /[il.,' ]/.test(ch) ? em * 0.52 : em;
  return (w + text.length * (s.tracking ?? 0)) * s.size;
};
