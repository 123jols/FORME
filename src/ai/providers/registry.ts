"use client";
/** Which provider does which job. Jobs without a provider say so; nothing here pretends. */
import { localAnalyzer, localBackground } from "../vision/local";
import { claudeAnalyzer } from "./remote";
import { ProviderError, type Availability, type EditorialImage, type GarmentReconstruction, type OutfitAnalyzer, type VirtualTryOn } from "./types";

export const analyzers: OutfitAnalyzer[] = [localAnalyzer, claudeAnalyzer];
export const backgroundRemover = localBackground;

/** To connect a service: implement the interface behind a route in src/app/api/ai, and replace the entry below. */
function missing(name: string, reason: string) {
  const status = async (): Promise<Availability> => ({ available: false, reason });
  const refuse = async (): Promise<never> => { throw new ProviderError(reason); };
  return { info: { id: "none", name, runs: "server" as const, sendsTo: null, status }, refuse };
}
const tryOnMissing = missing("Photo try-on", "Photo try-on needs an outside image service, and none is connected.");
const editorialMissing = missing("Editorial image", "Editorial images need an outside image service, and none is connected. Photoshoot makes pictures of the mannequin on this device.");
const reconstructionMissing = missing("3D from photos", "One photo cannot become an exact 3D garment. FORME uses the closest piece it has instead.");
export const virtualTryOn: VirtualTryOn = { ...tryOnMissing.info, tryOn: tryOnMissing.refuse };
export const editorialImage: EditorialImage = { ...editorialMissing.info, render: editorialMissing.refuse };
export const garmentReconstruction: GarmentReconstruction = { ...reconstructionMissing.info, reconstruct: reconstructionMissing.refuse };
