import type { Box, StageApi, StageCapture } from "@/contracts";
import { STYLES } from "./styles";
import type { FigureShape, PosterConfig } from "./types";

/** An image cut to its visible pixels. */
export interface CutOut { image: HTMLCanvasElement; /** Where the opaque part sits, 0..1 of the image. */ box: Box; profile: [number, number][] }
export interface PosterAssets { figures: (CutOut & { shape: FigureShape })[]; garments: Record<string, CutOut> }

const ROWS = 200;
/** Above the contact shadow, below any real edge. */
const SOLID = 150;

/** Finds the visible box and outline of a transparent image. */
export function outline(data: Uint8ClampedArray, width: number, height: number): { box: Box; profile: [number, number][] } | null {
  const spans: [number, number][] = [];
  let l = width, r = -1, t = -1, b = -1;
  for (let y = 0; y < height; y++) {
    let a = -1, z = -1;
    for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > SOLID) { if (a < 0) a = x; z = x; }
    spans.push([a, z]);
    if (a < 0) continue;
    if (t < 0) t = y;
    b = y; l = Math.min(l, a); r = Math.max(r, z);
  }
  if (t < 0) return null;
  const w = r - l + 1, h = b - t + 1;
  const profile = Array.from({ length: ROWS }, (_, i): [number, number] => {
    let lo = Infinity, hi = -Infinity;
    for (let y = t + Math.floor((i * h) / ROWS); y < Math.max(t + Math.floor((i * h) / ROWS) + 1, t + Math.floor(((i + 1) * h) / ROWS)); y++) {
      if (spans[y][0] < 0) continue;
      lo = Math.min(lo, spans[y][0]); hi = Math.max(hi, spans[y][1] + 1);
    }
    return hi < lo ? [0, 0] : [(lo - l) / w, (hi - l) / w];
  });
  return { box: { x: l / width, y: t / height, width: w / width, height: h / height }, profile };
}

/** The floor shadow runs out of the photograph; let it die away before the edge so no frame shows on the poster. */
export function featherShadow(data: Uint8ClampedArray, width: number, height: number): void {
  const ease = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
  for (let y = 0; y < height; y++) {
    const fy = ease((height - 1 - y) / (height * 0.03));
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4 + 3;
      if (data[i] && data[i] <= SOLID) data[i] *= fy * ease(Math.min(x, width - 1 - x) / (width * 0.24));
    }
  }
}

/** `keepShadow` leaves the soft pixels under the shoes in place; garments are cropped to the piece. */
export async function cutOut(blob: Blob, keepShadow: boolean): Promise<CutOut> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser cannot draw the poster.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const found = outline(pixels.data, canvas.width, canvas.height);
  if (!found) throw new Error("The studio returned an empty picture.");
  if (keepShadow) {
    featherShadow(pixels.data, canvas.width, canvas.height);
    ctx.putImageData(pixels, 0, 0);
    return { image: canvas, ...found };
  }
  const { box } = found;
  const crop = document.createElement("canvas");
  crop.width = Math.round(box.width * canvas.width); crop.height = Math.round(box.height * canvas.height);
  crop.getContext("2d")!.drawImage(canvas, -Math.round(box.x * canvas.width), -Math.round(box.y * canvas.height));
  return { image: crop, box: { x: 0, y: 0, width: 1, height: 1 }, profile: found.profile };
}

/** Converts what the stage says about its frame into shares of the tight box around the figure. */
export function toShape(cut: Pick<CutOut, "box" | "profile">, frameAspect: number, anchors: ReturnType<StageApi["anchors"]>, bounds: Record<string, Box>): FigureShape {
  const { box } = cut;
  const x = (v: number) => (v - box.x) / box.width, y = (v: number) => (v - box.y) / box.height;
  const garments: FigureShape["garments"] = {};
  for (const [id, a] of Object.entries(anchors)) {
    if (id === "mannequin") continue;
    const b = bounds[id] ?? { x: a.x, y: a.y, width: 0, height: 0 };
    garments[id] = { anchor: { x: x(a.x), y: y(a.y) }, visible: a.visible, box: { x: x(b.x), y: y(b.y), width: b.width / box.width, height: b.height / box.height } };
  }
  return { aspect: (box.width / box.height) * frameAspect, profile: cut.profile, garments };
}

/**
 * Photographs the figure and every piece. One at a time: the stage has a single renderer.
 * detail 1 suits 1080 wide exports and the live view, 2 suits 4K.
 */
export async function collectAssets(stage: StageApi, config: PosterConfig, o: { detail?: number; /** Renders averaged per picture; few for a quick draft. */ samples?: number; signal?: AbortSignal; onStep?: (done: number, of: number) => void } = {}): Promise<PosterAssets> {
  const k = o.detail ?? 1;
  const views = STYLES[config.style].figures === 2 ? (["front", "back"] as const) : (["front"] as const);
  const items = config.items.filter((i) => i.visible);
  const of = views.length + items.length;
  let done = 0;
  const step = () => { o.signal?.throwIfAborted(); o.onStep?.(++done, of); };
  const out: PosterAssets = { figures: [], garments: {} };
  for (const view of views) {
    const shot: StageCapture = { width: 960 * k, height: 1600 * k, transparent: true, view, framing: "full", samples: o.samples };
    const cut = await cutOut(await stage.capture(shot), true);
    out.figures.push({ ...cut, shape: toShape(cut, shot.width / shot.height, stage.anchors(shot), stage.bounds(shot)) });
    step();
  }
  for (const item of items) {
    // Shoes say nothing head on; show them from the side and a little in front.
    // A watch or bracelet is turned so that the outside of its wrist faces the lens.
    const at = out.figures[0].shape.garments[item.id]?.anchor.x ?? 0.5;
    const wrist = item.slot === "accessory" && Math.abs(at - 0.5) > 0.22;
    const angle: Pick<StageCapture, "view" | "yaw"> = item.slot === "shoes" ? { yaw: 1.05 } : wrist ? { yaw: at > 0.5 ? -Math.PI / 2 : Math.PI / 2 } : { view: "front" };
const take = async (from: Pick<StageCapture, "view" | "yaw">) => cutOut(await stage.capture({ width: 720 * k, height: 720 * k, transparent: true, ...from, isolate: item.id, samples: o.samples }), false);
    // Out of frame from its own side: the front always shows it.
    out.garments[item.id] = await take(angle).catch(() => take({ view: "front" }));
    step();
  }
  return out;
}
export const aspectsOf = (a: PosterAssets): Record<string, number> =>
  Object.fromEntries(Object.entries(a.garments).map(([id, g]) => [id, g.image.width / g.image.height]));
