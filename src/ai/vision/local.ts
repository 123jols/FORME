"use client";
import type { DetectedGarment } from "@/contracts";
import { type Availability, type BackgroundRemover, type OutfitAnalyzer, type RunOptions } from "../providers/types";
import { decode, regions } from "./detect";
import { toGarments } from "./measure";
import { inputSize, toInput } from "./model";
import { readPixels, removeBackground } from "./pixels";
import { openVision } from "./session";

async function status(): Promise<Availability> {
  if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") return { available: false, reason: "This browser cannot run the detector." };
  return { available: true };
}

export const localAnalyzer: OutfitAnalyzer = {
  id: "yolos-fashionpedia", name: "On this device", runs: "device", sendsTo: null, status,
  async analyze(photo: Blob, o: RunOptions = {}): Promise<DetectedGarment[]> {
    const px = await readPixels(photo, inputSize);
    const input = toInput(px.data, px.width, px.height) as Float32Array<ArrayBuffer>;
    const vision = openVision();
    let found;
    try {
      const { data, second, dims } = await vision.run("detect", input, px.width, px.height, o);
      found = decode(data, second ?? [], dims[1], dims[2]);
    } finally { vision.close(); }
    o.onStage?.("measuring");
    return toGarments(regions(found), px);
  },
};
export const localBackground: BackgroundRemover = {
  id: "plain-background", name: "On this device", runs: "device", sendsTo: null, status: async () => ({ available: true }),
  remove: (photo) => removeBackground(photo),
};
