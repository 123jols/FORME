import type { Box } from "@/contracts";
import { letters, setting, wordmarkBox } from "../brand/wordmark-paths";
import { aspectsOf, type CutOut, type PosterAssets } from "./assets";
import { solveLayout } from "./solve";
import { STYLES, type PosterStyle } from "./styles";
import type { Measure, Point, PosterConfig, PosterFamily, PosterLayout, TextBlock, TextStyle, Tone } from "./types";

type Ctx = CanvasRenderingContext2D;
export type PosterFonts = Record<PosterFamily, string> & { /** Serif for sizes where the display cut's hairlines vanish. */ displaySmall: string };
const SMALL_SERIF = 64;

/** The real family names behind the next/font variables, with the faces loaded. */
export async function posterFonts(): Promise<PosterFonts> {
  const css = getComputedStyle(document.documentElement);
  const get = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  const fonts = { sans: get("--font-instrument", "Arial, sans-serif"), display: get("--font-bodoni", "Didot, serif"), mono: get("--font-plex-mono", "Consolas, monospace"), displaySmall: get("--font-bodoni-text", "Didot, serif") };
  await Promise.all([`400 20px ${fonts.sans}`, `500 20px ${fonts.sans}`, `400 20px ${fonts.display}`, `400 20px ${fonts.displaySmall}`, `italic 500 20px ${fonts.displaySmall}`, `400 20px ${fonts.mono}`].map((f) => document.fonts.load(f)));
  return fonts;
}

