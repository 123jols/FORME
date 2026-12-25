/** Points and texture for wearing the thing itself, on real photos. On request: VISION=1 node scripts/heavy.mjs gpu -- npx vitest run tests/vision/wear.test.ts */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { paintOwn } from "@/ai/fit/own";
import { readShape, type WearKind } from "@/ai/fit/shape";
import { clothOnly } from "@/ai/fit/source";
import type { ClothKind } from "@/ai/fit/atlas";
import { MASK_SIDE, maskAlpha, maskInput } from "@/ai/vision/saliency";

const OUT = process.env.VISION_OUT ?? ".models/out", ONLY = process.env.VISION_ONLY?.split(",");
const CASES: [string, WearKind, ClothKind][] = [["04", "top", "once"], ["13", "top", "plain"], ["14", "top", "plain"], ["15", "top", "plain"], ["16", "top", "plain"], ["21", "top", "plain"], ["22", "top", "repeat"], ["23", "top", "plain"], ["24", "top", "plain"], ["25", "top", "plain"], ["29", "top", "plain"], ["61", "top", "plain"], ["62", "top", "repeat"], ["63", "top", "plain"], ["64", "top", "plain"], ["34", "bottom", "plain"], ["36", "bottom", "plain"], ["37", "bottom", "plain"], ["60", "skirt", "plain"]];

describe.skipIf(!process.env.VISION)("wear the thing itself", () => {
  it("reads points and paints the texture", async () => {
    mkdirSync(OUT, { recursive: true });
    const ort = await import("onnxruntime-node"), net = await ort.InferenceSession.create(".models/u2netp.onnx"), lines: string[] = [];
    for (const [file, kind, cloth] of CASES.filter(([f]) => !ONLY || ONLY.includes(f))) {
      const { data, info } = await sharp(`tests/fixtures/clothing/${file}.jpg`).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), px = { data: new Uint8ClampedArray(data), width: info.width, height: info.height }, w = px.width, h = px.height;
      const m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(px), [1, 3, MASK_SIDE, MASK_SIDE]) }), alpha = maskAlpha(m[net.outputNames[0]].data as Float32Array, px), t0 = Date.now(), shape = readShape(alpha, w, h, kind, null);
      if (!shape) { lines.push(`${file} ${kind}: nothing read`); continue; }
      const t1 = Date.now(), a = paintOwn(clothOnly(px, alpha, null), w / h, shape, null, cloth, 2048), t2 = Date.now(), s = Math.max(w, h) / 100;
      const svg = `<svg width="${w}" height="${h}"><polygon points="${shape.outline.map(([x, y]) => `${x * w},${y * h}`).join(" ")}" fill="none" stroke="#f0f" stroke-width="${s / 3}"/>${Object.entries(shape.points).map(([n, [x, y]]) => `<circle cx="${x * w}" cy="${y * h}" r="${s}" fill="#e00" stroke="#fff"/><text x="${x * w + s}" y="${y * h}" font-size="${s * 3}" fill="#0af" stroke="#000" stroke-width=".4">${n}</text>`).join("")}</svg>`;
      await sharp(await sharp(Buffer.from(px.data), { raw: { width: w, height: h, channels: 4 } }).composite([{ input: Buffer.from(svg) }]).png().toBuffer()).resize(500, 500, { fit: "inside" }).jpeg().toFile(`${OUT}/${file}.points.jpg`);
      await sharp(Buffer.from(a.data), { raw: { width: 2048, height: 2048, channels: 4 } }).resize(700).jpeg({ quality: 88 }).toFile(`${OUT}/${file}.own.jpg`);
      lines.push(`${file} ${kind}: ${Object.keys(shape.points).length} points, base ${a.base}, ${t1 - t0} + ${t2 - t1} ms${shape.unsure.length ? `, unsure: ${shape.unsure.join(" ")}` : ""}`);
    }
    await net.release();
    writeFileSync(`${OUT}/wear.txt`, lines.join("\n"));
    expect(lines.length).toBeGreaterThan(0);
  }, 200_000);
});
