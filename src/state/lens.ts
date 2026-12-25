"use client";
/** Ways of looking at an outfit that are never part of it: Silhouette Studio and Time of Day. Not saved, not in undo. */
import { useMemo } from "react";
import { create } from "zustand";
import type { DayLight, LightingSettings } from "@/contracts";
import { INDOOR, daylightAt } from "@/lib/daylight";
import { useStudio } from "./studio";

export interface LensState {
  /** One flat tone for body and clothes, to judge proportion only. */ silhouette: boolean;
  /** 0..24, null = the studio's own light. */ hour: number | null;
  /** Room light instead of the sun, whatever the hour. */ indoor: boolean;
  setSilhouette(on: boolean): void; setHour(h: number | null): void; setIndoor(on: boolean): void; reset(): void;
}
const OFF = { silhouette: false, hour: null, indoor: false } as const;
export const useLens = create<LensState>((set) => ({
  ...OFF,
  setSilhouette: (silhouette) => set({ silhouette }),
  setHour: (h) => set({ hour: h === null || !Number.isFinite(h) ? null : Math.min(24, Math.max(0, h)), indoor: false }),
  setIndoor: (indoor) => set({ indoor }),
  reset: () => set(OFF),
}));

/** Light for the stage. `day` is null when Time of Day is off, and then the look's own lighting applies unchanged. */
export function useStageLight(): { lighting: LightingSettings; day: DayLight | null } {
  const own = useStudio((s) => s.lighting), hour = useLens((s) => s.hour), indoor = useLens((s) => s.indoor);
  return useMemo(() => { const day = indoor ? INDOOR : hour === null ? null : daylightAt(hour); return { lighting: day?.lighting ?? own, day }; }, [own, hour, indoor]);
}
