"use client";
/** The optional server side. Every call says plainly when it is not there. */
import type { DetectedGarment } from "@/contracts";
import type { StylistAnswer, StylistPayload } from "../stylist/exchange";
import type { TikTokInfo } from "../tiktok/url";
import { ProviderError, type Availability, type OutfitAnalyzer, type RunOptions } from "./types";

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(path, init); } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new ProviderError("No connection. What runs on this device still works.", true);
  }
  const body: unknown = await r.json().catch(() => null);
  if (r.ok) return body as T;
  const error = typeof body === "object" && body && "error" in body ? (body.error as { message?: unknown }) : null;
  throw new ProviderError(typeof error?.message === "string" ? error.message : "The server did not answer properly.", r.status >= 500 || r.status === 429);
}

let known: Promise<Availability> | null = null;
export function claudeAvailable(): Promise<Availability> {
  return (known ??= send<{ claude: Availability }>("/api/ai/status", {}).then((r) => r.claude, () => { known = null; return { available: false, reason: "The server could not be reached." }; }));
}
export const claudeAnalyzer: OutfitAnalyzer = {
  id: "claude-vision", name: "Claude", runs: "server", sendsTo: "Anthropic", status: claudeAvailable,
  analyze: (photo: Blob, o: RunOptions = {}): Promise<DetectedGarment[]> => {
    o.onStage?.("analyzing");
    return send<{ garments: DetectedGarment[] }>("/api/ai/analyze", { method: "POST", body: photo, signal: o.signal, headers: { "Content-Type": photo.type, "X-Photo-Consent": "yes" } }).then((r) => r.garments);
  },
};
const json = (body: unknown, signal?: AbortSignal): RequestInit => ({ method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" }, signal });
export const askStylist = (payload: StylistPayload, signal?: AbortSignal) => send<StylistAnswer>("/api/ai/stylist", json(payload, signal));
export const lookUpLink = (url: string, signal?: AbortSignal) => send<TikTokInfo>("/api/import/tiktok", json({ url }, signal));
