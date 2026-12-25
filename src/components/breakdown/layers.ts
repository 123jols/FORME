import type { Box, StageApi } from "@/contracts";
import { collectAssets, drawPoster, STYLES, type CutOut, type Point, type PosterAssets, type PosterConfig, type PosterFonts, type PosterLayout, type TextBlock } from "@/components/poster";

/** Pictures already taken are kept; only what this style still needs is photographed. */
export async function gather(stage: StageApi, config: PosterConfig, have: PosterAssets | null, o: { signal: AbortSignal; samples?: number; onStep?(done: number, of: number): void }): Promise<PosterAssets> {
  if (!have) return collectAssets(stage, { ...config, items: config.items.map((i) => ({ ...i, visible: true })) }, o);
  if (have.figures.length >= STYLES[config.style].figures) return have;
  const { figures } = await collectAssets(stage, { ...config, items: [] }, o);
  return { figures, garments: have.garments };
}

/** Everything that does not move: ground, titles, rules, wordmark. Drawn by the export code itself. */
export function drawBase(canvas: HTMLCanvasElement, c: PosterConfig, l: PosterLayout, fonts: PosterFonts, scale: number) {
  const blank = document.createElement("canvas");
  blank.width = blank.height = 1;
  // The floor line follows the feet, so the figures stay in the layout and are painted with nothing.
  const none = { image: blank, box: { x: 0, y: 0, width: 1, height: 1 }, profile: [], shape: { aspect: 1, profile: [], garments: {} } };
  drawPoster(canvas, c, { ...l, scale, garments: [] }, { figures: l.figures.map(() => none), garments: {} }, fonts);
}

const PAD = 6;
export const padded = (b: Box): Box => ({ x: b.x - PAD, y: b.y - PAD, width: b.width + 2 * PAD, height: b.height + 2 * PAD });
export function drawText(canvas: HTMLCanvasElement, c: PosterConfig, block: TextBlock, fonts: PosterFonts, scale: number) {
  const at = padded(block.rect);
  const moved: TextBlock = { ...block, rect: { ...block.rect, x: PAD, y: PAD }, lines: block.lines.map((t) => ({ ...t, x: t.x - at.x, y: t.y - at.y })) };
  drawPoster(canvas, { ...c, background: { ...c.background, transparent: true } }, { width: at.width, height: at.height, scale, figures: [], garments: [], titles: [moved], wordmark: null, rules: [], conflicts: [] }, { figures: [], garments: {} }, fonts);
}

/** A small blurred silhouette with a quarter of room on every side. Drawn once, moved as a layer, so the shadow costs nothing per frame. */
export function shadowOf(canvas: HTMLCanvasElement, image: HTMLCanvasElement) {
  const k = 160 / Math.max(image.width, image.height), w = Math.max(1, Math.round(image.width * k)), h = Math.max(1, Math.round(image.height * k));
  canvas.width = Math.round(w * 1.5); canvas.height = Math.round(h * 1.5);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.filter = "blur(7px)"; ctx.drawImage(image, w / 4, h / 4, w, h); ctx.filter = "none";
  ctx.globalCompositeOperation = "source-in"; ctx.fillStyle = "#1c1a17"; ctx.fillRect(0, 0, canvas.width, canvas.height);
}

/** Where the whole photograph of a figure lies, given the box of its opaque part. */
export function photoBox(figure: Box, cut: Pick<CutOut, "box">): Box {
  const width = figure.width / cut.box.width, height = figure.height / cut.box.height;
  return { x: figure.x - cut.box.x * width, y: figure.y - cut.box.y * height, width, height };
}

/** A line that ends on cloth turns light over a dark garment, as in the export. */
export function tipColor(cut: CutOut, photo: Box, a: Point, b: Point): string {
  const ctx = cut.image.getContext("2d");
  let total = 0, n = 0;
  for (let t = 0; ctx && t <= 1; t += 0.05) {
    const x = Math.round(((a.x + (b.x - a.x) * t - photo.x) / photo.width) * cut.image.width), y = Math.round(((a.y + (b.y - a.y) * t - photo.y) / photo.height) * cut.image.height);
    if (x < 0 || y < 0 || x >= cut.image.width || y >= cut.image.height) continue;
    const p = ctx.getImageData(x, y, 1, 1).data;
    if (p[3] > 150) { total += 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]; n++; }
  }
  return n && total / n < 105 ? "#f2f0ea" : "#151515";
}