function setFont(ctx: Ctx, s: TextStyle, fonts: PosterFonts) {
  ctx.font = `${s.italic ? "italic " : ""}${s.weight} ${s.size}px ${s.family === "display" && s.size < SMALL_SERIF ? fonts.displaySmall : fonts[s.family]}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(s.tracking ?? 0) * s.size}px`;
}
export function canvasMeasure(fonts: PosterFonts): Measure {
  const ctx = document.createElement("canvas").getContext("2d")!;
  return (text, style) => { setFont(ctx, style, fonts); return ctx.measureText(text).width; };
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The style's colours, or a readable pair when the user picked another ground. */
export function palette(c: PosterConfig, s: PosterStyle = STYLES[c.style]) {
  const ground = c.background.color ?? s.ground;
  if ((luminance(ground) > 0.18) === (luminance(s.ground) > 0.18)) return { ground, ink: s.ink, soft: c.background.color ? s.ink : s.soft, line: c.background.color ? s.ink : s.line };
  const ink = luminance(ground) > 0.18 ? "#151515" : "#f2f0ea";
  return { ground, ink, soft: ink, line: ink };
}

function drawGround(ctx: Ctx, c: PosterConfig, s: PosterStyle, l: PosterLayout, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, l.width, l.height);
  const feet = l.figures[0] ? l.figures[0].y + l.figures[0].height : l.height * 0.85;
  if (s.ground2 === "studio") {
    // Wall meeting floor behind the heels, lit from the upper left.
    const y = feet - l.height * 0.045;
    const sweep = ctx.createLinearGradient(0, y - 60, 0, l.height);
    sweep.addColorStop(0, "rgba(255,250,240,0)"); sweep.addColorStop(0.35, "rgba(255,250,240,.26)"); sweep.addColorStop(1, "rgba(255,250,240,.4)");
    ctx.fillStyle = sweep; ctx.fillRect(0, y - 60, l.width, l.height);
    const lamp = ctx.createRadialGradient(l.width * 0.4, l.height * 0.28, 0, l.width * 0.4, l.height * 0.28, l.height * 0.75);
    lamp.addColorStop(0, "rgba(255,252,246,.34)"); lamp.addColorStop(1, "rgba(120,98,72,.1)");
    ctx.fillStyle = lamp; ctx.fillRect(0, 0, l.width, l.height);
  }
  if (s.ground2 === "grid") {
    const step = 27;
    ctx.strokeStyle = s.ink;
    for (const [every, alpha] of [[step, 0.07], [step * 5, 0.13]]) {
      ctx.globalAlpha = alpha; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 0; x <= l.width; x += every) { ctx.moveTo(x, 0); ctx.lineTo(x, l.height); }
      for (let y = 0; y <= l.height; y += every) { ctx.moveTo(0, y); ctx.lineTo(l.width, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawText(ctx: Ctx, b: TextBlock, colors: Record<Tone, string>, fonts: PosterFonts) {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  if (b.vertical) { ctx.translate(b.rect.x + b.rect.width / 2, b.rect.y + b.rect.height / 2); ctx.rotate(-Math.PI / 2); }
  for (const line of b.lines) {
    setFont(ctx, line.style, fonts);
    ctx.textAlign = b.align; ctx.fillStyle = colors[line.tone];
    ctx.fillText(line.text, line.x, line.y);
  }
  ctx.restore();
}

/** Black and white, with the contrast of a printed page. */
function printed(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width; out.height = source.height;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(source, 0, 0);
  const d = ctx.getImageData(0, 0, out.width, out.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const g = 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2];
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.max(0, Math.min(255, (g - 128) * 1.14 + 126));
  }
  ctx.putImageData(d, 0, 0);
  return out;
}

/** Is what lies under this stroke dark? The line turns light where it crosses a dark garment. */
function darkUnder(cut: CutOut, at: Box, a: Point, b: Point): boolean {
  const ctx = cut.image.getContext("2d")!;
  let total = 0, n = 0;
  for (let t = 0; t <= 1; t += 0.05) {
    const u = (a.x + (b.x - a.x) * t - at.x) / at.width, v = (a.y + (b.y - a.y) * t - at.y) / at.height;
    const x = Math.round(u * cut.image.width), y = Math.round(v * cut.image.height);
    if (x < 0 || y < 0 || x >= cut.image.width || y >= cut.image.height) continue;
    const p = ctx.getImageData(x, y, 1, 1).data;
    if (p[3] > 150) { total += 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]; n++; }
  }
  return n > 0 && total / n < 105;
}

/** Draws a solved layout. The canvas gets the export size; nothing here depends on the screen. */
export function drawPoster(canvas: HTMLCanvasElement, c: PosterConfig, l: PosterLayout, assets: PosterAssets, fonts: PosterFonts): void {
  const s = STYLES[c.style];
  const col = palette(c, s);
  canvas.width = l.width * l.scale; canvas.height = l.height * l.scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the poster.");
  ctx.scale(l.scale, l.scale);
  ctx.imageSmoothingQuality = "high";
  if (!c.background.transparent) drawGround(ctx, c, s, l, col.ground);
  l.titles.forEach((t) => drawText(ctx, t, col, fonts));

  ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.globalAlpha = 0.55; ctx.beginPath();
  for (const r of l.rules) { ctx.moveTo(r.a.x, r.a.y); ctx.lineTo(r.b.x, r.b.y); }
  ctx.stroke(); ctx.globalAlpha = 1;

  const frames = l.figures.map((box, i): Box => {
    const { box: b } = assets.figures[i];
    const width = box.width / b.width, height = box.height / b.height;
    return { x: box.x - b.x * width, y: box.y - b.y * height, width, height };
  });
  frames.forEach((f, i) => ctx.drawImage(s.mono ? printed(assets.figures[i].image) : assets.figures[i].image, f.x, f.y, f.width, f.height));

  for (const g of l.garments) {
    const a = assets.garments[g.id];
    if (a) ctx.drawImage(s.mono ? printed(a.image) : a.image, g.rect.x, g.rect.y, g.rect.width, g.rect.height);
    if (g.label) drawText(ctx, g.label, col, fonts);
    if (g.key) drawText(ctx, g.key, col, fonts);
  }

  ctx.lineWidth = s.lineWidth; ctx.lineJoin = "miter";
  for (const { connector: k } of l.garments) {
    if (!k) continue;
    const entry = k.enters ?? k.points.length - 1;
    const path = (points: Point[], color: string) => {
      ctx.strokeStyle = color; ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    };
    path(k.points.slice(0, entry + 1), col.line);
    const end = k.points[k.points.length - 1];
    let tip = col.line;
    if (k.enters !== undefined) {
      const i = frames.findIndex((f) => end.x > f.x && end.x < f.x + f.width);
      if (i >= 0) tip = darkUnder(assets.figures[i], frames[i], k.points[entry], end) ? "#f2f0ea" : "#151515";
      path(k.points.slice(entry), tip);
    }
    if (k.dot) { ctx.fillStyle = tip; ctx.beginPath(); ctx.arc(end.x, end.y, 3.2, 0, Math.PI * 2); ctx.fill(); }
  }

  if (l.wordmark) {
    ctx.save();
    ctx.translate(l.wordmark.x, l.wordmark.y);
    const k = l.wordmark.height / wordmarkBox.height;
    ctx.scale(k, k); ctx.translate(-wordmarkBox.x, -wordmarkBox.y);
    ctx.fillStyle = col.ink;
    for (const [letter, x] of setting) { ctx.save(); ctx.translate(x, 0); ctx.fill(new Path2D(letters[letter]), "evenodd"); ctx.restore(); }
    ctx.restore();
  }
}

export function layoutFor(config: PosterConfig, assets: PosterAssets, fonts: PosterFonts): PosterLayout {
  return solveLayout({ config, figures: assets.figures.map((f) => f.shape), aspects: aspectsOf(assets), measure: canvasMeasure(fonts) });
}
export async function renderPoster(config: PosterConfig, assets: PosterAssets, canvas = document.createElement("canvas")): Promise<{ canvas: HTMLCanvasElement; layout: PosterLayout }> {
  const fonts = await posterFonts();
  const layout = layoutFor(config, assets, fonts);
  drawPoster(canvas, config, layout, assets, fonts);
  return { canvas, layout };
}
