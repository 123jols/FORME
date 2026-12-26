/** A photo laid on the flat texture of a base shape, drawn for looking at. On request: VISION=1 VISION_ONLY=file,file node scripts/heavy.mjs cpu -- npx vitest run tests/vision/atlas.test.ts */
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { paintAtlas } from "@/ai/fit/atlas";
import { baseFor, hasHood, legBaseFor, reachOf, shapeLegs, shapeTo, sleevesOf } from "@/ai/fit/bases";
import { findLegs, legSizes, mapLegs } from "@/ai/fit/legs";
import { findPoints, withNeck } from "@/ai/fit/points";
import { clothOnly } from "@/ai/fit/source";
import { parseTemplate } from "@/ai/fit/template";
import { mapTop } from "@/ai/fit/warp";
import { cropOut, tidyMask } from "@/ai/vision/tidy";
import { MASK_SIDE, maskAlpha, maskInput } from "@/ai/vision/saliency";

const OUT = process.env.VISION_OUT ?? "screens/3d/pose", FILES = (process.env.VISION_ONLY ?? "tests/fixtures/clothing/62.jpg").split(","), TYPE = process.env.VISION_TYPE ?? "shirt";
describe.skipIf(!process.env.VISION)("a photo on the pattern", () => {
  it("paints it", async () => {
    mkdirSync(OUT, { recursive: true });
    const ort = await import("onnxruntime-node"), net = await ort.InferenceSession.create(".models/u2netp.onnx");
    for (const file of FILES) {
      const { data, info } = await sharp(file).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), raw = { data: new Uint8ClampedArray(data), width: info.width, height: info.height }, m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(raw), [1, 3, MASK_SIDE, MASK_SIDE]) });
      const clear = data.some((v, i) => i % 4 === 3 && v < 8), whole = clear ? raw.data.filter((_, i) => i % 4 === 3) : tidyMask(maskAlpha(m[net.outputNames[0]].data as Float32Array, raw), raw), px = cropOut(raw, whole), alpha = px.data.filter((_, i) => i % 4 === 3);
      // As the page does it: transparent parts of a saved cutout lie on white.
      for (let i = 0; i < alpha.length; i++) for (let c = 0; c < 3; c++) px.data[i * 4 + c] = (px.data[i * 4 + c] * alpha[i]) / 255 + 255 - alpha[i];
      px.data.forEach((_, i) => { if (i % 4 === 3) px.data[i] = 255; });
      const legs = /jeans|trousers|pants|shorts/.test(TYPE), slot = legs ? "bottom" as const : TYPE === "jacket" ? "outerwear" as const : "top" as const, item = { slot, type: TYPE }, found = legs ? findLegs(alpha, px.width, px.height, null) : findPoints(alpha, px.width, px.height, sleevesOf(item), null, hasHood(item)), sizes = found && legs ? legSizes(found.marks, found.outline, found.aspect) : null;
      expect(found).not.toBeNull();
      if (!found) continue;
      const base = legs ? legBaseFor(item, sizes?.length ?? null) : baseFor(item, reachOf(found.marks, found.aspect), found.collar), t = base && parseTemplate(JSON.parse(readFileSync(`public/assets/bases/${base.id}.photo.json`, "utf8")));
      expect(t).toBeTruthy();
      if (!t || !base) continue;
      const marks = legs ? found.marks : withNeck(found.marks, t.islands.front, found.aspect), panels = (legs ? mapLegs : mapTop)(t, "front", marks, found.outline, found.aspect), a = panels && paintAtlas(t, { front: { ...clothOnly(px, alpha, null), panels } }, 1024, "plain");
      if (!a) continue;
      const lines = Object.values(t.islands).map((i) => `<polygon fill="none" stroke="#f0f" points="${i.outline.map(([x, y]) => `${x * 1024},${y * 1024}`).join(" ")}"/>`).join(""), dots = Object.entries(marks).map(([n, [x, y]]) => `<circle cx="${x * px.width}" cy="${y * px.height}" r="${px.width / 130}" fill="#f0f"/><text x="${x * px.width}" y="${y * px.height}" font-size="${px.width / 45}" fill="#0a0">${n}</text>`).join(""), name = file.split(/[\\/]/).pop()?.replace(/\.\w+$/, "");
      const flat = await sharp(Buffer.from(a.data), { raw: { width: 1024, height: 1024, channels: 4 } }).composite([{ input: Buffer.from(`<svg width="1024" height="1024">${lines}</svg>`) }]).png().toBuffer(), photo = await sharp(await sharp(Buffer.from(px.data), { raw: { width: px.width, height: px.height, channels: 4 } }).composite([{ input: Buffer.from(`<svg width="${px.width}" height="${px.height}">${dots}</svg>`) }]).png().toBuffer()).resize(1024, 1024, { fit: "contain", background: "#fff" }).png().toBuffer();
      await sharp({ create: { width: 2048, height: 1024, channels: 3, background: "#fff" } }).composite([{ input: photo, left: 0, top: 0 }, { input: flat, left: 1024, top: 0 }]).png().toFile(`${OUT}/atlas-${name}.png`);
      console.log(name, base.id, found.agree.toFixed(3), found.collar.toFixed(2), JSON.stringify(legs ? { ...shapeLegs(base, sizes), sizes } : shapeTo(base, marks, found.aspect)), a.base);
    }
    await net.release();
  }, 280_000);
});
