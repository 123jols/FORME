/**
 * The photo desk: all work on one garment photo, inside the worker. It keeps one working copy (long side 1600) and reads
 * sharper parts from the untouched file when a print needs them, so a phone never holds two large pictures.
 */
import { clothColors, samplePixels } from "../color/kmeans";
import { nameHex } from "../color/names";
import { artWidth, frameOf, liftArtwork, placeOn, tiltOf, type Rect } from "../fit/artwork";
import { paintAtlas, type ClothKind, type Source } from "../fit/atlas";
import { findTopMarks, type Found } from "../fit/marks";
import { clothOnly } from "../fit/source";
import type { Marks, PhotoTemplate } from "../fit/template";
import { mapTop, type Side } from "../fit/warp";
import { paintOwn } from "../fit/own";
import { findLegs, mapLegs, type FoundLegs } from "../fit/legs";
import { findPoints, type FoundPoints } from "../fit/points";
import type { SleeveHint } from "../fit/pose";
import { readShape, type Shape, type WearKind } from "../fit/shape";
import { findGarments } from "../vocab";
import { decode, regions, type Box4 } from "./detect";
import { imageHash } from "./hash";
import type { Pixels } from "./measure";
import { inputSize, toInput } from "./model";
import { blobOf, readRegion } from "./pixels";
import { bodyOf, findPrint, inkMap, patternTile, placement, type Body, type Placement } from "./print";
import { checkPhoto, touchesEdge, type Problem } from "./quality";
import { components, MASK_SIDE, maskAlpha, maskInput, resample } from "./saliency";
import { cropOut, tidyMask } from "./tidy";
import { describeTags } from "./suggest";
import type { VisionAnswer } from "./session";
import { rank, TAG_SIDE, tagInput } from "./tag";
import type { Reading } from "./calls";
import type { VisionTask } from "./protocol";

/** A photo, how it is turned, and the part that is used. The file itself is never changed. */
export interface View { file: Blob; turns: number; box: Box4 }
type Rgba = Pixels & { data: Uint8ClampedArray };
type Run = (task: VisionTask, input: Float32Array<ArrayBuffer>, w: number, h: number) => Promise<VisionAnswer>;
interface Job { id: string; view: View; px: Rgba; full: { width: number; height: number }; alpha?: Uint8ClampedArray; found?: boolean; small?: { px: Rgba; alpha: Uint8ClampedArray; ink: Float32Array } }
const WORK = 1600, SMALL = 800;
const same = (a: View, b: View) => a.file === b.file || (a.file.size === b.file.size && a.file.type === b.file.type && (a.file as File).name === (b.file as File).name && (a.file as File).lastModified === (b.file as File).lastModified);

