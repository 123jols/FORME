/** Lays real photographed tees onto the flat pattern. Slow, on request: VISION=1 node scripts/heavy.mjs gpu -- npx vitest run tests/vision/fit.test.ts */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { paintAtlas, type ClothKind } from "@/ai/fit/atlas";
import { artWidth, frameOf, liftArtwork, placeOn, tiltOf } from "@/ai/fit/artwork";
import { findTopMarks } from "@/ai/fit/marks";
import { clothOnly } from "@/ai/fit/source";
import type { Marks, Point } from "@/ai/fit/template";
import { mapTop } from "@/ai/fit/warp";
import type { Box4 } from "@/ai/vision/detect";
import { findPrint, inkMap } from "@/ai/vision/print";
import { MASK_SIDE, maskAlpha, maskInput, resample } from "@/ai/vision/saliency";
import { teeTemplate } from "../fixtures/tee-template";

const OUT = process.env.VISION_OUT ?? ".models/out";
/** Part of the photo with one garment on it, and whether the drawing covers all of the cloth. */
const CASES: { file: string; box: Box4; kind: ClothKind }[] = [{ file: "01.jpg", box: [0, 0, 0.62, 1], kind: "plain" }, { file: "04.jpg", box: [0, 0, 1, 1], kind: "once" }];

describe.skipIf(!process.env.VISION)("photo on the pattern", () => {
  it.each(CASES)("$file", async ({ file, box, kind }) => {
    mkdirSync(OUT, { recursive: true });
    const ort = await import("onnxruntime-node"), net = await ort.InferenceSession.create(".models/u2netp.onnx"), path = `tests/fixtures/clothing/${file}`, meta = await sharp(path).metadata(), fw = meta.width ?? 1, fh = meta.height ?? 1;
    const { data, info } = await sharp(path).extract({ left: Math.round(box[0] * fw), top: Math.round(box[1] * fh), width: Math.round(box[2] * fw), height: Math.round(box[3] * fh) }).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = { data: new Uint8ClampedArray(data), width: info.width, height: info.height }, m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(px), [1, 3, MASK_SIDE, MASK_SIDE]) });
    const t0 = Date.now(), alpha = maskAlpha(m[net.outputNames[0]].data as Float32Array, px), tMask = Date.now() - t0;
    await net.release();
    const found = findTopMarks(alpha, px.width, px.height, teeTemplate.islands.front);
    if (!found) throw new Error("no landmarks");
    const drawn = await sharp(Buffer.from(px.data), { raw: { width: px.width, height: px.height, channels: 4 } }).composite([{ input: drawing(found.marks, found.outline, px.width, px.height) }]).png().toBuffer();
    await sharp(drawn).resize(800, 800, { fit: "inside" }).jpeg().toFile(`${OUT}/${file}.marks.jpg`);
    const k = Math.min(1, 800 / Math.max(px.width, px.height)), sw = Math.round(px.width * k), sh = Math.round(px.height * k), small = resample(px, sw, sh), a4 = new Uint8ClampedArray(px.data.length);
    alpha.forEach((a, i) => { a4[i * 4] = a; });
    const smallA = resample({ data: a4, width: px.width, height: px.height }, sw, sh).data.filter((_, i) => i % 4 === 0), ink = inkMap(small, smallA), print = kind === "once" ? null : findPrint(ink, smallA, sw, sh).box;
    const t1 = Date.now(), cloth = clothOnly(px, alpha, print && { box: print, ink, width: sw, height: sh }), panels = mapTop(teeTemplate, "front", found.marks, found.outline, px.width / px.height);
    if (!panels) throw new Error("no maps");
    const atlas = paintAtlas(teeTemplate, { front: { ...cloth, panels } }, 2048, kind), tPaint = Date.now() - t1;
    await sharp(Buffer.from(atlas.data), { raw: { width: 2048, height: 2048, channels: 4 } }).resize(1100).jpeg({ quality: 90 }).toFile(`${OUT}/${file}.atlas.jpg`);
    let placed = "";
    if (print) {
      const frame = frameOf(print, tiltOf(found.marks, px.width, px.height), px.width, px.height), art = liftArtwork(frame, px.width, px.height, artWidth(frame.width), px, [0, 0, 1, 1], cloth.px);
      placed = JSON.stringify(placeOn(teeTemplate, "front", panels[0].map, found.marks, frame, px.width, px.height));
      await sharp(Buffer.from(art.data), { raw: { width: art.width, height: art.height, channels: 4 } }).flatten({ background: "#c33bd0" }).jpeg().toFile(`${OUT}/${file}.art.jpg`);
    }
    writeFileSync(`${OUT}/${file}.fit.txt`, `${px.width}x${px.height} base ${atlas.base} mask ${tMask} ms paint ${tPaint} ms print ${print?.map((v) => v.toFixed(2)).join(" ") ?? "-"} ${placed} doubt ${found.doubt.join()}`);
    expect(panels).toHaveLength(3); expect(atlas.seen).toEqual({ front: true, back: false, sleeves: true });
  }, 120_000);
});
function drawing(marks: Marks, outline: Point[], w: number, h: number): Buffer {
  const s = Math.max(w, h) / 100;
  return Buffer.from(`<svg width="${w}" height="${h}"><polygon points="${outline.map(([x, y]) => `${x * w},${y * h}`).join(" ")}" fill="none" stroke="#f0f" stroke-width="${s / 4}"/>${Object.entries(marks).map(([n, [x, y]]) => `<circle cx="${x * w}" cy="${y * h}" r="${s / 1.4}" fill="#e00"/><text x="${x * w + s}" y="${y * h}" font-size="${s * 2}" fill="#07f">${n}</text>`).join("")}</svg>`);
}
