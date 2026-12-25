/** What the picture may cost. One table, so that it can be read and argued about in one place. */
export interface QualitySettings {
  /** Light samples per frame while something moves. */ samples: number;
  /** Clear coat and sheen on cloth that is not worn. Changing it compiles shaders, so apply it only while the picture stands still. */ reflections: boolean;
  /** Side of each shadow map, pixels. */ shadow: number;
  /** Most pixels per exposure while something moves. The canvas itself never changes size for this. */ movingPixels: number;
  /** Clothes on the rail or in the closet that may be real geometry at once, besides what is worn. */ garments: number;
  /** Long side of cloth textures. The person's own prints and photos do not follow this. */ texture: number;
  /** Megabytes of buffers and textures before unused things are let go. */ memoryMB: number;
}
/** Best first. Each step gives up one thing, in the order of docs/PERFORMANCE_PLAN.md. What is worn keeps its artwork at every level. */
export const LEVELS: readonly QualitySettings[] = [
  { samples: 3, reflections: true, shadow: 2048, movingPixels: 2.6e6, garments: 9, texture: 1024, memoryMB: 260 },
  { samples: 2, reflections: true, shadow: 2048, movingPixels: 2.6e6, garments: 9, texture: 1024, memoryMB: 260 },
  { samples: 1, reflections: true, shadow: 2048, movingPixels: 2.6e6, garments: 9, texture: 1024, memoryMB: 200 },
  { samples: 1, reflections: false, shadow: 2048, movingPixels: 2.6e6, garments: 9, texture: 1024, memoryMB: 200 },
  { samples: 1, reflections: false, shadow: 1024, movingPixels: 2.6e6, garments: 7, texture: 1024, memoryMB: 150 },
  { samples: 1, reflections: false, shadow: 1024, movingPixels: 1.4e6, garments: 7, texture: 512, memoryMB: 150 },
  { samples: 1, reflections: false, shadow: 512, movingPixels: 0.8e6, garments: 5, texture: 512, memoryMB: 120 },
];
export const LOWEST = LEVELS.length - 1;

export type QualityMode = "auto" | "performance" | "balanced" | "ultra";
/** Where a mode starts and how good it may get. Every mode may go down: a choice for beauty is not a choice for a frozen screen. */
export const MODES: Record<QualityMode, { start: number; best: number }> = {
  auto: { start: 2, best: 0 }, ultra: { start: 0, best: 0 }, balanced: { start: 2, best: 2 }, performance: { start: 5, best: 5 },
};
/** Reads the setting as it was saved before the four modes existed. */
export function modeFrom(saved: unknown): QualityMode {
  if (saved === "high") return "ultra";
  if (saved === "low") return "performance";
  return typeof saved === "string" && Object.hasOwn(MODES, saved) ? (saved as QualityMode) : "auto";
}

/** First level for Auto from one measured exposure of the dressed figure: ms on this device for so many pixels. */
export function firstLevel(ms: number, pixels: number, viewPixels: number, budgetMs = 1000 / 60): number {
  if (!(ms > 0) || !(pixels > 0)) return MODES.auto.start;
  // Two thirds of the frame, because the app, the browser and a warm phone need the rest.
  const i = LEVELS.findIndex((l) => ms * (Math.min(l.movingPixels, viewPixels) / pixels) * l.samples <= budgetMs * 0.66);
  return i < 0 ? LOWEST : i;
}