export function createDesk(run: Run) {
  let job: Job | null = null;
  async function open(id: string, view: View): Promise<Job> {
    if (job?.id === id && job.view.turns === view.turns && job.view.box.join() === view.box.join() && same(job.view, view)) return job;
    job = null;
    const { full, cutout, ...px } = await readRegion(view.file, view.turns, view.box, WORK);
    // A saved cutout brings its own outline.
    return (job = { id, view, px, full, ...(cutout ? { alpha: cutout, found: true } : {}) });
  }
  async function mask(j: Job): Promise<Uint8ClampedArray> {
    if (j.alpha) return j.alpha;
    const { data } = await run("mask", maskInput(j.px), MASK_SIDE, MASK_SIDE), alpha = tidyMask(maskAlpha(data, j.px), j.px);
    let n = 0;
    for (const a of alpha) if (a > 128) n++;
    j.found = n / alpha.length >= 0.01 && n / alpha.length <= 0.98;
    return (j.alpha = j.found ? alpha : alpha.fill(255));
  }
  async function small(j: Job) {
    if (j.small) return j.small;
    const alpha = await mask(j), { width: w, height: h } = j.px, k = Math.min(1, SMALL / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), px = resample(j.px, W, H), a = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = alpha[Math.min(h - 1, Math.floor((y + 0.5) / k)) * w + Math.min(w - 1, Math.floor((x + 0.5) / k))];
    return (j.small = { px, alpha: a, ink: inkMap(px, a) });
  }
  const whole = (px: Pixels): Body => ({ left: 0, width: px.width, top: 0, height: px.height });

  return {
    /** Opens, checks and shows the photo. */
    async open(id: string, view: View): Promise<{ photo: Blob; width: number; height: number; problems: Problem[] }> {
      const { px, full } = await open(id, view);
      return { photo: await blobOf(px), width: px.width, height: px.height, problems: checkPhoto(px, full.width, full.height) };
    },
    /** Garment without its background. found is false when nothing stands out: then the photo is kept whole. */
    async cut(id: string, view: View): Promise<{ found: boolean; cutOff: boolean; cutout: Blob; mask: Blob; body: Body }> {
      const j = await open(id, view), alpha = await mask(j), { width: w, height: h } = j.px, shape = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < alpha.length; i++) shape[i * 4 + 3] = alpha[i];
      return { found: !!j.found, cutOff: !!j.found && touchesEdge(alpha, w, h), cutout: await blobOf(cropOut(j.px, alpha)), mask: await blobOf({ data: shape, width: w, height: h }), body: bodyOf(alpha, w, h) ?? whole(j.px) };
    },
    /** Colours, fingerprint and print are measured. Names come from the tagger, when the person let it download. */
    async read(id: string, view: View, tagger: boolean): Promise<Reading> {
      const j = await open(id, view), s = await small(j), swatches = clothColors(samplePixels(s.px.data, (i) => s.alpha[i] > 240)).filter((x) => x.share > 0.12).slice(0, 3), print = findPrint(s.ink, s.alpha, s.px.width, s.px.height);
      let tags: Reading["tags"] = null;
      if (tagger) {
        const cut = (await run("tag", tagInput(s.px, s.alpha), TAG_SIDE, TAG_SIDE)).data, all = (await run("tag", tagInput(s.px, null), TAG_SIDE, TAG_SIDE)).data;
        tags = describeTags((g) => rank(cut, g), (g) => rank(all, g));
      }
      const colors = swatches.map((x) => x.hex), slot = tags?.kind ? findGarments(tags.kind.type)[0]?.slot : undefined;
      return { colors, colorName: colors[0] ? nameHex(colors[0]) : "", hash: imageHash(s.px, s.alpha), print, tags, ...(slot ? { slot } : {}), ...(tags?.fabric ? { fabric: tags.fabric } : {}) };
    },
    /** Several clothes in one photo: boxes with a little air, largest first. */
    async pieces(id: string, view: View, detector: boolean): Promise<{ box: Box4; thumb: Blob }[]> {
      const j = await open(id, view), alpha = await mask(j), { width: w, height: h } = j.px, boxes: Box4[] = [];
      if (j.found) for (const p of components((i) => alpha[i] > 128, w, h).parts) if (p.size > w * h * 0.012) boxes.push([p.x0 / w, p.y0 / h, (p.x1 - p.x0 + 1) / w, (p.y1 - p.y0 + 1) / h]);
      if (detector) {
        const s = inputSize(w, h), { data, second, dims } = await run("detect", toInput(resample(j.px, s.width, s.height).data, s.width, s.height) as Float32Array<ArrayBuffer>, s.width, s.height);
        split(boxes, regions(decode(data, second ?? [], dims[1], dims[2])).filter((r) => r.score > 0.5).flatMap((r): Box4[] => (r.slot === "shoes" ? [r.box] : r.boxes)));
      }
      const out: { box: Box4; thumb: Blob }[] = [];
      for (const box of boxes.map(airy).sort((a, b) => b[2] * b[3] - a[2] * a[3]).slice(0, 24)) { const c = cropPixels(j.px, box), k = Math.min(1, 320 / Math.max(c.width, c.height)); out.push({ box, thumb: await blobOf(resample(c, Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k)))) }); }
      return out;
    },
    /** Where collar, shoulders, armpits, sleeve ends and hem lie. null when the outline is not that of a flat top. */
    async marks(id: string, view: View, template: PhotoTemplate): Promise<Found | null> {
      const j = await open(id, view), alpha = await mask(j);
      return j.found && template.islands.front ? findTopMarks(alpha, j.px.width, j.px.height, template.islands.front) : null;
    },
    /** The same points for a simulated base shape. Works too when sleeves lie against the body or the picture cuts something off. `given`: points that the person has set. */
    async points(id: string, view: View, sleeves: SleeveHint, given: Marks | null, hood = false): Promise<FoundPoints | null> {
      const j = await open(id, view), alpha = await mask(j);
      return j.found ? findPoints(alpha, j.px.width, j.px.height, sleeves, given, hood) : null;
    },
    /** The same for trousers and shorts. */
    async legs(id: string, view: View, given: Marks | null): Promise<FoundLegs | null> {
      const j = await open(id, view), alpha = await mask(j);
      return j.found ? findLegs(alpha, j.px.width, j.px.height, given) : null;
    },
    /** The print as a sharp layer of its own, read again from the original file. With marks its place is exact, else it follows the outline. */
    async print(id: string, view: View, box: Box4, on: { template: PhotoTemplate; side: Side; marks: Found } | null): Promise<{ image: Blob; at: Placement }> {
      const j = await open(id, view), s = await small(j), alpha = await mask(j), { width: w, height: h } = j.px, tilt = on ? tiltOf(on.marks.marks, w, h) : 0, f = frameOf(box, tilt, w, h);
      const plain = clothOnly(j.px, alpha, { box, ink: s.ink, width: s.px.width, height: s.px.height }).px, pad = 0.01, at: Rect = [Math.max(0, box[0] - pad), Math.max(0, box[1] - pad), Math.min(1, box[0] + box[2] + pad), Math.min(1, box[1] + box[3] + pad)];
      const [vx, vy, vw, vh] = view.box, detail = await readRegion(view.file, view.turns, [vx + at[0] * vw, vy + at[1] * vh, (at[2] - at[0]) * vw, (at[3] - at[1]) * vh], 1400);
      const art = liftArtwork(f, w, h, artWidth(f.width * (detail.width / ((at[2] - at[0]) * w))), detail, at, plain), maps = on && mapTop(on.template, on.side, on.marks.marks, on.marks.outline, w / h);
      const place = on && maps ? { ...placeOn(on.template, on.side, maps[0].map, on.marks.marks, f, w, h), rotate: 0, repeat: false } : placement(box, bodyOf(alpha, w, h) ?? whole(j.px), w, h);
      return { image: await blobOf(art), at: place };
    },
    /** One seamless tile of an all-over pattern. */
    async pattern(id: string, view: View): Promise<{ image: Blob; scale: number }> {
      const j = await open(id, view), { tile, scale } = patternTile(j.px, bodyOf(await mask(j), j.px.width, j.px.height) ?? whole(j.px));
      return { image: await blobOf(tile), scale };
    },
    /** Lays the photos onto the garment's flat texture. `print` is taken out, because it is a layer of its own. */
    async atlas(template: PhotoTemplate, photos: Partial<Record<Side, { id: string; view: View; marks: Marks; outline: Found["outline"]; print: Box4 | null; /** trousers: see mapLegs */ round?: number }>>, kind: ClothKind, size: number): Promise<{ atlas: Blob; base: string; neck: string; seen: { front: boolean; back: boolean; sleeves: boolean } } | null> {
      const sources: Partial<Record<Side, Source>> = {};
      // The front comes last, so that it is still open when the person goes on working on it.
      for (const side of ["back", "front"] as const) {
        const p = photos[side];
        if (!p) continue;
        const j = await open(p.id, p.view), alpha = await mask(j), s = p.print ? await small(j) : null, aspect = j.px.width / j.px.height, panels = template.islands[`${side}L`] ? mapLegs(template, side, p.marks, p.outline, aspect, p.round) : mapTop(template, side, p.marks, p.outline, aspect);
        if (panels) sources[side] = { ...clothOnly(j.px, alpha, p.print && s ? { box: p.print, ink: s.ink, width: s.px.width, height: s.px.height } : null), panels };
      }
      if (!sources.front && !sources.back) return null;
      const a = paintAtlas(template, sources, size, kind);
      return { atlas: await blobOf({ data: a.data, width: size, height: size }, "image/webp", 0.92), base: a.base, neck: a.neck, seen: a.seen };
    },
    /** Everything needed to wear the thing itself, cut from its own picture: clean outline, points, and a flat texture of front and back. */
    async wear(id: string, view: View, kind: WearKind, sleeveless: boolean, cloth: ClothKind, given: Marks | null, back: { id: string; view: View } | null): Promise<Made | null> {
      let other: { cloth: Rgba; keep: Uint8Array; shape: Shape } | null = null;
      if (back) { const b = await open(back.id, back.view), alpha = await mask(b), shape = b.found ? readShape(alpha, b.px.width, b.px.height, kind, null) : null; if (shape) { const c = clothOnly(b.px, alpha, null); other = { cloth: c.px, keep: c.keep, shape }; } }
      const j = await open(id, view), alpha = await mask(j);
      if (!j.found) return null;
      const shape = readShape(alpha, j.px.width, j.px.height, kind, given, sleeveless);
      if (!shape) return null;
      const front = clothOnly(j.px, alpha, null), a = paintOwn(front, j.px.width / j.px.height, shape, other && { px: other.cloth, keep: other.keep, shape: other.shape }, cloth, 2048);
      return { mask: shape.mask, points: shape.points, unsure: shape.unsure, estimated: shape.estimated, panels: a.panels, base: a.base, seen: a.seen, atlas: await blobOf({ data: a.data, width: a.size, height: a.size }, "image/webp", 0.92), picture: await blobOf(j.px) };
    },
    /** Lets go of the working copy. */
    async close(): Promise<void> { job = null; },
  };
}
export interface Made { mask: Shape["mask"]; points: Marks; unsure: string[]; estimated: string[]; panels: { front: Rect; back: Rect }; base: string; seen: { front: boolean; back: boolean; sleeves: boolean }; atlas: Blob; picture: Blob }
export type Desk = ReturnType<typeof createDesk>;

