/** Provider-independent interfaces. The app asks for a job; which model does it is decided in registry.ts. */
import type { DetectedGarment, GarmentMatch, OutfitItem } from "@/contracts";

export type Availability = { available: true } | { available: false; /** plain words for the person */ reason: string };
/** device: nothing leaves the browser. server: `sendsTo` names who receives the data, and consent is needed first. */
export interface ProviderInfo { id: string; name: string; runs: "device" | "server"; sendsTo: string | null }
export interface RunOptions {
  signal?: AbortSignal;
  /** Bytes really received. total is null when the server did not say. */ onDownload?(loaded: number, total: number | null): void;
  onStage?(stage: "loading" | "analyzing" | "measuring"): void;
}
interface Provider extends ProviderInfo { status(): Promise<Availability> }

export interface OutfitAnalyzer extends Provider { analyze(photo: Blob, o?: RunOptions): Promise<DetectedGarment[]> }
export interface GarmentSegmenter extends Provider { /** 1 where the garment is, per pixel */ segment(photo: Blob, garment: DetectedGarment, o?: RunOptions): Promise<{ width: number; height: number; mask: Uint8Array }> }
export interface BackgroundRemover extends Provider { /** null when the background cannot be told apart */ remove(photo: Blob, o?: RunOptions): Promise<Blob | null> }
export interface SimilarityMatcher extends Provider { match(detected: DetectedGarment[], o?: RunOptions): Promise<GarmentMatch[]> }
export interface OutfitRecommender extends Provider { recommend(request: string, o?: RunOptions): Promise<{ items: OutfitItem[]; name: string; why: string[] }[]> }
export interface VirtualTryOn extends Provider { tryOn(person: Blob, garment: Blob, o?: RunOptions): Promise<Blob> }
export interface EditorialImage extends Provider { render(mannequin: Blob, brief: string, o?: RunOptions): Promise<Blob> }
export interface GarmentReconstruction extends Provider { reconstruct(photos: Blob[], o?: RunOptions): Promise<{ glb: Blob }> }

/** A failure whose message may be shown. `retry` is true when trying again can help. */
export class ProviderError extends Error {
  constructor(message: string, readonly retry = false) { super(message); this.name = "ProviderError"; }
}
