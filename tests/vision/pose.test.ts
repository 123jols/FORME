/** The paper garment laid over real photos, drawn for looking at. On request: VISION=1 node scripts/heavy.mjs cpu -- npx vitest run tests/vision/pose.test.ts */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { poseTop, type SleeveHint } from "@/ai/fit/pose";
import { cleanMask } from "@/ai/fit/shape";
import { MASK_SIDE, maskAlpha, maskInput, resample } from "@/ai/vision/saliency";

const OUT = process.env.VISION_OUT ?? "screens/3d/pose", FILES = (process.env.VISION_ONLY ?? "01,04,07,13,14,15,16,21,22,23,24,25,29,61,62,63,64").split(",");
/** What the garment's name would say about its sleeves. */
const hint = (f: string): SleeveHint => (f === "07" ? "none" : /^(1[3-6]|2[1-5]|29|61|63)$|long|black/.test(f) ? "long" : /short/.test(f) ? "short" : "any");
describe.skipIf(!process.env.VISION)("the paper garment on real photos", () => {
  it("draws where it found the parts", async () => {
    mkdirSync(OUT, { recursive: true });
    const ort = await import("onnxruntime-node"), net = await ort.InferenceSession.create(".models/u2netp.onnx"), lines: string[] = [], tiles: Buffer[] = [];
    for (const file of FILES) {
      const { data, info } = await sharp(file.includes("/") ? file : `tests/fixtures/clothing/${file}.jpg`).resize(900, 900, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), px = { data: new Uint8ClampedArray(data), width: info.width, height: info.height }, m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(px), [1, 3, MASK_SIDE, MASK_SIDE]) });
      const alpha = maskAlpha(m[net.outputNames[0]].data as Float32Array, px), mask = cleanMask(alpha, px.width, px.height), k = 110 / Math.max(mask.width, mask.height), W = Math.round(mask.width * k), H = Math.round(mask.height * k), rgba = new Uint8ClampedArray(mask.data.length * 4);
      mask.data.forEach((v, i) => { rgba[i * 4] = v * 255; });
      const small = resample({ data: rgba, width: mask.width, height: mask.height }, W, H).data, t0 = Date.now(), p = poseTop(Uint8Array.from({ length: W * H }, (_, i) => (small[i * 4] > 127 ? 1 : 0)), W, H, hint(file)), ms = Date.now() - t0, P = p?.points ?? {}, line = (...n: string[]) => n.map((q) => `${(P[q][0] / W) * px.width},${(P[q][1] / H) * px.height}`).join(" ");
      const svg = p ? `<g fill="none" stroke-width="4"><polygon stroke="#f0f" points="${line("neckL", "neckR", "shoulderR", "armpitR", "hemR", "hemC", "hemL", "armpitL", "shoulderL")}"/><polygon stroke="#0c0" points="${line("shoulderL", "elbowOutL", "cuffTopL", "cuffUnderL", "elbowInL", "armpitL")}"/><polygon stroke="#08f" points="${line("shoulderR", "elbowOutR", "cuffTopR", "cuffUnderR", "elbowInR", "armpitR")}"/></g>` : "";
      const shade = Buffer.from(px.data); for (let i = 0; i < alpha.length; i++) if (alpha[i] < 128) for (let c = 0; c < 3; c++) shade[i * 4 + c] = 235 - (235 - shade[i * 4 + c]) * 0.3;
      const full = await sharp(shade, { raw: { width: px.width, height: px.height, channels: 4 } }).composite([{ input: Buffer.from(`<svg width="${px.width}" height="${px.height}">${svg}<text x="8" y="40" font-size="36" fill="#d00">${file.slice(-6)} ${p ? p.agree.toFixed(3) : "none"}</text></svg>`) }]).png().toBuffer();
      tiles.push(await sharp(full).resize(330, 330, { fit: "contain", background: "#fff" }).png().toBuffer());
      lines.push(`${file} ${p?.agree.toFixed(3)} ${ms} ms ${JSON.stringify(p?.pose, (_, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v))}`);
    }
    await net.release();
    await sharp({ create: { width: 6 * 330, height: Math.ceil(tiles.length / 6) * 330, channels: 3, background: "#fff" } }).composite(tiles.map((input, i) => ({ input, left: (i % 6) * 330, top: Math.floor(i / 6) * 330 }))).jpeg().toFile(`${OUT}/all.jpg`);
    writeFileSync(`${OUT}/all.txt`, lines.join("\n")); console.log(lines.join("\n"));
    expect(lines).toHaveLength(FILES.length);
  }, 280_000);
});
