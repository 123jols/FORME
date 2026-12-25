/** A photo laid on the flat texture of a base shape, drawn for looking at. On request: VISION=1 VISION_ONLY=file,file node scripts/heavy.mjs cpu -- npx vitest run tests/vision/atlas.test.ts */
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { paintAtlas } from "@/ai/fit/atlas";
import { baseFor, reachOf, shapeTo } from "@/ai/fit/bases";
import { findPoints, withNeck } from "@/ai/fit/points";
import { clothOnly } from "@/ai/fit/source";
import { parseTemplate } from "@/ai/fit/template";
import { mapTop } from "@/ai/fit/warp";
import { MASK_SIDE, maskAlpha, maskInput } from "@/ai/vision/saliency";

const OUT = process.env.VISION_OUT ?? "screens/3d/pose", FILES = (process.env.VISION_ONLY ?? "tests/fixtures/clothing/62.jpg").split(","), TYPE = process.env.VISION_TYPE ?? "shirt";
describe.skipIf(!process.env.VISION)("a photo on the pattern", () => {
  it("paints it", async () => {
    mkdirSync(OUT, { recursive: true });
    const ort = await import("onnxruntime-node"), net = await ort.InferenceSession.create(".models/u2netp.onnx");
    for (const file of FILES) {
      const { data, info } = await sharp(file).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), px = { data: new Uint8ClampedArray(data), width: info.width, height: info.height }, m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(px), [1, 3, MASK_SIDE, MASK_SIDE]) });
      const alpha = maskAlpha(m[net.outputNames[0]].data as Float32Array, px), item = { slot: TYPE === "jacket" ? "outerwear" as const : "top" as const, type: TYPE }, found = findPoints(alpha, px.width, px.height, "any", null);
      expect(found).not.toBeNull();
      if (!found) continue;
      const base = baseFor(item, reachOf(found.marks, found.aspect), found.collar), t = base && parseTemplate(JSON.parse(readFileSync(`public/assets/bases/${base.id}.photo.json`, "utf8")));
      expect(t).toBeTruthy();
      if (!t || !base) continue;
      const marks = withNeck(found.marks, t.islands.front, found.aspect), panels = mapTop(t, "front", marks, found.outline, found.aspect), a = panels && paintAtlas(t, { front: { ...clothOnly(px, alpha, null), panels } }, 1024, "plain");
      if (!a) continue;
      const lines = Object.values(t.islands).map((i) => `<polygon fill="none" stroke="#f0f" points="${i.outline.map(([x, y]) => `${x * 1024},${y * 1024}`).join(" ")}"/>`).join(""), dots = Object.entries(marks).map(([n, [x, y]]) => `<circle cx="${x * px.width}" cy="${y * px.height}" r="${px.width / 130}" fill="#f0f"/><text x="${x * px.width}" y="${y * px.height}" font-size="${px.width / 45}" fill="#0a0">${n}</text>`).join(""), name = file.split(/[\\/]/).pop()?.replace(/\.\w+$/, "");
      const flat = await sharp(Buffer.from(a.data), { raw: { width: 1024, height: 1024, channels: 4 } }).composite([{ input: Buffer.from(`<svg width="1024" height="1024">${lines}</svg>`) }]).png().toBuffer(), photo = await sharp(await sharp(Buffer.from(px.data), { raw: { width: px.width, height: px.height, channels: 4 } }).composite([{ input: Buffer.from(`<svg width="${px.width}" height="${px.height}">${dots}</svg>`) }]).png().toBuffer()).resize(1024, 1024, { fit: "contain", background: "#fff" }).png().toBuffer();
      await sharp({ create: { width: 2048, height: 1024, channels: 3, background: "#fff" } }).composite([{ input: photo, left: 0, top: 0 }, { input: flat, left: 1024, top: 0 }]).png().toFile(`${OUT}/atlas-${name}.png`);
      console.log(name, base.id, found.agree.toFixed(3), found.collar.toFixed(2), JSON.stringify(shapeTo(base, marks, found.aspect)), a.base);
    }
    await net.release();
  }, 280_000);
});
