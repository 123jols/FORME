// Computes the text side of the photo tagger once: node scripts/heavy.mjs gpu -- node tests/vision/build-labels.mjs
import { writeFileSync } from "node:fs";
import { AutoTokenizer, SiglipTextModel, env } from "@huggingface/transformers";
import { KINDS, SLEEVES, NECKLINES, PATTERNS, MATERIALS } from "../../src/ai/vision/traits.ts";
env.cacheDir = ".models/";
const ID = "Marqo/marqo-fashionSigLIP", revision = "c56244cc94f92419e8369fa71efdaf403b124ce8";
const tokenizer = await AutoTokenizer.from_pretrained(ID, { revision }), model = await SiglipTextModel.from_pretrained(ID, { revision, dtype: "q4f16" });
const frames = [(s) => s, (s) => `a photo of ${s}`, (s) => `product photo of ${s}`];
const out = {};
for (const [group, rows] of Object.entries({ KINDS, SLEEVES, NECKLINES, PATTERNS, MATERIALS })) {
  out[group] = {};
  for (const row of rows) {
    // One vector per phrase, averaged over the frames; the best phrase counts.
    const vectors = [];
    for (const say of row.say) {
      const inputs = tokenizer(frames.map((f) => f(say)), { padding: "max_length", truncation: true, max_length: 64 });
      const { text_embeds, pooler_output } = await model(inputs), e = (text_embeds ?? pooler_output).normalize().tolist();
      const mean = e[0].map((_, i) => e.reduce((s, v) => s + v[i], 0) / e.length), n = Math.hypot(...mean), peak = Math.max(...mean.map((v) => Math.abs(v / n)));
      vectors.push(Buffer.from(Int8Array.from(mean, (v) => Math.round((v / n / peak) * 127)).buffer).toString("base64"));
    }
    out[group][row.id] = vectors;
  }
}
writeFileSync("src/ai/vision/labels.json", JSON.stringify(out));
await model.dispose();
