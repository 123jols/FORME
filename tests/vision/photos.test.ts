/**
 * Runs the real models on real clothing photographs (CC0 and public domain, see tests/fixtures/clothing/photos.json).
 * Slow and needs the weights in .models, so only on request: VISION=1 node scripts/heavy.mjs gpu -- npx vitest run tests/vision
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decode, regions } from "@/ai/vision/detect";
import { inputSize, toInput } from "@/ai/vision/model";
import { hashDistance, imageHash } from "@/ai/vision/hash";
import { findPrint, inkMap } from "@/ai/vision/print";
import { checkPhoto, sharpness } from "@/ai/vision/quality";
import { MASK_SIDE, maskAlpha, maskInput } from "@/ai/vision/saliency";
import { rank, TAG_SIDE, tagInput, type Group } from "@/ai/vision/tag";
import { describeTags } from "@/ai/vision/suggest";
import { KINDS } from "@/ai/vision/traits";
import { clothColors, samplePixels } from "@/ai/color/kmeans";
import { nameHex } from "@/ai/color/names";

const dir = "tests/fixtures/clothing/", OUT = process.env.VISION_OUT ?? ".models/out";
interface Photo { file: string; set: string; type: string[]; color: string[]; count: number }
const photos = JSON.parse(readFileSync(`${dir}photos.json`, "utf8")) as Photo[];

describe.skipIf(!process.env.VISION)("real photographs", () => {
  it("cuts out and names", async () => {
    const ort = await import("onnxruntime-node"), { SiglipVisionModel, AutoModelForObjectDetection, Tensor, env } = await import("@huggingface/transformers");
    env.cacheDir = ".models/";
    const net = await ort.InferenceSession.create(".models/u2netp.onnx");
    const tagger = await SiglipVisionModel.from_pretrained("Marqo/marqo-fashionSigLIP", { revision: "c56244cc94f92419e8369fa71efdaf403b124ce8", dtype: "q4f16" });
    const finder = await AutoModelForObjectDetection.from_pretrained("onnx-community/yolos-fashionpedia-ONNX", { revision: "3a222b407d2d133b20bcab308559223dfb2d706b", dtype: "q4f16" });
    mkdirSync(OUT, { recursive: true });
    const lines: string[] = [], hashes: string[] = [], misses: string[] = [], again: number[] = [];
    let kindHits = 0, sure = 0, sureHits = 0, colorHits = 0;
    for (const p of photos) {
      const { data, info } = await sharp(dir + p.file).resize(1000, 1000, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const px = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
      let t = Date.now();
      const m = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", maskInput(px), [1, 3, MASK_SIDE, MASK_SIDE]) });
      const alpha = maskAlpha(m[net.outputNames[0]].data as Float32Array, px), tMask = Date.now() - t;
      t = Date.now();
      const say = async (a: Uint8ClampedArray | null) => { const o = (await tagger({ pixel_values: new Tensor("float32", tagInput(px, a), [1, 3, TAG_SIDE, TAG_SIDE]) })) as Record<string, { data: Float32Array }>; return (o.image_embeds ?? o.pooler_output).data; };
      const cut = await say(alpha), whole = await say(null), tTag = Date.now() - t;
      const name = (e: Float32Array) => rank(e, "KINDS").slice(0, 3).map((g) => `${KINDS.find((k) => k.id === g.id)?.type || "none"} ${g.score.toFixed(2)}`).join(", ");
      const size = inputSize(px.width, px.height), small = await sharp(dir + p.file).resize(size.width, size.height, { fit: "fill" }).ensureAlpha().raw().toBuffer();
      const o = (await finder({ pixel_values: new Tensor("float32", toInput(small, size.width, size.height), [1, 3, size.height, size.width]) })) as { logits: { dims: number[]; data: Float32Array }; pred_boxes: { data: Float32Array } };
      const seen = regions(decode(o.logits.data, o.pred_boxes.data, o.logits.dims[1], o.logits.dims[2]));
      const best = (g: Group) => rank(cut, g).slice(0, 2).map((x) => `${x.id} ${x.score.toFixed(2)}`).join(", ");
      lines.push(`${p.file} [${p.type.join("|")}] cut: ${name(cut)} | whole: ${name(whole)} | detector: ${seen.map((s) => `${s.type} ${s.score.toFixed(2)}`).join(", ") || "-"} | ${best("SLEEVES")} | ${best("NECKLINES")} | ${best("PATTERNS")} | ${best("MATERIALS")} | ${tMask} ${tTag} ms | ${checkPhoto(px).join("+") || "good"} ${sharpness(px).toFixed(0)}`);
      const tags = describeTags((g) => rank(cut, g), (g) => rank(whole, g)), swatches = clothColors(samplePixels(px.data, (i) => alpha[i] > 240)), color = swatches[0] ? nameHex(swatches[0].hex) : "none";
      const right = !!tags.kind && p.type.includes(tags.kind.type);
      if (right) kindHits++; else misses.push(`${p.file} kind ${tags.kind?.type ?? "none"}`);
      if (tags.sure) { sure++; if (right) sureHits++; }
      if (p.color.some((c) => color.includes(c))) colorHits++; else misses.push(`${p.file} colour ${color} (${p.color.join("|")})`);
      lines.push(`   says ${JSON.stringify({ ...tags, kind: tags.kind?.type, others: undefined })} ${color}`);
      const ink = inkMap(px, alpha), found = findPrint(ink, alpha, px.width, px.height);
      lines.push(`   print ${found.box?.map((v) => v.toFixed(2)).join(" ") ?? "-"} share ${found.share.toFixed(2)}`);
      const copy = await sharp(await sharp(dir + p.file).resize({ width: 420 }).modulate({ brightness: 1.1 }).jpeg({ quality: 60 }).toBuffer()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      again.push(hashDistance(imageHash(px), imageHash({ data: new Uint8ClampedArray(copy.data), width: copy.info.width, height: copy.info.height })));
      hashes.push(imageHash(px, alpha));
      const rgba = Buffer.from(px.data);
      alpha.forEach((a, i) => { rgba[i * 4 + 3] = a; });
      await sharp(rgba, { raw: { width: px.width, height: px.height, channels: 4 } }).flatten({ background: "#c33bd0" }).resize(230, 230, { fit: "contain", background: "#222" }).png().toFile(`${OUT}/${p.file}.png`);
    }
    const near = hashes.flatMap((a, i) => hashes.slice(i + 1).map((b, j) => ({ d: hashDistance(a, b), n: `${photos[i].file} ${photos[i + 1 + j].file}` }))).sort((a, b) => a.d - b.d).slice(0, 8);
    lines.push(`nearest different photos: ${near.map((n) => `${n.n} ${n.d}`).join(", ")}`);
    lines.push(`same photo, smaller, brighter and compressed again: ${again.join(" ")}`);
    lines.push(`kind ${kindHits}/${photos.length}, sure and right ${sureHits}/${sure}, colour ${colorHits}/${photos.length}`, ...misses);
    writeFileSync(`${OUT}/result.txt`, lines.join("\n"));
    await Promise.all([net.release(), tagger.dispose(), finder.dispose()]);
    expect(lines.length).toBeGreaterThan(photos.length);
  }, 280_000);
});