export function cropPixels({ data, width: w, height: h }: Pixels, [x, y, bw, bh]: Box4): Rgba {
  const x0 = Math.min(w - 1, Math.max(0, Math.round(x * w))), y0 = Math.min(h - 1, Math.max(0, Math.round(y * h))), W = Math.max(1, Math.min(w - x0, Math.round(bw * w))), H = Math.max(1, Math.min(h - y0, Math.round(bh * h))), out = new Uint8ClampedArray(W * H * 4);
  for (let r = 0; r < H; r++) for (let i = 0; i < W * 4; i++) out[r * W * 4 + i] = data[((r + y0) * w + x0) * 4 + i];
  return { data: out, width: W, height: H };
}
/** One area that holds two or more detected garments is replaced by them; garments nobody cut out are added. */
export function split(boxes: Box4[], seen: Box4[]): void {
  for (const b of [...boxes]) { const held = seen.filter((s) => within(s, b) > 0.8 && s[2] * s[3] < b[2] * b[3] * 0.7); if (held.length > 1) boxes.splice(boxes.indexOf(b), 1, ...held); }
  for (const s of seen) if (!boxes.some((b) => within(s, b) > 0.5 || within(b, s) > 0.5)) boxes.push(s);
}
const within = (a: Box4, b: Box4) => { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? (w * h) / (a[2] * a[3]) : 0; };
const airy = ([x, y, w, h]: Box4): Box4 => { const m = 0.04 * Math.max(w, h), x0 = Math.max(0, x - m), y0 = Math.max(0, y - m); return [x0, y0, Math.min(1, x + w + m) - x0, Math.min(1, y + h + m) - y0]; };
