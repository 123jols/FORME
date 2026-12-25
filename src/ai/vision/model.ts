/** The garment detector that runs in the browser. Licence and limits: docs/MODELS.md. */
export const DETECTOR = {
  id: "onnx-community/yolos-fashionpedia-ONNX",
  /** Pinned, so a changed upload cannot reach users unnoticed. */ revision: "3a222b407d2d133b20bcab308559223dfb2d706b",
  dtype: "q4f16", licence: "MIT", host: "huggingface.co",
  weightBytes: 30_306_057, runtimeBytes: 14_264_838,
} as const;
/** What a first use downloads. Afterwards the browser keeps it. */
export const DETECTOR_BYTES = DETECTOR.weightBytes + DETECTOR.runtimeBytes;
export const RUNTIME_PATH = "/assets/ort/";

/** Input size: shortest side 512, longest at most 1333, as the model was trained. */
export function inputSize(w: number, h: number): { width: number; height: number } {
  const k = Math.min(512 / Math.min(w, h), 1333 / Math.max(w, h));
  return { width: Math.max(16, Math.round(w * k)), height: Math.max(16, Math.round(h * k)) };
}
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
export function toInput(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const n = w * h, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  return out;
}

/** Garment against background. Small enough to be served by this site, so cutting out needs no outside download. */
export const MASKER = { id: "u2netp", input: "input.1", output: "1959", licence: "Apache-2.0", bytes: 4_574_861 } as const;
/** Compares the cutout with clothing words. The words' side is precomputed in labels.json. */
export const TAGGER = {
  /** Served by this site, so recognising a garment contacts nobody else. Marqo/marqo-fashionSigLIP, revision c56244cc94f92419e8369fa71efdaf403b124ce8, picture side only. */
  id: "fashion-siglip", dtype: "q4f16", licence: "Apache-2.0", weightBytes: 53_686_874,
} as const;
