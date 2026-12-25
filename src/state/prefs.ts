"use client";
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { z } from "zod";
import { modeFrom, type QualityMode } from "@/three/quality/levels"; // not the index: that one loads three
import { persistStore } from "./persist";

export interface City { name: string; country?: string; latitude: number; longitude: number }
export type Quality = QualityMode;
export type TextureQuality = "auto" | "standard" | "high";
export interface PrefsData {
  units: "metric" | "imperial"; currency: "PHP"; quality: Quality; textures: TextureQuality; batterySaver: boolean; dataSaver: boolean;
  /** "minimal" also counts as reduced everywhere. */ motion: "system" | "full" | "reduced" | "minimal";
  /** Weather is off until the user turns it on, because it sends a location to Open-Meteo. */ weather: boolean; city: City | null;
  /** Total outfit budget in PHP. null = no limit. */ budget: number | null;
  introSeen: boolean;
  /** When the user agreed to send photos to an external AI service. null = never asked or withdrawn. */ photoConsentAt: string | null;
}
export interface PrefsState extends PrefsData { hydrated: boolean; setPrefs(p: Partial<PrefsData>): void }

const DEFAULTS: PrefsData = { units: "metric", currency: "PHP", quality: "auto", textures: "auto", batterySaver: false, dataSaver: false, motion: "system", weather: false, city: null, budget: null, introSeen: false, photoConsentAt: null };
const schema: z.ZodType<PrefsData> = z.object({
  units: z.enum(["metric", "imperial"]).catch("metric"), currency: z.literal("PHP").catch("PHP"), quality: z.unknown().transform(modeFrom),
  textures: z.enum(["auto", "standard", "high"]).catch("auto"), batterySaver: z.boolean().catch(false), dataSaver: z.boolean().catch(false),
  motion: z.enum(["system", "full", "reduced", "minimal"]).catch("system"), weather: z.boolean().catch(false),
  city: z.object({ name: z.string().max(120), country: z.string().max(120).optional(), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).nullable().catch(null),
  budget: z.number().min(0).max(100_000_000).nullable().catch(null), introSeen: z.boolean().catch(false), photoConsentAt: z.string().max(40).nullable().catch(null),
});

export const usePrefs = create<PrefsState>((set) => ({ ...DEFAULTS, hydrated: false, setPrefs: (p) => set(p) }));
export const prefsPersistence = persistStore<PrefsState, PrefsData>(usePrefs, {
  key: "prefs", version: 1, share: true, restore: (d) => d,
  pick: ({ units, currency, quality, textures, batterySaver, dataSaver, motion, weather, city, budget, introSeen, photoConsentAt }) => ({ units, currency, quality, textures, batterySaver, dataSaver, motion, weather, city, budget, introSeen, photoConsentAt }),
  parse: (raw) => { const r = schema.safeParse(raw); return r.success ? { data: r.data, dropped: 0 } : null; },
});

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (f: () => void) => { const m = matchMedia(QUERY); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** The app setting, falling back to the system one. */
export function useReducedMotionPref(): boolean {
  const system = useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
  const motion = usePrefs((s) => s.motion);
  return motion === "system" ? system : motion === "reduced" || motion === "minimal";
}
