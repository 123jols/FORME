import type { Box } from "@/contracts";
import type { PosterStyle } from "./styles";
import { formatPrice, headline } from "./text";
import type { Measure, PosterConfig, PosterLayout, TextStyle, Tone } from "./types";

const WORDMARK = 451 / 103;

export function titles(c: PosterConfig, s: PosterStyle, W: number, H: number, measure: Measure): Pick<PosterLayout, "titles" | "wordmark" | "rules"> {
  const out: Pick<PosterLayout, "titles" | "wordmark" | "rules"> = { titles: [], wordmark: null, rules: [] };
  const family = c.type.family;
  const k = c.type.scale;
  const L = 56, R = W - 56, wide = R - L;
  const big = (size: number, f: TextStyle["family"] = "display"): TextStyle => {
    const own = family ?? f;
    return { family: own, size: size * k, weight: own === "sans" ? 500 : 400, tracking: own === "sans" ? -0.03 : own === "display" ? -0.02 : -0.04 };
  };
  const small = (size = 19, f: TextStyle["family"] = "sans"): TextStyle => ({ family: family === "display" ? "sans" : family ?? f, size, weight: 400 });
  const text = (t: string, box: Box, style: TextStyle, tone: Tone = "ink", align: "left" | "center" | "right" = "left") => {
    if (c.show.title && t.trim()) out.titles.push(headline(t, box, style, tone, align, measure));
  };
  const at = (x: number, y: number, width: number): Box => ({ x, y, width, height: 0 });
  const mark = (height: number, y: number, align: "left" | "center" | "right") => {
    const width = height * WORDMARK;
    if (c.show.wordmark) out.wordmark = { x: align === "left" ? L : align === "right" ? R - width : (W - width) / 2, y, width, height };
  };
  const count = c.items.filter((i) => i.visible).length;
  const pieces = `${count} ${count === 1 ? "piece" : "pieces"}`;
  const rule = (y: number) => out.rules.push({ a: { x: L, y }, b: { x: R, y } });

  switch (s.title) {
    case "corner":
      text(c.title, at(L, 46, wide * 0.7), big(42));
      text([c.number, c.note].filter(Boolean).join("   "), at(L, 100, wide * 0.7), small(18), "soft");
      mark(16, 54, "right");
      break;
    case "vertical": {
      mark(16, 64, "left");
      text(c.number, at(L, H - 88, 120), small(18), "soft");
      const height = H - 260;
      const style = big(112);
      const w = measure(c.title, style);
      const size = Math.min(style.size, (style.size * height) / Math.max(w, 1));
      const length = (w * size) / style.size;
      if (c.show.title && c.title.trim())
        out.titles.push({ vertical: true, align: "center", rect: { x: L - 14, y: H - 126 - length, width: size, height: length }, lines: [{ text: c.title, x: 0, y: size * 0.32, style: { ...style, size }, tone: "ink" }] });
      break;
    }
    case "centred":
      mark(17, 48, "center");
      text(c.title, at(L, 78, wide), big(36), "ink", "center");
      text([c.number, c.note].filter(Boolean).join("   "), at(L, H - 62, wide), small(17), "soft", "center");
      break;
    case "archive":
      rule(48);
      text(c.number, at(L, 58, wide / 2), small(17, "mono"), "soft");
      text(pieces, at(L + wide / 2, 58, wide / 2), small(17, "mono"), "soft", "right");
      text(c.title, at(L - 3, 84, wide), big(62));
      mark(15, H - 42, "right");
      break;
    case "footer":
      text(c.title, at(L - 4, H - 158, wide * 0.72), big(96, "sans"));
      text(c.number, at(R - 240, H - 126, 240), small(17, "mono"), "ink", "right");
      mark(16, H - 72, "right");
      break;
    case "masthead": {
      const style = big(300);
      const w = measure(c.title, style);
      const size = Math.min(176, (style.size * (wide + 16)) / Math.max(w, 1));
      // Every masthead sits on the same baseline, however long the name is.
      text(c.title, at(L - 8, 164 - size * 0.96, wide + 16), { ...style, size }, "ink", "center");
      text([c.number, c.note].filter(Boolean).join("   "), at(L, H - 56, wide * 0.7), small(17), "soft");
      mark(15, H - 52, "right");
      break;
    }
    case "caption":
      text(c.title, at(L, 46, wide * 0.6), big(46));
      text(c.number, at(R - 300, 48, 300), small(18), "soft", "right");
      mark(14, 80, "right");
      break;
    case "sheet": {
      mark(20, 54, "left");
      text(c.number, at(R - 300, 52, 300), small(18), "soft", "right");
      text(c.title, at(L - 2, 102, wide), big(64));
      const priced = c.items.filter((i) => i.visible && i.price);
      if (c.show.prices && priced.length && priced.length === count) {
        const php = priced.reduce((t, i) => t + (i.price?.php ?? 0), 0);
        text(`Total ${formatPrice({ php, estimate: priced.some((i) => i.price?.estimate) })}`, at(R - 400, H - 60, 400), { ...small(19), weight: 500 }, "ink", "right");
      }
      text(c.note || pieces, at(L, H - 60, wide / 2), small(18), "soft");
      break;
    }
  }
  return out;
}
